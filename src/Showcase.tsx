import { useState } from 'react'
import {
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
    text: 'Collect an idea, add a vote and confirm delivery in a private reply.',
  },
]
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
        <div className="chat-window">
          <img
            key={demo.id}
            loading="lazy"
            src={'/' + demo.id + '.png'}
            width={1672}
            height={941}
            alt={demo.title + ' · Discord illustration'}
          />
        </div>
        <figcaption>
          <span>
            <small>Illustrative preview</small>
            {demo.text}
          </span>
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
        <span className="eyebrow">05 / FAQ</span>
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
            <img src="/avatar.png" alt="" />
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
