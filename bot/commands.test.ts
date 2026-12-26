import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApplicationCommandType,
  ApplicationCommandOptionType as T,
  MessageFlags,
  PermissionsBitField,
  PermissionFlagsBits as P,
  type ApplicationCommandOptionData,
  type Role,
} from 'discord.js'
import { catalog } from './catalog.ts'
import { execute, specs } from './commands.ts'
import { parseHex, target, type Interaction } from './core.ts'
import { kilometers, play, pollChoices } from './tools.ts'
import { canEdit } from './management.ts'
import type { RedisClientType } from 'redis'

function checkOptions(options: readonly ApplicationCommandOptionData[]) {
  assert.ok(options.length <= 25)
  assert.equal(new Set(options.map((o) => o.name)).size, options.length)
  let optional = false
  for (const option of options) {
    assert.match(option.name, /^[a-z0-9_-]{1,32}$/)
    assert.ok(option.description.length >= 1 && option.description.length <= 100)
    if (option.type === T.Subcommand || option.type === T.SubcommandGroup)
      checkOptions(option.options ?? [])
    else if (option.required) assert.equal(optional, false)
    else optional = true
  }
}
test('every library command maps to a valid unique slash spec with ordered arguments', () => {
  assert.equal(catalog.length, 62)
  assert.equal(new Set(specs.map((s) => s.name)).size, catalog.length)
  for (const spec of specs) {
    assert.equal(spec.type, ApplicationCommandType.ChatInput)
    assert.match(spec.name, /^[a-z0-9_-]{1,32}$/)
    assert.ok(spec.description && spec.description.length <= 100)
    checkOptions(spec.options ?? [])
  }
})
test('utilities accept ordinary values and reject invalid input', () => {
  assert.equal(parseHex('#aaBB00'), 0xaabb00)
  assert.throws(() => parseHex('whatever'))
  assert.equal(kilometers('30, 31', '30 31'), 0)
  assert.ok(Math.abs(kilometers('0,-179', '0,179') - 222.39) < 0.1)
  assert.throws(() => kilometers('91,0', '0,0'))
  assert.match(play('rock', 2), /win!/)
  assert.match(play('paper', 2), /Glitch wins!/)
  assert.match(play('scissors', 2), /tie!/)
  assert.deepEqual(pollChoices('red | green'), [{ text: 'red' }, { text: 'green' }])
  for (const answers of [
    'one',
    'one|',
    'Blue|blue',
    'a'.repeat(56) + '|b',
    Array.from({ length: 11 }, (_, i) => i).join('|'),
  ])
    assert.throws(() => pollChoices(answers))
})
type Reply = { flags?: number; content?: string; allowedMentions?: unknown }
let counter = 0
function fixture(name: string, permission = 0n) {
  const replies: Reply[] = []
  const mock = {
    guildId: 'guild',
    commandName: name,
    memberPermissions: new PermissionsBitField(permission),
    member: {
      permissions: new PermissionsBitField(permission),
      roles: { highest: { comparePositionTo: () => 1 } },
    },
    user: { id: 'tester-' + ++counter },
    client: { user: { id: 'glitch' } },
    guild: { ownerId: 'owner' },
    options: { getUser: () => ({ id: 'target' }), getString: () => null, getInteger: () => null },
    reply: (value: Reply) => replies.push(value),
    deferReply: (value: Reply) => replies.push(value),
    editReply: (value: Reply) => replies.push(value),
  }
  return { i: mock as unknown as Interaction, replies }
}
test('all privileged definitions recheck access before deferring or running', async () => {
  const protectedSpecs = specs.filter((s) => s.defaultMemberPermissions)
  assert.ok(protectedSpecs.length >= 30)
  for (const { name } of protectedSpecs) {
    const { i, replies } = fixture(name)
    await execute(i, null)
    assert.equal(replies.length, 1)
    assert.equal(replies[0].flags, MessageFlags.Ephemeral)
    assert.match(replies[0].content!, /permissions/)
  }
})
test('group routing resolves by the requested leaf and disables response pings', async () => {
  const { i, replies } = fixture('play', P.SendMessages)
  await execute(i, null, 'flip')
  assert.match(replies[1].content!, /^(Heads|Tails)!$/)
  assert.deepEqual(replies[1].allowedMentions, { parse: [] })
  await execute(i, null, 'flip')
  assert.match(replies[2].content!, /wait/)
})
test('Redis features fail with a private setup message when storage is unavailable', async () => {
  const { i, replies } = fixture('notes', P.ModerateMembers)
  await execute(i, null)
  assert.equal(replies[0].flags, MessageFlags.Ephemeral)
  assert.match(replies[1].content!, /Redis/)
})
test('grouped warnings read the guild-scoped active index, not all history', async () => {
  const { i, replies } = fixture('staff', P.ModerateMembers)
  const db = {
    isReady: true,
    zRange(key: string) {
      assert.equal(key, 'glitch:guild:casebook:active:target')
      return ['18']
    },
    hmGet() {
      return [JSON.stringify({ author: 'staff', at: 123, action: 'warn', reason: 'New warning' })]
    },
  } as unknown as RedisClientType
  await execute(i, db, 'warnings')
  assert.match(replies[1].content!, /#18 · warn/)
})
test('targeting rejects owner, administrators and higher members', async () => {
  const { i } = fixture('kick', P.KickMembers)
  const permissions = new PermissionsBitField(P.Administrator)
  Object.assign(i.guild, { members: { fetch: async () => ({ permissions, roles: { highest: {} } }) } })
  await assert.rejects(target(i), /administrators/)
  Object.assign(i.member.roles.highest, { comparePositionTo: () => 0 })
  await assert.rejects(target(i), /highest role/)
  Object.assign(i.options, { getUser: () => ({ id: 'owner' }) })
  await assert.rejects(target(i), /different member/)
})
test('managed and everyone roles cannot be edited, even with permission', () => {
  const { i } = fixture('delrole', P.Administrator)
  const role = { id: 'helper', editable: true, managed: false } as Role
  assert.ok(canEdit(i, role))
  assert.ok(!canEdit(i, { ...role, id: i.guildId } as Role))
  assert.ok(!canEdit(i, { ...role, managed: true } as Role))
  assert.ok(!canEdit(i, { ...role, editable: false } as Role))
})
