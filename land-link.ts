import { createHash, randomBytes } from 'node:crypto'
import type { RedisClientType } from 'redis'

// Only a Discord interaction can issue a pass. It authorizes one game join,
// never an HTTP session, and is scoped to the server that issued it.
type Game = 'land' | 'velvet'
const key = (guild: string, pass: string, game: Game) =>
  'glitch:' + guild + ':' + game + ':pass:' + createHash('sha256').update(pass).digest('hex')

export async function issuePass(
  db: RedisClientType,
  guild: string,
  id: string,
  name: string,
  game: Game = 'land',
) {
  const pass = randomBytes(6).toString('hex').toUpperCase()
  if (
    !(await db.set(key(guild, pass, game), JSON.stringify({ id, login: name }), { NX: true, EX: 120 }))
  )
    throw Error('Try again')
  return pass
}
export async function redeemPass(
  db: RedisClientType,
  guild: string,
  input: string,
  game: Game = 'land',
) {
  const pass = input.trim().toUpperCase()
  if (!/^[A-F0-9]{12}$/.test(pass)) return
  const value = await db.getDel(key(guild, pass, game))
  if (value) return JSON.parse(value) as { id: string; login: string }
}
