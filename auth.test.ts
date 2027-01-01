import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { createAuth } from './auth.ts'

const origin = 'http://127.0.0.1:4173'
const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  DISCORD_OWNER_ID: '42',
}
function request(url: string, cookie = '', method = 'GET', source?: string) {
  const req = new IncomingMessage(new Socket())
  req.url = url
  req.method = method
  req.headers = { host: '127.0.0.1:4173', cookie, origin: source }
  return req
}
async function route(auth: ReturnType<typeof createAuth>, req: IncomingMessage) {
  const res = new ServerResponse(req)
  assert.equal(await auth.handle(req, res), true)
  assert.equal(res.getHeader('Cache-Control'), 'no-store')
  const header = res.getHeader('Set-Cookie')
  const cookies = Array.isArray(header) ? header : header ? [String(header)] : []
  for (const line of cookies) assert.match(line, /HttpOnly; SameSite=Lax;/)
  return {
    cookies,
    location: res.getHeader('Location') as string,
    status: res.statusCode,
    cookie: cookies.at(-1)?.split(';')[0] || '',
  }
}
const callback = '/auth/discord/callback?code=one-time'

function fixture(
  discordID = '42',
  verified = true,
  tokenID = discordID,
  member = true,
  cache?: Parameters<typeof createAuth>[6],
) {
  const calls: string[] = []
  let challenge = ''
  const stub: typeof fetch = async (input, init) => {
    if (String(input) === 'https://discord.com/api/v10/users/@me') {
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer discord-token')
      return Response.json({ id: tokenID })
    }
    const path = String(input).replace(env.SUPABASE_URL + '/auth/v1', '')
    calls.push(path)
    const headers = new Headers(init!.headers)
    assert.equal(headers.get('apikey'), env.SUPABASE_PUBLISHABLE_KEY)
    assert.equal(init?.redirect, 'error')
    if (path === '/token?grant_type=pkce') {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.auth_code, 'one-time')
      assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), challenge)
      return Response.json({ access_token: 'opaque', provider_token: 'discord-token', expires_in: 1800 })
    }
    assert.equal(headers.get('authorization'), 'Bearer opaque')
    if (path === '/logout?scope=local') return new Response(null, { status: 204 })
    assert.equal(path, '/user')
    return Response.json({
      id: 'authenticated-user',
      email: 'ada@example.invalid',
      email_confirmed_at: verified ? '2025-10-01T00:00:00Z' : null,
      user_metadata: { provider_id: '42', user_name: 'owner' },
      identities: [
        {
          user_id: 'authenticated-user',
          provider: 'discord',
          id: discordID,
          identity_data: { user_name: 'ada' },
        },
      ],
    })
  }
  const auth = createAuth(4173, env, stub, undefined, undefined, async () => member, cache)
  async function begin() {
    const { location, cookie } = await route(auth, request('/auth/discord'))
    const redirect = new URL(location)
    assert.equal(redirect.origin, env.SUPABASE_URL)
    assert.equal(redirect.searchParams.get('provider'), 'discord')
    assert.equal(redirect.searchParams.get('redirect_to'), origin + '/auth/discord/callback')
    assert.equal(redirect.searchParams.get('code_challenge_method'), 's256')
    challenge = redirect.searchParams.get('code_challenge')!
    assert.equal(challenge.length, 43)
    return cookie
  }
  return { auth, calls, begin }
}

