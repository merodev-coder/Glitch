import { useState } from 'react'
import { AlertCircle, EyeOff, Hash, Mail, SlidersHorizontal } from 'lucide-react'
import { run, canRecover, validate, extraInputs, type Block, type Effect, type Flow } from '../flow'
import { triggerOf, memberEvent, names, type Bot } from './model'
import './preview.css'

type Props = { flow: Flow; bot: Bot }
type Post = Effect & { reactions: string[] }

function transcript(effects: Effect[], interaction: boolean) {
  const posts: Post[] = []
  let lastSend: Post | undefined
  for (const effect of effects) {
    if (effect.type === 'react') {
      if (lastSend && !lastSend.reactions.includes(effect.message))
        lastSend.reactions.push(effect.message)
    } else {
      const post: Post = { ...effect, reactions: [] }
      posts.push(post)
      if (effect.type === 'send') lastSend = post
    }
  }
  // Match Discord's private acknowledgment for interactions without a Reply step.
  if (interaction && !effects.some((e) => e.type === 'reply')) {
    posts.push({ type: 'reply', message: 'Done.', private: true, reactions: [] })
  }
  return posts
}

function format(text: string, mentions: Map<string, string>) {
  // Keep message content inert. Only bold spans and member mentions get styling.
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    const bold = i % 2 === 1
    const content = bold ? part.slice(2, -2) : part
    const parts = content
      .split(/(<@\d+>)/g)
      .map((word, j) => (mentions.has(word) ? <mark key={j}>@{mentions.get(word)}</mark> : word))
    return bold ? <strong key={i}>{parts}</strong> : <span key={i}>{parts}</span>
  })
}

function Issues({ errors }: { errors: string[] }) {
  return (
    <div className="sim-issues" role="status">
      <strong>
        <AlertCircle size={15} /> Before you test
      </strong>
      {errors.map((error) => (
        <div key={error}>{error}</div>
      ))}
    </div>
  )
}

const samples = new Map([
  ['suggest', 'Weekly tournament on Friday?'],
  ['poll', 'Should we host a game night?'],
  ['faq', 'How do I join a game?'],
  ['intro', 'I love puzzles and pixel art.'],
  ['lfg', 'Rocket League at 8 PM, two spots open.'],
])

