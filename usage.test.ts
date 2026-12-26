import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { usageGuard } from './usage.ts'

test('daily caps survive restart, isolate services and reset at UTC midnight', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'glitch-usage-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let now = 86400000 - 1
  const first = usageGuard(dir, () => now)
  for (let i = 0; i < 40; i++) assert.ok(first.take('email'))
  const second = usageGuard(dir, () => now)
  assert.equal(second.take('email'), false)
  assert.ok(second.take('workspace'))
  now++
  assert.ok(second.take('email'))
  now--
  assert.equal(second.take('email'), false)
  writeFileSync(join(dir, 'usage.json'), '{"day":0,"used":{"email":-1}}')
  assert.throws(() => usageGuard(dir), /ledger/)
})
test('chat cooldown and aggregate bursts are stopped before database access', () => {
  let now = 0
  const guard = usageGuard(undefined, () => now)
  assert.ok(guard.message('a'))
  for (let i = 0; i < 500; i++) assert.equal(guard.message('a'), false)
  for (let i = 0; i < 59; i++) assert.ok(guard.message(String(i)))
  assert.equal(guard.message('another'), false)
  for (let i = 0; i < 8; i++) assert.ok(guard.command('a'))
  assert.equal(guard.command('a'), false)
  assert.ok(guard.command('b'))
  now = 60000
  assert.ok(guard.message('a'))
  assert.ok(guard.command('a'))
})
