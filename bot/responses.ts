import { PermissionFlagsBits as P } from 'discord.js'
import { check, store, str, sub, text, type Command } from './core.ts'

export const pages = ['guide', 'support', 'links', 'socials', 'apply', 'schedule', 'partners', 'perks']
const key = (guild: string) => 'glitch:' + guild + ':responses'
export function responseName(input: string) {
  const name = input.toLowerCase().replace(/^\//, '')
  check(/^[a-z0-9_-]{1,32}$/.test(name), 'Use up to 32 letters, numbers, underscores or hyphens.')
  return name
}
const field = str('name', 'Use a page name like guide or your own shortcut like wifi', 33)
export const configure: Command = {
  permission: P.ManageGuild,
  options: [
    sub('set', 'Customize a page or create a shortcut for /custom', [
      field,
      str('response', 'Server reply. Use {server} and {user} for names.', 1400),
    ]),
    sub('reset', 'Remove a custom reply', [field]),
    sub('list', 'List configured names', []),
  ],
  async run(i, db) {
    const redis = store(db),
      k = key(i.guildId),
      action = i.options.getSubcommand()
    if (action === 'list')
      return (
        'Pages: ' + pages.join(', ') + '\nConfigured: ' + ((await redis.hKeys(k)).sort().join(', ') || 'none')
      )
    const name = responseName(text(i, 'name'))
    if (action === 'reset') {
      await redis.hDel(k, name)
      return 'Cleared ' + name + '.'
    }
    const result = await redis.eval(
      `
 if redis.call('HLEN',KEYS[1])>=50 and redis.call('HEXISTS',KEYS[1],ARGV[1])==0 then return 0 end
 redis.call('HSET',KEYS[1],ARGV[1],ARGV[2])
 return 1`,
      { keys: [k], arguments: [name, text(i, 'response')] },
    )
    check(result === 1, 'Limit of 50 replies reached. Reset one first.')
    return 'Saved. Try /' + (pages.includes(name) ? name : 'custom ' + name) + '.'
  },
}
export const response: Command = {
  async run(i, db, command) {
    const name = command === 'custom' ? responseName(text(i, 'name')) : command
    const value = await store(db).hGet(key(i.guildId), name)
    if (value)
      return value.replace(/\{(user|server)\}/g, (_, tag) =>
        tag === 'user' ? i.member.displayName : i.guild.name,
      )
    if (name === 'support') return 'Open a private support thread with /ticket open.'
    if (name === 'guide')
      return 'Try /profile for your stats, /daily for points and /ticket open for support.'
    return 'No reply set for ' + name + '. A server manager can use /configure set.'
  },
}
export const custom: Command = { ...response, options: [field] }
