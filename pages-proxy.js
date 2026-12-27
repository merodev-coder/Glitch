// Proxy only Glitch HTTP routes. Keep browser cookies on the Pages origin.
const routes = new Set([
  '/api/session',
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
  if (!['GET', 'POST'].includes(request.method)) return deny(405)
  if ((env.BACKEND_URL || backend).replace(/\/$/, '') !== backend) return deny(503)
  const origin = request.headers.get('origin')
  if ((origin !== null || request.method === 'POST') && origin !== url.origin) return deny(403)
  const headers = new Headers({ 'x-glitch-site': url.origin })
  for (const key of ['origin', 'content-type', 'sec-fetch-site']) {
    const value = request.headers.get(key)
    if (value !== null) headers.set(key, value)
  }
  const cookies = (request.headers.get('cookie') || '')
    .split(';')
    .map((x) => x.trim())
    .filter((x) => /^__Host-glitch_(oauth|session)=/.test(x))
  if (cookies.length) headers.set('cookie', cookies.join('; '))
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
