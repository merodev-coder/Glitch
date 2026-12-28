import { randomInt } from 'node:crypto'
import { int, str, text, user, check, type Command } from './core.ts'
import { roster } from './community.ts'

export function choices(input: string) {
  const values = [
    ...new Set(
      input
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
  check(values.length >= 2 && values.length <= 40, 'Separate 2–40 different choices with |.')
  return values
}
export function splitTeams(names: string[], count: number) {
  check(count >= 2 && count <= names.length, 'Each team needs at least one player.')
  const shuffled = [...names]
  for (let j = shuffled.length - 1; j > 0; j--) {
    const k = randomInt(j + 1)
    ;[shuffled[j], shuffled[k]] = [shuffled[k], shuffled[j]]
  }
  return Array.from({ length: count }, (_, n) => shuffled.filter((_, j) => j % count === n))
}
export function discordTime(value: string) {
  check(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(value), 'Use YYYY-MM-DD HH:mm in UTC.')
  const d = new Date(value.replace(' ', 'T') + ':00Z')
  check(
    Number.isFinite(+d) && d.toISOString().slice(0, 16) === value.replace(' ', 'T'),
    'Enter a real date and time.',
  )
  return Math.floor(+d / 1000)
}
const when = str('utc', 'Date and time in UTC, YYYY-MM-DD HH:mm', 16)
const member = [{ ...user, required: false }]
export const extras = {
  servericon: {
    run(i) {
      return i.guild.iconURL({ size: 1024 }) || 'This server has no icon.'
    },
  },
  banner: {
    options: member,
    async run(i) {
      const u = await i.client.users.fetch(i.options.getUser('user')?.id || i.user.id, { force: true })
      return u.bannerURL({ size: 1024 }) || 'No profile banner.'
    },
  },
  channelinfo: {
    run(i) {
      const c = i.channel
      check(c?.createdTimestamp, 'Channel unavailable.')
      return [
        '<#' + c.id + '> · ' + c.id,
        'Created <t:' + Math.floor(c.createdTimestamp / 1000) + ':D>',
        'topic' in c ? c.topic : '',
        'rateLimitPerUser' in c ? 'Slowmode · ' + (c.rateLimitPerUser || 0) + 's' : '',
      ]
        .filter(Boolean)
        .join('\n')
    },
  },
  joined: {
    options: member,
    async run(i) {
      const m = await i.guild.members.fetch(i.options.getUser('user')?.id || i.user.id)
      check(m.joinedTimestamp, 'Join date unavailable.')
      const t = Math.floor(m.joinedTimestamp / 1000)
      return m.displayName + ' joined <t:' + t + ':F> · <t:' + t + ':R>'
    },
  },
  accountage: {
    options: member,
    run(i) {
      const u = i.options.getUser('user') || i.user
      const t = Math.floor(u.createdTimestamp / 1000)
      return u.username + ' created <t:' + t + ':D> · <t:' + t + ':R>'
    },
  },
  permissions: {
    run(i) {
      return 'Your permissions here\n' + i.memberPermissions.toArray().join(', ')
    },
  },
  boosts: {
    run(i) {
      return (
        'Boost tier ' +
        i.guild.premiumTier +
        ' · ' +
        (i.guild.premiumSubscriptionCount || 0) +
        ' active boosts'
      )
    },
  },
  bots: {
    async run(i) {
      const list = (await roster(i)).filter((m) => m.user.bot)
      return (
        list.size +
        ' bots\n' +
        list
          .map((m) => m.user.username)
          .sort()
          .join(', ')
      )
    },
  },
  ping: {
    run(i) {
      return 'Discord gateway · ' + Math.round(i.client.ws.ping) + ' ms'
    },
  },
  timestamp: {
    options: [when],
    run(i) {
      const t = discordTime(text(i, 'utc'))
      return '<t:' + t + ':F> · <t:' + t + ':R>\nCopy: `<t:' + t + ':F>`'
    },
  },
  countdown: {
    options: [when, str('event', 'Event name', 80)],
    publish: true,
    run(i) {
      const t = discordTime(text(i, 'utc'))
      check(t > Date.now() / 1000, 'Choose a future time.')
      return text(i, 'event') + ' · <t:' + t + ':R> (<t:' + t + ':F>)'
    },
  },
  choose: {
    options: [str('choices', 'Separate choices with |', 800)],
    publish: true,
    run(i) {
      const list = choices(text(i, 'choices'))
      return 'My pick · ' + list[randomInt(list.length)]
    },
  },
  teams: {
    options: [
      str('players', 'Separate player names with |', 800),
      int('count', 'Number of teams', 10, true, 2),
    ],
    publish: true,
    run(i) {
      return splitTeams(choices(text(i, 'players')), i.options.getInteger('count', true))
        .map((team, j) => '**Team ' + (j + 1) + '** · ' + team.join(', '))
        .join('\n')
    },
  },
  '8ball': {
    options: [str('question', 'Ask a yes or no question', 200)],
    publish: true,
    run(i) {
      return (
        text(i, 'question') +
        '\n🎱 ' +
        [
          'Definitely.',
          'Unlikely.',
          'Ask again later.',
          'Looks promising.',
          'No chance.',
          'Too early to tell.',
        ][randomInt(6)]
      )
    },
  },
} satisfies Record<string, Command>
