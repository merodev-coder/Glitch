import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Gift,
  Link2,
  Mail,
  Palette,
  RefreshCw,
  Trophy,
} from 'lucide-react'
import { rules, themes, type Entry, type Profile, type Theme } from '../progression/model'
import './rewards.css'

type Snapshot = {
  profile: Profile
  entries: Entry[]
  page: number
  linked: boolean
  email: boolean
  login: boolean
  earned?: number
}
type RequestBody =
  | { action: 'buy' | 'equip'; sku: string }
  | { action: 'link'; code: string }
  | { action: 'daily' | 'email' }
type Submit = (body: RequestBody) => Promise<boolean>
type Props = { onTheme: (id: string) => void }
const count = new Intl.NumberFormat('en').format

function Progress({ profile: p }: { profile: Profile }) {
  const progress = p.xp % rules.xpPerLevel
  const milestone = p.level + rules.milestoneEvery - (p.level % rules.milestoneEvery)
  return (
    <section className="rewards-profile" aria-label="Your progress">
      <div className="row rewards-member">
        <img src="/avatar.png" width="52" height="52" alt="" />
        <div>
          <h2>{p.name}</h2>
          <small>
            {p.rank ? 'Rank #' + count(p.rank) : 'Unranked'} · {count(p.xp)} XP
          </small>
        </div>
      </div>
      <div className="rewards-track">
        <div className="row spread">
          <strong>Level {p.level}</strong>
          <small>
            {progress} / {rules.xpPerLevel} XP
          </small>
        </div>
        <progress max={rules.xpPerLevel} value={progress} aria-label="XP toward next level" />
        <small>
          Level {milestone} unlocks {rules.milestoneBonus} bonus points.
        </small>
      </div>
      <div className="rewards-balance">
        <small>Available points</small>
        <strong className="row">
          <Coins />
          {count(p.points)}
        </strong>
      </div>
    </section>
  )
}

function ThemePreview({ item }: { item: Theme }) {
  const [background, a, b] = item.colors
  return (
    <div
      className="rewards-preview"
      style={{ backgroundColor: background, '--swatch-a': a, '--swatch-b': b } as CSSProperties}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
    </div>
  )
}

