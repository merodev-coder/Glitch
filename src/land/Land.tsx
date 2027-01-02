import { AtlasMap } from './AtlasMap'
import { chart } from './atlas'
import type { Action } from '../../signal'
import { lazy, Suspense, useEffect, useState, useRef, useMemo } from 'react'
import { Settings, readPrefs, tone } from './Settings'
import { Closet } from './Avatar'
import { Island } from './Island'
import { Racing } from './Racing'
import { Pool } from './Pool'
import { empty, games, item, shopSlots, type Snapshot, type Wallet } from '../../land-model'
import { Mark } from '../Pixel'
import { Settings2, Users, Volume2, VolumeX, Headphones, Gamepad2 } from 'lucide-react'
import './land.css'
import './arenas.css'
import { api, connect, embedded } from './connection'
const Velvet = lazy(() => import('../velvet/Velvet'))
const demo = (): Snapshot => {
  let wallet: Wallet = { ...empty, bonus: 150 }
  try {
    wallet = JSON.parse(localStorage.landDemo) || wallet
  } catch {}
  return {
    me: { id: 'demo', name: 'Guest', x: 0, y: 24, game: '', look: wallet.look },
    wallet,
    players: [],
  }
}
export default function Land() {
  const [data, set] = useState(demo),
    [panel, open] = useState(''),
    [p, prefs] = useState(readPrefs),
    [stats, measure] = useState(''),
    [status, report] = useState('Connecting…'),
    [muted, mute] = useState(false)
  const [linking, setLinking] = useState(false)
  const [linkError, setLinkError] = useState('')
  const atlas = useMemo(() => ({ current: chart() }), [])
  const pos = useRef({ x: 0, y: 24 }).current,
    lock = useRef(false)
  const pending = useRef<Record<string, string | boolean | Action>[]>([])
  const game = games.includes(panel) ? panel : ''
  const slots = shopSlots(panel)
  const active = useRef(game)
  active.current = game
  const sound = useMemo(() => (muted ? { ...p, master: 0 } : p), [p, muted])

  function joined(s: Snapshot, resume = false) {
    if (!resume) Object.assign(pos, { x: s.me.x, y: s.me.y })
    pending.current = []
    lock.current = false
    set(s)
    report('')
  }
  function disconnected(error: unknown) {
    pending.current = []
    lock.current = false
    set(demo())
    const reason = error instanceof Error ? error.message : ''
    if (reason === '410') report('Playing elsewhere · Solo')
    else if (reason === '409') report('Land full · Solo demo')
    else if (embedded) {
      report('Link player · Solo')
      open('Players')
    } else report(reason === '401' ? 'Solo demo' : 'Offline demo')
  }
  useEffect(() => {
    document.title = 'Glitch Land'
    void connect().then((s) => joined(s), disconnected)
  }, [pos])

  async function pair(pass: string) {
    if (linking) return
    setLinking(true)
    setLinkError('')
    try {
      joined(await api({ join: true, pass }))
      open('')
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      setLinkError(
        reason === '409'
          ? 'The plaza is full. Try later.'
          : reason === '403'
            ? 'Join the Glitch server and try again.'
            : 'Could not join. Get a fresh private code and try again.',
      )
    } finally {
      setLinking(false)
    }
  }
  useEffect(() => {
    if (!data.token) return
    const token = data.token
    let timer = 0,
      alive = true
    async function tick() {
      const action = pending.current.shift()
      try {
        const next = await api({ ...pos, token, game: active.current, ...action })
        if (alive) {
          set(next)
          report('')
        }
      } catch (e) {
        if (!alive) return
        if (e instanceof Error && e.message === '401') {
          pending.current = []
          lock.current = true
          report('Reconnecting…')
          try {
            const restored = await connect({ resume: data.me.id, token })
            if (alive) joined(restored, true)
          } catch (error) {
            if (alive) disconnected(error)
          }
          return
        }
        report(action ? 'Action failed · Retry' : 'Reconnecting…')
      } finally {
        if (action) lock.current = false
      }
      if (alive) timer = window.setTimeout(tick, document.hidden ? 5000 : 720 + Math.random() * 120)
    }
    timer = window.setTimeout(tick, 300)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [data.token, data.me.id, pos])
  useEffect(() => {
    try {
      localStorage.landPrefs = JSON.stringify(p)
    } catch {}
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && active.current !== 'Velvet Signal') open('')
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.key.toLowerCase() === 'm') open((panel) => (panel === 'Travel' ? '' : panel || 'Travel'))
      if (e.key.toLowerCase() === p.keys[4]) mute((v) => !v)
    }
    window.addEventListener('keydown', key)
    let i = 0
    const timer = setInterval(() => {
      if (
        active.current !== 'Velvet Signal' &&
        !muted &&
        !document.hidden &&
        navigator.userActivation?.hasBeenActive
      )
        tone(p, [220, 329, 440, 493, 392, 329, 293, 246][i++ % 8], true)
    }, 820)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', key)
    }
  }, [p, muted])
  function buy(sku: string) {
    if (lock.current) return
    if (data.token) {
      lock.current = true
      pending.current.push({ sku })
      return
    }
    const { price, slot, index } = item(sku),
      w = data.wallet
    const wallet = {
      ...w,
      bonus: w.bonus - (w.items.includes(sku) ? 0 : price),
      items: [...new Set([...w.items, sku])],
      look: { ...w.look, [slot]: index },
    }
    if (wallet.bonus < 0) return
    try {
      localStorage.landDemo = JSON.stringify(wallet)
    } catch {}
    set({ ...data, wallet, me: { ...data.me, look: wallet.look } })
  }
  function show(s: string) {
    open(s)
    if (shopSlots(s) && data.token) pending.current.push({ refresh: true })
  }
  return (
    <div
      className={'gl-land ' + (p.contrast ? 'contrast' : '')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) tone(sound)
      }}
    >
      <Island
        atlas={atlas}
        p={p}
        me={data.me}
        players={data.players}
        paused={!!panel}
        freeze={!!panel && panel !== 'Settings'}
        enter={show}
        pos={pos}
        measure={measure}
        switchView={() =>
          prefs({ ...p, camera: p.camera === 'First person' ? 'Third person' : 'First person' })
        }
      />
      <div className="gl-hud">
        <button onClick={() => show('Players')}>
          <Mark /> <b>GLITCH LAND</b> <small>{status || 'Online'}</small>
        </button>
        <button onClick={() => show('Players')} aria-label="Players">
          <Users />
          {data.count ?? 1} / 300
        </button>

        <button aria-label="Mute" onClick={() => mute(!muted)}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <button aria-label="Settings" onClick={() => show('Settings')}>
          <Settings2 />
        </button>
      </div>
      {p.counter && <code className="gl-stats">{stats}</code>}
      <div className="gl-dock">
        <button onClick={() => show('Games')}>
          <Gamepad2 /> Games
        </button>
        <span>WASD move · Mouse look · Click to lock · Esc release</span>
        <button onClick={() => show('Players')}>
          <Headphones /> Voice
        </button>
      </div>
      {game === 'Velvet Signal' ? (
        <Suspense fallback={<div className="gl-shade">Opening the club…</div>}>
          <Velvet
            p={sound}
            online={!!data.token}
            reply={data.signal}
            send={(signal) => {
              if (!pending.current.some((a) => a.signal)) pending.current.push({ signal })
            }}
            exit={() => {
              pending.current = pending.current.filter((a) => !a.signal)
              open('')
            }}
            link={() => open('Players')}
          />
        </Suspense>
      ) : game === 'Race Island' ? (
        <Racing p={p} exit={() => open('')} />
      ) : game === 'Eight Ball' ? (
        <Pool p={p} exit={() => open('')} />
      ) : (
        panel && (
          <div
            className="gl-shade"
            onClick={(e) => {
              if (e.target === e.currentTarget) open('')
            }}
          >
            <section
              className={panel === 'Travel' ? 'gl-window atlas-window' : 'gl-window'}
              role="dialog"
              aria-label={panel}
            >
              <header>
                <Mark />
                <h2>{panel === 'Travel' ? 'Island map' : panel}</h2>
                <button onClick={() => open('')}>Back ↗</button>
              </header>
              {panel === 'Settings' ? (
                <Settings p={p} set={prefs} stats={stats} />
              ) : slots ? (
                <Closet key={panel} slots={slots} w={data.wallet} buy={buy} />
              ) : panel === 'Players' ? (
                <>
                  <p>
                    {embedded
                      ? 'Talk in your Discord voice channel.'
                      : 'Join the same Discord voice channel to talk while exploring.'}
                  </p>
                  {data.voice && !embedded && (
                    <a href={data.voice} target="_blank" rel="noreferrer">
                      Open Discord ↗
                    </a>
                  )}
                  {!data.token && embedded && status !== 'Connecting…' && (
                    <form
                      className="gl-link"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void pair(String(new FormData(e.currentTarget).get('pass') || ''))
                        e.currentTarget.reset()
                      }}
                    >
                      <strong>Bring your player into Glitch Land</strong>
                      <p>
                        Run <b>/land link:True</b> in the server chat. Enter your private code here
                        within two minutes to load your points and outfit.
                      </p>
                      <div className="gl-row">
                        <input
                          name="pass"
                          aria-label="Private player code"
                          placeholder="12-character code"
                          required
                          pattern="[a-fA-F0-9]{12}"
                          maxLength={12}
                          autoComplete="off"
                          spellCheck={false}
                        />
                        <button className="gl-primary" disabled={linking}>
                          {linking ? 'Joining…' : 'Join plaza'}
                        </button>
                        <button type="button" onClick={() => open('')}>
                          Play solo
                        </button>
                      </div>
                      {linkError && <p role="alert">{linkError}</p>}
                    </form>
                  )}
                  {!data.token &&
                    !embedded &&
                    location.protocol !== 'file:' &&
                    status !== 'Connecting…' && (
                      <>
                        <p>
                          Solo preview · 150 local points. Sign in to join the server plaza and use your
                          bot points.
                        </p>
                        <a
                          href="/auth/discord"
                          onClick={() => {
                            sessionStorage.returnLand = '1'
                          }}
                        >
                          Sign in with Discord ↗
                        </a>
                      </>
                    )}
                  <p>Nearby players · up to 32 shown</p>
                  {[data.me, ...data.players].map((v) => (
                    <div className="gl-row" key={v.id}>
                      {v.name} · {v.game || 'Plaza'}
                    </div>
                  ))}
                </>
              ) : panel === 'Travel' ? (
                <AtlasMap
                  image={atlas.current}
                  pos={pos}
                  players={data.players}
                  travel={(x, y) => {
                    Object.assign(pos, { x, y, heading: Math.PI })
                    open('')
                  }}
                />
              ) : (
                games.map((g, i) => (
                  <button key={g} className="gl-option" onClick={() => open(g)}>
                    <b>{g}</b>
                    <span>
                      {
                        [
                          '4 tracks · Race the CPU',
                          '3D pool · CPU or local 2P',
                          'Bluffing · Friends or house players',
                        ][i]
                      }{' '}
                      ↗
                    </span>
                  </button>
                ))
              )}
            </section>
          </div>
        )
      )}
    </div>
  )
}
