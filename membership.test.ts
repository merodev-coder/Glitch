import { dispatch } from './native.ts'
import type { Interaction } from './bot/core.ts'
import { MessageFlags } from 'discord.js'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient, type RedisClientType } from 'redis'
import type { Session } from './auth.ts'
import { emailReport, linkCode, rewardError, rewards } from './membership.ts'
import { economy } from './progression/index.ts'
import { rules, themes, type Profile } from './progression/model.ts'

const url = process.env.REDIS_TEST_URL
const session = (id: string): Session => ({
  configured: true,
  authenticated: true,
  owner: false,
  id,
  login: 'user-' + id,
})

test(
  'member rewards use the verified identity and a single-use Discord link',
  {
    skip: !url && 'Set REDIS_TEST_URL to run the member tests.',
  },
  async (t) => {
    const db: RedisClientType = createClient({
      url,
      socket: { connectTimeout: 3000, reconnectStrategy: false },
    })
    await db.connect()
    const guild = 'trial-' + randomUUID(),
      elsewhere = 'trial-' + randomUUID()
    t.after(async () => {
      try {
        for (const id of [guild, elsewhere]) {
          const keys: string[] = []
          for await (const group of db.scanIterator({ MATCH: 'glitch:' + id + ':*' }))
            keys.push(...group)
          if (keys.length) await db.del(keys)
        }
      } finally {
        await db.close()
      }
    })
    await t.test(
      'Discord reward commands share balances with the dashboard and deny unauthorized grants',
      async () => {
        const id = '904212345678901234'
        const call = async (name: string, options: Record<string, unknown> = {}) => {
          let answer = ''
          let deferred = false
          const i = {
            guildId: elsewhere,
            user: { id, username: 'Player' },
            member: { permissions: { has: () => false } },
            options: {
              getUser: () => options.target ?? null,
              getMember: () => options.target ?? null,
              getInteger: () => options.amount ?? null,
              getSubcommand: () => options.sub ?? null,
              getString: (key: string) => options[key] ?? null,
            },
            deferReply: async ({ flags }: { flags: number }) => {
              assert.equal(flags, MessageFlags.Ephemeral)
              deferred = true
            },
            editReply: async ({ content }: { content: string }) => {
              assert.ok(deferred)
              answer = content
            },
          } as unknown as Interaction
          await dispatch(i, name, db)
          return answer
        }
        assert.match(await call('daily'), /Balance 20$/)
        assert.match(await call('daily'), /Already claimed/)
        for (let n = 0; n < 4; n++) assert.match(await call('work'), /\+5 points/)
        assert.match(await call('shop', { action: 'buy', theme: 'mint' }), /Owned: .*mint/)
        assert.match(await call('shop', { action: 'equip', theme: 'mint' }), /Active theme: mint/)
        assert.match(
          await call('points', { target: { id }, amount: 100, sub: 'increase' }),
          /Manage Server/,
        )
        assert.match(await call('profile'), /0 points/)
        assert.match(await call('leaderboard'), /Player/)
        assert.match(await call('link'), /automatically/)
        const account = { ...session(id), provider: 'discord' as const }
        const page = await rewards(db, elsewhere, account, undefined, 1, { action: 'daily' })
        assert.equal(page.earned, 0)
        await assert.rejects(
          rewards(db, elsewhere, account, undefined, 1, { action: 'link', code: '12345678' }),
          /Check the link/,
        )
        assert.equal(page.linked, true)
        assert.equal(page.profile.theme, 'mint')
        assert.equal(page.profile.points, 0)
        await db.del([
          'glitch:' + elsewhere + ':profiles',
          'glitch:' + elsewhere + ':identity',
          'glitch:' + elsewhere + ':xp',
        ])
      },
    )
    const read = (id: string, body?: Record<string, unknown>, server = guild, page = 1) =>
      rewards(db, server, session(id), undefined, page, body)
    const e = economy(db, guild)
    const discord = '123456789012345678'
    await t.test(
      'malformed and wrong codes fail, and another guild cannot consume a valid code',
      async () => {
        const code = await linkCode(db, guild, discord)
        assert.match(code, /^[-_a-zA-Z0-9]{8}$/)
        const ttl = await db.ttl('glitch:' + guild + ':link:' + code)
        assert.ok(ttl > 0 && ttl <= 300)
        const link = { action: 'link', code }
        await assert.rejects(read('1', { ...link, code: 'no' }), /Check the link code/)
        await assert.rejects(
          read('1', { ...link, code: code[0] === 'A' ? 'BBBBBBBB' : 'AAAAAAAA' }),
          /Code invalid/,
        )
        await assert.rejects(read('1', link, elsewhere), /Code invalid/)
        const anonymous = { configured: false, authenticated: false, owner: true }
        await assert.rejects(rewards(db, guild, anonymous, undefined, 1, link), /Check the link code/)
        await e.message(discord, 'Nova')
        await e.daily(discord, 'Nova')
        await read('1', { action: 'daily' })
        const linked = await read('1', link)
        assert.equal(linked.linked, true)
        assert.equal(linked.profile.id, discord)
        assert.equal(linked.profile.xp, rules.xpPerMessage)
        assert.equal(linked.profile.points, rules.daily)
        await assert.rejects(read('2', link), /Code invalid/)
        assert.equal((await read('1', { action: 'daily' })).earned, 0)
        assert.equal((await read('1', undefined, elsewhere)).linked, false)
        const other = await linkCode(db, guild, discord)
        await assert.rejects(read('2', { action: 'link', code: other }), /already linked/)
      },
    )

    await t.test('two simultaneous redemptions cannot both succeed', async () => {
      const code = await linkCode(db, guild, '987654321012345678')
      const attempts = await Promise.allSettled(
        ['3', '4'].map((id) => read(id, { action: 'link', code })),
      )
      assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
      const denied = attempts.find((r) => r.status === 'rejected')
      assert.match(denied?.reason.message, /Code invalid/)
    })

    await t.test('link attempt throttling is isolated to one account', async () => {
      for (let i = 0; i < 8; i++)
        await assert.rejects(read('5', { action: 'link', code: 'aaaaaaaa' }), /Code invalid/)
      const code = await linkCode(db, guild, '123123123123123123')
      await assert.rejects(read('5', { action: 'link', code }), /Wait five minutes/)
      assert.equal((await read('6', { action: 'link', code })).linked, true)
      const ttl = await db.ttl('glitch:' + guild + ':gh-5:tries')
      assert.ok(ttl > 0 && ttl <= 300)
    })

    await t.test(
      'duplicate purchase requests spend once and ignore client-supplied prices and account IDs',
      async () => {
        const item = themes[1]
        const body = { action: 'buy', sku: item.id, price: 0, id: discord }
        await assert.rejects(read('7', body), /not have enough points/)
        await assert.rejects(read('7', { ...body, action: 'equip' }), /Unlock this theme/)
        const expected = await e.adjust(discord, item.price * 3)
        await Promise.all(Array.from({ length: 18 }, () => read('1', body)))
        const equipped = await read('1', { ...body, action: 'equip' })
        assert.equal(equipped.profile.points, expected.points - item.price)
        assert.deepEqual(equipped.profile.owned, ['default', item.id])
        assert.equal((await e.profile(discord)).theme, item.id)
        assert.equal((await read('7')).profile.points, 0)
        assert.equal((await read('1', undefined, elsewhere)).profile.theme, 'default')
        await assert.rejects(read('1', { action: 'adjust', amount: 10000 }), /Invalid action/)
      },
    )

    await t.test('rankings are paged and do not expose other account IDs or balances', async () => {
      for (let i = 10; i < 32; i++) await e.message(String(i), 'User ' + i)
      const first = await read('9')
      const second = await read('9', undefined, guild, 2)
      assert.equal(first.entries.length, 20)
      assert.equal(second.entries[0].rank, 21)
      for (const row of [...first.entries, ...second.entries]) {
        assert.notEqual(row.id, discord)
        assert.equal('points' in row, false)
        assert.equal('owned' in row, false)
      }
      assert.equal((await read('9', undefined, elsewhere)).entries.length, 0)
    })
    await t.test('a request cannot supply its own report destination', async () => {
      await assert.rejects(
        read('1', { action: 'email', email: 'untrusted@example.invalid' }),
        /Email unavailable/,
      )
    })
  },
)

