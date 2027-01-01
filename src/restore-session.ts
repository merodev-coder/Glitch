import type { Session } from '../auth'

// Only retry this read. A cold server may be reachable before Discord and Redis are ready.
export async function restoreSession(
  signal: AbortSignal,
  request = fetch,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<Session> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)])
  for (const delay of [0, 800, 1800, 3500, 7000, 12000, 15000, 15000, 15000]) {
    deadline.throwIfAborted()
    if (delay) await sleep(delay)
    deadline.throwIfAborted()
    let res: Response
    try {
      res = await request('/api/session', {
        cache: 'no-store',
        signal: AbortSignal.any([deadline, AbortSignal.timeout(20000)]),
      })
      if (res.ok) {
        const data = await res.json()
        if (typeof data?.authenticated === 'boolean' && typeof data.owner === 'boolean') return data
        continue
      }
    } catch {
      deadline.throwIfAborted()
      continue
    }
    if (res.status < 500 && res.status !== 408) break
  }
  throw Error('Session unavailable')
}
