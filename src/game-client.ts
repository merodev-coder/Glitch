export const embedded = location.hostname.endsWith('.discordsays.com')
type Resume = { resume: string; token: string }

export async function request<T>(game: 'land' | 'velvet' | 'activity', body: object): Promise<T> {
  const res = await fetch((embedded ? '/.proxy' : '') + '/api/' + game, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
    credentials: embedded ? 'omit' : 'same-origin',
    cache: 'no-store',
  })
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}

async function handshake() {
  const { DiscordSDK } = await import('@discord/embedded-app-sdk')
  const sdk = new DiscordSDK(location.hostname.split('.')[0])
  await sdk.ready()
  return sdk
}
let ready: ReturnType<typeof handshake> | undefined
type Identity = { me: { id: string }; access?: string }
export function gameClient<Snapshot extends Identity>(game: 'land' | 'velvet') {
  const api = <T = Snapshot>(body: object) => request<T>(game, body)
  async function discordJoin(previous?: Resume) {
    const sdk = await (ready ??= handshake())
    const { oauth } = await api<{ oauth: boolean }>({ activity: true })
    if (!oauth) throw Error('link')
    const { code } = await sdk.commands.authorize({
      client_id: sdk.clientId,
      response_type: 'code',
      scope: ['identify'],
      prompt: 'none',
    })
    const next = await api({ join: true, code, ...previous })
    const auth = await sdk.commands.authenticate({ access_token: next.access! })
    if (!auth || auth.user.id !== next.me.id) throw Error('link')
    delete next.access
    return next
  }

  async function connect(previous?: Resume): Promise<Snapshot> {
    if (location.protocol === 'file:') throw Error('401')
    if (embedded) {
      let timer = 0
      try {
        return await Promise.race([
          discordJoin(previous),
          new Promise<never>((_, reject) => {
            timer = window.setTimeout(() => reject(Error('link')), 45000)
          }),
        ])
      } finally {
        clearTimeout(timer)
      }
    }
    // Retry only cookie-based joins. Never replay game actions or Discord codes.
    for (const delay of [0, 1000, 2500, 5000, 10000, 15000]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
      try {
        return await api({ join: true, ...previous })
      } catch (error) {
        if (error instanceof Error && /^4/.test(error.message)) throw error
      }
    }
    throw Error('offline')
  }

  return { api, connect }
}
