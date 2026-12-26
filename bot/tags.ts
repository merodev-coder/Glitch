import { PermissionFlagsBits as P } from 'discord.js'
import { sub, str, text, prefix, check, store, limit, type Command } from './core.ts'

const name = str('name', 'Snippet name', 40)
const body = str('content', 'Snippet content', 1600)

export const tags = {
  tag: {
    options: [
      sub('get', 'Post a saved snippet in this channel', [name]),
      sub('create', 'Save a snippet as a server manager', [name, body]),
      sub('edit', 'Replace a snippet as a server manager', [name, body]),
      sub('delete', 'Remove a snippet as a server manager', [name]),
    ],
    async run(i, db) {
      const data = store(db)
      const key = prefix(i) + 'tags:' + text(i, 'name').toLowerCase()
      const command = i.options.getSubcommand()
      if (command === 'get') {
        const value = await data.get(key)
        check(value, 'No matching snippet. Use /tags to see available names.')
        const room = i.channel
        check(
          room?.isSendable() &&
            i.memberPermissions.has(room.isThread() ? P.SendMessagesInThreads : P.SendMessages),
          'You cannot send messages here.',
        )
        await room.send({ content: value, allowedMentions: { parse: [] } })
        return 'Snippet posted.'
      }
      check(i.memberPermissions.has(P.ManageGuild), 'Only server managers can change snippets.')
      if (command === 'delete')
        return (await data.del(key)) ? 'Snippet deleted.' : 'No matching snippet.'
      const create = command === 'create'
      const result = await data.set(key, text(i, 'content'), create ? { NX: true } : { XX: true })
      if (result) return 'Snippet saved.'
      return create ? 'That name is taken. Use /tag edit.' : 'No matching snippet.'
    },
  },
  tags: {
    options: [str('search', 'Part of a snippet name', 40, false)],
    async run(i, db) {
      const needle = i.options.getString('search')?.toLowerCase().trim() || ''
      const root = prefix(i) + 'tags:'
      const names = new Set<string>()
      let pages = 0
      for await (const batch of store(db).scanIterator({ MATCH: root + '*', COUNT: 100 })) {
        for (const key of batch) {
          const name = key.slice(root.length)
          if (name.includes(needle)) names.add(name)
        }
        if (names.size >= 100 || ++pages >= 5)
          return limit(
            ([...names].sort().join(' · ') || 'No matches in this sample.') + ' (partial results)',
          )
      }
      return names.size ? limit([...names].sort().join(' · ')) : 'No matching snippets.'
    },
  },
} satisfies Record<string, Command>
