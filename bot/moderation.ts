import { PermissionFlagsBits as P } from 'discord.js'
import type { RedisClientType } from 'redis'
import {
  check,
  user,
  channel,
  checkChannel,
  audit,
  target,
  reason,
  Feedback,
  str,
  store,
  text,
  prefix,
  int,
  bool,
  type Command,
  type Interaction,
} from './core.ts'
import { record } from './staff.ts'

const pending = new Set<string>()
async function moderate(i: Interaction, name: string) {
  const member = await target(i)
  const reason = audit(i, name)
  check(member.manageable, 'Glitch needs a higher role than that member.')
  switch (name) {
    case 'deafen':
    case 'undeafen':
      check(
        member.voice.channel &&
          member.voice.channel.permissionsFor(i.member).has(P.DeafenMembers | P.ViewChannel),
        'Choose a connected member in a channel you can moderate.',
      )
      await member.voice.setDeaf(name === 'deafen', reason)
      return 'Voice permissions updated.'
    case 'kick':
      check(member.kickable, 'Glitch cannot kick this member.')
      await member.kick(reason)
      return 'Member removed.'
    case 'ban':
    case 'softban': {
      check(member.bannable, 'Glitch cannot ban this member.')
      const soft = name === 'softban'
      await member.ban({ reason, deleteMessageSeconds: soft ? 86400 : 0 })
      if (soft) {
        try {
          await i.guild.members.unban(member.id, reason)
        } catch {
          throw new Feedback(
            'The ban succeeded but lifting it failed. Use /unban id:' + member.id + ' immediately.',
          )
        }
      }
      return soft ? 'Softban finished. The member can join again.' : 'Member banned.'
    }
    case 'mute':
    case 'unmute': {
      check(member.moderatable, 'Glitch cannot change this member’s timeout.')
      const timeout = name === 'mute' ? i.options.getInteger('minutes', true) * 60000 : null
      await member.timeout(timeout, reason)
      return timeout ? 'Timeout applied.' : 'Timeout lifted.'
    }
    default:
      throw new Feedback('Unknown moderation action.')
  }
}

const requiredReason = { ...reason, required: true }
function sanction(permission: bigint, required = false, minutes = false): Command {
  return {
    permission,
    options: [
      user,
      ...(minutes ? [int('minutes', 'Timeout in minutes', 40320)] : []),
      required ? requiredReason : reason,
    ],
    async run(i, db, name) {
      const member = i.options.getUser('user', true).id
      return withLog(i, db, member, name, () => moderate(i, name))
    },
  }
}

async function withLog(
  i: Interaction,
  db: RedisClientType | null,
  id: string,
  name: string,
  action: () => Promise<string>,
) {
  const key = i.guildId + ':member:' + id
  check(!pending.has(key), 'Another moderation action is running for this member.')
  pending.add(key)
  try {
    const message = await action()
    if (db?.isReady) {
      try {
        return message + ' Case #' + (await record(i, db, id, name)) + '.'
      } catch {
        /* Avoid repeating a completed action on a Redis write failure. */
      }
    }
    return message + ' Redis was unavailable. No local case was confirmed.'
  } finally {
    pending.delete(key)
  }
}

async function lockChannel(i: Interaction, db: RedisClientType | null, name: string) {
  const room = checkChannel(i, P.ManageChannels | P.ManageRoles)
  const key = prefix(i) + 'lock:' + room.id
  check(!pending.has(key), 'A lock update is in progress.')
  const data = store(db)
  pending.add(key)
  try {
    const everyone = i.guild.roles.everyone
    const rule = room.permissionOverwrites.cache.get(everyone.id)
    const blocked = rule?.deny.has(P.SendMessages)
    if (name === 'lock') {
      check(!blocked, 'Posting by the everyone role is already blocked.')
      const prior = rule?.allow.has(P.SendMessages) ? 'allow' : 'inherit'
      check(
        await data.set(key, prior, { NX: true }),
        'A saved lock exists. Use /unlock before starting another.',
      )
      await room.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: audit(i, name) })
      return 'Posting paused for the everyone role. Other overrides still apply.'
    }
    const prior = await data.get(key)
    check(prior === 'allow' || prior === 'inherit', 'Glitch has no saved lock for this channel.')
    // Never overwrite an unrelated moderator’s later change.
    if (blocked)
      await room.permissionOverwrites.edit(
        everyone,
        { SendMessages: prior === 'allow' ? true : null },
        { reason: audit(i, name) },
      )
    await data.del(key)
    return blocked
      ? 'Previous posting permission restored.'
      : 'Channel was already unlocked. Removed the saved lock.'
  } finally {
    pending.delete(key)
  }
}

