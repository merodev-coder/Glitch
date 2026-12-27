import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { validate, type Flow } from './flow.ts'

export type Store = {
  revision: number
  flows: Flow[]
  runs: { id: string; ok: boolean; at: number }[]
}

function valid(store: Store): Store {
  if (
    !store ||
    !Number.isSafeInteger(store.revision) ||
    store.revision < 0 ||
    !Array.isArray(store.flows) ||
    store.flows.some((f) => validate(f).length) ||
    new Set(store.flows.map((f) => f.id)).size !== store.flows.length ||
    !Array.isArray(store.runs) ||
    store.runs.length > 5000 ||
    store.runs.some(
      (r) => !r || typeof r.id !== 'string' || typeof r.ok !== 'boolean' || !Number.isSafeInteger(r.at),
    )
  ) {
    throw new Error('Invalid workspace data. Restore a valid backup before syncing commands.')
  }
  return store
}

export async function storage(dir: string, env: NodeJS.ProcessEnv = process.env, request = fetch) {
  const url = env.SUPABASE_URL?.trim().replace(/\/$/, '') || ''
  const key = env.SUPABASE_SECRET_KEY?.trim() || ''
  const guild = env.DISCORD_GUILD_ID?.trim() || ''
  const file = join(dir, 'workspace.json')
  const empty: Store = { revision: 0, flows: [], runs: [] }
  mkdirSync(dir, { recursive: true })
  if (!url && !key && !env.SUPABASE_PUBLISHABLE_KEY?.trim()) {
    const initial = existsSync(file) ? valid(JSON.parse(readFileSync(file, 'utf8'))) : empty
    async function save(next: Store) {
      writeFileSync(file + '.tmp', JSON.stringify(valid(next)), { mode: 0o600 })
      renameSync(file + '.tmp', file)
    }
    return { initial, save }
  }
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !/^sb_secret_[\w-]+$/.test(key) ||
    !/^\d{17,20}$/.test(guild)
  ) {
    throw new Error(
      'Cloud workspaces require SUPABASE_URL, SUPABASE_SECRET_KEY and DISCORD_GUILD_ID. Check your server environment.',
    )
  }

  const table = url + '/rest/v1/glitch_workspaces'
  const filter = 'guild_id=eq.' + guild
  async function rows(query: string, method = 'GET', body?: unknown) {
    const response = await request(table + '?' + query, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok)
      throw new Error(
        'Supabase workspace request failed (' +
          response.status +
          '). Check credentials, schema and concurrent changes.',
      )
    const result = await response.json()
    if (!Array.isArray(result) || result.length > 1)
      throw new Error('Unexpected workspace response from Supabase.')
    return result
  }

  const records = await rows(filter + '&select=payload,etag')
  const initial = records.length ? valid(records[0]?.payload) : empty
  let etag: string | undefined = records[0]?.etag
  if (records.length && (!etag || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(etag))) {
    throw new Error('Missing workspace version. Check supabase/schema.sql.')
  }
  // An empty cloud table must never quietly take over an existing installation.
  // Never upload a local workspace or assume the local file belongs to this guild.
  if (
    !records.length &&
    ((env.DISCORD_TOKEN && (env.RENDER === 'true' || env.RENDER_EXTERNAL_URL || env.RENDER_EXTERNAL_HOSTNAME)) ||
      existsSync(file) ||
      readdirSync(dir).some((f) => f.startsWith('commands-') && f.endsWith('-' + guild + '.json')))
  ) {
    throw new Error(
      'No cloud workspace exists for this guild. Back up the data folder and migrate the intended workspace before starting Glitch. See README.md.',
    )
  }

  async function save(next: Store) {
    // Compare-and-swap every write, including run history, whose UI revision does not change.
    const version = randomUUID()
    const body = { etag: version, payload: valid(next) }
    const changed = etag
      ? await rows(filter + '&etag=eq.' + etag + '&select=etag', 'PATCH', body)
      : await rows('select=etag', 'POST', { ...body, guild_id: guild })
    if (changed[0]?.etag !== version)
      throw new Error('Cloud workspace changed. Restart Glitch before retrying this write.')
    etag = version
  }
  async function heartbeat() {
    const response = await request(table + '?' + filter + '&select=etag&limit=1', {
      method: 'HEAD',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key },
    })
    if (!response.ok) throw new Error('Supabase heartbeat failed')
  }
  return { initial, save, heartbeat }
}

export function scheduleHeartbeat(check: () => Promise<void>) {
  let running = false
  let failed = false
  const timer = setInterval(async () => {
    if (running) return
    running = true
    try {
      await check()
      if (failed) console.info('Supabase connection restored.')
      failed = false
    } catch {
      if (!failed) console.warn('Supabase check failed. Retrying at the next scheduled interval.')
      failed = true
    } finally {
      running = false
    }
  }, 140_000)
  timer.unref()
  return () => clearInterval(timer)
}
