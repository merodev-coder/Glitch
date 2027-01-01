import test from 'node:test'
import assert from 'node:assert/strict'
import { framePacer, frameBudget } from './timing.ts'

test('unlimited mode accepts every paint at both normal and high refresh rates', () => {
  for (const hz of [30, 60, 70, 90, 120, 144, 165, 240, 300, 360, 400, 500]) {
    const allow = framePacer()
    for (let i = 0; i < hz * 3; i++) assert.ok(allow((i * 1000) / hz, 0))
  }
})
test('optional frame caps preserve the chosen rate on mismatched displays', () => {
  for (const hz of [60, 70, 144, 165, 240, 360, 400]) {
    for (const limit of [30, 60, 120]) {
      const allow = framePacer()
      let count = 0
      for (let i = 0; i < hz * 3; i++) if (allow((i * 1000) / hz, limit)) count++
      assert.equal(count, Math.min(limit, hz) * 3)
      assert.ok(allow(3000, 0))
    }
  }
})
test('resolution responds to sustained high refresh, respects caps and recovers', () => {
  const budget = frameBudget()
  for (let i = 0; i < 20; i++) budget.sample((1000 * i) / 360)
  assert.equal(budget.target(0), 360)
  assert.equal(budget.target(120), 120)
  assert.equal(budget.update(120, 120), 1)
  assert.ok(budget.update(120, 0) < 1)
  for (let i = 0; i < 40; i++) budget.update(360, 0)
  assert.equal(budget.update(360, 0), 1)
  budget.reset()
  assert.equal(budget.target(0), 60)
})
