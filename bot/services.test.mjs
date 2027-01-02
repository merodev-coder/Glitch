import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from 'redis'
import { ChannelType } from 'discord.js'
import { raffle, keyFor } from './giveaway.ts'
import { ticket } from './tickets.ts'
import { response, configure } from './responses.ts'
import { choices, splitTeams, discordTime } from './extras.ts'
import { native } from '../native.ts'
import { layout } from '../command-layout.ts'

test('104 built-ins leave custom names available by packing other commands', () => {
  assert.equal(native.length, 104)
  const plan = layout([{ name: 'suggest', description: 'Send feedback' }, ...native])
  assert.equal(plan.specs.length, 100)
  for (const n of ['land', 'line', 'velvet', 'suggest', 'ticket', 'giveaway', 'configure'])
    assert.equal(plan.labels[n], '/' + n)
  for (const [n, label] of Object.entries(plan.labels)) {
    const [root, child] = label.slice(1).split(' ')
    assert.equal(plan.resolve(root, child || null), n)
  }
})
test('dates and teams enforce sensible inputs', () => {
  assert.throws(() => discordTime('2026-02-30 01:00'))
  assert.equal(discordTime('2026-01-01 00:00'), Date.UTC(2026, 0, 1) / 1000)
  const teams = splitTeams(choices('bob | a | bob | c | d | e'), 2)
  assert.deepEqual(
    teams.map((t) => t.length),
    [3, 2],
  )
  assert.equal(new Set(teams.flat()).size, 5)
  assert.throws(() => choices('a|a'))
})
const url = process.env.REDIS_TEST_URL
test('Redis services', { skip: !url }, async (t) => {
  const db = createClient({ url })
  await db.connect()
  const guildId = 'test-' + randomUUID()
  const key = keyFor(guildId, 'room')
  t.after(async () => {
    for (const suffix of [
      'draw:room',
      'tickets:config',
      'tickets:42',
      'tickets:member:alice',
      'responses',
    ])
      await db.del('glitch:' + guildId + ':' + suffix)
    db.destroy()
  })
  await t.test(
    'one entry each, host cannot enter, host alone draws once, stale buttons fail',
    async () => {
      const run = (actor, action, post = '1') => raffle(db, key, actor, action, post, 'Prize')
      await run('host', 'create')
      await assert.rejects(run('b', 'create', '2'), /already/)
      await assert.rejects(run('host', 'enter'), /host/)
      await assert.rejects(run('host', 'draw'), /No entries/)
      const joins = await Promise.allSettled([run('a', 'enter'), run('a', 'enter'), run('b', 'enter')])
      assert.equal(joins.filter((x) => x.status === 'fulfilled').length, 2)
      await assert.rejects(run('b', 'draw'), /host/)
      await assert.rejects(run('a', 'cancel'), /host/)
      const draws = await Promise.allSettled([run('host', 'draw'), run('host', 'draw')])
      assert.equal(draws.filter((x) => x.status === 'fulfilled').length, 1)
      const winner = draws.find((x) => x.status === 'fulfilled').value.match(/<@([ab])>/)[1]
      assert.ok((await run('a', 'status')).includes('<@' + winner + '>'))
      await run('host', 'create', '2')
      await assert.rejects(run('c', 'enter'), /matching/)
      await run('host', 'cancel', '2')
      await assert.rejects(run('c', 'enter', '2'), /ended/)
    },
  )
  await t.test('private tickets limit access, prevent duplicates and archive on close', async () => {
    const allowed = { has: () => true },
      denied = { has: () => false }
    const invited = []
    const thread = {
      id: '42',
      ownerId: 'bot',
      type: ChannelType.PrivateThread,
      members: { add: async (id) => invited.push(id) },
      send: async () => {},
      setArchived: async (value) => (thread.archived = value),
    }
    const room = {
      id: 'help',
      type: ChannelType.GuildText,
      permissionsFor: () => allowed,
      threads: {
        create: async (opts) => {
          assert.equal(opts.type, ChannelType.PrivateThread)
          assert.equal(opts.invitable, false)
          return thread
        },
      },
    }
    const guild = {
      ownerId: 'owner',
      channels: { cache: new Map([['help', room]]), fetch: async () => thread },
      members: { me: {}, fetch: async (id) => ({ id, user: { bot: false } }) },
    }
    const call = (action, id = 'alice', channel = room, permissions = denied) =>
      ticket.run(
        {
          guildId,
          guild,
          channel,
          id: '555555555',
          user: { id },
          member: { permissions },
          memberPermissions: permissions,
          appPermissions: allowed,
          client: { user: { id: 'bot' } },
          options: { getUser: () => null, getSubcommand: () => action },
        },
        db,
      )
    await assert.rejects(call('setup'), /Manage Server/)
    await call('setup', 'owner', room, allowed)
    await call('open')
    assert.match(await call('open'), /42/)
    assert.deepEqual(invited, ['owner', 'alice'])
    await assert.rejects(call('close', 'other', thread), /requester/)
    await call('close', 'alice', thread)
    assert.equal(thread.archived, true)
    assert.match(await call('status'), /No active/)
  })
  await t.test('custom replies are scoped to the guild', async () => {
    const i = {
      guildId,
      member: { displayName: 'Nova' },
      guild: { name: 'Club' },
      options: {
        getSubcommand: () => 'set',
        getString: (k) => (k === 'name' ? 'tour' : 'Welcome {user} to {server}'),
      },
    }
    await configure.run(i, db)
    assert.equal(await response.run(i, db, 'custom'), 'Welcome Nova to Club')
    assert.match(await response.run({ ...i, guildId: guildId + '2' }, db, 'custom'), /No reply/)
  })
})