async function clean(i: Interaction, _db: RedisClientType | null, name: string) {
  const room = i.channel
  check(room && 'bulkDelete' in room, 'Choose a server text channel.')
  check(
    i.appPermissions.has(P.ManageMessages | P.ReadMessageHistory) &&
      i.memberPermissions.has(P.ReadMessageHistory),
    'Manage Messages and Read Message History are required.',
  )
  const count = i.options.getInteger('count') ?? 10
  const onlyGlitch = name === 'clean'
  check(
    onlyGlitch || count <= 100 || i.options.getBoolean('confirm') === true,
    'Set confirm to true to delete more than 100 messages.',
  )
  const filter = onlyGlitch ? 'any' : i.options.getString('filter') || 'any'
  const author = onlyGlitch ? i.client.user.id : i.options.getUser('user')?.id
  const key = 'cleanup:' + room.id
  check(!pending.has(key), 'A cleanup is running in this channel.')
  pending.add(key)
  let removed = 0
  try {
    const cutoff = Date.now() - 14 * 86400000 + 60000
    let before: string | undefined
    for (let page = 0; page < 10 && removed < count; page++) {
      const batch = await room.messages.fetch({ limit: 100, before, cache: false })
      if (!batch.size) break
      const ids = batch
        .filter(
          (m) =>
            !m.pinned &&
            m.bulkDeletable &&
            m.createdTimestamp > cutoff &&
            (!author || m.author.id === author) &&
            (filter === 'any' ||
              (filter === 'bots' && m.author.bot) ||
              (filter === 'humans' && !m.author.bot) ||
              (filter === 'mentions' && m.mentions.users.size > 0)),
        )
        .first(count - removed)
        .map((m) => m.id)
      if (ids.length) removed += (await room.bulkDelete(ids, true)).size
      before = batch.lastKey()
      if (batch.size < 100 || batch.last()!.createdTimestamp <= cutoff) break
    }
    return (
      'Removed ' + removed + ' unpinned messages from the last 1,000 posts, within the 14-day window.'
    )
  } catch {
    throw new Feedback(
      'Cleanup stopped after ' + removed + ' confirmed deletions. Check channel permissions.',
    )
  } finally {
    pending.delete(key)
  }
}

export const moderation = {
  deafen: sanction(P.DeafenMembers),
  undeafen: sanction(P.DeafenMembers),
  kick: sanction(P.KickMembers, true),
  ban: sanction(P.BanMembers, true),
  softban: sanction(P.BanMembers, true),
  mute: sanction(P.ModerateMembers, false, true),
  unmute: sanction(P.ModerateMembers),
  unban: {
    permission: P.BanMembers,
    options: [str('id', 'Discord ID of banned account', 20), reason],
    async run(i, db, name) {
      const id = text(i, 'id')
      check(/^\d{17,20}$/.test(id), 'Use a numeric Discord user ID.')
      return withLog(i, db, id, name, async () => {
        await i.guild.members.unban(id, audit(i, name))
        return 'Ban lifted.'
      })
    },
  },
  lock: { permission: P.ManageChannels | P.ManageRoles, options: [channel], run: lockChannel },
  unlock: { permission: P.ManageChannels | P.ManageRoles, options: [channel], run: lockChannel },
  clean: {
    permission: P.ManageMessages,
    options: [int('count', 'Number of bot messages to delete', 100, false)],
    run: clean,
  },
  purge: {
    permission: P.ManageMessages,
    options: [
      int('count', 'Number of recent messages to delete', 1000),
      str('filter', 'Message type', 12, false, ['any', 'humans', 'bots', 'mentions']),
      { ...user, required: false },
      bool('confirm', 'Required for more than 100 messages', false),
    ],
    run: clean,
  },
} satisfies Record<string, Command>
