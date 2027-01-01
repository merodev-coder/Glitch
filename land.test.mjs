import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { createClient } from 'redis'
import { economy } from './progression/index.ts'
import { plaza, play, outcome } from './land-server.ts'
test('tables enforce turns, legal moves, finished games and rematch', () => {
  const t = { moves: [], seats: ['a', 'b'] }
  for (const [id, m] of [
    ['a', 'e4'],
    ['a', 'd4'],
    ['b', 'e1'],
    ['b', 'e5'],
    ['x', 'Nf3'],
  ])
    play('Chess', t, id, m)
  assert.deepEqual(t.moves, ['e4', 'e5'])
  t.moves = []
  for (const [i, m] of ['0', '3', '1', '4', '2', '5'].entries()) play('XO', t, t.seats[i % 2], m)
  assert.equal(t.moves.length, 5)
  assert.equal(outcome(t.moves), 'X')
  play('XO', t, 'a', 'reset')
  assert.deepEqual(t.seats, ['b', 'a'])
})
test(
  'land shares movement and purchases, isolates servers and spends demo balance first',
  { skip: !process.env.REDIS_TEST_URL },
  async (t) => {
    const url = process.env.REDIS_TEST_URL
    assert.equal(new URL(url).hostname, '127.0.0.1')
    const db = createClient({ url })
    await db.connect()
    const g = randomUUID(),
      svc = economy(db, g)
    t.after(async () => {
      await db.del(['profiles', 'xp'].map((k) => 'glitch:' + g + ':' + k))
      db.destroy()
    })
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const make = (id) =>
      plaza(
        id,
        db,
        async (req) => ({ session: { authenticated: true, id: req.id, login: req.id } }),
        async () => true,
        () => true,
      )
    const world = make(g)
    async function run(id, body, handler = world) {
      now += 500
      const req = Object.assign(Readable.from([JSON.stringify(body)]), {
        method: 'POST',
        id,
        headers: { origin: 'http://example.test', 'content-type': 'application/json' },
      })
      return handler(req, (code, data) => structuredClone({ code, ...data }))
    }
    await svc.daily('a', 'a')
    await svc.gift('a', 4)
    const a = await run('a', { join: true }),
      b = await run('b', { join: true })
    assert.equal(a.wallet.bonus, 4)
    assert.equal((await run('b', { token: a.token, sku: 'Shirt-1' })).code, 401)
    const saved = await run('a', { token: a.token, x: 62, y: 57, sku: 'Shirt-1', game: 'XO' })
    assert.equal(saved.wallet.points, 19)
    assert.equal(saved.wallet.bonus, 0)
    await svc.wear('a', 'Shirt-1')
    assert.equal((await svc.profile('a')).points, 19)
    const peer = await run('b', { token: b.token, game: 'XO' })
    assert.equal(peer.players[0].x, 62)
    assert.equal(peer.players[0].look.Shirt, 1)
    assert.deepEqual(peer.match.seats, ['a', 'b'])
    assert.equal((await run('a', { token: a.token }, make('another'))).code, 401)
    await assert.rejects(svc.wear('b', 'Watch-3'), /enough/)
    assert.throws(() => svc.wear('b', 'Shirt-50'))
  },
)
