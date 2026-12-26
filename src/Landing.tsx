import { useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Lightbulb,
  Menu,
  MessageSquare,
  Play,
  Search,
  Slash,
  Sparkles,
  X,
} from 'lucide-react'
import { templates } from '../templates'
import { run, type Effect } from '../flow'
import './landing.css'
import { directory } from '../directory'
import { Footer, Questions, Showcase } from './Showcase'
import './site.css'
import './hero-motion.css'

type LandingProps = {
  open: (
    page: 'home' | 'library' | 'builder' | 'help' | 'rewards' | 'commands',
    template?: (typeof templates)[number],
  ) => void
  invite?: string
  login?: string
  signIn: () => void
  signedOut: boolean
}

const commands = templates.flatMap((template) => {
  const trigger = template.nodes.find((node) => node.type === 'command')
  if (!trigger) return []
  const { name, description } = trigger.data
  return [{ template, name, description }]
})
const suggest = templates.find((template) => template.id === 'suggest')!

function CommandPicker({ open }: Pick<LandingProps, 'open'>) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase().replace(/^\//, '')
  const matches = [...commands, ...directory.map((entry) => ({ ...entry, template: undefined }))].filter(
    ({ name, description }) => `${name} ${description}`.toLowerCase().includes(needle),
  )

  return (
    <div className="lp-picker">
      <label className="lp-search lp-glass">
        <Search size={19} />
        <input
          type="search"
          aria-label="Search commands"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search commands…"
        />
      </label>
      <div className="lp-results">
        {matches.map(({ name, description, template }, i) => {
          const Icon = [Slash, MessageSquare, Sparkles][i % 3]
          return (
            <button
              key={template?.id || name}
              type="button"
              className="lp-result lp-glass"
              aria-label={`Open /${name} in ${template ? 'builder' : 'library'}`}
              onClick={() => (template ? open('builder', template) : open('commands'))}
            >
              <span className="lp-tile">
                <Icon size={20} />
              </span>
              <span>
                <strong>/{name}</strong>
                <small>{description}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          )
        })}
        {!matches.length && <p role="status">No match. Try a different name or description.</p>}
      </div>
    </div>
  )
}

function SuggestionDemo() {
  const [idea, setIdea] = useState('Let’s host a game night!')
  const [preview, setPreview] = useState<Effect[] | null>(null)
  return (
    <form
      className="lp-demo lp-glass"
      onSubmit={(event) => {
        event.preventDefault()
        setPreview(
          preview
            ? null
            : run(suggest, {
                user: '@Ada',
                server: 'Studio',
                text: idea.trim(),
                channel: 'general',
              }),
        )
      }}
    >
      <div className="lp-demo-title">
        <Lightbulb size={20} />
        <strong>/suggest</strong>
        <span>Local preview</span>
      </div>
      <label>
        Your suggestion
        <input
          required
          maxLength={120}
          placeholder="Try a new idea…"
          value={idea}
          onChange={(event) => {
            setIdea(event.target.value)
            setPreview(null)
          }}
        />
      </label>
      {preview ? (
        <div className="lp-reply" role="status">
          <img width="36" height="36" src="/avatar.png" alt="" />
          <div>
            <strong>Glitch</strong>
            <p>
              {preview.find((effect) => effect.type === 'send')?.message.replace(/\*\*(.+?)\*\*/, '$1')}
            </p>
            {preview
              .filter((effect) => effect.type === 'react')
              .map((effect) => effect.message)
              .join(' ')}
          </div>
        </div>
      ) : (
        <div className="lp-message">
          <MessageSquare size={17} /> Send to #suggestions
          <code>
            New suggestion from <b>{'{user}'}</b>
            <br />
            <b>{'{option.suggestion}'}</b>
          </code>
        </div>
      )}
      <button className="lp-try" type="submit" disabled={!idea.trim()}>
        {preview ? (
          'Show template'
        ) : (
          <>
            <Play size={15} /> Test command
          </>
        )}
      </button>
    </form>
  )
}

