// Proxy only Glitch HTTP routes. Keep browser cookies on the Pages origin.
const routes = new Set([
  '/api/session',
  '/api/land',
  '/api/activity',
  '/api/velvet',
  '/api/workspace',
  '/api/rewards',
  '/auth/discord',
  '/auth/discord/callback',
  '/auth/logout',
])
const backend = 'https://glitch-co2x.onrender.com'
export async function onRequest({ request, env }) {
  const url = new URL(request.url)
  const deny = (status) =>
    new Response('Glitch service unavailable', { status, headers: { 'Cache-Control': 'no-store' } })
  if (!routes.has(url.pathname)) return deny(404)
  const post = request.method === 'POST'
  if (
    post &&
    ![
      '/api/land',
      '/api/activity',
      '/api/velvet',
      '/api/workspace',
      '/api/rewards',
      '/auth/logout',
    ].includes(url.pathname)
  )
    return deny(405)
  if (!post && (request.method !== 'GET' || url.pathname === '/auth/logout')) return deny(405)
  if (url.search.length > 4096) return deny(414)
  if ((env.BACKEND_URL || backend).replace(/\/$/, '') !== backend) return deny(503)
  const source = request.headers.get('origin')
  const embedded =
    ['/api/land', '/api/activity', '/api/velvet'].includes(url.pathname) &&
    /^https:\/\/\d{17,20}\.discordsays\.com$/.test(source || '')
  const origin = embedded ? url.origin : source
  if ((origin !== null || request.method === 'POST') && origin !== url.origin) return deny(403)
  if (post) {
    const limit = url.pathname === '/api/workspace' ? 1048576 : 2048
    if (Number(request.headers.get('content-length')) > limit) return deny(413)
    if (url.pathname !== '/auth/logout' && request.headers.get('content-type') !== 'application/json')
      return deny(415)
  }
  const headers = new Headers({ 'x-glitch-site': url.origin })
  for (const key of ['origin', 'content-type', 'sec-fetch-site']) {
    const value = request.headers.get(key)
    if (value !== null) headers.set(key, value)
  }
  const cookies = (request.headers.get('cookie') || '')
    .split(';')
    .map((x) => x.trim())
    .filter((x) => /^__Host-glitch_(oauth|session)=/.test(x))
  if (embedded) headers.set('origin', url.origin)
  if (!embedded && cookies.length) headers.set('cookie', cookies.join('; '))
  try {
    return await fetch(backend + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
    })
  } catch {
    return deny(503)
  }
}
