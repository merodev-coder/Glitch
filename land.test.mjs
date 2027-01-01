import { issuePass } from './land-link.ts'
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
    const pass = await issuePass(db, g, 'c', 'Casey')
    assert.equal((await run(null, { join: true, pass }, make('another'))).code, 401)
    const linked = await run(null, { join: true, pass })
    assert.equal(linked.me.id, 'c')
    assert.equal((await run(null, { join: true, pass })).code, 401)
    const replacement = await run('a', { join: true })
    assert.equal((await run('a', { join: true, resume: 'a', token: a.token })).code, 410)
    assert.equal((await run('b', { join: true, resume: 'a' })).code, 410)
    assert.equal((await run('a', { token: replacement.token })).code, 200)
    now += 121000
    assert.equal((await run('a', { token: replacement.token })).code, 401)
    const resumed = await run('a', { join: true, resume: 'a', token: replacement.token })
    assert.equal(resumed.wallet.points, 19)
    assert.equal(resumed.me.look.Shirt, 1)
    now += 3600001
    assert.equal((await run('a', { token: resumed.token })).code, 401)
    assert.equal((await run('a', { join: true, resume: 'a', token: resumed.token })).me.id, 'a')
    assert.throws(() => svc.wear('b', 'Shirt-50'))
  },
)

test('300 distinct spawn points, bounded nearby rendering and a hard room limit', async () => {
  const db = {
    isReady: true,
    eval: async (_script, opts) =>
      JSON.stringify({ id: opts.arguments[1], points: 0, xp: 0, name: 'Test' }),
  }
  const room = plaza(
    'scale',
    db,
    async (r) => ({ session: { id: r.id, authenticated: true } }),
    async () => true,
    () => true,
  )
  const join = async (i) => {
    const req = Object.assign(Readable.from(['{"join":true}']), {
      method: 'POST',
      id: String(i + 1),
      headers: { origin: 'http://example.test', 'content-type': 'application/json' },
    })
    return room(req, (code, data) => ({ code, ...data }))
  }
  const visits = await Promise.all(Array.from({ length: 300 }, (_, i) => join(i)))
  assert.equal(new Set(visits.map((v) => [v.me.x, v.me.y].join(','))).size, 300)
  assert.ok(visits.every((v) => v.code === 200 && v.players.length <= 32))
  assert.equal(visits.at(-1).count, 300)
  assert.equal((await join(300)).code, 409)
  assert.equal((await join(0)).code, 200)
})