export default function Landing({ open, invite, login, signIn, signedOut }: LandingProps) {
  const [off, motion] = useState(
    () =>
      localStorage.getItem('glitch-motion') === 'off' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [menu, setMenu] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  function visit(id: string) {
    setMenu(false)
    const target = document.getElementById(id)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({
      behavior: off ? 'instant' : 'smooth',
      block: 'start',
    })
  }

  return (
    <div className={'glitch-landing' + (off ? ' motion-off' : '')}>
      <div id="lp-top" tabIndex={-1} />
      <header
        className="lp-header"
        tabIndex={-1}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false)
        }}
        onKeyDown={(event) => {
          if (menu && event.key === 'Escape') {
            setMenu(false)
            toggle.current?.focus()
          }
        }}
      >
        <div className="lp-brand">
          <img src="/avatar.png" alt="" />
          Glitch
        </div>
        <button
          className="lp-toggle lp-glass"
          ref={toggle}
          aria-controls="lp-nav"
          aria-label={menu ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav id="lp-nav" className="lp-nav lp-glass" data-open={menu} aria-label="Site">
          <button onClick={() => visit('lp-demos')}>Overview</button>
          <button onClick={() => visit('lp-commands')}>Commands</button>
          <button onClick={() => visit('lp-levels')}>Rewards</button>
          <button onClick={() => visit('lp-build')}>Workflows</button>
          <button onClick={() => visit('lp-faq')}>FAQ</button>
        </nav>
        <button className="lp-shortcut" onClick={login ? () => open('home') : signIn}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58v-2.24c-3.34.72-4.04-1.42-4.04-1.42-.54-1.39-1.33-1.76-1.33-1.76-1.09-.74.09-.73.09-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49.99.11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.4 11.4 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18a4.64 4.64 0 0 1 1.24 3.22c0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.32c0 .32.22.7.83.58A12.01 12.01 0 0 0 24 12.5C24 5.87 18.63.5 12 .5Z" />
          </svg>
          {login ? 'Dashboard' : 'Sign in with GitHub'}
        </button>
      </header>
      <main>
        <section className="lp-hero">
          <h1>
            <span className="lp-line" data-text="Break the limits.">
              Break the limits.
            </span>
            <br />
            <span className="lp-line" data-text="Build your own.">
              Build your own.
            </span>
          </h1>
          <p>Your Discord bot. Your rules, roles and rewards.</p>
          {invite ? (
            <a className="lp-cta" href={invite} target="_blank" rel="noreferrer">
              Add to Discord <ArrowUpRight />
            </a>
          ) : (
            <button className="lp-cta" onClick={() => open('home')}>
              {signedOut ? 'Get started' : 'Open dashboard'} <ArrowUpRight />
            </button>
          )}
          <div
            className="lp-art"
            role="img"
            aria-label="A robot and a human reaching towards Glitch, a glowing pixel hood."
          >
            <div className="lp-hood" />
            <div className="lp-hands" />
          </div>
        </section>
        <Showcase
          choose={(id) =>
            open(
              'builder',
              templates.find((t) => t.id === id),
            )
          }
        />
        <section id="lp-commands" className="lp-section" tabIndex={-1}>
          <div>
            <span className="eyebrow">{directory.length} built-in commands</span>
            <h2>Choose what stays on.</h2>
            <p>
              Run a poll, keep a private moderation log or host a game night. Switch individual commands
              or entire categories on and off.
            </p>
            <button className="lp-link" onClick={() => open('commands')}>
              Browse the library <ArrowRight />
            </button>
          </div>
          <CommandPicker open={open} />
        </section>
        <section id="lp-levels" className="lp-section" tabIndex={-1}>
          <div className="level-art">
            <span>Nova · Example profile</span>
            <div>
              <img loading="lazy" src="/avatar.png" alt="" />
              <strong>Level 5</strong>
            </div>
            <progress value="60" max="100" />
            <small>560 XP · 40 XP to level 6</small>
            <b>+100 milestone points</b>
          </div>
          <div>
            <span className="eyebrow">Levels & themes</span>
            <h2>Give regulars something to show for it.</h2>
            <p>
              Turn chat activity into XP. Members climb the leaderboard and spend points on dashboard
              themes.
            </p>
            <button className="lp-link" onClick={() => open('rewards')}>
              Explore rewards <ArrowRight />
            </button>
          </div>
        </section>
        <section id="lp-build" className="lp-section" tabIndex={-1}>
          <div>
            <span className="eyebrow">No-code workflows</span>
            <h2>Make it yours.</h2>
            <p>
              Connect a trigger to an action, then test the result. Try turning a member’s idea into a
              Discord message.
            </p>
            <button className="lp-link" onClick={() => open('builder', suggest)}>
              Open the builder <ArrowRight />
            </button>
          </div>
          <SuggestionDemo />
        </section>
        <Questions />
      </main>
      <Footer
        visit={visit}
        open={open}
        off={off}
        toggle={() => {
          localStorage.setItem('glitch-motion', off ? 'on' : 'off')
          motion(!off)
        }}
      />
    </div>
  )
}
