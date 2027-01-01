import { useEffect, useState, useRef, useMemo } from 'react'
import { Settings, readPrefs, tone } from './Settings'
import { Closet } from './Avatar'
import { Island } from './Island'
import { Arcade, Board } from './Games'
import { empty, games, venues, item, type Snapshot, type Wallet } from '../../land-model'
import { Mark } from '../Pixel'
import { Settings2, Shirt, Users, Volume2, VolumeX, Headphones, Gamepad2 } from 'lucide-react'
import './land.css'
const embedded = location.hostname.endsWith('.discordsays.com')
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
async function api(body: object): Promise<Snapshot> {
  const res = await fetch('/api/land', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
async function connect() {
  if (!embedded) return api({ join: true })
  const { DiscordSDK } = await import('@discord/embedded-app-sdk')
  const id = location.hostname.split('.')[0],
    sdk = new DiscordSDK(id)
  await sdk.ready()
  const { code } = await sdk.commands.authorize({
    client_id: id,
    response_type: 'code',
    scope: ['identify'],
    prompt: 'none',
  })
  const next = await api({ join: true, code })
  const auth = await sdk.commands.authenticate({ access_token: next.access! })
  if (!auth || auth.user.id !== next.me.id) throw Error('Discord authorization failed')
  delete next.access
  return next
}
export default function Land() {
  const [data, set] = useState(demo),
    [panel, open] = useState(''),
    [p, prefs] = useState(readPrefs),
    [stats, measure] = useState(''),
    [status, report] = useState('Connecting…'),
    [muted, mute] = useState(false)
  const pos = useRef({ x: 0, y: 24 }).current,
    lock = useRef(false)
  const pending = useRef<Record<string, string | boolean>[]>([])
  const game = games.includes(panel) ? panel : ''
  const active = useRef(game)
  active.current = game
  const sound = useMemo(() => (muted ? { ...p, master: 0 } : p), [p, muted])
  useEffect(() => {
    document.title = 'Glitch Land'
    connect()
      .then((s) => {
        Object.assign(pos, { x: s.me.x, y: s.me.y })
        set(s)
        report('')
      })
      .catch((e) =>
        report(
          e.message === '409'
            ? 'Land full · Solo demo'
            : e.message === '401'
              ? 'Solo demo'
              : 'Offline demo',
        ),
      )
  }, [pos])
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
          report('Session ended · Reload')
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
  }, [data.token, pos])
  useEffect(() => {
    try {
      localStorage.landPrefs = JSON.stringify(p)
    } catch {}
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') open('')
      if (e.key.toLowerCase() === p.keys[4] && !e.repeat) mute((v) => !v)
    }
    window.addEventListener('keydown', key)
    let i = 0
    const timer = setInterval(() => {
      if (!muted && !document.hidden && navigator.userActivation?.hasBeenActive)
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
    if (s === 'Wardrobe' && data.token) pending.current.push({ refresh: true })
  }
  return (
    <div
      className={'gl-land ' + (p.contrast ? 'contrast' : '')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) tone(sound)
      }}
    >
      <Island
        p={p}
        me={data.me}
        players={data.players}
        paused={!!panel}
        enter={open}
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
        <button onClick={() => show('Wardrobe')} aria-label="Wardrobe">
          <Shirt />
          {data.wallet.points + data.wallet.bonus} pts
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
      {panel && (
        <div
          className="gl-shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) open('')
          }}
        >
          <section className="gl-window" role="dialog" aria-label={panel}>
            <header>
              <Mark />
              <h2>{panel}</h2>
              <button onClick={() => open('')}>Back ↗</button>
            </header>
            {panel === 'Settings' ? (
              <Settings p={p} set={prefs} stats={stats} />
            ) : panel === 'Wardrobe' ? (
              <Closet w={data.wallet} buy={buy} />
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
                {!data.token && !embedded && (
                  <>
                    <p>
                      Solo preview · 150 local points. Sign in to join the server plaza and use your bot
                      points.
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
              <>
                <p>Choose a destination. Walk onto its colored plaza to play.</p>
                <button
                  className="gl-option"
                  onClick={() => {
                    Object.assign(pos, { x: 0, y: 24, heading: Math.PI })
                    open('')
                  }}
                >
                  Central plaza
                </button>
                {venues.map((v, i) => (
                  <button
                    key={v.label}
                    className="gl-option"
                    onClick={() => {
                      Object.assign(pos, { x: v.x, y: v.z, heading: Math.PI })
                      open('')
                    }}
                  >
                    <b>
                      {i + 1} · {v.label}
                    </b>
                    <span>{games[i]} ↗</span>
                  </button>
                ))}
              </>
            ) : panel === 'Games' ? (
              games.map((g, i) => (
                <button className="gl-option" key={g} onClick={() => open(g)}>
                  {g}
                  <span>
                    {
                      [
                        '1 km sprint',
                        'Shared table',
                        '20 second challenge',
                        'Sink black last',
                        'Shared table',
                      ][i]
                    }{' '}
                    ↗
                  </span>
                </button>
              ))
            ) : game === 'Chess' || game === 'XO' ? (
              <Board
                key={game}
                game={game}
                id={data.me.id}
                table={data.me.game === game ? data.match : undefined}
                send={(move) => pending.current.push({ move })}
              />
            ) : (
              <Arcade game={game} p={sound} />
            )}
          </section>
        </div>
      )}
    </div>
  )
}
