import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { validate, type Flow } from './flow.ts'
import { startDiscord } from './discord.ts'

const port = Number(process.env.PORT || 4173)
const dir = process.env.GLITCH_DATA || 'data'
mkdirSync(dir, { recursive: true })
type Run = { id: string; ok: boolean; at: number }
type Store = { revision: number; flows: Flow[]; runs: Run[] }
const path = dir + '/workspace.json'
let store: Store = existsSync(path)
  ? JSON.parse(readFileSync(path, 'utf8'))
  : { revision: 0, flows: [], runs: [] }
function persist(next: Store) {
  writeFileSync(path + '.tmp', JSON.stringify(next), { mode: 0o600 })
  renameSync(path + '.tmp', path)
  store = next
}
const bot = startDiscord(
  () => store.flows,
  (id, ok) => {
    try {
      persist({ ...store, runs: [{ id, ok, at: Date.now() }, ...store.runs].slice(0, 5000) })
    } catch {
      console.error('Could not write run history.')
    }
  },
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
    store.flows.some(
      (f) =>
        f.id !== flow.id &&
        f.nodes.some((n) => n.type === start.type && n.data.name === start.data.name),
    )
  )
}
const server = createServer(async (req, res) => {
  const json = (code: number, value: unknown) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(value))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  const host = req.headers.host
  if (
    !['127.0.0.1:' + port, 'localhost:' + port].includes(host || '') ||
    (req.headers.origin && req.headers.origin !== 'http://' + host)
  )
    return json(403, 'Local workspace only')
  const url = req.url?.split('?')[0] || '/'
  const state = () => json(200, { ...store, bot: bot.status() })
  try {
    if (req.method === 'GET') {
      if (url === '/api/workspace') return state()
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
    const { revision, flow, remove, retry } = JSON.parse(body)
    if (revision !== store.revision)
      return json(409, 'This workspace changed in another tab. Reload before saving.')
    if (!retry) {
      let flows = store.flows.filter((f) => f.id !== (remove || flow?.id))
      if (!remove) {
        const issues = validate(flow)
        if (issues.length) return json(400, issues[0])
        if (duplicate(flow)) return json(409, 'That command name is taken. Choose another name.')
        flows = [flow, ...flows]
      }
      persist({ ...store, revision: revision + 1, flows })
    }
    // Save locally even when Discord cannot be reached. Retry is idempotent.
    try {
      await bot.sync()
    } catch {
      console.warn('Discord sync failed. Check connection settings.')
    }
    state()
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError)
      return json(400, 'Invalid workspace data')
    json(500, 'Could not update workspace. Check available storage.')
  }
})
server.listen(port, '127.0.0.1', () => console.log('Glitch → http://127.0.0.1:' + port))
