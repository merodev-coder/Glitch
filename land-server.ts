import { redeemPass } from './land-link.ts'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { RedisClientType } from 'redis'
import { Chess } from 'chess.js'
import { economy } from './progression/index.ts'
import {
  capacity,
  edge,
  venues,
  games,
  item,
  type Match,
  type Player,
  type Wallet,
} from './land-model.ts'
import type { Session } from './auth.ts'
type Visitor = {
  slot: number
  player: Player
  wallet: Wallet
  last: number
  expires: number
  activity: boolean
}
export function outcome(moves: string[]) {
  for (const line of ['012', '345', '678', '036', '147', '258', '048', '246'])
    for (const p of [0, 1])
      if ([...line].every((n) => moves.includes(n) && moves.indexOf(n) % 2 === p)) return p ? 'O' : 'X'
  return moves.length === 9 ? 'Draw' : ''
}
export function play(game: string, m: Match, id: string, move: string) {
  if (m.seats.length !== 2 || !m.seats.includes(id)) return
  const chess = new Chess()
  if (game === 'Chess') for (const step of m.moves) chess.move(step)
  const ended = game === 'Chess' ? chess.isGameOver() || m.moves.length >= 300 : !!outcome(m.moves)
  if (ended) {
    if (move === 'reset') {
      m.moves = []
      m.seats.reverse()
    }
    return
  }
  if (m.seats[m.moves.length % 2] !== id) return
  if (game === 'Chess') {
    if (!chess.moves().includes(move)) return
  } else if (!/^[0-8]$/.test(move) || m.moves.includes(move)) return
  m.moves.push(move)
}
async function identify(code: string) {
  const client_id = process.env.DISCORD_CLIENT_ID,
    client_secret = process.env.DISCORD_CLIENT_SECRET
  if (!client_id || !client_secret || !code || code.length > 512) throw Error()
  const response = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id, client_secret, grant_type: 'authorization_code', code }),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  })
  if (!response.ok) throw Error()
  const { access_token, scope } = await response.json()
  if (!access_token || scope !== 'identify') throw Error()
  const profile = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: 'Bearer ' + access_token },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  })
  if (!profile.ok) throw Error()
  const { id, username } = await profile.json()
  return { id, login: username, access: access_token }
}
export function plaza(
  guild: string,
  db: RedisClientType | null,
  session: (req: IncomingMessage) => Promise<{ session: Session }>,
  member: (id: string) => Promise<boolean>,
  allow: (key: string, n: number) => boolean,
) {
  const guests = new Map<string, Visitor>()
  const tables = new Map<string, Match>()
  function clear(id: string) {
    for (const [game, m] of tables) if (m.seats.includes(id)) tables.delete(game)
  }
  return async function handle(req: IncomingMessage, json: (status: number, data: unknown) => void) {
    if (
      req.method !== 'POST' ||
      req.headers['content-type'] !== 'application/json' ||
      !req.headers.origin
    )
      return json(403, {})
    if (!db?.isReady) return json(503, {})
    let raw = ''
    for await (const part of req) {
      raw += part
      if (raw.length > 2048) return json(413, {})
    }
    const body = JSON.parse(raw)
    if (!body || typeof body !== 'object') return json(400, {})
    if (body.activity === true)
      return json(200, { oauth: !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET) })
    const now = Date.now()
    for (const [key, v] of guests) {
      if (now - v.last > 15000 || now >= v.expires) clear(v.player.id)
      if (now >= v.expires || now - v.last > 120000) guests.delete(key)
    }
    let token = body.token,
      visitor = guests.get(token),
      access
    const service = economy(db, guild)
    if (body.join === true) {
      if (!allow('land:join', 360)) return json(429, {})
      const activity = typeof body.code === 'string' || typeof body.pass === 'string'
      let id, login
      if (activity) {
        const who =
          typeof body.pass === 'string'
            ? await redeemPass(db, guild, body.pass)
            : await identify(body.code)
        if (!who) return json(401, {})
        if (!(await member(who.id))) return json(403, {})
        id = who.id
        login = who.login
        access = 'access' in who ? who.access : undefined
      } else {
        const identity = await session(req).catch(() => null)
        if (!identity) return json(503, {})
        const who = identity.session
        if (!who.authenticated || !who.id) return json(401, {})
        id = who.id
        login = who.login
      }
      // Never let a background tab claim a new account or evict another active tab.
      if (body.resume !== undefined && body.resume !== id) return json(410, {})
      for (const [k, v] of guests) {
        if (v.player.id !== id) continue
        if (body.resume !== undefined && k !== token) return json(410, {})
        guests.delete(k)
      }
      if (guests.size >= capacity) return json(409, {})
      const occupied = new Set([...guests.values()].map((v) => v.slot))
      let n = 0
      while (occupied.has(n)) n++
      const row = Math.floor((n - 15) / 5)
      const district = n < 15 ? null : venues[n % venues.length]
      const r = 24
      const a = n * 2.39996
      token = randomBytes(32).toString('base64url')
      visitor = {
        slot: n,
        player: {
          id,
          name: String(login),
          x: district ? district.x + ((row % 9) - 4) * 2.5 : Math.sin(a) * r,
          y: district ? district.z + (Math.floor(row / 9) - 3) * 2.35 : Math.cos(a) * r,
          look: {},
          game: '',
        },
        last: 0,
        expires: now + 3600000,
        activity,
        wallet: { points: 0, bonus: 0, items: [], look: {} },
      }
      guests.set(token, visitor)
    }
    if (!visitor) return json(401, {})
    if (now - visitor.last < 120) return json(429, {})
    visitor.last = now
    const { player } = visitor
    if (body.join || body.refresh || body.sku) {
      if (!allow('land:shop:' + player.id, 30)) return json(429, {})
      if (!visitor.activity && body.join !== true) {
        const identity = await session(req).catch(() => null)
        if (!identity) return json(503, {})
        if (identity.session.id !== player.id) return json(401, {})
      }
      if (body.sku) item(body.sku)
      const profile = body.sku
        ? await service.wear(player.id, body.sku)
        : await service.profile(player.id, player.name)
      player.look = profile.look ?? {}
      visitor.wallet = {
        points: profile.points,
        bonus: profile.bonus ?? 0,
        look: player.look,
        items: Object.keys(profile.items ?? {}),
      }
    }
    if (Number.isFinite(body.x) && Number.isFinite(body.y)) {
      player.x = Math.min(edge, Math.max(-edge, body.x))
      player.y = Math.min(edge, Math.max(-edge, body.y))
      if (Number.isFinite(body.heading)) player.heading = body.heading % (Math.PI * 2)
    }
    const game = games.includes(body.game) ? body.game : ''
    if (player.game !== game) {
      clear(player.id)
      player.game = game
    }
    let match
    if (game === 'XO' || game === 'Chess') {
      match = tables.get(game) ?? { seats: [], moves: [] }
      if (match.seats.length < 2 && !match.seats.includes(player.id)) match.seats.push(player.id)
      tables.set(game, match)
      if (typeof body.move === 'string') play(game, match, player.id, body.move)
    }
    const online = [...guests.values()].filter((v) => now - v.last < 15000)
    const distance = (v: Visitor) => (v.player.x - player.x) ** 2 + (v.player.y - player.y) ** 2
    return json(200, {
      count: online.length,
      token,
      access,
      me: player,
      wallet: visitor.wallet,
      match,
      voice: 'https://discord.com/channels/' + guild,
      players: online
        .filter((v) => v !== visitor && now - v.last < 15000 && distance(v) < 90 ** 2)
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, 32)
        .map((v) => v.player),
    })
  }
}
