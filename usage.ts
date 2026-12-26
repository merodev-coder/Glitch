import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Counts admitted operations, not the provider's internal billable units.
// Keep noisy paths independent of administrative saves and login.
const caps = {
  xp: 2200,
  command: 800,
  member: 250,
  rewards: 400,
  email: 40,
  workspace: 300,
  login: 120,
  history: 96,
  startup: 30,
}
type Bucket = keyof typeof caps
type Ledger = { day: number; used: Partial<Record<Bucket, number>> }
export type Guard = ReturnType<typeof usageGuard>

export function usageGuard(dir?: string, clock = Date.now) {
  const file = dir && join(dir, 'usage.json')
  const day = () => Math.floor(clock() / 86400000)
  let ledger: Ledger = { day: day(), used: {} }
  if (file) {
    mkdirSync(dir!, { recursive: true })
    if (existsSync(file)) {
      ledger = JSON.parse(readFileSync(file, 'utf8'))
      if (
        !Number.isSafeInteger(ledger.day) ||
        !ledger.used ||
        typeof ledger.used !== 'object' ||
        Array.isArray(ledger.used) ||
        Object.entries(ledger.used).some(
          ([key, n]) => !Object.hasOwn(caps, key) || !Number.isSafeInteger(n) || n < 0,
        )
      )
        throw new Error('Invalid usage ledger. Restore it before restarting.')
    }
  }
  function take(key: Bucket) {
    const today = day()
    if (today < ledger.day) return false
    const used = today === ledger.day ? ledger.used : {}
    const next = (used[key] ?? 0) + 1
    if (next > caps[key]) return false
    const updated = { day: today, used: { ...used, [key]: next } }
    if (file) {
      try {
        writeFileSync(file + '.tmp', JSON.stringify(updated), { mode: 0o600 })
        renameSync(file + '.tmp', file)
      } catch {
        return false
      }
    }
    ledger = updated
    return true
  }
  // Sliding windows on trusted identities only. Never use forwarded IP headers.
  const windows = new Map<string, number[]>()
  function allow(key: string, max: number, ms = 60000) {
    const now = clock()
    if (windows.size >= 4096) {
      for (const [id, times] of windows) if (times[times.length - 1] <= now) windows.delete(id)
      if (windows.size >= 4096 && !windows.has(key)) return false
    }
    const active = (windows.get(key) ?? []).filter((expiry) => expiry > now)
    if (active.length >= max) return false
    active.push(now + ms)
    windows.set(key, active)
    return true
  }
  return {
    take,
    allow,
    message: (id: string) => allow('xp:' + id, 1) && allow('xp', 60) && take('xp'),
    command: (id: string) =>
      allow('cmd:' + id, 8) &&
      allow('cmd-hour:' + id, 80, 3600000) &&
      allow('cmd', 45) &&
      take('command'),
    member: (id: string) => allow('member:' + id, 3) && allow('member', 30) && take('member'),
  }
}
