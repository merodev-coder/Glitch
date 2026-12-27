function httpsOrigin(value: string) {
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.origin !== value.replace(/\/$/, '') ||
    !url.hostname.includes('.')
  )
    throw new Error('Use a bare HTTPS origin without a path or credentials.')
  return url.origin
}

// Only deployment configuration sets the redirect target. Never infer trust from forwarded headers.
export function deployment(port: number, env: NodeJS.ProcessEnv) {
  const render =
    env.RENDER_EXTERNAL_URL?.trim() ||
    (env.RENDER_EXTERNAL_HOSTNAME ? 'https://' + env.RENDER_EXTERNAL_HOSTNAME : '')
  // Only this production service defaults to our Worker. Forks retain their own origin.
  const frontend = env.PUBLIC_ORIGIN?.trim() ||
    (render === 'https://glitch-co2x.onrender.com' ? 'https://glitch.merodev1310.workers.dev' : '')
  const hosted = !!(render || frontend || env.RENDER === 'true' || env.NODE_ENV === 'production')
  if (hosted && !frontend && !render) throw new Error('Set PUBLIC_ORIGIN to your HTTPS site URL.')
  const origin = hosted ? httpsOrigin(frontend || render) : 'http://127.0.0.1:' + port
  const hosts = hosted
    ? [new URL(origin).host, new URL(httpsOrigin(render || origin)).host]
    : ['127.0.0.1:' + port, 'localhost:' + port]
  return {
    hosted,
    origin,
    bind: hosted ? '0.0.0.0' : '127.0.0.1',
    accepts(host: string | undefined, source: string | undefined) {
      return (
        !!host &&
        hosts.includes(host) &&
        (source === undefined || source === (hosted ? origin : 'http://' + host))
      )
    },
  }
}
