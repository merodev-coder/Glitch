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
const Dashboard = lazy(() => import('./Dashboard'))
const Builder = lazy(() => import('./Builder'))

function App() {
  const [page, navigate] = useState<Page>('site')
  const [data, load] = useState<Workspace>()
  const [draft, set] = useState<Flow>()
  const [setup, show] = useState(false)
  const [error, report] = useState('')
  async function refresh() {
    const next = await workspace()
    load(next)
    report('')
  }
  useEffect(() => {
    refresh().catch(() => report('Could not reach your local workspace. Start Glitch and reload.'))
  }, [])
  function open(next: Page, flow?: Flow) {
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
  if (!data)
    return (
      <div className="loading">
        {error || 'Opening Glitch…'}
        {error && (
          <button className="btn" onClick={() => location.reload()}>
            Reload
          </button>
        )}
      </div>
    )
  return (
    <Suspense fallback={<div className="loading">Opening Glitch…</div>}>
      {page === 'site' ? (
        <Landing open={open} invite={data.bot.invite} />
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
        <Dashboard page={page} data={data} open={open} update={update} refresh={refresh} />
      )}
      {setup && <Setup start={(flow) => open('builder', flow)} cancel={() => show(false)} />}
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
