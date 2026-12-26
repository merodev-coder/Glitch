import type { Block, Flow, Kind, Link } from './flow.ts'

type Step = Pick<Block, 'type' | 'data'>
const step = (type: Kind, data: Block['data'] = {}): Step => ({ type, data })
const command = (name: string, description: string, inputName?: string, inputDescription?: string) =>
  step('command', {
    name,
    description,
    input: inputName ? 'required' : 'none',
    ...(inputName && inputDescription ? { inputName, inputDescription } : {}),
  })
const reply = (message: string, privateReply = true) =>
  step('reply', { message, private: String(privateReply) })
const send = (channel: string, message: string) => step('send', { channel, message })
const react = (emoji: string) => step('react', { emoji })

function template(id: string, name: string, ...steps: Step[]): Flow {
  const nodes: Block[] = steps.map((item, i) => ({ ...item, id: 'n' + i, x: 0, y: i * 156 }))
  const edges: Link[] = nodes.slice(1).map((node, i) => ({
    id: 'e' + i,
    source: nodes[i].id,
    target: node.id,
    port: 'then',
  }))
  return { id, name, enabled: false, nodes, edges }
}

function faq(): Flow {
  const flow = template(
    'faq',
    'Answer common questions',
    command(
      'faq',
      'Find out how to join a game or ask for help',
      'question',
      'What would you like to know?',
    ),
    step('condition', { field: 'text', operator: 'contains', value: 'game' }),
  )
  const answers = [
    'Looking for a game? Post what you play, your time zone and how many spots you have in #looking-for-group.',
    'Ask the team in #help. Include what you tried and what happened so we can help you faster.',
  ]
  answers.forEach((message, i) => {
    const id = 'n' + (i + 2)
    flow.nodes.push({ ...reply(message), id, x: i * 270 - 135, y: 312 })
    flow.edges.push({ id: 'e' + (i + 1), source: 'n1', target: id, port: i === 0 ? 'yes' : 'no' })
  })
  return flow
}

export const templates: Flow[] = [
  template(
    'suggest',
    'Collect suggestions',
    command('suggest', 'Share an idea for the server', 'suggestion', 'What should we add or change?'),
    send('suggestions', '💡 **New suggestion from {user}**\n{option.suggestion}'),
    react('👍'),
    react('👎'),
    reply('Your suggestion was sent to #suggestions. Thanks for sharing!'),
  ),
  template(
    'welcome',
    'Welcome new members',
    step('join'),
    send('welcome', 'Welcome to **{server}**, {user}! Tell us a bit about yourself in #introductions.'),
  ),
  template(
    'poll',
    'Start a poll',
    command(
        'quickpoll',
      'Ask a yes or no question in this channel',
      'question',
      'What should members vote on?',
    ),
    send('current', '📊 **{text}**\nPoll by {user} • Vote below'),
    react('✅'),
    react('❌'),
  ),
  template(
    'rules',
    'Show server rules',
    command('rules', 'Review our community guidelines'),
    reply(
      '**{server} rules**\n1. Treat everyone with respect.\n2. Keep posts on topic.\n3. Ask before promoting your work.',
    ),
  ),
  template(
    'help',
    'Find support',
    command('help', 'Find out where to get support'),
    reply(
      'Need a hand, {user.name}? Post your question in #help. For private issues, contact a moderator directly.',
    ),
  ),
  template(
    'intro',
    'Introduce yourself',
    command(
      'intro',
      'Share a short bio with the community',
      'bio',
      'What should people know about you?',
    ),
    send('introductions', '**Meet {user}!**\n{text}'),
    react('👋'),
  ),
  template(
    'report',
    'Notify moderators',
    command(
      'report',
      'Send an incident report to the moderation team',
      'details',
      'Describe the issue and include a message link',
    ),
    send('mod-reports', '**Report from {user} in {channel}**\n{text}'),
    reply('Your report was sent to the moderators.'),
  ),
  template(
    'feedback',
    'Gather feedback',
    command(
      'feedback',
      'Send feedback to the team',
      'feedback',
      'What worked well and what could be better?',
    ),
    send('feedback', '**Feedback from {user}**\n{text}'),
    reply('Thanks for helping us improve {server}!'),
  ),
  template(
    'resources',
    'Send a starter guide',
    command('resources', 'Get the server guide in your DMs'),
    step('dm', {
      message:
        'Your guide to **{server}**\n• #announcements for news\n• #resources for guides\n• #help for questions',
    }),
    reply('Check your DMs for the starter guide.'),
  ),
  template(
    'lfg',
    'Find teammates',
    command('lfg', 'Find people to play with', 'game', 'Game, time and open spots'),
    send(
      'looking-for-group',
      '🎮 **{user} is looking for teammates**\n{text}\nReact if you want to join.',
    ),
    react('🙋'),
    reply('Your invitation is in #looking-for-group.'),
  ),
  template(
    'bug',
    'Track bug reports',
    command('bug', 'Tell us about a bug', 'details', 'What happened and how can we reproduce it?'),
    send('bugs', '🐛 **Bug reported by {user}**\n{text}'),
    reply('Thanks! Your report was posted in #bugs.'),
  ),
  faq(),
  template('goodbye', 'Log departures', step('leave'), send('member-log', '{user.name} left {server}.')),
  template(
    'greet',
    'Greet a member',
    step('userMenu', { name: 'Say hello' }),
    reply('Hey {target}, {user} sends a wave! 👋', false),
  ),
  template(
    'bookmark',
    'Bookmark a message',
    step('messageMenu', { name: 'Save to my DMs' }),
    step('dm', { message: 'Saved from **{server}** in {channel}\n{target}' }),
    reply('Saved to your DMs.'),
  ),
  template(
    'boost',
    'Thank server boosters',
    step('boost'),
    send('general', '🚀 Thanks for boosting **{server}**, {user}!'),
    react('💜'),
  ),
]
