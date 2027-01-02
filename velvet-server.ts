import { randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { RedisClientType } from 'redis'
import type { Session } from './auth.ts'
import { identify } from './activity-auth.ts'
import { redeemPass } from './land-link.ts'
import { tables } from './signal.ts'

export async function readActivityBody(req: IncomingMessage) {
  if (req.method !== 'POST' || !req.headers.origin || req.headers['content-type'] !== 'application/json')
    throw Error()
  let raw = ''
  for await (const part of req) {
    raw += part
    if (raw.length > 2048) throw Error()
  }
  const body = JSON.parse(raw)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error()
  return body
}

type Patron = { id: string; login: string; last: number; expires: number }
export function club(
  guild: string,
  db: RedisClientType | null,
  session: (req: IncomingMessage) => Promise<{ session: Session }>,
  member: (id: string) => Promise<boolean>,
  allow: (key: string, n: number) => boolean,
) {
  const visit = tables()
  const patrons = new Map<string, Patron>()
  return async function handle(req: IncomingMessage, json: (status: number, data: unknown) => void) {
    const body = await readActivityBody(req)
    if (body.activity === true)
      return json(200, { oauth: !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET) })
    const now = Date.now()
    for (const [k, p] of patrons) if (now >= p.expires || now - p.last > 120000) patrons.delete(k)
    if (body.join === true) {
      if (!allow('velvet:join', 360)) return json(429, {})
      let who: { id: string; login: string; access?: string } | undefined
      if (typeof body.pass === 'string') {
        if (!db?.isReady) return json(503, {})
        who = await redeemPass(db, guild, body.pass, 'velvet')
      } else if (typeof body.code === 'string') who = await identify(body.code)
      else {
        const { session: s } = await session(req)
        if (s.authenticated && s.id) who = { id: s.id, login: s.login || 'Player' }
      }
      if (!who) return json(401, {})
      if (!(await member(who.id))) return json(403, {})
      if (body.resume !== undefined && body.resume !== who.id) return json(410, {})
      for (const [k, p] of patrons)
        if (p.id === who.id) {
          if (body.resume !== undefined && k !== body.token) return json(410, {})
          patrons.delete(k)
        }
      if (patrons.size >= 300) return json(409, {})
      const token = randomBytes(32).toString('base64url')
      patrons.set(token, { id: who.id, login: who.login, last: now, expires: now + 3600000 })
      return json(200, {
        token,
        me: { id: who.id },
        access: who.access,
        signal: visit(who.id, who.login),
      })
    }
    const p = patrons.get(body.token)
    if (!p) return json(401, {})
    if (now - p.last < 100) return json(429, {})
    p.last = now
    return json(200, { signal: visit(p.id, p.login, body.signal) })
  }
}