function Shop({ profile, busy, submit }: { profile?: Profile; busy: boolean; submit: Submit }) {
  const [confirm, choose] = useState('')
  return (
    <section aria-labelledby="theme-shop-title">
      <h2 className="row" id="theme-shop-title">
        <Palette />
        Theme shop
      </h2>
      <p>Spend points on a new dashboard palette.</p>
      {themes.map((item) => {
        const owned = profile?.owned.includes(item.id) || !item.price
        const active = profile?.theme === item.id
        const missing = Math.max(0, item.price - (profile?.points || 0))
        const confirming = confirm === item.id && !owned
        return (
          <div key={item.id} className="rewards-theme">
            <ThemePreview item={item} />
            <div>
              <strong>{item.name}</strong>
              <small>{active ? 'Current theme' : owned ? 'Owned' : count(item.price) + ' points'}</small>
            </div>
            {active ? (
              <span className="row equipped">
                <Check />
                Active
              </span>
            ) : owned ? (
              <button
                className="btn"
                disabled={busy || !profile}
                onClick={() => submit({ action: 'equip', sku: item.id })}
                aria-label={'Apply ' + item.name}
              >
                Apply
              </button>
            ) : confirming ? (
              <button className="btn" onClick={() => choose('')} disabled={busy}>
                Cancel
              </button>
            ) : (
              <button
                className="btn"
                disabled={busy || !profile || !!missing}
                aria-label={'Unlock ' + item.name}
                onClick={() => choose(item.id)}
              >
                {missing && profile ? count(missing) + ' to go' : 'Unlock'}
              </button>
            )}
            {confirming && (
              <div className="row wrap spread rewards-confirm">
                <span>
                  Spend {item.price} points on {item.name}?
                </span>
                <button
                  className="btn primary"
                  disabled={busy || !profile || !!missing}
                  onClick={async () => {
                    if (await submit({ action: 'buy', sku: item.id })) choose('')
                  }}
                >
                  Confirm
                </button>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}

function Leaderboard({
  snapshot,
  busy,
  go,
}: {
  snapshot?: Snapshot
  busy: boolean
  go: (page: number) => void
}) {
  const { entries = [], profile, page = 1 } = snapshot || {}
  return (
    <section aria-labelledby="xp-board-title">
      <div className="row spread">
        <h2 className="row" id="xp-board-title">
          <Trophy />
          Leaderboard
        </h2>
        <button
          className="icon"
          aria-label="Refresh leaderboard"
          disabled={busy}
          onClick={() => go(page)}
        >
          <RefreshCw />
        </button>
      </div>
      <p>Members ranked by total server XP.</p>
      {entries.length > 0 ? (
        <div className="rewards-board">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Member</th>
                <th>Level</th>
                <th>XP</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row) => (
                <tr key={row.id} className={row.rank === profile?.rank ? 'self' : ''}>
                  <td>#{count(row.rank)}</td>
                  <th scope="row">
                    <span title={row.name}>{row.name}</span>
                    {row.rank === profile?.rank && <small> You</small>}
                  </th>
                  <td>{row.level}</td>
                  <td>{count(row.xp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rewards-empty">
          {busy
            ? 'Loading scores…'
            : !snapshot
              ? 'Connect to see member scores.'
              : page > 1
                ? 'You’ve reached the end.'
                : 'Start chatting in Discord to earn XP.'}
        </div>
      )}
      {(page > 1 || entries.length === 20) && (
        <div className="row spread rewards-pages">
          <button
            className="icon"
            aria-label="Previous leaderboard page"
            disabled={busy || page === 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <small>Page {page}</small>
          <button
            className="icon"
            aria-label="Next leaderboard page"
            disabled={busy || entries.length < 20}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}

function Account({ data, busy, submit }: { data: Snapshot; busy: boolean; submit: Submit }) {
  const [code, setCode] = useState('')
  return (
    <section className="rewards-account">
      {data.login && !data.linked && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit({ action: 'link', code: code.trim() })
          }}
        >
          <h3>Connect your Discord profile</h3>
          <p>
            Run <code>/link</code> in your server and enter the private code to combine your points and
            XP. This link is permanent.
          </p>
          <div className="row wrap">
            <input
              aria-label="Discord link code"
              autoComplete="off"
              required
              minLength={8}
              maxLength={8}
              placeholder="8-character code"
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
            />
            <button className="btn" disabled={busy || code.length !== 8}>
              <Link2 />
              Link Discord
            </button>
          </div>
        </form>
      )}
      <div className="row wrap spread">
        {data.linked && (
          <span className="row">
            <Check />
            Discord linked
          </span>
        )}
        {data.email && (
          <button className="btn" disabled={busy} onClick={() => submit({ action: 'email' })}>
            <Mail />
            Email me my progress
          </button>
        )}
      </div>
    </section>
  )
}

export default function Rewards({ onTheme }: Props) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [busy, setBusy] = useState(false)
  const [message, report] = useState('')
  const [error, warn] = useState('')
  const active = useRef<AbortController | null>(null)
  const p = snapshot?.profile
  async function request(page: number, body?: RequestBody) {
    if (active.current) return false
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    warn('')
    report('')
    try {
      const res = await fetch('/api/rewards' + (body ? '' : '?page=' + page), {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        ...(body
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
          : {}),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(typeof result === 'string' ? result : 'Unable to load rewards.')
      if (controller.signal.aborted) return false
      const data = result as Snapshot
      setSnapshot(data)
      onTheme(data.profile.theme)
      if (body?.action === 'buy') report('Theme unlocked. Choose Apply to use it.')
      else if (body?.action === 'equip') report('Dashboard theme updated.')
      else if (body?.action === 'link') report('Your Discord profile is linked.')
      else if (body?.action === 'email') report('Your progress email was requested.')
      else if (data.earned) report('Daily check-in earned you ' + count(data.earned) + ' points.')
      return true
    } catch (err) {
      if (!controller.signal.aborted)
        warn(
          err instanceof Error && !(err instanceof SyntaxError)
            ? err.message
            : 'Rewards are unavailable right now.',
        )
      return false
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy(false)
      }
    }
  }
  useEffect(() => {
    void request(1)
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [])
  const submit: Submit = (body) => request(1, body)
  return (
    <div className="rewards" aria-busy={busy}>
      <div className="row spread wrap">
        <h1>Rewards</h1>
        {p && (
          <button
            className={'btn ' + (p.claimedToday ? '' : 'primary')}
            disabled={busy || p.claimedToday}
            onClick={() => submit({ action: 'daily' })}
          >
            {p.claimedToday ? (
              <>
                <Check />
                Checked in today
              </>
            ) : (
              <>
                <Gift />
                Claim {rules.daily} points
              </>
            )}
          </button>
        )}
      </div>
      <div role="status" aria-live="polite">
        {error ? (
          <div className="rewards-message warn row wrap spread">
            {error}
            <button className="btn" disabled={busy} onClick={() => request(1)}>
              Refresh
            </button>
          </div>
        ) : message ? (
          <div className="rewards-message">{message}</div>
        ) : null}
      </div>
      {p ? <Progress profile={p} /> : busy && <p>Loading rewards…</p>}
      <details className="rewards-rules">
        <summary>How to earn points</summary>
        <p>
          Check in daily for {rules.daily} points, or use <code>/daily</code> in Discord. Both share a
          single reward that resets at midnight UTC. Earn {rules.work} more with <code>/work</code> up to{' '}
          {rules.workLimit} times per day{p ? ' (' + p.workToday + ' used today)' : ''}.
        </p>
        <p>
          Earn {rules.xpPerMessage} XP per eligible message, up to once every {rules.cooldownSeconds}{' '}
          seconds. Every {rules.xpPerLevel} XP earns a level and {rules.levelBonus} points. Every{' '}
          {rules.milestoneEvery} levels earns another {rules.milestoneBonus} points. Spending points
          leaves your XP intact.
        </p>
      </details>
      <div className="rewards-columns">
        <Shop profile={p} busy={busy} submit={submit} />
        <Leaderboard snapshot={snapshot} busy={busy} go={(page) => request(page)} />
      </div>
      {snapshot && <Account data={snapshot} busy={busy} submit={submit} />}
    </div>
  )
}
