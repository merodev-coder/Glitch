import { Controls, GuardDemo, GameDemo, FreePlan } from './Tour'
import { useChapterScroll } from './useChapterScroll'
import { useRef, useState, useEffect } from 'react'
import { ChevronRight, ArrowUpRight, Lightbulb, Menu, MessageSquare, Play, X } from 'lucide-react'
import { templates } from '../templates'
import { run, type Effect } from '../flow'
import './landing.css'
import { Signal, Explorer, LevelDemo } from './Signal'
import { Footer, Questions, Showcase } from './Showcase'
import './site.css'
import { Title, Mark } from './Pixel'

type LandingProps = {
  open: (
    page: 'home' | 'library' | 'builder' | 'help' | 'rewards' | 'commands',
    template?: (typeof templates)[number],
  ) => void
  invite?: string
  login?: string
  signIn: () => void
  pending: boolean
  offline: boolean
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
          <img width="36" height="36" src="/glitch-mono.png" alt="" />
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

export default function Landing({
  open,
  invite,
  login,
  signIn,
  signedOut,
  pending,
  offline,
}: LandingProps) {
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
  const stopScroll = useChapterScroll(off)
  const [menu, setMenu] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  function visit(id: string) {
    stopScroll.current()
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
          <Mark />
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
          <button onClick={() => visit('lp-demos')}>Features</button>
          <button onClick={() => visit('lp-commands')}>Commands</button>
          <button onClick={() => visit('lp-levels')}>Rewards</button>
          <button onClick={() => visit('lp-build')}>Workflows</button>
          <button onClick={() => location.assign('/?land')}>Land</button>
          <button onClick={() => visit('lp-faq')}>FAQ</button>
        </nav>
        <button className="lp-shortcut" disabled={pending} onClick={login ? () => open('home') : signIn}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.3 4.4A19 19 0 0 0 15.6 3l-.6 1.3a17 17 0 0 0-6 0L8.4 3a19 19 0 0 0-4.7 1.4C.8 8.6.1 12.6.5 16.6a19 19 0 0 0 5.9 3l1.2-2-1.9-.9.5-.4a13 13 0 0 0 11.6 0l.5.4-1.9.9 1.2 2a19 19 0 0 0 5.9-3c.4-4-.3-8-3.2-12.2ZM8.2 14.5c-2.6 0-2.6-4.6 0-4.6s2.6 4.6 0 4.6Zm7.6 0c-2.6 0-2.6-4.6 0-4.6s2.6 4.6 0 4.6Z" />
          </svg>
          {pending
            ? 'Checking session…'
            : login
              ? 'Dashboard'
              : offline
                ? 'Retry connection'
                : 'Sign in with Discord'}
        </button>
      </header>
      <main>
        <section className="lp-hero">
          <div className="raster top" aria-hidden="true" />
          <div className="raster bottom" aria-hidden="true" />
          <Title />
          <div className="intro">
            <p>
              Your Discord bot, your rules. Run the chat, reward regulars and build commands for free.
            </p>
            <div className="actions">
              {invite ? (
                <a className="lp-cta" href={invite} target="_blank" rel="noreferrer">
                  Add to Discord <ArrowUpRight />
                </a>
              ) : (
                <button className="lp-cta" onClick={() => open('home')}>
                  {signedOut ? 'Get started' : 'Open dashboard'} <ArrowUpRight />
                </button>
              )}
              <button className="down" onClick={() => visit('lp-demos')}>
                See how it works <ChevronRight size={17} />
              </button>
            </div>
            <div className="tour-links">
              <button onClick={() => visit('lp-controls')}>Dashboard preview</button>
              <button onClick={() => visit('lp-free')}>Free plan</button>
            </div>
          </div>
          <Signal paused={off} />
        </section>
        <Showcase
          choose={(id) =>
            open(
              'builder',
              templates.find((t) => t.id === id),
            )
          }
        />
        <Controls />
        <GuardDemo />
        <Explorer />
        <section id="lp-levels" className="lp-section grid" tabIndex={-1}>
          <div>
            <span className="eyebrow">05 / Levels & themes</span>
            <h2>Reward your regulars.</h2>
            <p>
              Turn chat activity into XP. Members climb the leaderboard and spend points on dashboard
              themes.
            </p>
            <button className="lp-link" onClick={() => open('rewards')}>
              Explore rewards <ArrowUpRight />
            </button>
          </div>
          <LevelDemo />
        </section>
        <section id="lp-build" className="lp-section grid" tabIndex={-1}>
          <div>
            <span className="eyebrow">06 / No-code workflows</span>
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
        <GameDemo />
        <FreePlan start={() => open('home')} />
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