test('local demo closes on partial OAuth configuration or a live Discord token', async () => {
  const req = request('/')
  assert.deepEqual((await createAuth(4173, {}).resolve(req)).session, {
    configured: false,
    authenticated: false,
    owner: true,
  })
  for (const settings of [
    { DISCORD_TOKEN: 'present' },
    { SUPABASE_URL: env.SUPABASE_URL },
    { ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_must_never_be_used' },
    { ...env, SUPABASE_URL: 'http://example.supabase.co' },
    { ...env, DISCORD_OWNER_ID: 'octocat' },
  ]) {
    const auth = createAuth(4173, settings)
    assert.equal(auth.configured, false)
    assert.equal((await auth.resolve(req)).session.owner, false)
  }
})

test('Supabase PKCE is browser-bound, short lived, and consumed once', async (t) => {
  const { auth, begin, calls } = fixture()
  const state = await begin()
  assert.equal((await route(auth, request(callback))).location, '/#auth-error')
  assert.deepEqual(calls, [])
  const login = await route(auth, request(callback, state))
  assert.equal(login.location, '/#dashboard')
  assert.deepEqual(calls, ['/token?grant_type=pkce', '/user', '/logout?scope=local'])
  assert.equal((await route(auth, request(callback, state))).location, '/#auth-error')
  const signed = request('/', login.cookie)
  assert.deepEqual((await auth.resolve(signed)).session, {
    configured: true,
    authenticated: true,
    owner: true,
    login: 'ada',
    provider: 'discord',
    id: '42',
  })
  assert.equal((await auth.resolve(signed)).email, 'ada@example.invalid')
  const expired = await begin()
  t.mock.method(Date, 'now', () => Number.MAX_SAFE_INTEGER)
  assert.equal((await auth.resolve(signed)).session.owner, false)
  assert.equal((await route(auth, request(callback, expired))).location, '/#auth-error')
  assert.equal(calls.length, 3)
})

test('non-owner Discord identity cannot claim admin rights via metadata', async () => {
  const { auth, begin } = fixture('15', false)
  const login = await route(auth, request(callback, await begin()))
  const req = request('/', login.cookie)
  assert.equal((await auth.resolve(req)).session.authenticated, true)
  assert.equal((await auth.resolve(req)).session.id, '15')
  assert.equal((await auth.resolve(req)).session.owner, false)
  assert.equal((await auth.resolve(req)).email, undefined)
})

test('session renewal replaces the old cookie and logout is same-origin POST only', async () => {
  const { auth, begin } = fixture()
  const first = await route(auth, request(callback, await begin()))
  const second = await route(auth, request(callback, (await begin()) + '; ' + first.cookie))
  assert.notEqual(first.cookie, second.cookie)
  assert.equal((await auth.resolve(request('/', first.cookie))).session.owner, false)
  const signed = request('/', second.cookie)
  for (const req of [
    request('/auth/logout', second.cookie),
    request('/auth/logout', second.cookie, 'POST', 'https://example.org'),
  ]) {
    assert.equal((await route(auth, req)).status, 403)
    assert.equal((await auth.resolve(signed)).session.owner, true)
  }
  assert.equal((await route(auth, request('/auth/logout', second.cookie, 'POST', origin))).status, 204)
  assert.equal((await auth.resolve(signed)).session.owner, false)
})

test('missing provider identity or failed exchange cannot authenticate', async () => {
  const { auth, begin } = fixture('')
  assert.equal((await route(auth, request(callback, await begin()))).location, '/#auth-error')
  const denied = createAuth(4173, env, async () => new Response(null, { status: 401 }))
  const init = await route(denied, request('/auth/discord'))
  assert.equal((await route(denied, request(callback, init.cookie))).location, '/#auth-error')
})

test('invalid login starts do not spend the daily budget and exhaustion blocks redirects', async () => {
  let attempts = 0
  const auth = createAuth(
    4173,
    env,
    async () => {
      throw new Error('unexpected request')
    },
    () => {
      attempts++
      return false
    },
  )
  const other = request('/auth/discord')
  other.headers['sec-fetch-site'] = 'cross-site'
  assert.equal((await route(auth, other)).status, 403)
  assert.equal(attempts, 0)
  const blocked = await route(auth, request('/auth/discord'))
  assert.equal(blocked.status, 429)
  assert.equal(blocked.location, undefined)
  assert.equal(blocked.cookie, '')
  assert.equal(attempts, 1)
})
test('login requires matching Discord identity and membership', async () => {
  for (const { auth, begin } of [fixture('42', true, '20'), fixture('42', true, '42', false)]) {
    const result = await route(auth, request(callback, await begin()))
    assert.equal(result.location, '/#auth-error')
    assert.equal((await auth.resolve(request('/', result.cookie))).session.owner, false)
  }
})

test(
  'saved cookie survives a restart, rechecks membership and is revoked across instances',
  { skip: !process.env.REDIS_TEST_URL },
  async (t) => {
    const url = process.env.REDIS_TEST_URL!
    assert.equal(new URL(url).hostname, '127.0.0.1')
    const { createClient } = await import('redis')
    const db: import('redis').RedisClientType = createClient({
      url,
      socket: { reconnectStrategy: false },
    })
    await db.connect()
    t.after(() => db.destroy())
    const start = (member = true) => fixture('42', true, '42', member, () => db).auth
    const { auth, begin } = fixture('42', true, '42', true, () => db)
    const signed = await route(auth, request(callback, await begin()))
    assert.match(signed.cookies.at(-1)!, /Max-Age=2592000/)
    const reopen = () => request('/api/session', signed.cookie)
    const initial = Date.now()
    let now = initial + 5 * 60000
    t.mock.method(Date, 'now', () => now)
    const restarted = start()
    assert.equal((await restarted.resolve(reopen())).session.owner, true)
    assert.equal(
      (await restarted.resolve(request('/', signed.cookie + 'x'))).session.authenticated,
      false,
    )
    now = initial + 2 * 3600000
    await assert.rejects(start(false).resolve(reopen()), /membership/)
    assert.equal((await restarted.resolve(reopen())).session.authenticated, true)
    for (const hours of [3, 24, 29 * 24 + 23]) {
      now = initial + hours * 3600000
      assert.equal((await start().resolve(reopen())).session.authenticated, true)
    }
    now = initial + 30 * 86400000
    assert.equal((await restarted.resolve(reopen())).session.authenticated, false)
    now = initial + 3 * 3600000
    const end = await route(restarted, request('/auth/logout', signed.cookie, 'POST', origin))
    assert.equal(end.status, 204)
    assert.ok(end.cookies.some((c) => c.includes('glitch_session_') && c.includes('Max-Age=0')))
    assert.equal((await auth.resolve(reopen())).session.authenticated, false)
  },
)
