import { useRef, useState, useEffect } from 'react'
import { ArrowDown, ArrowUpRight, Lightbulb, Menu, MessageSquare, Play, X } from 'lucide-react'
import { templates } from '../templates'
import { run, type Effect } from '../flow'
import './landing.css'
import { Signal, Explorer, LevelDemo } from './Signal'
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

const suggest = templates.find((template) => template.id === 'suggest')!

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
  useEffect(() => {
    const els = document.querySelectorAll('.glitch-landing main>section:not(.lp-hero)')
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('entered')
            observer.unobserve(e.target)
          }
        }),
      { rootMargin: '0px 0px 50px' },
    )
    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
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
        className="lp-header grid"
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
            <path d="M20.3 4.4A19 19 0 0 0 15.6 3l-.6 1.3a17 17 0 0 0-6 0L8.4 3a19 19 0 0 0-4.7 1.4C.8 8.6.1 12.6.5 16.6a19 19 0 0 0 5.9 3l1.2-2-1.9-.9.5-.4a13 13 0 0 0 11.6 0l.5.4-1.9.9 1.2 2a19 19 0 0 0 5.9-3c.4-4-.3-8-3.2-12.2ZM8.2 14.5c-2.6 0-2.6-4.6 0-4.6s2.6 4.6 0 4.6Zm7.6 0c-2.6 0-2.6-4.6 0-4.6s2.6 4.6 0 4.6Z" />
          </svg>
          {login ? 'Dashboard' : 'Sign in with Discord'}
        </button>
      </header>
      <main>
        <section className="lp-hero">
          <div className="atmosphere" aria-hidden="true">
            {Array.from({ length: 48 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 41.7) % 100) + '%',
                  top: ((i * 23.47) % 100) + '%',
                  animationDelay: -i * 0.37 + 's',
                }}
              />
            ))}
          </div>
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
          <Signal paused={off} />
          <button className="down" onClick={() => visit('lp-demos')} aria-label="Explore Glitch">
            <ArrowDown size={18} />
          </button>
        </section>
        <Showcase
          choose={(id) =>
            open(
              'builder',
              templates.find((t) => t.id === id),
            )
          }
        />
        <Explorer />
        <section id="lp-levels" className="lp-section grid" tabIndex={-1}>
          <LevelDemo />
          <div>
            <span className="eyebrow">03 / Levels & themes</span>
            <h2>Reward your regulars.</h2>
            <p>
              Turn chat activity into XP. Members climb the leaderboard and spend points on dashboard
              themes.
            </p>
            <button className="lp-link" onClick={() => open('rewards')}>
              Explore rewards <ArrowUpRight />
            </button>
          </div>
        </section>
        <section id="lp-build" className="lp-section grid" tabIndex={-1}>
          <div>
            <span className="eyebrow">04 / No-code workflows</span>
            <h2>Build a suggestion box.</h2>
            <p>
              Connect a trigger to an action, then test the result. Turn a member’s idea into a Discord
              message.
            </p>
            <button className="lp-link" onClick={() => open('builder', suggest)}>
              Open the builder <ArrowUpRight />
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
