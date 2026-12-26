import {
  ApplicationCommandOptionType as T,
  ChannelType,
  PermissionFlagsBits as P,
  type ApplicationCommandOptionData,
  type ChatInputCommandInteraction,
  type ApplicationCommandSubCommandData,
  type InteractionEditReplyOptions,
  type GuildMember,
} from 'discord.js'
import type { RedisClientType } from 'redis'

export type Interaction = ChatInputCommandInteraction<'cached'>
type Result = string | InteractionEditReplyOptions
export type Command = {
  options?: ApplicationCommandOptionData[]
  permission?: bigint
  publish?: boolean
  run: (i: Interaction, db: RedisClientType | null, name: string) => Result | Promise<Result>
}
export class Feedback extends Error {}
export function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Feedback(reason)
}
export const str = (
  name: string,
  description: string,
  maxLength = 100,
  required = true,
  values?: string[],
) => ({
  name,
  description,
  type: T.String as const,
  required,
  maxLength,
  minLength: 1,
  ...(values ? { choices: values.map((value) => ({ name: value, value })) } : {}),
})
export const int = (
  name: string,
  description: string,
  maxValue: number,
  required = true,
  minValue = 1,
) => ({
  name,
  description,
  type: T.Integer as const,
  required,
  minValue,
  maxValue,
})
export const bool = (name: string, description: string, required = true) => ({
  type: T.Boolean as const,
  name,
  description,
  required,
})
export const sub = (
  name: string,
  description: string,
  options: ApplicationCommandSubCommandData['options'],
) => ({
  type: T.Subcommand as const,
  name,
  description,
  options,
})
export const user = { name: 'user', description: 'Server member', type: T.User as const, required: true }
export const role = { name: 'role', description: 'Server role', type: T.Role as const, required: true }
export const channel = {
  name: 'channel',
  description: 'Text channel',
  type: T.Channel as const,
  required: true,
  channelTypes: [ChannelType.GuildText] as const,
}
export const reason = str('reason', 'Reason for the staff log', 300, false)
export const text = (i: Interaction, key: string) => {
  const value = i.options.getString(key, true).trim()
  check(value, 'Enter a value for ' + key + '.')
  return value
}
export const timestamp = (n: number) => '<t:' + Math.floor(n / 1000) + ':D>'
export const limit = (content: string, n = 1900) =>
  content.length > n ? content.slice(0, n - 1) + '…' : content
export function store(db: RedisClientType | null) {
  check(db?.isReady, 'This command needs Redis. Ask the server owner to reconnect storage.')
  return db
}
export const prefix = (i: Interaction) => 'glitch:' + i.guildId + ':'
export async function target(i: Interaction): Promise<GuildMember> {
  const id = i.options.getUser('user', true).id
  check(
    id !== i.user.id && id !== i.guild.ownerId && id !== i.client.user.id,
    'Choose a different member below you in the role list.',
  )
  const member = await i.guild.members.fetch({ user: id, force: true })
  check(
    i.user.id === i.guild.ownerId || i.member.roles.highest.comparePositionTo(member.roles.highest) > 0,
    'This member is not below your highest role.',
  )
  check(!member.permissions.has(P.Administrator), 'This command cannot target administrators.')
  return member
}
export function audit(i: Interaction, name = i.commandName) {
  return limit(
    'Glitch /' +
      name +
      ' by ' +
      i.user.id +
      ' · ' +
      (i.options.getString('reason') || 'No reason provided'),
    440,
  )
}
export function parseHex(source: string) {
  check(/^#?[a-f\d]{6}$/i.test(source), 'Use six hex digits, like #CDB3FF.')
  return Number.parseInt(source.replace('#', ''), 16)
}
export function checkChannel(i: Interaction, permissions: bigint) {
  const room = i.options.getChannel('channel', true, [ChannelType.GuildText])
  const required = permissions | P.ViewChannel
  check(
    room.permissionsFor(i.member).has(required),
    'You lack the required permissions in that channel.',
  )
  check(
    i.guild.members.me && room.permissionsFor(i.guild.members.me).has(required),
    'Glitch lacks the required permissions in that channel.',
  )
  return room
}
