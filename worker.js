import { onRequest } from './pages-proxy.js'

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/api/') || path.startsWith('/auth/')) {
      return onRequest({ request, env })
    }
    if (path === '/' && new URL(request.url).searchParams.has('frame_id')) {
      return env.ASSETS.fetch(request).then((result) => {
        const page = new Response(result.body, result)
        page.headers.delete('X-Frame-Options')
        page.headers.set(
          'Content-Security-Policy',
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors https://discord.com https://*.discord.com",
        )
        return page
      })
    }
    return env.ASSETS.fetch(request)
  },
}
