import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { available, pockets, pocketNames, rack, remaining, plan, shoot, step } from './billiards'
import { poolWorld, inks } from './pool-world'
import { dispose } from './world'
import { framePacer } from './timing'
import type { Preferences } from './Settings'
import { CircleDot, RotateCcw } from 'lucide-react'

export function Pool({ p, exit }: { p: Preferences; exit: () => void }) {
  const [table, reset] = useState(rack),
    [cpu, mode] = useState(true),
    [top, view] = useState(false)
  const [power, force] = useState(90),
    [angle, aim] = useState(0),
    [, redraw] = useState(0)
  const refresh = () => redraw((i) => i + 1)
  const c = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<{ angle: number; power: number; progress: number } | null>(null)
  const user = !cpu || !table.turn
  const ready = user && !stroke.current && !table.running && table.win < 0
  const onEight = table.solid !== -1 && !remaining(table, table.turn).length
  const state = useRef({ angle, power, top })
  state.current = { angle, power, top }
  const restart = (bot = cpu) => {
    stroke.current = null
    mode(bot)
    reset(rack())
    force(90)
    aim(0)
  }
  const player = (seat: number) => (seat ? (cpu ? 'CPU' : 'Player 2') : cpu ? 'You' : 'Player 1')
  const hit = () => {
    if (ready) {
      stroke.current = { angle, power, progress: 0 }
      refresh()
    }
  }
  useEffect(() => {
    const canvas = c.current!,
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-16, 16, 10, -10, 0.1, 150)
    const render = poolWorld(scene, table),
      pace = framePacer()
    const ray = new T.Raycaster(),
      plane = new T.Plane(new T.Vector3(0, 1, 0), -0.686)
    function pointer(e: PointerEvent) {
      if (stroke.current || table.running || table.win >= 0 || (cpu && table.turn)) return
      if (e.type === 'pointerdown') canvas.setPointerCapture(e.pointerId)
      else if (!canvas.hasPointerCapture(e.pointerId)) return
      const b = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - b.left) / b.width) * 2 - 1,
          1 - ((e.clientY - b.top) / b.height) * 2,
        ),
        cam,
      )
      const pt = ray.ray.intersectPlane(plane, new T.Vector3())
      if (!pt) return
      const cue = table.balls[0]
      if (table.hand) {
        if (available(table, pt.x, pt.z)) {
          cue.x = pt.x
          cue.z = pt.z
          table.hand = false
          table.message = 'Cue ball placed'
          refresh()
        }
        return
      }
      if (table.solid >= 0 && !remaining(table, table.turn).length) {
        const pocket = pockets.findIndex(
          ([x, z]) => Math.hypot(x - pt.x, z - pt.z) < (p.assist ? 1.85 : 1.25),
        )
        if (pocket >= 0) {
          table.called = pocket
          refresh()
          return
        }
      }
      aim(Math.atan2(pt.z - cue.z, pt.x - cue.x))
    }
    canvas.addEventListener('pointerdown', pointer)
    canvas.addEventListener('pointermove', pointer)
    let id = 0,
      last = 0,
      wait = 0,
      accumulator = 0
    function draw(t: number) {
      id = requestAnimationFrame(draw)
      if (!pace(t, p.fps)) return
      const dt = Math.min(0.1, (t - (last || t)) / 1000)
      last = t
      const { angle, power, top } = state.current
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        scale = (Math.min(devicePixelRatio, 2) * p.resolution) / 100
      if (!w || !h) return
      if (canvas.width !== Math.floor(w * scale) || canvas.height !== Math.floor(h * scale))
        renderer.setSize(w * scale, h * scale, false)
      const portrait = w / h < 0.93,
        tilt = top ? 0.001 : 0.53
      const span = Math.max(portrait ? 8.45 : 14.8, ((portrait ? 15 : 8.35) * w) / h)
      cam.left = -span
      cam.right = span
      cam.top = (span * h) / w
      cam.bottom = -cam.top
      cam.position.set(portrait ? -40 * tilt : 0, 40, portrait ? 0 : 40 * tilt)
      cam.up.set(portrait ? 1 : 0, 0, portrait ? 0 : -1)
      cam.lookAt(0, 0, 0)
      cam.updateProjectionMatrix()
      if (stroke.current) {
        const shot = stroke.current
        shot.progress = Math.min(1, shot.progress + dt / 0.15)
        if (shot.progress === 1) {
          shoot(table, shot.angle, shot.power)
          if (p.vibrate && (!cpu || !table.turn)) navigator.vibrate?.(20)
          stroke.current = null
          refresh()
        }
      } else if (table.running) {
        accumulator += dt
        while (accumulator >= 1 / 360 && table.running) {
          step(table, 1 / 360)
          accumulator -= 1 / 360
        }
        if (!table.running) {
          wait = 0
          accumulator = 0
          refresh()
        }
      } else if (cpu && table.turn === 1 && table.win === -1) {
        wait += dt
        if (wait > 1.05) {
          table.hand = false
          const shot = plan(table)
          table.called = shot.pocket
          stroke.current = { angle: shot.angle, power: shot.power, progress: 0 }
          refresh()
        }
      }
      render(
        stroke.current?.angle ?? angle,
        stroke.current?.power ?? power,
        !!stroke.current ||
          (!table.running && !table.hand && table.win === -1 && (!cpu || table.turn === 0)),
        dt,
        stroke.current?.progress,
      )
      renderer.render(scene, cam)
    }
    id = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(id)
      canvas.removeEventListener('pointerdown', pointer)
      canvas.removeEventListener('pointermove', pointer)
      dispose(scene)
      renderer.dispose()
    }
  }, [table, cpu, p.fps, p.resolution, p.assist, p.vibrate])
  const degrees = ((((angle * 180) / Math.PI) % 360) + 360) % 360
  return (
    <div className="gl-arena pool-arena">
      <div className="arena-bar">
        <button onClick={exit}>← Plaza</button>
        <b>
          <CircleDot size={16} /> Eight Ball
        </b>
        <div>
          <button onClick={() => view(!top)}>{top ? 'Angled' : 'Overhead'}</button>
          <button aria-label="New rack" onClick={() => restart()}>
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
      <div className="pool-scores">
        {[0, 1].map((i) => (
          <div key={i} data-up={table.turn === i}>
            <b>{player(i)}</b> · {table.solid === -1 ? 'Open' : table.solid === i ? 'Solids' : 'Stripes'}
            <div>
              {table.solid !== -1 &&
                remaining(table, i).map((b) => (
                  <i key={b.id} style={{ background: inks[b.id > 8 ? b.id - 8 : b.id] }}>
                    {b.id}
                  </i>
                ))}
            </div>
          </div>
        ))}
        <button
          disabled={table.running || !!stroke.current}
          onClick={() => restart(!cpu)}
          title="Switch opponent and start a fresh rack"
        >
          {cpu ? 'vs CPU' : 'Local 2P'} ⇄
        </button>
      </div>
      <canvas ref={c} aria-label="8-ball table" />
      <div className="cue-panel">
        <div className="cue-note" aria-live="polite">
          {table.win >= 0
            ? player(table.win) + ' won · ' + table.message
            : !user
              ? 'CPU · ' + table.message
              : table.hand
                ? table.message + ' · Tap to place the white ball'
                : table.running
                  ? table.message
                  : onEight
                    ? table.called < 0
                      ? 'Call the 8 · Tap a pocket'
                      : 'Called · ' + pocketNames[table.called]
                    : table.message + ' · Tap the felt to aim'}
        </div>
        {table.win >= 0 ? (
          <button onClick={() => restart()}>Play again</button>
        ) : (
          <>
            <label>
              Angle · {degrees.toFixed(1)}°
              <input
                type="range"
                aria-label="Cue angle"
                min="0"
                max="359.9"
                step=".1"
                value={degrees}
                disabled={!ready}
                onChange={(e) => aim((Number(e.target.value) * Math.PI) / 180)}
              />
            </label>
            <div>
              <button
                aria-label="Aim left"
                disabled={!ready}
                onClick={() => aim(angle - Math.PI / 1800)}
              >
                −
              </button>
              <button
                aria-label="Aim right"
                disabled={!ready}
                onClick={() => aim(angle + Math.PI / 1800)}
              >
                +
              </button>
            </div>
            <label>
              Power · {power}%
              <input
                type="range"
                aria-label="Shot power"
                min="1"
                max="100"
                value={power}
                disabled={!ready}
                onChange={(e) => force(Number(e.target.value))}
              />
            </label>
            <button
              className="gl-primary"
              disabled={!ready || table.hand || (onEight && table.called < 0)}
              onClick={hit}
            >
              {table.breaking ? 'Break' : 'Shoot'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
