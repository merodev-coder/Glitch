import { club, readActivityBody } from './velvet-server.ts'
import { destinationFor } from './land-invite.ts'
import { plaza } from './land-server.ts'
import { deployment } from './deployment.ts'
import { usageGuard } from './usage.ts'
import { switches } from './native.ts'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { validate, type Flow } from './flow.ts'
import { startDiscord } from './discord.ts'
import { createAuth } from './auth.ts'
import { storage, scheduleHeartbeat, type Store } from './storage.ts'
import { connectCache } from './connections.ts'
import { rewards, rewardError } from './membership.ts'
import { directory } from './directory.ts'

const port = Number(process.env.PORT || 4173)
const site = deployment(port, process.env)
const dir = process.env.GLITCH_DATA || 'data'
const auth: ReturnType<typeof createAuth> = createAuth(
  port,
  process.env,
  fetch,
  () => guard.take('login'),
  () => bot.owner(),
  (id) => bot.member(id),
  () => db,
)
const guild = process.env.DISCORD_GUILD_ID?.trim() || 'local'
if (
  (process.env.DISCORD_TOKEN || process.env.SUPABASE_URL || process.env.DISCORD_OWNER_ID) &&
  !auth.configured
)
  throw new Error('Configure Supabase sign-in and the Discord bot or DISCORD_OWNER_ID.')
const guard: ReturnType<typeof usageGuard> = usageGuard(
  auth.configured || process.env.REDIS_URL ? dir : undefined,
)
if (auth.configured && !guard.take('startup'))
  throw new Error('Cloud startup budget unavailable. Check usage ledger and daily limit.')
