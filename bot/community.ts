import { PermissionFlagsBits as P } from 'discord.js'
import {
  user,
  str,
  text,
  role,
  timestamp,
  limit,
  check,
  type Command,
  type Interaction,
} from './core.ts'

const filter = [str('search', 'Part of a name', 80, false)]
const optionalMember = { ...user, required: false }
const getMember = (i: Interaction) => i.guild.members.fetch(i.options.getUser('user')?.id || i.user.id)
const needle = (i: Interaction) => i.options.getString('search')?.trim().toLowerCase() ?? ''

// Reuse member data across staff queries without requesting all members on every call.
const synced = new Map<string, number>()
export async function roster(i: Interaction) {
  const guild = i.guild
  if (
    guild.members.cache.size < guild.memberCount &&
    Date.now() - (synced.get(guild.id) ?? 0) > 120000
  ) {
    synced.set(guild.id, Date.now())
    await guild.members.fetch({ time: 25_000 })
  }
  return guild.members.cache
}
export const community = {
  avatar: {
    options: [optionalMember],
    async run(i) {
      const member = await getMember(i)
      const url = member.displayAvatarURL({ size: 1024 })
      return { embeds: [{ title: member.displayName, url, image: { url } }] }
    },
  },
  whois: {
    options: [optionalMember],
    async run(i) {
      const m = await getMember(i)
      return [
        '**' + m.displayName + '** · @' + m.user.username + ' · ' + m.id,
        'Account created ' + timestamp(m.user.createdTimestamp),
        'Joined ' + (m.joinedTimestamp ? timestamp(m.joinedTimestamp) : 'unknown'),
        'Highest role · ' + m.roles.highest.name,
        m.user.bot ? 'App' : 'Member',
      ].join('\n')
    },
  },
  membercount: {
    run: (i) => i.guild.memberCount.toLocaleString('en-US') + ' members in ' + i.guild.name,
  },
  serverinfo: {
    run({ guild }) {
      return [
        '**' + guild.name + '** · ' + guild.id,
        'Created ' + timestamp(guild.createdTimestamp),
        guild.memberCount + ' members · ' + guild.roles.cache.size + ' roles',
        'Boost tier ' + guild.premiumTier + ' · ' + (guild.premiumSubscriptionCount ?? 0) + ' boosts',
      ].join('\n')
    },
  },
  emotes: {
    options: filter,
    run(i) {
      const q = needle(i)
      const rows = i.guild.emojis.cache.filter((e) => e.name?.toLowerCase().includes(q) ?? false)
      return rows.size
        ? limit(rows.size + ' emoji\n' + rows.map((e) => e.toString()).join(' '))
        : 'No matching emoji.'
    },
  },
  roles: {
    options: filter,
    run(i) {
      const q = needle(i)
      const rows = i.guild.roles.cache
        .filter((r) => r.name.toLowerCase().includes(q))
        .sort((a, b) => b.comparePositionTo(a))
      return rows.size
        ? limit(rows.size + ' roles\n' + rows.map((r) => r.name).join(' · '))
        : 'No matching roles.'
    },
  },
  roleinfo: {
    options: [role],
    run(i) {
      const r = i.options.getRole('role', true)
      return {
        embeds: [
          {
            title: r.name,
            color: r.color,
            description: [
              r.id,
              r.hexColor,
              'Created ' + timestamp(r.createdTimestamp),
              r.hoist ? 'Shown separately' : 'Grouped with members',
              r.mentionable ? 'Anyone can mention' : 'Restricted mentions',
            ].join('\n'),
          },
        ],
      }
    },
  },
  members: {
    options: [role],
    permission: P.ManageGuild,
    async run(i) {
      const id = i.options.getRole('role', true).id
      const rows = (await roster(i)).filter((m) => m.roles.cache.has(id))
      return rows.size
        ? rows.size +
            ' members · showing up to 90\n' +
            rows
              .first(90)
              .map((m) => '<@' + m.id + '>')
              .join(' ')
        : 'No members with that role.'
    },
  },
  discrim: {
    options: [str('number', 'Legacy four-digit number such as 1234', 4)],
    permission: P.ManageGuild,
    async run(i) {
      const value = text(i, 'number')
      check(/^\d{4}$/.test(value) && value !== '0000', 'Enter four digits from a legacy account.')
      const rows = (await roster(i)).filter((m) => m.user.discriminator === value)
      return rows.size
        ? rows
            .first(90)
            .map((m) => '<@' + m.id + '>')
            .join(' ')
        : 'No matching legacy accounts.'
    },
  },
} satisfies Record<string, Command>
