import { useEffect, useState } from 'react'
export const defaults = {
  camera: 'Third person',
  sensitivity: 50,
  resolution: 100,
  fps: 0,
  autoScale: true,
  fov: 69,
  distance: 12,
  shadows: true,
  motion: true,
  tags: true,
  counter: false,
  pad: true,
  deadzone: 20,
  touch: 'Auto',
  size: 48,
  opacity: 85,
  master: 40,
  music: 15,
  effects: 70,
  assist: false,
  vibrate: false,
  contrast: false,
  keys: ['w', 'a', 's', 'd', 'n'],
}
const presets = [
  { name: 'Battery saver', resolution: 50, fps: 30, autoScale: false, shadows: false, motion: false },
  { name: 'Balanced', resolution: 80, fps: 60, autoScale: false, shadows: true, motion: true },
  { name: 'High', resolution: 100, fps: 120, autoScale: false, shadows: true, motion: true },
  { name: 'Ultimate FPS', resolution: 85, fps: 0, autoScale: true, shadows: false, motion: true },
]
export type Preferences = typeof defaults
export function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.landPrefs || '{}')
    const prefs = { ...defaults, ...saved } as Preferences
    // The original build persisted its 60 FPS default even without a settings change.
    if (saved.autoScale === undefined && saved.fps === 60 && saved.resolution === 100) prefs.fps = 0
    if (!Array.isArray(prefs.keys) || prefs.keys.length !== 5) prefs.keys = defaults.keys.slice()
    if (prefs.keys.includes('m'))
      prefs.keys[prefs.keys.indexOf('m')] = ['n', 'b', 'k', 'j', 'l'].find(
        (key) => !prefs.keys.includes(key),
      )!
    return prefs
  } catch {
    return defaults
  }
}
export function gamepad(p: Preferences) {
  try {
    const g = p.pad ? navigator.getGamepads?.()[0] : null
    const axis = (n: number) => (g && Math.abs(g.axes[n]) > p.deadzone / 100 ? g.axes[n] : 0)
    const b = (n: number) => Number(!!g?.buttons[n]?.pressed)
    return [axis(0) + b(15) - b(14), axis(1) + b(13) - b(12)]
  } catch {
    return [0, 0]
  }
}
let audio: AudioContext | undefined
export function tone(p: Preferences, hz = 640, music = false) {
  if (!p.master) return
  try {
    audio ??= new AudioContext()
    const o = audio.createOscillator(),
      gain = audio.createGain()
    o.frequency.value = hz
    gain.gain.value = (p.master * (music ? p.music : p.effects)) / 100000
    const end = audio.currentTime + (music ? 1.4 : 0.18)
    gain.gain.linearRampToValueAtTime(0, end)
    o.connect(gain).connect(audio.destination)
    o.start()
    o.stop(end)
  } catch {
    /* Audio may be unavailable in embedded browsers. */
  }
}
export function Settings({
  p,
  set,
  stats,
}: {
  p: Preferences
  set: (p: Preferences) => void
  stats: string
}) {
  const [tab, choose] = useState(0),
    [binding, bind] = useState(-1)
  useEffect(() => {
    if (binding < 0) return
    function key(e: KeyboardEvent) {
      e.preventDefault()
      e.stopPropagation()
      if (e.key.length === 1 && !['m', 'e', 'v', ' '].includes(e.key.toLowerCase())) {
        const keys = p.keys.slice(),
          k = e.key.toLowerCase(),
          old = keys.indexOf(k)
        if (old >= 0) keys[old] = keys[binding]
        keys[binding] = k
        set({ ...p, keys })
      }
      bind(-1)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [binding, p, set])
  function row(k: keyof Preferences, label: string, options?: (string | number)[], min = 0, max = 100) {
    const v = p[k],
      update = (x: unknown) => set({ ...p, [k]: x })
    return (
      <div className="gl-row">
        <strong>{label}</strong>
        {options ? (
          options.map((o) => (
            <button key={o} aria-pressed={o === v} onClick={() => update(o)}>
              {k === 'fps' && o === 0 ? 'Unlimited' : o}
            </button>
          ))
        ) : typeof v === 'boolean' ? (
          <button aria-pressed={v} onClick={() => update(!v)}>
            {v ? 'On' : 'Off'}
          </button>
        ) : (
          <>
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              value={Number(v)}
              onChange={(e) => update(+e.target.value)}
            />
            {v}
            {k === 'size' ? 'px' : k === 'fov' ? '°' : k === 'distance' ? ' m' : '%'}
          </>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="gl-tabs">
        {['Graphics', 'Controls', 'Gamepad', 'Touch', 'Audio', 'Assists'].map((x, i) => (
          <button
            key={x}
            aria-pressed={i === tab}
            onClick={() => {
              choose(i)
              bind(-1)
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {
        [
          <>
            <p>{stats} · island renderer</p>
            <div className="gl-row">
              <strong>Quality</strong>
              {presets.map(({ name, ...values }) => (
                <button
                  key={name}
                  aria-pressed={Object.entries(values).every(
                    ([key, value]) => p[key as keyof Preferences] === value,
                  )}
                  onClick={() => set({ ...p, ...values })}
                >
                  {name}
                </button>
              ))}
            </div>
            {row('camera', 'Camera', ['Third person', 'First person'])}
            {row('fov', 'Field of view', undefined, 55, 95)}
            {row('distance', 'Chase distance', undefined, 6, 19)}
            {row('sensitivity', 'Look speed', undefined, 10, 150)}
            {row('resolution', 'Resolution', undefined, 40)}
            {row('fps', 'Frame limit', [30, 60, 120, 0])}
            {row('autoScale', 'Dynamic resolution')}
            <p>
              Unlimited renders every frame the browser offers. Dynamic resolution adjusts 3D detail to
              keep up with your display.
            </p>
            {row('shadows', 'Shadows')}
            {row('motion', 'Particles & motion')}
            {row('tags', 'Name tags')}
            {row('counter', 'FPS counter')}
          </>,
          <>
            <p>
              Move your mouse or swipe to look. Click the world for continuous turning. Esc releases the
              cursor or closes a panel. Click the world to resume. V switches view. M toggles the island
              map. Shift sprints. Space jumps. E enters a venue. To rebind a key, click its letter and
              press another.
            </p>
            {['Move up', 'Left', 'Down', 'Right', 'Mute'].map((x, i) => (
              <div key={x} className="gl-row">
                <strong>{x}</strong>
                <button onClick={() => bind(i)}>
                  {binding === i ? 'Press a key' : p.keys[i].toUpperCase()}
                </button>
              </div>
            ))}
          </>,
          <>
            <p>Use the left stick or D-pad to walk and steer. Press a button to wake your controller.</p>
            {row('pad', 'Enable gamepad')}
            {row('deadzone', 'Stick dead zone', undefined, 5, 70)}
          </>,
          <>
            {row('touch', 'Directional pad', ['Auto', 'On', 'Off'])}
            {row('size', 'Button size', undefined, 32, 70)}
            {row('opacity', 'Opacity', undefined, 25)}
          </>,
          <>
            {row('master', 'Master')}
            {row('music', 'Plaza music')}
            {row('effects', 'Effects')}
            <button onClick={() => tone(p)}>Test sound</button>
          </>,
          <>
            {row('assist', 'Larger pocket selection')}
            {row('contrast', 'High contrast labels')}
            {row('vibrate', 'Cue vibration')}
            <p>Vibration requires a supported device.</p>
          </>,
        ][tab]
      }
      <button onClick={() => set(defaults)}>Reset defaults</button>
    </>
  )
}
