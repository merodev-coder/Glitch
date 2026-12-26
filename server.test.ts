import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { templates } from './templates.ts'

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const address = socket.address()
  assert.ok(address && typeof address !== 'string')
  socket.close()
  await once(socket, 'close')
  return address.port
}

async function withServer(dir: string, check: (origin: string) => Promise<void>) {
  const port = String(await freePort())
  const origin = 'http://127.0.0.1:' + port
  // Launch node directly so teardown terminates the actual server on Windows, too.
  const child = spawn(process.execPath, ['server.ts'], {
    env: {
      ...process.env,
      REDIS_URL: '',
      SUPABASE_URL: '',
      SUPABASE_PUBLISHABLE_KEY: '',
      SUPABASE_SECRET_KEY: '',
      DISCORD_OWNER_ID: '',
      PORT: port,
      GLITCH_DATA: dir,
      DISCORD_TOKEN: '',
      DISCORD_GUILD_ID: '',
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(child, 'close')
  try {
    const line = await Promise.race([
      once(child.stdout, 'data', { signal: AbortSignal.timeout(15_000) }),
      closed.then(() => {
        throw new Error('Server exited during startup')
      }),
    ])
    assert.ok(String(line[0]).includes(origin))
    await check(origin)
  } finally {
    if (child.exitCode === null) child.kill()
    await closed
  }
}

function post(origin: string, body: unknown) {
  return fetch(origin + '/api/workspace', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('workspace API with Discord disabled', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'glitch-api-'))
  t.after(() => {
    rmSync(join(dir, 'workspace.json'), { force: true })
    rmSync(join(dir, 'workspace.json.tmp'), { force: true })
    rmdirSync(dir)
  })
  const flow = { ...templates.find((f) => f.id === 'suggest')!, enabled: true }
  await withServer(dir, async (origin) => {
    const endpoint = origin + '/api/workspace'
    await t.test('requires the local host, a matching origin and JSON for writes', async () => {
      const hostCheck = request(endpoint, { headers: { host: 'unexpected.invalid' }, agent: false })
      hostCheck.end()
      const [response] = await once(hostCheck, 'response')
      response.resume()
      assert.equal(response.statusCode, 403)
      const rejected: HeadersInit[] = [
        { 'content-type': 'application/json' },
        { origin: 'https://unexpected.invalid', 'content-type': 'application/json' },
        { origin, 'content-type': 'text/plain' },
      ]
      for (const headers of rejected) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ revision: 0, flow }),
        })
        assert.equal(res.status, 403)
      }
      for (const path of ['/.env', '/server.ts', '/data/workspace.json']) {
        assert.equal((await fetch(origin + path)).status, 404)
      }
    })
    await t.test('rejects invalid graphs before persisting', async () => {
      const res = await post(origin, { revision: 0, flow: { ...flow, edges: [] } })
      assert.equal(res.status, 400)
      const state = await (await fetch(endpoint)).json()
      assert.equal(state.revision, 0)
      assert.deepEqual(state.flows, [])
      assert.equal(state.bot.connected, false)
    })
    await t.test('saves once and rejects stale revisions and duplicate names', async () => {
      const saved = await post(origin, { revision: 0, flow })
      assert.equal(saved.status, 200)
      assert.equal((await saved.json()).revision, 1)
      assert.equal((await post(origin, { revision: 0, remove: flow.id })).status, 409)
      const duplicate = await post(origin, { revision: 1, flow: { ...flow, id: 'copy' } })
      assert.equal(duplicate.status, 409)
      assert.equal((await (await post(origin, { revision: 1, retry: true })).json()).revision, 1)
    })
  })
  await t.test(
    'floods stop before storage and forged forwarding headers do not reset counters',
    async () => {
      await withServer(dir, async (origin) => {
        for (let n = 0; n < 40; n++) {
          const response = await fetch(origin + '/api/workspace', {
            headers: { 'x-forwarded-for': '192.0.2.' + n },
          })
          assert.equal(response.status, 200)
          await response.text()
        }
        assert.equal((await fetch(origin + '/api/workspace')).status, 429)
        for (let n = 0; n < 16; n++)
          assert.equal((await fetch(origin + '/auth/discord', { redirect: 'manual' })).status, 303)
        assert.equal((await fetch(origin + '/auth/discord', { redirect: 'manual' })).status, 429)
      })
    },
  )
  await t.test('restores the saved workflow on restart and accepts removal', async () => {
    await withServer(dir, async (origin) => {
      const state = await (await fetch(origin + '/api/workspace')).json()
      assert.deepEqual(state.flows, [flow])
      assert.equal(state.revision, 1)
      const removed = await (await post(origin, { revision: 1, remove: flow.id })).json()
      assert.deepEqual(removed.flows, [])
      assert.equal(removed.revision, 2)
    })
  })
})
