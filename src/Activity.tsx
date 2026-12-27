import { useState } from 'react'
import { Activity as Pulse, CheckCircle2, CircleX, ArrowRight } from 'lucide-react'
import type { Workspace } from './model'
export default function Activity({ data, more }: { data: Workspace; more?: () => void }) {
  const [hours, range] = useState(24)
  const now = Date.now()
  const runs = data.runs.filter((r) => r.at > now - hours * 3600000)
  const success = runs.filter((r) => r.ok).length
  const buckets = Array.from(
    { length: 24 },
    (_, i) => runs.filter((r) => Math.floor((now - r.at) / (hours * 150000)) === 23 - i).length,
  )
  const max = Math.max(1, ...buckets)
  return (
    <section className="activity">
      <div className="row spread">
        <h2>Activity</h2>
        <select aria-label="Date range" value={hours} onChange={(e) => range(Number(e.target.value))}>
          <option value={24}>Last 24 hours</option>
          <option value={168}>Last 7 days</option>
          <option value={720}>Last 30 days</option>
        </select>
      </div>
      <div className="stats">
        <div className="panel chart">
          <div className="row spread">
            Discord runs
            <Pulse />
          </div>
          <strong>{runs.length.toLocaleString()}</strong>
          <div className="plot">
            {buckets.map((v, i) => (
              <span key={i} style={{ height: (v / max) * 100 + '%' }} title={v + ' runs'} />
            ))}
            {!runs.length && (
              <small>
                {data.bot.connected ? 'No runs in this period' : 'Connect Discord to see runs'}
              </small>
            )}
          </div>
        </div>
        <div className="panel counts">
          <div>
            <small>Enabled features</small>
            <strong>
              {data.flows.filter((f) => f.enabled).length}
              <small> / {data.flows.length}</small>
            </strong>
          </div>
          <div>
            <small>Successful</small>
            <strong>{success}</strong>
          </div>
          <div>
            <small>Failed</small>
            <strong>{runs.length - success}</strong>
          </div>
          {more && (
            <button className="row" onClick={more}>
              View run history <ArrowRight />
            </button>
          )}
        </div>
      </div>
      {!more && (
        <>
          <h3>Run history</h3>
          <p>The last 5,000 Discord runs are kept locally. Test runs stay in the editor.</p>
          {!runs.length && <p>No Discord runs to show.</p>}
          {runs.map((r, i) => (
            <div className="row log" key={i}>
              {r.ok ? <CheckCircle2 color="currentColor" /> : <CircleX color="currentColor" />}
              {data.flows.find((f) => f.id === r.id)?.name || 'Removed feature'}
              <div className="grow" />
              <small>
                {r.ok ? 'Success' : 'Failed'} · {new Date(r.at).toLocaleString()}
              </small>
            </div>
          ))}
        </>
      )}
    </section>
  )
}