const repository = await storage(dir)
const db = connectCache()
let store = repository.initial
let writes = Promise.resolve()
function persist(make: () => Store) {
  const task = writes.then(async () => {
    const next = make()
    await repository.save(next)
    store = next
  })
  writes = task.catch(() => {})
  return task
}
class Conflict extends Error {}
// Serve new activity immediately. A busy server needs at most one history save per 15 minutes.
let pendingRuns: Store['runs'] = []
let flushing = false
setInterval(
  async () => {
    if (flushing || !pendingRuns.length || !guard.take('history')) return
    flushing = true
    const batch = pendingRuns
    try {
      await persist(() => ({ ...store, runs: [...batch, ...store.runs].slice(0, 5000) }))
      const saved = new Set(batch)
      pendingRuns = pendingRuns.filter((r) => !saved.has(r))
    } catch {
      console.error('Could not save activity batch.')
    } finally {
      flushing = false
    }
  },
  15 * 60 * 1000,
).unref()
const bot = startDiscord(
  () => store.flows,
  (id, ok) => {
    pendingRuns = [{ id, ok, at: Date.now() }, ...pendingRuns].slice(0, 5000)
  },
  db,
  guard,
)
const mime: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
function duplicate(flow: Flow) {
  const start = flow.nodes.find((n) => ['command', 'userMenu', 'messageMenu'].includes(n.type))
  return (
    start &&
    ((start.type === 'command' && directory.some((entry) => entry.name === start.data.name)) ||
      store.flows.some(
        (f) =>
          f.id !== flow.id &&
          f.nodes.some((n) => n.type === start.type && n.data.name === start.data.name),
      ))
  )
}
const velvet = club(guild, db, auth.resolve, bot.member, guard.allow)
const land = plaza(guild, db, auth.resolve, bot.member, guard.allow)
const server = createServer(async (req, res) => {
  const json = (code: number, value: unknown) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(value))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  const host = req.headers.host
  const url = req.url?.split('?')[0] || '/'
  if (url === '/healthz' && (req.method === 'GET' || req.method === 'HEAD'))
    return json(200, { ok: true })
  if (!site.accepts(host, req.headers.origin)) return json(403, 'Unexpected host or origin')
  if (site.hosted) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    const frontend = req.headers['x-glitch-site']
    if (frontend !== undefined && frontend !== site.origin)
      return json(403, 'Configure PUBLIC_ORIGIN to match the website')
    if (url === '/' && req.method === 'GET' && 'https://' + host !== site.origin) {
      res.writeHead(302, { Location: site.origin + '/' })
      return res.end()
    }
  }
  if (!site.hosted && host === 'localhost:' + port && req.method === 'GET' && url === '/') {
    res.writeHead(302, { Location: 'http://127.0.0.1:' + port + '/' })
    return res.end()
  }
  const limited = () =>
    json(429, 'Glitch usage limit reached. Try later. Daily limits reset at midnight UTC.')
  if (url === '/auth/discord' || url === '/auth/discord/callback') {
    if (!guard.allow('auth', 16)) return limited()
  }
  if (url === '/api/activity' || url === '/api/velvet') {
    if (!guard.allow('club', 800, 1000)) return limited()
    try {
      if (url === '/api/activity') {
        const body = await readActivityBody(req)
        return json(200, { game: destinationFor(body.instance) ?? null })
      }
      return await velvet(req, json)
    } catch {
      return json(400, 'Invalid activity request')
    }
  }
  if (url === '/api/land') {
    if (!guard.allow('land', 800, 1000)) return limited()
    try {
      return await land(req, json)
    } catch {
      return json(400, 'Land request failed')
    }
  }
  if (url.startsWith('/api/') && !guard.allow('api', 120)) return limited()
  const state = async () =>
    json(200, {
      ...store,
      runs: [...pendingRuns, ...store.runs].slice(0, 5000),
      bot: { ...bot.status(), ready: !!db?.isReady, disabled: await switches(db, guild).read() },
    })
  try {
    if (await auth.handle(req, res)) return
    const identity = url.startsWith('/api/') ? await auth.resolve(req).catch(() => null) : undefined
    if (identity === null) return json(503, 'Session temporarily unavailable. Please retry.')
    const user = identity?.session ?? {
      configured: false,
      authenticated: false,
      owner: false,
      id: undefined,
    }
    if (url === '/api/session' && req.method === 'GET') return json(200, user)
    if (url === '/api/rewards') {
      if (!user.owner && !user.authenticated) return json(401, 'Sign in to view rewards.')
      if (!db?.isReady) return json(503, 'Connect Redis to earn points and unlock themes.')
      if (
        req.method !== 'GET' &&
        (req.method !== 'POST' ||
          !req.headers.origin ||
          req.headers['content-type'] !== 'application/json')
      )
        return json(403, 'Invalid request')
      const page = Number(new URL(req.url!, 'http://127.0.0.1').searchParams.get('page') || 1)
      if (!Number.isInteger(page) || page < 1 || page > 1000000) return json(400, 'Invalid page')
      let action
      if (req.method === 'POST') {
        let body = ''
        for await (const chunk of req) {
          body += chunk
          if (body.length > 2048) return json(413, 'Invalid request')
        }
        action = JSON.parse(body)
        if (!action || typeof action !== 'object') return json(400, 'Invalid request')
      }
      if (
        !guard.allow('rewards:' + (user.id ?? 'local'), 15) ||
        !guard.allow('rewards', 50) ||
        !guard.allow('rewards-hour:' + (user.id ?? 'local'), 60, 3600000) ||
        !guard.take('rewards')
      )
        return limited()
      if (action?.action === 'email' && !guard.allow('mail:' + user.id, 3, 3600000)) return limited()
      try {
        return json(
          200,
          await rewards(db, guild, user, identity?.email, page, action, () => guard.take('email')),
        )
      } catch (e) {
        return json(400, rewardError(e))
      }
    }
    if (url.startsWith('/api/') && !user.owner) return json(403, 'Owner sign-in required.')
    if (url === '/api/workspace' && (!guard.allow('workspace', 40) || !guard.take('workspace')))
      return limited()
    if (req.method === 'GET') {
      if (url === '/api/workspace') return await state()
      const file = url === '/' ? '/index.html' : url
      const type = mime[extname(file)]
      if (!type || !/^\/(assets\/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file) || !existsSync('dist' + file))
        return json(404, 'Not found')
      res.setHeader('Content-Type', type)
      res.end(readFileSync('dist' + file))
      return
    }
    if (
      req.method !== 'POST' ||
      url !== '/api/workspace' ||
      req.headers['content-type'] !== 'application/json' ||
      !req.headers.origin
    )
      return json(403, 'Invalid request')
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 256000) return json(413, 'Feature too large')
    }
    if (!guard.allow('edits', 15)) return limited()
    const { revision, flow, remove, retry, toggle, enabled } = JSON.parse(body)
    if (revision !== store.revision)
      return json(409, 'This workspace changed in another tab. Reload before saving.')
    if (toggle !== undefined) {
      if (!db?.isReady) return json(503, 'Connect Redis to change command settings.')
      if (
        typeof enabled !== 'boolean' ||
        !directory.some(
          (e) => e.category !== 'Controls' && (e.name === toggle || 'module:' + e.category === toggle),
        )
      )
        return json(400, 'Invalid setting')
      await switches(db, guild).set(toggle, enabled)
      return await state()
    }
    if (!retry) {
      let flows = store.flows.filter((f) => f.id !== (remove || flow?.id))
      if (!remove) {
        const issues = validate(flow)
        if (issues.length) return json(400, issues[0])
        if (duplicate(flow)) return json(409, 'That command name is taken. Choose another name.')
        flows = [flow, ...flows]
      }
      if (Buffer.byteLength(JSON.stringify(flows)) > 1024 * 1024)
        return json(413, 'Workflow storage limit reached (1 MiB).')
      await persist(() => {
        if (revision !== store.revision) throw new Conflict()
        return { ...store, revision: revision + 1, flows }
      })
    }
    // Save locally even when Discord cannot be reached. Retry is idempotent.
    try {
      await bot.sync()
    } catch {
      console.warn('Discord sync failed. Check connection settings.')
    }
    await state()
  } catch (error) {
    if (error instanceof Conflict) return json(409, 'Workspace changed. Refresh first.')
    if (error instanceof SyntaxError || error instanceof TypeError)
      return json(400, 'Invalid workspace data')
    json(500, 'Could not update workspace. Check available storage.')
  }
})
server.requestTimeout = 15000
server.headersTimeout = 10000
server.maxConnections = 64
server.listen(port, site.bind, () =>
  console.log('Glitch → ' + site.origin + ' listening on ' + site.bind + ':' + port),
)
if (repository.heartbeat && process.env.SUPABASE_HEARTBEAT !== 'false') {
  server.once('close', scheduleHeartbeat(repository.heartbeat))
}
