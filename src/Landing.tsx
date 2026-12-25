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

type LandingProps = {
  open: (page: 'home' | 'library' | 'builder' | 'help', template?: (typeof templates)[number]) => void
  invite?: string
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
  const matches = commands.filter(({ name, description }) =>
    `${name} ${description}`.toLowerCase().includes(needle),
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
        {matches.slice(0, needle ? matches.length : 3).map(({ name, description, template }, i) => {
          const Icon = [Slash, MessageSquare, Sparkles][i % 3]
          return (
            <button
              key={template.id}
              type="button"
              className="lp-result lp-glass"
              aria-label={`Open /${name} in builder`}
              onClick={() => open('builder', template)}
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

export default function Landing({ open, invite }: LandingProps) {
  const [menu, setMenu] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  function visit(id: string) {
    setMenu(false)
    const target = document.getElementById(id)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }

  return (
    <div className="glitch-landing">
      <header
        className="lp-header"
        id="lp-top"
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
          <button onClick={() => visit('lp-commands')}>Commands</button>
          <button onClick={() => visit('lp-build')}>How it works</button>
          <button onClick={() => open('help')}>Docs</button>
          <button className="lp-mobile" onClick={() => open('home')}>
            Dashboard
          </button>
        </nav>
        <button className="lp-shortcut lp-glass" onClick={() => open(invite ? 'home' : 'builder')}>
          {invite ? 'Dashboard' : 'Builder'} <ArrowUpRight size={16} />
        </button>
      </header>
      <main>
        <section className="lp-hero">
          <h1>
            Break the limits.
            <br />
            Build your own.
          </h1>
          <p>Pick ready-made commands or create your own for Discord.</p>
          {invite ? (
            <a className="lp-cta" href={invite} target="_blank" rel="noreferrer">
              Add to Discord <ArrowUpRight />
            </a>
          ) : (
            <button className="lp-cta" onClick={() => open('home')}>
              Open dashboard <ArrowUpRight />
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
        <section id="lp-commands" className="lp-section" tabIndex={-1}>
          <div>
            <h2>Explore commands</h2>
            <p>
              Pick a command to open it in the builder. Keep it as is or change how it works for your
              server.
            </p>
            <button className="lp-link" onClick={() => open('library')}>
              Browse the library <ArrowRight />
            </button>
          </div>
          <CommandPicker open={open} />
        </section>
        <section id="lp-build" className="lp-section" tabIndex={-1}>
          <div>
            <h2>Build your own</h2>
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
      </main>
      <footer className="lp-footer">
        <button onClick={() => visit('lp-top')}>Glitch</button>
        <button onClick={() => open('help')}>Docs</button>
        <button onClick={() => open('home')}>Dashboard</button>
      </footer>
    </div>
  )
}
