import { onRequest } from './pages-proxy.js'

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/api/') || path.startsWith('/auth/')) {
      return onRequest({ request, env })
    }
    return env.ASSETS.fetch(request)
  },
}
