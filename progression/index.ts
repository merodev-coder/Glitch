import { item } from '../land-model.ts'
import type { RedisClientType } from 'redis'
import { rules, themes, type Entry, type Profile, type Reward } from './model.ts'
import { ranking, transact } from './script.ts'

type Action =
  | 'gift'
  | 'wear'
  | 'profile'
  | 'daily'
  | 'work'
  | 'message'
  | 'transfer'
  | 'adjust'
  | 'buy'
  | 'equip'
  | 'merge'

function identifier(id: string) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new Error('Invalid account ID.')
  return id
}

function points(amount: number, signed = false) {
  if (
    !Number.isSafeInteger(amount) ||
    Math.abs(amount) > 1_000_000_000 ||
    (signed ? amount === 0 : amount < 1)
  ) {
    throw new Error('Use a whole number of points between 1 and 1,000,000,000.')
  }
  return amount
}

function product(sku: string) {
  const theme = themes.find((t) => t.id === sku)
  if (!theme) throw new Error('Choose a theme from the shop.')
  return theme
}

function label(id: string, name: string) {
  return name || 'Member ' + id.slice(-4)
}

export function economy(
  db: Pick<RedisClientType, 'eval'>,
  guild: string,
  clock: () => number = Date.now,
) {
  const prefix = 'glitch:' + identifier(guild) + ':'
  const keys = ['profiles', 'xp', 'identity'].map((suffix) => prefix + suffix)
  const config = JSON.stringify(rules)

  async function apply(action: Action, id: string, name = '', other = '', amount = 0): Promise<Reward> {
    const now = String(Math.floor(clock() / 1000))
    const displayName = name
      .trim()
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .slice(0, 80)
    const value = await db.eval(transact, {
      keys,
      arguments: [action, identifier(id), displayName, other, String(amount), now, config],
    })
    if (typeof value !== 'string') throw new Error('The reward service is unavailable.')
    const record = JSON.parse(value) as Omit<Reward, 'level'> | { error: string }
    if ('error' in record) throw new Error(record.error)
    return {
      ...record,
      name: label(record.id, record.name),
      level: Math.floor(record.xp / rules.xpPerLevel),
    }
  }

  return {
    gift: (id: string, amount: number) => apply('gift', id, '', '', points(amount)),
    wear: (id: string, sku: string) => apply('wear', id, '', sku, item(sku).price),
    daily: (id: string, name: string) => apply('daily', id, name),
    work: (id: string, name: string) => apply('work', id, name),
    message: (id: string, name: string) => apply('message', id, name),
    profile: (id: string, name?: string): Promise<Profile> => apply('profile', id, name),
    async transfer(from: string, to: string, amount: number): Promise<Profile> {
      return apply('transfer', from, '', identifier(to), points(amount))
    },
    async adjust(id: string, amount: number): Promise<Profile> {
      return apply('adjust', id, '', '', points(amount, true))
    },
    async buy(id: string, sku: string): Promise<Profile> {
      return apply('buy', id, '', sku, product(sku).price)
    },
    async equip(id: string, sku: string): Promise<Profile> {
      return apply('equip', id, '', product(sku).id)
    },
    /** The caller must prove ownership of both accounts before linking them. */
    async merge(fromGhId: string, toDiscordId: string): Promise<Profile> {
      if (!/^gh-\d+$/.test(fromGhId) || !/^\d+$/.test(toDiscordId))
        throw new Error('Invalid linked identities.')
      return apply('merge', fromGhId, '', identifier(toDiscordId))
    },
    async leaderboard(limit = 100, offset = 0): Promise<Entry[]> {
      if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 500 ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset > 1_000_000_000
      ) {
        throw new Error('Choose a valid leaderboard page of up to 500 members.')
      }
      const rows = (await db.eval(ranking, {
        keys: keys.slice(0, 2),
        arguments: [String(offset), String(limit)],
      })) as [string, string, number][]
      return rows.map(([id, name, xp], index) => ({
        id,
        name: label(id, name),
        xp,
        level: Math.floor(xp / rules.xpPerLevel),
        rank: offset + index + 1,
      }))
    },
  }
}

export type Economy = ReturnType<typeof economy>
