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
    async function init() {
      let res = await fetch('/api/session', { cache: 'no-store' })
      for (const delay of [800, 1800, 3500]) {
        if (res.status !== 503) break
        await new Promise((done) => setTimeout(done, delay))
        res = await fetch('/api/session', { cache: 'no-store' })
      }
      if (!res.ok) throw new Error()
      const me: Session = await res.json()
      session(me)
      if (me.owner) await refresh()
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
        )
        if (response.ok) onTheme((await response.json()).profile.theme)
      }
    }
    init()
      .catch(() => {
        setOffline(true)
        report('Glitch could not reach the server. Wait a moment and reload.')
      })
      .finally(() => setPending(false))
  }, [])
  function closeInfo() {
    explain(false)
    if (info && ['#discord-setup', '#auth-error'].includes(location.hash))
      history.replaceState(null, '', location.pathname + location.search)
  }
  function signIn() {
    if (pending) return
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
const query = new URLSearchParams(location.search)
if (location.hash === '#dashboard' && sessionStorage.getItem('returnLand')) {
  sessionStorage.removeItem('returnLand')
  history.replaceState(null, '', '/?land')
  query.set('land', '')
}
createRoot(document.getElementById('root')!).render(
  query.has('land') || query.has('frame_id') ? (
    <Suspense fallback="Loading Glitch Land…">
      <Land />
    </Suspense>
  ) : (
    <App />
  ),
)
