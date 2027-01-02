import { embedded, request } from './game-client'
import { restoreSession } from './restore-session'
import { Mark } from './Pixel'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, lazy, Suspense } from 'react'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './glass.css'
import './base.css'
import Landing from './Landing'
import Setup from './Setup'
import { workspace, uid, type Page, type Workspace, type Update } from './model'
import type { Flow } from '../flow'
import { templates } from '../templates'
import type { Session } from '../auth'
import Rewards from './Rewards'
import './rewards.css'
function onTheme(id: string) {
  document.documentElement.dataset.theme = id
}
const Dashboard = lazy(() => import('./Dashboard'))
const Builder = lazy(() => import('./Builder'))

function App() {
  const [page, navigate] = useState<Page>('site')
  const [data, load] = useState<Workspace>()
  const [draft, set] = useState<Flow>()
  const [setup, show] = useState(false)
  const [error, report] = useState('')
  const [user, session] = useState<Session>({ owner: false, authenticated: false, configured: false })
  const [offline, setOffline] = useState(false)
  const [pending, setPending] = useState(true)
  const [info, explain] = useState(['#auth-error', '#discord-setup'].includes(location.hash))
  async function logout() {
    try {
      const res = await fetch('/auth/logout', { method: 'POST' })
      if (!res.ok) throw new Error()
      location.replace('/')
    } catch {
      report('Could not log out. Please try again before leaving this device.')
    }
  }
  async function refresh() {
    const next = await workspace()
    load(next)
    report('')
  }
  useEffect(() => {
    const controller = new AbortController()
    async function init() {
      const me = await restoreSession(controller.signal)
      session(me)
      if (me.owner) {
        try {
          await refresh()
        } catch {
          report('Your workspace is unavailable. Reload to try again.')
        }
      }
      setPending(false)
      if (me.authenticated || me.owner) {
        if (location.hash === '#dashboard') {
          navigate(me.owner ? 'home' : 'rewards')
          history.replaceState(null, '', '/')
        }
        const response = await fetch(
          '/api/rewards',
          me.authenticated
            ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'daily' }),
              }
            : {},
        ).catch(() => null)
        if (response?.ok) {
          const theme = (await response.json().catch(() => null))?.profile?.theme
          if (theme) onTheme(theme)
        }
      }
    }
    init()
      .catch(() => {
        if (controller.signal.aborted) return
        setOffline(true)
        report('We couldn’t check your saved login. Reload to try again.')
      })
      .finally(() => setPending(false))
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!offline) return
    const retry = () => location.reload()
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [offline])
  function closeInfo() {
    explain(false)
    if (info && ['#discord-setup', '#auth-error'].includes(location.hash))
      history.replaceState(null, '', location.pathname + location.search)
  }
  function signIn() {
    if (pending) return
    if (offline) return location.reload()
    if (user.configured) location.assign('/auth/discord')
    else explain(true)
  }
  function open(next: Page, flow?: Flow) {
    if (pending && next !== 'site') return
    if (next !== 'site' && !user?.owner) {
      if (!user?.authenticated) return signIn()
      next = 'rewards'
      flow = undefined
    }
    if (next === 'builder' && !flow) {
      show(true)
      return
    }
    show(false)
    set(flow && templates.includes(flow) ? { ...flow, id: uid(), enabled: true } : flow)
    navigate(next)
    window.scrollTo(0, 0)
  }
  async function update(change: Update) {
    const next = await workspace({ ...change, revision: data!.revision })
    load(next)
  }
  return (
    <Suspense fallback={<div className="loading">Opening Glitch…</div>}>
      {error && (
        <div role="alert" className="service-warning">
          {error}{' '}
          <button className="btn" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
      {page === 'site' ? (
        <Landing
          open={open}
          invite={data?.bot.invite}
          pending={pending}
          offline={offline}
          login={user.login}
          signIn={signIn}
          signedOut={!user.owner && !user.authenticated}
        />
      ) : !data ? (
        <div className="dashboard">
          <div className="workarea">
            <header className="row topbar">
              <button onClick={() => open('site')}>← Glitch</button>
              <div className="grow" />
              <a href="https://discord.com/app" target="_blank" rel="noreferrer">
                Open Discord ↗
              </a>
              <button className="btn" onClick={logout}>
                Log out
              </button>
            </header>
            <main>
              <Rewards onTheme={onTheme} />
            </main>
          </div>
        </div>
      ) : draft ? (
        <Builder
          key={draft.id}
          initial={draft}
          bot={data.bot}
          existing={data.flows.some((f) => f.id === draft.id)}
          save={(flow) => update({ flow })}
          back={() => open('features')}
        />
      ) : (
        <Dashboard
          page={page}
          data={data}
          open={open}
          update={update}
          refresh={refresh}
          onTheme={onTheme}
          signOut={user.authenticated ? logout : undefined}
        />
      )}
      {setup && <Setup start={(flow) => open('builder', flow)} cancel={() => show(false)} />}
      {info && (
        <dialog
          className="modal"
          aria-label="Discord sign-in"
          ref={(node) => {
            if (node && !node.open) node.showModal()
          }}
          onCancel={closeInfo}
        >
          <div className="auth-brand">
            <Mark /> Discord sign-in
          </div>
          <h2>
            {offline
              ? 'Sign-in is temporarily unavailable'
              : location.hash === '#discord-setup'
                ? 'Discord sign-in is not enabled'
                : user.configured
                  ? 'Sign-in did not finish'
                  : 'Connect Discord sign-in'}
          </h2>
          <p>
            {offline
              ? 'Glitch could not load your session. Wait a moment and reload the page.'
              : user.configured
                ? location.hash === '#discord-setup'
                  ? 'The server owner needs to enable Discord in Supabase Authentication.'
                  : 'Check that you belong to this Discord server and try again.'
                : 'This instance needs Supabase Auth with the Discord provider. The owner can find the required settings in the setup guide.'}
          </p>
          <div className="row wrap">
            <button className="btn" autoFocus onClick={closeInfo}>
              Close
            </button>
            {offline ? (
              <button className="btn primary" onClick={() => location.reload()}>
                Reload
              </button>
            ) : (
              <a
                className="btn"
                target="_blank"
                rel="noreferrer"
                href="https://github.com/merodev-coder/Glitch#discord-sign-in-and-online-storage"
              >
                Setup guide ↗
              </a>
            )}
            {user.owner && (
              <button
                className="btn primary"
                onClick={() => {
                  closeInfo()
                  open('home')
                }}
              >
                Local dashboard
              </button>
            )}
            {user.configured && (
              <button className="btn primary" onClick={signIn}>
                Try again
              </button>
            )}
          </div>
        </dialog>
      )}
    </Suspense>
  )
}
const Land = lazy(() => import('./land/Land'))
const Club = lazy(() => import('./velvet/VelvetApp'))
const query = new URLSearchParams(location.search)
if (location.hash === '#dashboard') {
  const destination = sessionStorage.getItem('returnVelvet')
    ? 'velvet'
    : sessionStorage.getItem('returnLand')
      ? 'land'
      : null
  if (destination) {
    sessionStorage.removeItem('returnVelvet')
    sessionStorage.removeItem('returnLand')
    history.replaceState(null, '', '/?' + destination)
    query.set(destination, '')
  }
}
function Activity() {
  const [game, set] = useState<'land' | 'velvet' | 'pick' | null>(
    query.has('velvet') ? 'velvet' : query.has('land') ? 'land' : null,
  )
  useEffect(() => {
    if (game) return
    let alive = true
    async function launch() {
      const instance = query.get('instance_id')
      if (embedded && instance) {
        // The iframe sometimes opens before Discord completes the button callback.
        try {
          for (const pause of [0, 350, 850]) {
            if (pause) await new Promise((r) => setTimeout(r, pause))
            if (!alive) return
            const { game } = await request<{ game: string }>('activity', { instance })
            if (game === 'velvet' || game === 'land') {
              if (alive) set(game)
              return
            }
          }
        } catch {}
      }
      if (alive) set('pick')
    }
    void launch()
    return () => {
      alive = false
    }
  }, [game])
  const loading = (
    <div
      style={{
        background: '#100e16',
        color: '#f0d9b6',
        height: '100dvh',
        display: 'grid',
        placeContent: 'center',
        gap: 20,
        textAlign: 'center',
      }}
    >
      {game === 'pick' ? (
        <>
          <strong>Choose a Glitch activity</strong>
          <button onClick={() => set('velvet')}>Velvet Signal</button>
          <button onClick={() => set('land')}>Glitch Land</button>
        </>
      ) : (
        'Opening Glitch…'
      )}
    </div>
  )
  return (
    <Suspense fallback={loading}>
      {game === 'velvet' ? <Club /> : game === 'land' ? <Land /> : loading}
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(
  query.has('velvet') || query.has('land') || query.has('frame_id') ? <Activity /> : <App />,
)
