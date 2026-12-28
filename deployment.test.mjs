import { cloudRegistry } from './discord.ts'
import { storage } from './storage.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { deployment } from './deployment.ts'
import { createAuth } from './auth.ts'
import { onRequest } from './functions/auth/[[path]].js'
import { onRequest as api } from './functions/api/[[path]].js'
const backend = 'https://glitch-co2x.onrender.com'
const origin = 'https://example.pages.dev'
const env = { RENDER: 'true', RENDER_EXTERNAL_URL: backend, PUBLIC_ORIGIN: origin }
test('Render binds publicly without enabling the offline owner or trusting arbitrary hosts', async () => {
  const site = deployment(10000, env)
  assert.equal(site.bind, '0.0.0.0')
  assert.equal(site.accepts(new URL(backend).host, origin), true)
  assert.equal(site.accepts(new URL(backend).host, 'https://other.pages.dev'), false)
  assert.equal(site.accepts('example.invalid', undefined), false)
  const production = deployment(10000, { RENDER_EXTERNAL_URL: backend })
  assert.equal(production.origin, 'https://glitch.merodev1310.workers.dev')
  assert.equal(production.accepts(new URL(backend).host, 'https://other.workers.dev'), false)
  const fork = 'https://other.onrender.com'
  assert.equal(deployment(10000, { RENDER_EXTERNAL_URL: fork }).origin, fork)
  assert.throws(() => deployment(10000, { NODE_ENV: 'production' }))
  assert.throws(() => deployment(10000, { PUBLIC_ORIGIN: 'http://example.com' }))
  assert.equal((await createAuth(10000, env).resolve({ headers: {} })).session.owner, false)
})
test('Discord callback and secure host-only cookies use the public website', async () => {
  const auth = createAuth(10000, {
    ...env,
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    DISCORD_OWNER_ID: '42',
  })
  const req = new IncomingMessage(new Socket())
  req.method = 'GET'
  req.url = '/auth/discord'
  req.headers = { host: new URL(backend).host }
  const res = new ServerResponse(req)
  await auth.handle(req, res)
  assert.equal(res.statusCode, 303)
  assert.equal(
    new URL(res.getHeader('location')).searchParams.get('redirect_to'),
    origin + '/auth/discord/callback',
  )
  assert.match(
    String(res.getHeader('set-cookie')),
    /^__Host-glitch_oauth=.*HttpOnly; SameSite=Lax;.*; Secure$/,
  )
})
test('Pages proxies only known routes and Glitch cookies, retaining redirects', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++
    assert.equal(url, backend + '/auth/discord/callback?code=sample')
    assert.equal(options.headers.get('cookie'), '__Host-glitch_oauth=opaque')
    assert.equal(options.headers.get('x-glitch-site'), origin)
    assert.equal(options.redirect, 'manual')
    return new Response(null, { status: 303, headers: { Location: '/#dashboard' } })
  })
  const invoke = (url, init) => onRequest({ request: new Request(origin + url, init), env: {} })
  assert.equal(api, onRequest)
  assert.equal(
    (
      await invoke('/auth/discord/callback?code=sample', {
        headers: { cookie: 'private=other; __Host-glitch_oauth=opaque' },
      })
    ).status,
    303,
  )
  assert.equal(
    (await invoke('/api/workspace', { method: 'POST', headers: { origin: 'https://other.pages.dev' } }))
      .status,
    403,
  )
  assert.equal((await invoke('/api/not-a-route')).status, 404)
  assert.equal(calls, 1)
})

test('Render imports managed IDs once and preserves later edits across restarts', async () => {
  const values = new Map()
  const db = { get: async key => values.get(key), set: async (key, value) => values.set(key, value) }
  const first = '123456789012345678'
  const second = '223456789012345678'
  const load = () => cloudRegistry(db, 'app', 'guild', JSON.stringify([first]))
  const registry = await load()
  assert.deepEqual([...registry.managed], [first])
  await registry.persist()
  registry.managed.delete(first)
  registry.managed.add(second)
  await registry.persist()
  assert.deepEqual([...(await load()).managed], [second])
  await assert.rejects(cloudRegistry(db, 'app', 'other', '["bad"]'), /Invalid command registry/)
  values.set('glitch:guild:commands:app', 'broken')
  await assert.rejects(load(), /Check the command registry/)
})

test('Render bot refuses an empty cloud response even on a fresh disk', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'glitch-render-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  await assert.rejects(storage(dir, {
    ...env, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test',
    DISCORD_TOKEN: 'fake', DISCORD_GUILD_ID: '123456789012345678'
  }, async () => Response.json([])), /No cloud workspace/)
})

import worker from './worker.js'
test('Worker routes session and sign-in before the HTML fallback', async t => {
  const site = 'https://glitch.merodev1310.workers.dev'
  const bindings = { ASSETS: { fetch: () => new Response('homepage') } }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.get('x-glitch-site'), site)
    if (url === backend + '/api/session') return Response.json({ configured: true })
    assert.equal(url, backend + '/auth/discord')
    return new Response(null, { status: 303, headers: { Location: 'https://example.supabase.co' } })
  })
  const call = path => worker.fetch(new Request(site + path), bindings)
  assert.equal(await (await call('/')).text(), 'homepage')
  assert.equal((await (await call('/api/session')).json()).configured, true)
  assert.equal((await call('/auth/discord')).status, 303)
  assert.equal((await call('/api/unknown')).status, 404)
})

test('Cloudflare rejects unexpected methods, origins and oversized requests before forwarding', async t => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response())
  const check = async (path, method, headers = {}) =>
    (await onRequest({ request: new Request(origin + path, { method, headers }), env: {} })).status
  assert.equal(await check('/auth/logout', 'GET'), 405)
  assert.equal(await check('/auth/discord', 'POST', { origin }), 405)
  assert.equal(await check('/api/workspace', 'POST'), 403)
  assert.equal(await check('/api/rewards', 'POST', { origin }), 415)
  assert.equal(await check('/api/rewards', 'POST', { origin, 'content-length': '4096' }), 413)
  assert.equal(await check('/auth/discord/callback?' + 'x'.repeat(4097), 'GET'), 414)
  assert.equal(send.mock.callCount(), 0)
})

test('command recovery is restricted to an unseeded first start', async () => {
  const db = {get: async () => null, set: async () => {}}
  assert.equal((await cloudRegistry(db, 'app', 'guild', '')).canRestore, true)
  assert.equal((await cloudRegistry(db, 'app', 'guild', '[]')).canRestore, false)
  assert.equal((await cloudRegistry({...db, get: async () => '[]'}, 'app', 'guild', '')).canRestore, false)
})
