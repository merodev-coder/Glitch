import { escapeMarkdown, type GuildMember } from 'discord.js'
import type { Flow } from '../flow.ts'

export const hq = '1586427122065350834'
const welcome = '1586896307249750129'
const rules = '1586896308784861275'
const introductions = '1586896316578005046'

export function channelMatches(guild: string, actual: string, requested: string) {
  return actual === requested || (guild === hq && actual.endsWith('・' + requested))
}

export async function greet(member: GuildMember, flows: Flow[], reserve: () => boolean) {
  if (member.guild.id !== hq || member.user.bot) return
  const channels = member.guild.channels.cache
  const room = channels.get(welcome)
  if (!room?.isSendable() || room.isThread()) return
  if (
    flows.some(
      (f) =>
        f.enabled &&
        f.nodes.some((n) => n.type === 'join') &&
        f.nodes.some(
          (n) =>
            n.type === 'send' &&
            (n.data.channel === welcome || channelMatches(hq, room.name, n.data.channel || '')),
        ),
    )
  )
    return
  if (!reserve()) return
  const name = escapeMarkdown(member.displayName.replace(/[<>@\r\n]/g, '').trim())
  const links = [
    channels.has(rules) && 'Check out <#' + rules + '>',
    channels.has(introductions) && 'Say hi in <#' + introductions + '>',
  ].filter(Boolean)
  await room.send({
    content:
      '👋 **' +
      (name || 'A new member') +
      ' just joined Glitch HQ!**\nWelcome, <@' +
      member.id +
      '>! ' +
      links.map((link) => link + '.').join(' '),
    allowedMentions: { parse: [], users: [member.id] },
  })
}