test('progress emails include only the requested summary and report delivery errors safely', async () => {
  const profile: Profile = {
    id: 'gh-122345',
    name: 'PRIVATE',
    rank: 2,
    level: 6,
    xp: 622,
    points: 19,
    theme: 'mint',
    owned: ['default', 'mint'],
    claimedToday: true,
    workToday: 7,
  }
  const to = 'verified@example.invalid'
  let calls = 0
  await emailReport(to, profile, async (input, init) => {
    calls++
    assert.equal(input, 'https://api.resend.com/emails')
    assert.equal(init?.method, 'POST')
    assert.equal(init?.redirect, 'error')
    const data = JSON.parse(String(init?.body))
    assert.deepEqual(data.to, [to])
    assert.match(data.text, /622 XP/)
    assert.match(data.text, /19 points/)
    assert.doesNotMatch(data.text, /PRIVATE|gh-122345|workToday/)
    return new Response('{}', { status: 200 })
  })
  assert.equal(calls, 1)
  await emailReport(
    to,
    profile,
    async (_, init) => {
      const body = JSON.parse(String(init?.body))
      assert.deepEqual(body.template, {
        id: 'progress-report',
        variables: { LEVEL: 6, XP: 622, POINTS: 19, RANK: '#2', THEME: 'mint' },
      })
      assert.equal(body.text, undefined)
      return new Response('{}')
    },
    'progress-report',
  )
  await assert.rejects(
    emailReport(to, profile, async () => new Response('Sensitive details', { status: 500 })),
    /Email unavailable/,
  )
  assert.equal(
    rewardError(new Error('Connection failed redis://secret')),
    'Rewards are temporarily unavailable.',
  )
})
