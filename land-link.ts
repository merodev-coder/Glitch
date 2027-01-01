import { createHash, randomBytes } from 'node:crypto'
import type { RedisClientType } from 'redis'

// Only a Discord interaction can issue a pass. It authorizes a single Land join,
// never an HTTP session, and is scoped to the server that issued it.
const key = (guild: string, pass: string) =>
  'glitch:' + guild + ':land:pass:' + createHash('sha256').update(pass).digest('hex')

export async function issuePass(db: RedisClientType, guild: string, id: string, name: string) {
  const pass = randomBytes(6).toString('hex').toUpperCase()
  if (!(await db.set(key(guild, pass), JSON.stringify({ id, login: name }), { NX: true, EX: 120 })))
    throw Error('Try again')
  return pass
}
export async function redeemPass(db: RedisClientType, guild: string, input: string) {
  const pass = input.trim().toUpperCase()
  if (!/^[A-F0-9]{12}$/.test(pass)) return
  const value = await db.getDel(key(guild, pass))
  if (value) return JSON.parse(value) as { id: string; login: string }
}
