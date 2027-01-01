import test from 'node:test'
import assert from 'node:assert/strict'
import { rack, guide, step, shoot, settle, remaining, plan, available } from './billiards.ts'
test('rack, aim line, break and CPU planning', () => {
  const t = rack()
  assert.equal(new Set(t.balls.map((b) => b.id)).size, 16)
  assert.equal(guide(t.balls, 0).hit?.id, 1)
  assert.ok(shoot(t, 0, 98))
  assert.ok(!shoot(t, 0, 80))
  for (let i = 0; i < 5000 && t.running; i++) step(t, 1 / 360)
  assert.equal(t.first, 1)
  assert.equal(t.running, false)
  assert.equal(t.breaking, false)
  assert.ok(t.rails.size >= 4 || t.sunk.length)
  assert.ok(Number.isFinite(plan(t).angle))
  assert.ok(!available(t, 20, 0))
})
test('open table, wrong group, scratch and continued turn', () => {
  const t = rack()
  t.breaking = false
  t.first = 9
  t.sunk = [9]
  t.balls.find((b) => b.id === 9)!.out = true
  settle(t)
  assert.equal(t.solid, 1)
  assert.equal(remaining(t, 0).length, 6)
  assert.equal(t.turn, 0)
  t.first = 2
  t.rail = true
  t.sunk = []
  settle(t)
  assert.equal(t.turn, 1)
  assert.ok(t.hand)
  t.hand = false
  t.first = 1
  t.sunk = [0]
  t.balls[0].out = true
  settle(t)
  assert.equal(t.turn, 0)
  assert.ok(t.hand)
  assert.ok(!t.balls[0].out)
})
test('the eight must be called, last and clean', () => {
  for (const [ready, pocket, scratch, winner] of [
    [false, 0, false, 1],
    [true, 1, false, 1],
    [true, 0, true, 1],
    [true, 0, false, 0],
  ] as const) {
    const t = rack()
    t.breaking = false
    t.solid = 0
    if (ready) remaining(t, 0).forEach((b) => (b.out = true))
    if (ready) assert.equal(shoot(t, 0, 10), false)
    t.called = 0
    shoot(t, 0, 40)
    t.first = 8
    t.sunk = scratch ? [8, 0] : [8]
    t.eight = pocket
    settle(t)
    assert.equal(t.win, winner)
  }
})
