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
    commandsQueueMaxLength: 64,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: (attempt) => Math.min(1000 * 2 ** Math.min(attempt, 9), 300000),
    },
  })
  redis.on('error', () => {
    /* Never expose connection strings in logs. */
  })
  void redis.connect().catch(() => console.error('Redis unavailable'))
  return redis
}
