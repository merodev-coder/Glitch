import { createClient, type RedisClientType } from 'redis'
export function connectCache(): RedisClientType | null {
  const url = process.env.REDIS_URL
  if (!url) return null
  const address = new URL(url)
  if (
    !['redis:', 'rediss:'].includes(address.protocol) ||
    (address.protocol !== 'rediss:' && !['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname))
  )
    throw new Error('Use rediss:// for remote Redis.')
  const redis: RedisClientType = createClient({
    url,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: (attempt) => Math.min(1000 + attempt * 500, 15000),
    },
  })
  redis.on('error', () => {
    /* Never expose connection strings in logs. */
  })
  void redis.connect().catch(() => console.error('Redis unavailable'))
  return redis
}
