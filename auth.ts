import { deployment } from './deployment.ts'
import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { RedisClientType } from 'redis'

export type Session = {
  configured: boolean
  authenticated: boolean
  owner: boolean
  id?: string
  login?: string
  provider?: 'discord'
}

type Account = { id: string; login: string; email?: string }
type Ticket = { expires: number }
const lifetime = 30 * 86400
type SavedLogin = Ticket & Account & { checked: number }
type Identity = {
  provider: string
  id: string
  provider_id?: string
  user_id: string
  identity_data?: { user_name?: string; preferred_username?: string }
}

const nonce = () => randomBytes(32).toString('base64url')
const numericID = /^[1-9]\d{0,19}$/
const expiresIn = (seconds: number) => Date.now() + seconds * 1000

function cookie(req: IncomingMessage, name: string) {
  const entries = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(name + '='))
  return entries?.length === 1 ? entries[0].slice(name.length + 1) : ''
}

function remember<T extends Ticket>(map: Map<string, T>, token: string, value: T) {
  const now = Date.now()
  for (const [key, ticket] of map) if (ticket.expires <= now) map.delete(key)
  if (map.size >= 256) throw new Error('Too many active sessions')
  map.set(token, value)
}

// Supabase verifies Discord's OAuth state. The browser gets a single-use transaction
// identifier and the PKCE verifier remains on this server for the entire round trip.
export function createAuth(
  port: number,
  env: NodeJS.ProcessEnv = process.env,
  request = fetch,
  reserveLogin = () => true,
  serverOwner?: () => string | undefined,
  isMember?: (id: string) => Promise<boolean>,
  cache?: () => RedisClientType | null,
) {
  const { origin, hosted, accepts } = deployment(port, env)
  const callback = '/auth/discord/callback'
  const url = env.SUPABASE_URL?.trim().replace(/\/$/, '') || ''
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim() || ''
  const owner = env.DISCORD_OWNER_ID?.trim() || ''
  const configured =
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    /^sb_publishable_[\w-]+$/.test(key) &&
    (owner ? numericID.test(owner) : !!serverOwner && !!env.DISCORD_TOKEN?.trim())
  const local = !hosted && !url && !key && !owner && !env.DISCORD_TOKEN?.trim()
  const endpoint = url + '/auth/v1'
  const transactions = new Map<string, Ticket & { verifier: string }>()
  const sessions = new Map<string, SavedLogin>()
  const scope = [origin, url, env.DISCORD_GUILD_ID, owner].join('|')
  const sessionKey = (token: string) =>
    'glitch:session:' +
    createHash('sha256')
      .update(scope + '|' + token)
      .digest('hex')
  const sid = hosted ? '__Host-glitch_session' : 'glitch_session_' + port
  const flow = hosted ? '__Host-glitch_oauth' : 'glitch_oauth_' + port

  async function revoke(token: string) {
    if (!/^[\w-]{43}$/.test(token)) return
    const db = cache?.()
    if (db) await db.del(sessionKey(token))
    else sessions.delete(token)
  }
  async function account(token: string) {
    if (!configured || !/^[\w-]{43}$/.test(token)) return
    const db = cache?.()
    const key = sessionKey(token)
    const record: SavedLogin | null | undefined = db
      ? JSON.parse((await db.get(key)) ?? 'null')
      : sessions.get(token)
    if (!record || !(record.expires > Date.now()) || !numericID.test(record.id)) return
    // Recheck membership without extending the session or recreating a revoked key.
    if (isMember && Date.now() - record.checked >= 3600000) {
      if (!(await isMember(record.id))) throw new Error('Cannot verify membership')
      const checked = Date.now()
      if (checked >= record.expires) return
      if (db) {
        const updated = await db.set(key, JSON.stringify({ ...record, checked }), {
          XX: true,
          expiration: { type: 'PXAT', value: record.expires },
        })
        if (!updated) return
      } else {
        if (sessions.get(token) !== record) return
        record.checked = checked
      }
    }
    return record
  }
  async function resolve(req: IncomingMessage) {
    const user = await account(cookie(req, sid))
    const currentOwner = owner || serverOwner?.()
    if (user && !currentOwner) throw new Error('Discord still connecting')
    const session: Session = user
      ? {
          configured,
          authenticated: true,
          provider: 'discord',
          owner: user.id === currentOwner,
          id: user.id,
          login: user.login,
        }
      : { configured, authenticated: false, owner: local }
    return { session, email: user?.email }
  }

  async function exchange(code: string, verifier: string) {
    const response = await request(endpoint + '/token?grant_type=pkce', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    })
    if (!response.ok) throw new Error('Sign-in was not completed')
    const token = await response.json()
    if (typeof token.access_token !== 'string' || !token.access_token)
      throw new Error('Missing access token')
    const headers = { apikey: key, Authorization: 'Bearer ' + token.access_token }
    try {
      const profile = await request(endpoint + '/user', {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
      if (!profile.ok) throw new Error('Identity verification failed')
      const user = await profile.json()
      const identities: Identity[] = Array.isArray(user.identities) ? user.identities : []
      const discord = identities.filter((i) => i.provider === 'discord' && i.user_id === user.id)
      if (!user.id || discord.length !== 1) throw new Error('Missing Discord identity')
      // GoTrue serializes provider_id as id for backward compatibility. Do not
      // base authorization on login, email or editable user_metadata fields.
      const identity = discord[0]
      const id = identity.provider_id ?? identity.id
      if (typeof id !== 'string' || !numericID.test(id)) throw new Error('Invalid Discord identity')
      if (!token.provider_token || typeof token.provider_token !== 'string')
        throw new Error('Discord authorization missing')
      const discordAccount = await request('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: 'Bearer ' + token.provider_token },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      })
      if (!discordAccount.ok || (await discordAccount.json()).id !== id)
        throw new Error('Discord identity mismatch')
      if (isMember && !(await isMember(id)))
        throw new Error('Join this Discord server before signing in')
      const name = identity.identity_data?.user_name ?? identity.identity_data?.preferred_username
      const login = typeof name === 'string' && /^[\w-]{1,100}$/.test(name) ? name : 'discord-' + id
      const email =
        user.email_confirmed_at && typeof user.email === 'string' && /^[^@\s]+@[^@\s]+$/.test(user.email)
          ? user.email
          : undefined
      const ttl = Number.isSafeInteger(token.expires_in) ? Math.min(3600, token.expires_in) : 3600
      if (ttl <= 0) throw new Error('Expired sign-in')
      return { id, login, email }
    } finally {
      // Only the Glitch session is needed. Retire the refresh grant
      // for this exchange only, without signing out the user's other devices.
      void request(endpoint + '/logout?scope=local', {
        method: 'POST',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      }).catch(() => {})
    }
  }

  let lastCheck = 0
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const path = req.url?.split('?')[0]
    if (path !== '/auth/discord' && path !== callback && path !== '/auth/logout') return false
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    function finish(status: number, location?: string) {
      if (location) res.setHeader('Location', location)
      res.writeHead(status)
      res.end()
      return true
    }
    // HTTP is restricted to the loopback host. Cookies are host-only.
    function set(name: string, value: string, ttl: number) {
      res.appendHeader(
        'Set-Cookie',
        name +
          '=' +
          value +
          '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
          ttl +
          (hosted ? '; Secure' : ''),
      )
    }
    if (
      !accepts(req.headers.host, req.headers.origin) ||
      (!hosted && 'http://' + req.headers.host !== origin)
    )
      return finish(403)
    if (path === '/auth/logout') {
      if (req.method !== 'POST' || req.headers.origin !== origin) return finish(403)
      try {
        await revoke(cookie(req, sid))
      } catch {
        return finish(503)
      }
      transactions.delete(cookie(req, flow))
      set(sid, '', 0)
      set(flow, '', 0)
      return finish(204)
    }
    if (req.method !== 'GET') return finish(405)
    const failed = () => finish(303, '/#auth-error')
    if (!configured) return failed()
    try {
      if (path === '/auth/discord') {
        if (req.headers['sec-fetch-site'] === 'cross-site') return finish(403)
        if (!reserveLogin()) return finish(429)
        if (serverOwner && Date.now() - lastCheck > 60000) {
          const settings = await request(endpoint + '/settings', {
            headers: { apikey: key },
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
          })
          if (!settings.ok || !(await settings.json()).external?.discord)
            return finish(303, '/#discord-setup')
          lastCheck = Date.now()
        }
        const verifier = nonce()
        const state = nonce()
        transactions.delete(cookie(req, flow))
        remember(transactions, state, { verifier, expires: expiresIn(300) })
        set(flow, state, 300)
        const params = new URLSearchParams({
          provider: 'discord',
          redirect_to: origin + callback,
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
          code_challenge_method: 's256',
        })
        return finish(303, endpoint + '/authorize?' + params)
      }
      const state = cookie(req, flow)
      const pending = transactions.get(state)
      transactions.delete(state)
      set(flow, '', 0)
      const params = new URL(req.url!, origin).searchParams
      const codes = params.getAll('code')
      if (
        !pending ||
        pending.expires <= Date.now() ||
        params.has('error') ||
        codes.length !== 1 ||
        !codes[0] ||
        codes[0].length > 1024
      )
        return failed()
      const profile = await exchange(codes[0], pending.verifier)
      const token = nonce()
      await revoke(cookie(req, sid))
      const record = { ...profile, checked: Date.now(), expires: expiresIn(lifetime) }
      const db = cache?.()
      if (db) await db.set(sessionKey(token), JSON.stringify(record), { EX: lifetime })
      else remember(sessions, token, record)
      set(sid, token, lifetime)
      return finish(303, '/#dashboard')
    } catch {
      return failed()
    }
  }
  return {
    configured,
    handle,
    resolve,
  }
}
