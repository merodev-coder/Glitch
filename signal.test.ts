import test from 'node:test'
import assert from 'node:assert/strict'
import { tables, type Action } from './signal.ts'
for (const mode of ['Echo', 'Seals'] as const) {
  test(mode + ' protects hands and rejects stale or unauthorized actions', () => {
    const visit = tables()
    const host = visit('A', 'Ace', { kind: 'host', mode }).room!
    const join = visit('B', 'Bee', { kind: 'join', code: host.code }).room!
    const act = (id: string, a: Action) =>
      visit(id, id, { version: join.version, code: join.code, ...a })
    assert.ok(act('B', { kind: 'start' }).error)
    const start = act('A', { kind: 'start' }).room!
    const peer = visit('B', 'Bee').room!
    assert.equal(start.seats.length, 2)
    assert.equal(peer.seats[0].hand.length, 0)
    assert.equal(start.seats[1].hand.length, 0)
    assert.notEqual(peer.seats[0].mask, peer.seats[1].mask)
    assert.ok(visit('C', 'C', { kind: 'join', code: host.code }).error)
    const move: Action = { kind: 'play', version: start.version, cards: [0], face: 4, count: 1 }
    assert.ok(act('B', move).error)
    assert.ok(act('A', { ...move, cards: [0, 0], count: -1 }).error)
    const bid = act('A', move).room!
    assert.equal(bid.turn, 1)
    assert.ok(!('hidden' in bid.claim!))
    assert.ok(act('B', move).error)
    if (mode === 'Echo') assert.ok(act('B', { ...move, version: bid.version }).error)
    const result = act('B', { kind: 'call', version: bid.version }).room!
    assert.equal(result.stage, 'reveal')
    assert.equal(result.reveal!.shown.length, mode === 'Echo' ? 6 : 1)
    assert.equal(result.seats[result.reveal!.winner].score, 1)
  })
  test(mode + ' completes games with house players, recovers turns and rematches', () => {
    for (let trial = 0; trial < 12; trial++) {
      const visit = tables()
      let now = 10000
      const h = visit('A', 'A', { kind: 'host', mode }, now).room!
      let v = visit('A', 'A', { kind: 'start', code: h.code, bots: true, version: h.version }, now).room!
      assert.equal(v.seats.length, 4)
      for (let j = 0; j < 400 && v.stage !== 'final'; j++) {
        now += 50000
        v = visit('A', 'A', undefined, now).room!
      }
      assert.equal(v.stage, 'final')
      assert.equal(v.seats[v.reveal!.winner].score, 3)
      const fresh = visit('A', 'A', { kind: 'rematch', code: h.code, version: v.version }, now).room!
      assert.equal(fresh.round, 1)
      assert.ok(fresh.seats.every((s) => s.score === 0))
    }
  })
}
test('lobbies migrate hosts, reject a fifth seat, and replace departing players', () => {
  const visit = tables()
  const h = visit('A', 'A', { kind: 'host' }).room!
  for (const id of 'BCD') visit(id, id, { kind: 'join', code: h.code })
  assert.ok(visit('E', 'E', { kind: 'join', code: h.code }).error)
  visit('A', 'A', { kind: 'leave' })
  const b = visit('B', 'B').room!
  assert.equal(b.me, 0)
  visit('B', 'B', { kind: 'start', code: b.code, version: b.version })
  visit('B', 'B', { kind: 'leave' })
  assert.equal(visit('C', 'C').room!.seats[0].bot, true)
})
