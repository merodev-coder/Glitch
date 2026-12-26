import { randomInt } from 'node:crypto'
import { PermissionFlagsBits as P } from 'discord.js'
import { check, str, int, sub, text, limit, parseHex, type Command, type Interaction } from './core.ts'

const jokes = [
  'Why did the developer go broke? They used up all their cache.',
  'My math book asked for a break. It had too many problems.',
  'I started a band called 1023 MB. We still need a gig.',
  'I made a belt out of watches. What a waist of time.',
  'My calendar feels nervous. Its days are numbered.',
  'What do you call a sleeping bull? A bulldozer.',
  'What do clouds wear under their clothes? Thunderwear.',
  'I tried to catch some fog. I mist.',
  'I quit my job at the orange juice factory. I couldn’t concentrate.',
  'What runs around a yard without moving? A fence.',
]
const dice = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']
const gestures = ['rock', 'paper', 'scissors']
export function play(choice: string, bot: number) {
  const player = gestures.indexOf(choice)
  check(player >= 0, 'Pick rock, paper or scissors.')
  return (
    'You chose ' +
    choice +
    '. Glitch chose ' +
    gestures[bot] +
    '. ' +
    ['It’s a tie!', 'You win!', 'Glitch wins!'][(player - bot + 3) % 3]
  )
}
function swatch(color: number) {
  const hex = color.toString(16).padStart(6, '0').toUpperCase()
  return {
    embeds: [
      {
        color,
        title: '#' + hex,
        description: 'RGB  ' + [color >> 16, (color >> 8) & 255, color & 255].join(', '),
      },
    ],
  }
}
function coords(pair: string) {
  const parts = pair.trim().split(/\s*,\s*|\s+/)
  const [lat, lon] = parts.map(Number)
  check(
    parts.length === 2 &&
      parts.every((s) => /^[+-]?(?:\d*\.)?\d+$/.test(s)) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180,
    'Use latitude and longitude like 30.04, 31.24. Latitude must be within ±90° and longitude within ±180°.',
  )
  return [(lat * Math.PI) / 180, (lon * Math.PI) / 180]
}
export function kilometers(a: string, b: string) {
  const [lat, lon] = coords(a)
  const [lat2, lon2] = coords(b)
  const h =
    Math.sin((lat2 - lat) / 2) ** 2 + Math.cos(lat) * Math.cos(lat2) * Math.sin((lon2 - lon) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export function pollChoices(answer: string) {
  const items = answer.split('|').map((s) => s.trim())
  check(
    items.length >= 2 &&
      items.length <= 10 &&
      items.every((s) => s.length > 0 && s.length <= 55) &&
      new Set(items.map((s) => s.toLowerCase())).size === items.length,
    'Enter 2–10 distinct answers separated by |, with up to 55 characters each.',
  )
  return items.map((option) => ({ text: option }))
}

async function poll(i: Interaction) {
  const room = i.channel
  check(room?.isSendable() && room.isTextBased(), 'Use this command in a text channel.')
  if (i.options.getSubcommand() === 'create') {
    const required = P.SendPolls | (room.isThread() ? P.SendMessagesInThreads : P.SendMessages)
    check(
      i.memberPermissions.has(required) && i.appPermissions.has(required),
      'Both you and Glitch need permission to send polls and messages here.',
    )
    const msg = await room.send({
      poll: {
        question: { text: text(i, 'question') },
        answers: pollChoices(text(i, 'choices')),
        duration: i.options.getInteger('hours') ?? 24,
        allowMultiselect: false,
      },
    })
    return 'Vote started · ' + msg.url
  }
  check(
    i.memberPermissions.has(P.ReadMessageHistory) && i.appPermissions.has(P.ReadMessageHistory),
    'Read Message History is required.',
  )
  const match = /^(?:https:\/\/discord\.com\/channels\/(\d+)\/(\d+)\/)?(\d{17,20})$/.exec(
    text(i, 'message'),
  )
  check(
    match && (!match[1] || (match[1] === i.guildId && match[2] === i.channelId)),
    'Choose a poll in this channel.',
  )
  const msg = await room.messages.fetch({ message: match[3], force: true })
  check(msg.poll, 'No poll found on that message.')
  return [
    msg.poll.question.text,
    ...msg.poll.answers.map((option) => option.text + ' · ' + option.voteCount + ' votes'),
    msg.url,
  ].join('\n')
}

export const tools = {
  flip: { publish: true, run: () => (randomInt(2) ? 'Heads!' : 'Tails!') },
  dadjoke: { publish: true, run: () => jokes[randomInt(jokes.length)] },
  roll: {
    publish: true,
    options: [str('size', 'Number of sides', 4, false, dice), int('count', 'Number of dice', 20, false)],
    run(i) {
      const size = i.options.getString('size') || 'd6'
      const count = i.options.getInteger('count') ?? 1
      check(dice.includes(size) && count >= 1 && count <= 20, 'Choose a listed die and 1–20 rolls.')
      const rolls = Array.from({ length: count }, () => randomInt(1, +size.slice(1) + 1))
      return (
        '**' +
        count +
        size +
        '** · ' +
        rolls.join(' + ') +
        ' = **' +
        rolls.reduce((a, b) => a + b) +
        '**'
      )
    },
  },
  rps: {
    publish: true,
    options: [str('choice', 'Your move', 8, true, gestures)],
    run: (i) => play(text(i, 'choice'), randomInt(3)),
  },
  color: {
    options: [str('hex', 'Six hexadecimal digits, with or without #', 7)],
    run: (i) => swatch(parseHex(text(i, 'hex'))),
  },
  randomcolor: { run: () => swatch(randomInt(16777216)) },
  distance: {
    options: [str('from', 'Starting latitude, longitude'), str('to', 'Ending latitude, longitude')],
    run(i) {
      const km = kilometers(text(i, 'from'), text(i, 'to'))
      return 'Surface distance · ' + km.toFixed(2) + ' km / ' + (km * 0.621371).toFixed(2) + ' mi'
    },
  },
  inviteinfo: {
    options: [str('code', 'Discord invitation code or URL')],
    async run(i) {
      const code = /^(?:https:\/\/(?:discord\.gg\/|discord\.com\/invite\/))?([\w-]{2,64})$/.exec(
        text(i, 'code'),
      )
      check(code, 'Enter a Discord invite code or link.')
      const invite = await i.client.fetchInvite(code[1])
      return limit(
        (invite.guild?.name || 'Invitation') +
          ' · ' +
          (invite.memberCount ?? 'Unknown') +
          ' members · ' +
          (invite.presenceCount ?? 'Unknown') +
          ' online',
      )
    },
  },
  poll: {
    options: [
      sub('create', 'Ask this channel to vote', [
        str('question', 'What should members vote on?', 300),
        str('choices', 'Separate 2–10 answers with |, e.g. Monday | Friday', 600),
        int('hours', 'Voting period in hours, default 24', 168, false),
      ]),
      sub('show', 'Check current results', [
        str('message', 'Poll message ID or link in this channel', 150),
      ]),
    ],
    run: poll,
  },
} satisfies Record<string, Command>
