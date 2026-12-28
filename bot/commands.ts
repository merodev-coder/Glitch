import {
  ApplicationCommandType,
  MessageFlags,
  PermissionFlagsBits as P,
  type ApplicationCommandData,
} from 'discord.js'
import type { RedisClientType } from 'redis'
import { catalog, type CommandName } from './catalog.ts'
import { Feedback, limit, type Command, type Interaction } from './core.ts'
import { community } from './community.ts'
import { lookups } from './lookups.ts'
import { management } from './management.ts'
import { moderation } from './moderation.ts'
import { staff } from './staff.ts'
import { tags } from './tags.ts'
import { tools } from './tools.ts'
import { ticket } from './tickets.ts'
import { giveaway } from './giveaway.ts'
import { extras } from './extras.ts'
import { configure, custom, response } from './responses.ts'

const handlers: Record<CommandName, Command> = {
  ticket,
  giveaway,
  configure,
  custom,
  guide: response,
  support: response,
  links: response,
  socials: response,
  apply: response,
  schedule: response,
  partners: response,
  perks: response,
  ...extras,
  ...community,
  ...lookups,
  ...management,
  ...moderation,
  ...staff,
  ...tags,
  ...tools,
}

export const specs: ApplicationCommandData[] = catalog.map(({ name, description }) => {
  const handler = handlers[name as CommandName]
  return {
    name,
    description,
    type: ApplicationCommandType.ChatInput,
    options: handler.options ?? [],
    ...(handler.permission ? { defaultMemberPermissions: handler.permission } : {}),
  }
})

const cooldown = new Map<string, number>()
function admitted(i: Interaction, now = Date.now()) {
  const key = i.guildId + ':' + i.user.id
  if ((cooldown.get(key) ?? 0) > now) return false
  if (cooldown.size > 500) {
    for (const [id, expiry] of cooldown) if (expiry <= now) cooldown.delete(id)
  }
  cooldown.set(key, now + 1800)
  return true
}

// Registration defaults can be overridden in Discord. Check actual permissions on every invocation.
export async function execute(
  i: Interaction,
  db: RedisClientType | null,
  name = i.commandName,
): Promise<void> {
  const handler = Object.hasOwn(handlers, name) ? handlers[name as CommandName] : undefined
  const needed = handler?.permission
  let denied = ''
  if (!handler) denied = 'That command is unavailable.'
  else if (needed && (!i.memberPermissions.has(needed) || !i.member.permissions.has(needed)))
    denied = 'This command requires additional server permissions.'
  else if (
    handler.publish &&
    !i.memberPermissions.has(i.channel?.isThread() ? P.SendMessagesInThreads : P.SendMessages)
  )
    denied = 'You cannot post here.'
  else if (!admitted(i)) denied = 'Please wait two seconds before running another command.'
  if (denied || !handler) {
    await i.reply({ content: denied, flags: MessageFlags.Ephemeral })
    return
  }
  await i.deferReply(handler.publish ? {} : { flags: MessageFlags.Ephemeral })
  try {
    const result = await handler.run(i, db, name)
    await i.editReply({
      ...(typeof result === 'string' ? { content: limit(result, 2000) } : result),
      allowedMentions: { parse: [] },
    })
  } catch (e) {
    if (!(e instanceof Feedback)) throw e
    await i.editReply({ content: e.message, allowedMentions: { parse: [] } })
  }
}
