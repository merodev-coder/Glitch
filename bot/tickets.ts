import { ChannelType, PermissionFlagsBits as P, type GuildMember } from 'discord.js'
import { check, store, sub, user, type Command } from './core.ts'
import { hq } from './welcome.ts'

export const ticket: Command = {
  options: [
    sub('open', 'Start a private support thread. Describe the issue inside it.', []),
    sub('status', 'Find your current private support thread', []),
    sub('close', 'Archive this ticket from inside its thread', []),
    sub('setup', 'Managers · use this text channel for tickets and assign a responder', [
      { ...user, required: false },
    ]),
  ],
  async run(i, db) {
    const redis = store(db),
      root = 'glitch:' + i.guildId + ':tickets:'
    const action = i.options.getSubcommand()
    const room = i.channel
    const manager = i.member.permissions.has(P.ManageGuild) && i.memberPermissions.has(P.ManageGuild)
    const key = root + 'member:' + i.user.id
    if (action === 'close') {
      check(
        room?.type === ChannelType.PrivateThread && room.ownerId === i.client.user.id,
        'Run this in a Glitch ticket.',
      )
      const metadata = await redis.get(root + room.id)
      check(metadata, 'Ticket record not found.')
      const [requester, agent] = metadata.split(':')
      check(
        manager || i.user.id === requester || i.user.id === agent,
        'Only the requester, assigned responder or a manager can close it.',
      )
      await room.setArchived(true)
      await redis.eval(
        "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
        { keys: [root + 'member:' + requester], arguments: [room.id] },
      )
      return 'Archived. Staff with Manage Threads can still review the conversation.'
    }
    if (action === 'setup') {
      check(manager, 'Manage Server is required.')
      check(room?.type === ChannelType.GuildText, 'Run setup in the support text channel.')
      const responder = await i.guild.members.fetch(i.options.getUser('user')?.id || i.guild.ownerId)
      check(
        !responder.user.bot && room.permissionsFor(responder).has([P.ViewChannel, P.SendMessagesInThreads]),
        'Choose a human responder with thread access here.',
      )
      check(
        i.appPermissions.has([P.CreatePrivateThreads, P.SendMessagesInThreads]),
        'Allow Glitch to create private threads and send messages in them.',
      )
      await redis.set(root + 'config', room.id + ':' + responder.id)
      return 'Tickets open in <#' + room.id + '> with <@' + responder.id + '> as responder.'
    }
    const previous = await redis.get(key)
    if (previous) {
      check(previous !== 'opening', 'Your ticket is opening. Try again shortly.')
      const old = await i.guild.channels.fetch(previous, { force: true }).catch((e) => {
        if (e.code !== 10003) throw e
        return null
      })
      if (old?.type === ChannelType.PrivateThread && !old.archived)
        return 'Your open ticket is <#' + previous + '>.'
      await redis.eval(
        "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
        { keys: [key], arguments: [previous] },
      )
    }
    if (action === 'status') return 'No active ticket. Use /ticket open.'
    const config = await redis.get(root + 'config')
    const [parent, agent] = config?.split(':') ?? [
      i.guildId === hq ? '1586896331845275739' : '',
      i.guild.ownerId,
    ]
    check(parent, 'Ask a manager to run /ticket setup in a support channel.')
    const support = i.guild.channels.cache.get(parent)
    check(support?.type === ChannelType.GuildText, 'Ask a manager to check /ticket setup.')
    const canReply = (m: GuildMember) =>
      support.permissionsFor(m).has([P.ViewChannel, P.SendMessagesInThreads])
    check(canReply(i.member), 'You need access to the support channel and permission to reply in threads.')
    check(canReply(await i.guild.members.fetch(agent)), 'The responder needs access to the support channel.')
    check(
      i.guild.members.me &&
        canReply(i.guild.members.me) &&
        support.permissionsFor(i.guild.members.me).has(P.CreatePrivateThreads),
      'Glitch needs Create Private Threads and Send Messages in Threads.',
    )
    check(await redis.set(key, 'opening', { NX: true, EX: 90 }), 'A ticket is already opening.')
    const thread = await support.threads.create({
      type: ChannelType.PrivateThread,
      name: 'ticket-' + i.id.slice(-8),
      invitable: false,
      autoArchiveDuration: 1440,
    })
    try {
      await thread.members.add(agent)
      if (agent !== i.user.id) await thread.members.add(i.user.id)
      await thread.send({
        content:
          '**Support ticket** · <@' +
          i.user.id +
          '> and <@' +
          agent +
          '>\nDescribe the issue here. Never post passwords or tokens. Thread moderators can also see this conversation. Use /ticket close to archive it.',
        allowedMentions: { parse: [], users: [...new Set([i.user.id, agent])] },
      })
      await redis
        .multi()
        .set(root + thread.id, i.user.id + ':' + agent, { EX: 30 * 86400 })
        .set(key, thread.id, { EX: 30 * 86400 })
        .exec()
      return 'Your support thread is <#' + thread.id + '>.'
    } catch {
      await thread.setArchived(true).catch(() => {})
      return 'Could not finish opening the ticket. Check thread permissions and retry in 90 seconds.'
    }
  },
}
