import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from 'redis'
import { economy } from './index.ts'
import { rules, themes } from './model.ts'

const url = process.env.REDIS_TEST_URL

test(
  'Redis progression',
  { skip: !url && 'Set REDIS_TEST_URL to run against a test Redis instance.' },
  async (t) => {
    const db = createClient({ url, socket: { reconnectStrategy: false, connectTimeout: 3000 } })
    await db.connect()
    const ids: string[] = []
    let now = Date.UTC(2026, 0, 1, 11, 59)
    function fresh() {
      const guild = 'test-' + randomUUID()
      ids.push(guild)
      return economy(db, guild, () => now)
    }
    t.after(async () => {
      try {
        // Only remove this test's keys, even on a shared development server.
        await db.del(
          ids.flatMap((guild) => ['profiles', 'xp', 'identity'].map((s) => 'glitch:' + guild + ':' + s)),
        )
      } finally {
        await db.close()
      }
    })

    await t.test(
      'daily claims and work limits serialize across concurrent calls and reset at UTC midnight',
      async () => {
        const e = fresh()
        now = Date.UTC(2026, 0, 1, 23, 59, 59)
        const results = await Promise.all(Array.from({ length: 25 }, () => e.daily('1', 'Ada')))
        assert.equal(results.filter((result) => result.earned === rules.daily).length, 1)
        const jobs = await Promise.allSettled(Array.from({ length: 25 }, () => e.work('1', 'Ada')))
        assert.equal(jobs.filter((r) => r.status === 'fulfilled').length, 10)
        const p = await e.profile('1')
        assert.equal(p.points, 70)
        assert.equal(p.claimedToday, true)
        assert.equal(p.workToday, 10)
        now += 1000
        const first = await e.profile('1')
        assert.equal(first.claimedToday, false)
        assert.equal(first.workToday, 0)
        assert.equal((await e.daily('1', 'Ada')).points, 90)
        assert.equal((await e.work('1', 'Ada')).points, 95)
      },
    )

    await t.test(
      'one qualifying message per minute, point rewards at every level and milestones through level 20',
      async () => {
        const e = fresh()
        const messages = await Promise.all(Array.from({ length: 12 }, () => e.message('2', 'Nova')))
        assert.equal(
          messages.reduce((total, row) => total + row.xpEarned, 0),
          10,
        )
        now += 59999
        assert.equal((await e.message('2', 'Nova')).xpEarned, 0)
        now += 1
        for (let count = 2; count <= 200; count++) {
          const receipt = await e.message('2', 'Nova')
          assert.equal(receipt.xp, count * 10)
          assert.equal(receipt.level, Math.floor(count / 10))
          assert.equal(receipt.earned, count % 50 === 0 ? 125 : count % 10 === 0 ? 25 : 0)
          now += 60000
        }
        assert.equal((await e.profile('2')).points, 900)
      },
    )

    await t.test(
      'ranks are per server, paged, consistent with profile and free of private balance fields',
      async () => {
        const e = fresh()
        assert.deepEqual(await e.leaderboard(), [])
        assert.equal((await e.profile('nobody')).rank, 0)
        await e.message('1', 'One')
        await e.message('2', 'Two')
        await e.message('3', 'Three')
        now += 60_000
        await e.message('2', 'Highest')
        const rows = await e.leaderboard()
        assert.deepEqual(rows[0], { id: '2', name: 'Highest', rank: 1, level: 0, xp: 20 })
        assert.equal((await e.profile(rows[1].id)).rank, 2)
        assert.deepEqual(await e.leaderboard(2, 1), rows.slice(1))
        assert.deepEqual(await fresh().leaderboard(), [])
        await assert.rejects(e.leaderboard(501))
        await assert.rejects(e.leaderboard(1, -1))
      },
    )

    await t.test(
      'transfers conserve points under contention and cannot overdraft either account',
      async () => {
        const e = fresh()
        await e.adjust('1', 50)
        const results = await Promise.allSettled(
          Array.from({ length: 12 }, () => e.transfer('1', '2', 10)),
        )
        assert.equal(results.filter((r) => r.status === 'fulfilled').length, 5)
        assert.equal((await e.profile('1')).points, 0)
        assert.equal((await e.profile('2')).points, 50)
        await assert.rejects(e.adjust('2', -51))
        await assert.rejects(e.transfer('2', '2', 1))
        for (const amount of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
          await assert.rejects(e.transfer('2', '1', amount))
        }
        assert.equal((await e.adjust('2', -10)).points, 40)
      },
    )

    await t.test('purchases are idempotent and an unowned theme cannot be equipped', async () => {
      const e = fresh()
      const item = themes[1]
      await assert.rejects(e.buy('1', item.id))
      await assert.rejects(e.equip('1', item.id))
      await assert.rejects(e.buy('1', 'unknown'))
      await e.adjust('1', item.price * 5)
      await Promise.all(Array.from({ length: 20 }, () => e.buy('1', item.id)))
      const active = await e.equip('1', item.id)
      assert.equal(active.points, item.price * 4)
      assert.equal(active.theme, item.id)
      assert.deepEqual(active.owned, ['default', item.id])
      assert.equal((await e.equip('1', 'default')).theme, 'default')
    })

    await t.test(
      'binding GitHub and Discord is one-to-one, merges inventory and prevents duplicate rewards',
      async () => {
        const e = fresh()
        await e.daily('gh-1', 'Website')
        await e.daily('2', 'Nova')
        await e.message('2', 'Nova')
        for (let i = 0; i < 8; i++) {
          await e.work('gh-1', 'Website')
          await e.work('2', 'Nova')
        }
        await e.buy('gh-1', 'mint')
        await e.equip('gh-1', 'mint')
        const linked = await e.merge('gh-1', '2')
        assert.equal(linked.name, 'Nova')
        assert.equal(linked.xp, 10)
        assert.equal(linked.theme, 'mint')
        assert.equal(linked.points, 30)
        assert.equal(linked.workToday, 10)
        assert.equal((await e.daily('gh-1', 'Website')).earned, 0)
        await assert.rejects(e.work('gh-1', 'Website'))
        assert.deepEqual(await e.merge('gh-1', '2'), linked)
        assert.deepEqual(await e.profile('gh-1'), linked)
        await assert.rejects(e.transfer('gh-1', '2', 2))
        await assert.rejects(e.merge('gh-1', '3'))
        await assert.rejects(e.merge('gh-3', '2'))
        await assert.rejects(e.merge('2', '3'))
        assert.equal((await e.leaderboard()).length, 1)
        now += 86_400_000
        const rewards = await Promise.all([e.daily('gh-1', 'Website'), e.daily('2', 'Nova')])
        assert.equal(rewards[0].earned + rewards[1].earned, rules.daily)
      },
    )
  },
)