function Simulation({ flow, bot, trigger }: Props & { trigger: Block }) {
  const [name, setName] = useState('Ada')
  const [options, setOptions] = useState<Record<string, string>>({})
  const [memberId, setMemberId] = useState('123456789012345678')
  const [server, setServer] = useState(bot.server || 'Glitch Studio')
  const [channel, setChannel] = useState(bot.channels[0]?.name || 'general')
  const [text, setText] = useState(samples.get(trigger.data.name) ?? 'Hello, Glitch!')
  const [target, setTarget] = useState(
    trigger.type === 'userMenu' ? 'Nova' : 'https://discord.com/channels/1/2/3',
  )
  const hasInput = trigger.type === 'command' && trigger.data.input !== 'none'
  const interaction = !memberEvent(trigger.type)
  const [failure, fail] = useState(-1)
  const member = '<@' + memberId + '>'
  const selected = '<@987654321098765432>'
  const mentions = new Map([
    [member, name],
    [selected, target],
  ])
  const context = {
    options,
    user: member,
    userName: name,
    server,
    channel,
    text: hasInput ? text : '',
    target: trigger.type === 'userMenu' ? selected : target,
  }

  let posts: Post[] = []
  let fallback: { index: number; label: string }[] = []
  let error = ''
  try {
    const normal = run(flow, context)
    if (flow.edges.some((e) => e.port === 'fail')) {
      fallback = normal.flatMap((effect, index) =>
        canRecover(flow, context, index)
          ? [{ index, label: index + 1 + ' · ' + names[effect.type] }]
          : [],
      )
    }
    const simulate = fallback.some((step) => step.index === failure)
    const effects = simulate
      ? run(flow, context, new Set([failure])).filter((_, i) => i !== failure)
      : normal
    posts = transcript(effects, interaction)
  } catch (e) {
    error = e instanceof Error ? e.message : 'Check the sample inputs.'
  }

  return (
    <>
      {hasInput && (
        <label className="field">
          Test {trigger.data.inputName || 'text'}
          <input
            value={text}
            placeholder={trigger.data.inputDescription || 'Enter a sample message'}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      )}
      {extraInputs(trigger).map((o) => (
        <label className="field" key={o.name}>
          Test {o.name}
          <input
            value={options[o.name] ?? ''}
            placeholder={o.description}
            onChange={(e) => setOptions({ ...options, [o.name]: e.target.value })}
          />
        </label>
      ))}
      {(trigger.type === 'userMenu' || trigger.type === 'messageMenu') && (
        <label className="field">
          {trigger.type === 'userMenu' ? 'Selected member' : 'Message link'}
          <input value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
      )}
      <div className="sim-fields">
        <label className="field">
          Member
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {interaction && (
          <label className="field">
            Channel
            <input value={channel} onChange={(e) => setChannel(e.target.value.replace(/^#/, ''))} />
          </label>
        )}
      </div>
      {fallback.length > 0 && (
        <label className="field">
          Simulate a failed action
          <select value={failure} onChange={(e) => fail(Number(e.target.value))}>
            <option value={-1}>All actions succeed</option>
            {fallback.map((step) => (
              <option key={step.index} value={step.index}>
                {step.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <details>
        <summary>
          <SlidersHorizontal size={13} /> Server and user ID
        </summary>
        <label className="field">
          Server
          <input value={server} onChange={(e) => setServer(e.target.value)} />
        </label>
        <label className="field">
          User ID
          <input
            value={memberId}
            maxLength={20}
            inputMode="numeric"
            onChange={(e) => setMemberId(e.target.value.replace(/\D/g, ''))}
          />
        </label>
      </details>
      {error ? (
        <Issues errors={[error]} />
      ) : (
        <div className="sim-chat" aria-live="polite">
          {posts.map((post, index) => {
            if (post.type === 'role')
              return (
                <div key={index} className="sim-destination">
                  Give {name} the role{' '}
                  {bot.roles?.find((r) => r.id === post.message)?.name || post.message}
                </div>
              )
            const to = !post.channel || post.channel === 'current' ? channel : post.channel
            const destination = bot.channels.find((c) => c.id === to)?.name ?? to
            return (
              <div key={index} className="sim-post">
                <div className="sim-destination">
                  {post.type === 'dm' ? (
                    <>
                      <Mail size={14} /> DM to {name}
                    </>
                  ) : (
                    <>
                      <Hash size={14} />
                      {destination}
                    </>
                  )}
                </div>
                <div className="sim-body">
                  <img src="/glitch-mono.png" alt="" width="32" height="32" />
                  <div>
                    <div className="sim-author">
                      Glitch <span>APP</span>
                    </div>
                    <div className="sim-content">{format(post.message, mentions)}</div>
                    {post.reactions.length > 0 && (
                      <div className="sim-reactions">
                        {post.reactions.map((emoji) => (
                          <span key={emoji}>
                            {emoji} <b>1</b>
                          </span>
                        ))}
                      </div>
                    )}
                    {post.private && (
                      <div className="sim-private">
                        <EyeOff size={12} /> Only visible to {name}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <div className="sim-hint">Test only. Nothing is sent to Discord.</div>
    </>
  )
}

export default function Preview({ flow, bot }: Props) {
  const errors = validate(flow)
  const trigger = triggerOf(flow)
  return (
    <div className="flow-sim">
      {errors.length ? (
        <Issues errors={errors} />
      ) : (
        <Simulation key={flow.id + trigger.type} flow={flow} trigger={trigger} bot={bot} />
      )}
    </div>
  )
}
