import { randomInt } from 'node:crypto'
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits as P,
  escapeMarkdown,
} from 'discord.js'
import type { RedisClientType } from 'redis'
import { check, store, str, sub, text, type Command } from './core.ts'

const keyFor = (guild: string, channel: string) => 'glitch:' + guild + ':draw:' + channel
export const enterId = 'glitch:giveaway:enter'
const expiry = 30 * 86400
// One active prize per channel. Index each new ID once; sample uniformly from 1..count.
// Redis checks the expected count again when recording a draw so late entrants get a fair chance.
export async function raffle(
  db: RedisClientType,
  key: string,
  actor: string,
  action: string,
  message = '',
  prize = '',
) {
  if (action === 'create') {
    const result = await db.eval(
      `
      if redis.call('HGET',KEYS[1],'state')=='open' then return 0 end
      redis.call('DEL',KEYS[1])
      redis.call('HSET',KEYS[1],'host',ARGV[1],'message',ARGV[2],'prize',ARGV[3],'count',0,'state','open')
      redis.call('EXPIRE',KEYS[1],ARGV[4])
      return 1`,
      { keys: [key], arguments: [actor, message, prize, String(expiry)] },
    )
    check(result === 1, 'A giveaway is already running here.')
    return 'Created.'
  }
  const [host, post, title, count, state, winner] = await db.hmGet(key, [
    'host',
    'message',
    'prize',
    'count',
    'state',
    'winner',
  ])
  check(host && post && count && title && (!message || message === post), 'No matching giveaway here.')
  if (action === 'status')
    return title + ' · ' + count + ' entries · ' + (winner ? 'Winner <@' + winner + '>' : state)
  check(state === 'open', 'This giveaway has ended. Use /giveaway status.')
  if (action === 'enter') {
    check(actor !== host, 'The host cannot enter.')
    const added = await db.eval(
      `
      if redis.call('HGET',KEYS[1],'message')~=ARGV[1] or redis.call('HGET',KEYS[1],'state')~='open' then return -1 end
      if tonumber(redis.call('HGET',KEYS[1],'count'))>=5000 then return -2 end
      if redis.call('HSETNX',KEYS[1],'member:'..ARGV[2],1)==0 then return 0 end
      local n=redis.call('HINCRBY',KEYS[1],'count',1)
      redis.call('HSET',KEYS[1],'slot:'..n,ARGV[2])
      return 1`,
      { keys: [key], arguments: [post, actor] },
    )
    check(added !== -2, 'Entry limit reached.')
    check(added === 1, added === 0 ? 'You already entered.' : 'This giveaway has ended.')
    return 'Entry confirmed for ' + title + '.'
  }
  check(host === actor, 'Only the host can end this giveaway.')
  check(action === 'draw' || action === 'cancel', 'Unknown action.')
  check(action === 'cancel' || Number(count) > 0, 'No entries yet.')
  const slot = action === 'draw' ? String(randomInt(1, Number(count) + 1)) : '0'
  const result = await db.eval(
    `
    if redis.call('HGET',KEYS[1],'message')~=ARGV[1] or redis.call('HGET',KEYS[1],'state')~='open' or redis.call('HGET',KEYS[1],'count')~=ARGV[2] then return nil end
    local picked=redis.call('HGET',KEYS[1],'slot:'..ARGV[3])
    if ARGV[3]~='0' and not picked then return nil end
    redis.call('HSET',KEYS[1],'state',picked and 'drawn' or 'cancelled','winner',picked or '')
    return picked or 'cancelled'`,
    { keys: [key], arguments: [post, count, slot] },
  )
  check(typeof result === 'string', 'The entry list changed. Check status and retry.')
  return result === 'cancelled'
    ? 'Giveaway cancelled · ' + title
    : '🎉 **' + title + '** · Winner <@' + result + '> · ' + count + ' entries'
}

export { keyFor }
export const giveaway: Command = {
  options: [
    sub('create', 'Host a giveaway here for up to 30 days', [str('prize', 'What can members win?', 120)]),
    sub('enter', 'Enter the current giveaway once', []),
    sub('status', 'Check entries or see the winner', []),
    sub('draw', 'Host only · draw and announce a random winner', []),
    sub('cancel', 'Host only · end without picking a winner', []),
  ],
  async run(i, db) {
    const room = i.channel
    check(room?.type === ChannelType.GuildText, 'Use a server text channel.')
    const redis = store(db),
      key = keyFor(i.guildId, i.channelId),
      actor = i.user.id
    const action = i.options.getSubcommand()
    if (action === 'create') {
      check(
        i.memberPermissions.has(P.ManageMessages) && i.memberPermissions.has(P.SendMessages),
        'You need Manage Messages and Send Messages here.',
      )
      const prize = escapeMarkdown(text(i, 'prize')).replace(/@/g, '＠')
      const post = await room.send({ content: 'Setting up the giveaway…', allowedMentions: { parse: [] } })
      try {
        await raffle(redis, key, actor, action, post.id, prize)
      } catch (e) {
        await post.delete().catch(() => {})
        throw e
      }
      const button = new ButtonBuilder()
        .setCustomId(enterId)
        .setLabel('Enter giveaway')
        .setStyle(ButtonStyle.Primary)
      await post.edit({
        content:
          '🎁 **' +
          prize +
          '**\nHosted by <@' +
          actor +
          '> · One entry per member. The host draws at random.\nUse the button or /giveaway enter. Expires <t:' +
          Math.floor(Date.now() / 1000 + expiry) +
          ':R>.',
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)],
        allowedMentions: { parse: [] },
      })
      return 'Giveaway open. Use /giveaway draw in this channel to choose the winner.'
    }
    if (action === 'enter' || action === 'status') return raffle(redis, key, actor, action)
    const post = await redis.hGet(key, 'message')
    check(post, 'No giveaway here.')
    const result = await raffle(redis, key, actor, action, post)
    const updated = await room.messages
      .edit(post, { content: result, components: [], allowedMentions: { parse: [] } })
      .catch(() => {})
    if (action === 'draw') {
      const winner = result.match(/Winner <@(\d+)> · \d+ entries$/)?.[1]
      const announced = await room
        .send({ content: result, allowedMentions: { parse: [], users: winner ? [winner] : [] } })
        .catch(() => {})
      if (!announced)
        return result + '\nWinner saved. I could not post a separate announcement. Check Send Messages.'
    }
    if (!updated) return result + '\nThe original post could not be updated. Entries are closed.'
    return result
  },
}
