import { useState } from 'react'
import {
  Hash,
  Hand,
  ThumbsUp,
  ThumbsDown,
  ArrowUpRight,
  ChevronRight,
  MessagesSquare,
  UserRoundPlus,
  CirclePause,
  CirclePlay,
  ArrowUp,
  ExternalLink,
} from 'lucide-react'
const demos = [
  {
    id: 'welcome',
    title: 'First impressions',
    icon: UserRoundPlus,
    text: 'Welcome new members, point them to the right channel and give them a role.',
  },
  {
    id: 'suggestions',
    title: 'Community votes',
    icon: MessagesSquare,
    text: 'Let members suggest ideas and vote on what happens next.',
  },
]
function ChatPreview({ welcome }: { welcome: boolean }) {
  const [reaction, react] = useState('')
  const choices = welcome
    ? [{ label: 'Wave', Icon: Hand, count: 6 }]
    : [
        { label: 'Vote up', Icon: ThumbsUp, count: 12 },
        { label: 'Vote down', Icon: ThumbsDown, count: 2 },
      ]
  return (
    <div className="chat-window">
      <div className="chat-channel">
        <Hash size={18} />
        {welcome ? 'welcome' : 'suggestions'}
        <small>Preview</small>
      </div>
      <div className="chat-entry">
        <img src="/glitch-mono.png" width="48" height="48" alt="" />
        <div>
          <div className="chat-author">
            Glitch <small>APP</small>
            <time>10:24 AM</time>
          </div>
          {welcome ? (
            <p>
              Welcome to Studio, <b>@Nova</b>!<br />
              Tell us about yourself in <b>#introductions</b>.
            </p>
          ) : (
            <p>
              <b>@Nova</b> suggested a pixel art contest.
              <br />
              Who’s in for Friday night?
            </p>
          )}
          <div className="chat-reactions">
            {choices.map(({ label, Icon, count }) => (
              <button
                type="button"
                key={label}
                aria-label={label}
                aria-pressed={reaction === label}
                onClick={() => react(reaction === label ? '' : label)}
              >
                <Icon size={15} />
                {count + Number(reaction === label)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="chat-entry">
        <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d="M2 1h3v2h2v3h2v2h2V1h3v14h-3v-2H9v-3H7V8H5v7H2z" />
        </svg>
        <div>
          <div className="chat-author">
            Nova <time>10:25 AM</time>
          </div>
          <p>{welcome ? 'Hey everyone! Glad to be here.' : 'I can make the poster!'}</p>
        </div>
      </div>
    </div>
  )
}
export function Showcase({ choose }: { choose: (id: string) => void }) {
  const [selected, pick] = useState(0)
  const demo = demos[selected]
  return (
    <section id="lp-demos" className="showcase grid" tabIndex={-1}>
      <div className="show-heading">
        <div>
          <span className="eyebrow">01 / Inside Discord</span>
          <h2>See Glitch in chat.</h2>
        </div>
        <div className="demo-tabs" role="group" aria-label="Discord examples">
          {demos.map(({ title, icon: Icon }, i) => (
            <button key={title} aria-pressed={selected === i} onClick={() => pick(i)}>
              <Icon size={16} />
              {title}
            </button>
          ))}
        </div>
      </div>
      <figure>
        <ChatPreview key={demo.id} welcome={demo.id === 'welcome'} />
        <figcaption>
          <span>{demo.text}</span>
          <button
            className="lp-link"
            onClick={() => choose(demo.id === 'welcome' ? 'welcome' : 'suggest')}
          >
            Try this workflow <ArrowUpRight size={18} />
          </button>
        </figcaption>
      </figure>
    </section>
  )
}
const questions = [
  [
    'Is Glitch free?',
    'Every bot feature and the full workflow editor are free. Earn theme points by participating. Hosting your own instance or using external services may have separate costs.',
  ],
  [
    'Who controls my bot?',
    'The configured owner controls this server’s dashboard. Discord moderators still need the right server permissions to run moderation commands. Members can sign in to manage their own rewards.',
  ],
  [
    'How do levels work?',
    'Earn 10 XP per minute of active chat. Each 100 XP earns a level and 25 points. Every fifth level adds another 100 points. Daily check-ins and work shifts earn more.',
  ],
  [
    'How do I connect Discord?',
    'Sign in with Discord using the account you use in your server. Glitch loads your rewards automatically. Server owners can manage the bot from the dashboard.',
  ],
]
export function Questions() {
  return (
    <section id="lp-faq" className="questions grid" tabIndex={-1}>
      <div>
        <span className="eyebrow">09 / FAQ</span>
        <h2>Good to know.</h2>
      </div>
      <div>
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronRight size={20} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
export function Footer({
  visit,
  off,
  toggle,
  open,
}: {
  visit: (id: string) => void
  off: boolean
  toggle: () => void
  open: (page: 'home' | 'help' | 'rewards' | 'library') => void
}) {
  return (
    <footer className="site-foot">
      <div className="foot-grid grid">
        <div>
          <button className="lp-brand" onClick={() => visit('lp-top')}>
            <img src="/glitch-mono.png" alt="" />
            Glitch
          </button>
          <p>Break the limits. Build your own.</p>
          <button className="motion-toggle" onClick={toggle}>
            {off ? <CirclePlay size={16} /> : <CirclePause size={16} />}
            {off ? 'Enable motion' : 'Pause motion'}
          </button>
        </div>
        <div>
          <strong>Product</strong>
          <button onClick={() => visit('lp-controls')}>Dashboard preview</button>
          <button onClick={() => visit('lp-guard')}>Moderation</button>
          <button onClick={() => visit('lp-demos')}>Discord demos</button>
          <button onClick={() => visit('lp-commands')}>Commands</button>
          <button onClick={() => visit('lp-build')}>Feature builder</button>
        </div>
        <div>
          <strong>Workspace</strong>
          <button onClick={() => open('home')}>Dashboard</button>
          <button onClick={() => open('rewards')}>Theme shop</button>
          <button onClick={() => open('rewards')}>Leaderboard</button>
        </div>
        <div>
          <strong>Resources</strong>
          <button onClick={() => visit('lp-free')}>Free plan</button>
          <button onClick={() => visit('lp-game')}>Games</button>
          <button onClick={() => visit('lp-faq')}>FAQ</button>
          <a href="https://github.com/merodev-coder/Glitch#readme" target="_blank" rel="noreferrer">
            Documentation <ExternalLink size={13} />
          </a>
          <a href="https://github.com/merodev-coder/Glitch/issues" target="_blank" rel="noreferrer">
            Report an issue <ExternalLink size={13} />
          </a>
        </div>
      </div>
      <div className="foot-fine">
        <span>© {new Date().getFullYear()} Glitch</span>
        <span>Independent of Discord.</span>
        <button onClick={() => visit('lp-top')}>
          Back to top <ArrowUp size={15} />
        </button>
      </div>
    </footer>
  )
}
