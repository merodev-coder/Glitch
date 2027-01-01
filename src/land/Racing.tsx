import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { advance, laps, makeTrack, raceState, tracks } from './track'
import { buildRace } from './race-world'
import { dispose } from './world'
import { framePacer } from './timing'
import { gamepad, type Preferences } from './Settings'
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Flag, Pause, Play, RotateCcw } from 'lucide-react'
export function Racing({ p, exit }: { p: Preferences; exit: () => void }) {
  const [index, select] = useState(0),
    [run, start] = useState(false),
    [round, restart] = useState(0)
  const [hud, update] = useState(raceState)
  const [paused, pause] = useState(false)
  const frozen = useRef(false)
  frozen.current = paused
  const canvas = useRef<HTMLCanvasElement>(null)
  const keys = useRef(new Set<string>()).current
  const track = tracks[index]
  const route = makePath(index)
  useEffect(() => {
    const c = canvas.current!
    const renderer = new T.WebGLRenderer({
      canvas: c,
      antialias: true,
      powerPreference: 'high-performance',
    })
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(65, 1, 0.1, 1800)
    const course = makeTrack(index),
      cars = buildRace(scene, course),
      state = raceState()
    if (!run) scene.fog = null
    const timer = framePacer()
    let id = 0,
      last = 0,
      posted = 0
    const reset = () => keys.clear()
    const down = (e: KeyboardEvent) => {
      if (!run) return
      const k = e.key.toLowerCase()
      if (k === 'p' && !e.repeat) pause((v) => !v)
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault()
      keys.add(k)
    }
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase())
    const blur = () => {
      reset()
      if (run) pause(true)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    function draw(t: number) {
      id = requestAnimationFrame(draw)
      if (!timer(t, p.fps)) return
      const dt = Math.min(0.1, (t - (last || t)) / 1000)
      last = t
      const w = c.clientWidth,
        h = c.clientHeight
      const scale = (Math.min(devicePixelRatio, 1.5) * p.resolution) / 100
      if (!w || !h) return
      if (c.width !== Math.floor(w * scale) || c.height !== Math.floor(h * scale)) {
        renderer.setSize(w * scale, h * scale, false)
        cam.aspect = w / h
        cam.updateProjectionMatrix()
      }
      const held = (n: number, k: string) => Number(keys.has(p.keys[n]) || keys.has(k))
      if (run && !frozen.current && !state.finish) {
        const [x, y] = gamepad(p)
        const gas = held(0, 'arrowup') - held(2, 'arrowdown') - y
        const turn = held(3, 'arrowright') - held(1, 'arrowleft') + x
        const steps = Math.max(1, Math.ceil(dt * 100))
        for (let i = 0; i < steps; i++)
          advance(
            state,
            course,
            dt / steps,
            gas,
            Math.max(-1, Math.min(1, turn)),
            keys.has(' ') || keys.has('shift'),
          )
        if (t - posted > 70 || state.finish) {
          posted = t
          update({ ...state })
        }
      }
      const here = course.at(state.meters)
      cars.forEach((car, i) => {
        const s = i ? course.at(state.bot) : here
        car.position.copy(s.position).addScaledVector(s.right, i ? state.cpuSide : state.side)
        car.position.y += 0.08
        car.lookAt(car.position.clone().add(s.dir))
        if (!i) car.rotateY(-state.lateral * 0.013)
      })
      if (!run) {
        const a = p.motion ? t * 0.00011 : 0
        cam.position.set(246 * Math.sin(a), Math.max(235, 330 / cam.aspect), 246 * Math.cos(a))
        cam.lookAt(0, -76 / Math.min(1, cam.aspect), 0)
      } else {
        const back = cam.aspect < 1 ? 12 : 9.8
        cam.position.copy(cars[0].position).addScaledVector(here.dir, -back)
        cam.position.y += 4.7
        const aim = course.at(state.meters + 9)
        cam.lookAt(
          aim.position.addScaledVector(aim.right, state.side * 0.76).add(new T.Vector3(0, 1, 0)),
        )
        const fov = 62 + (state.boosting && p.motion ? 9 : 0)
        if (Math.abs(fov - cam.fov) > 0.01) {
          cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 8))
          cam.updateProjectionMatrix()
        }
      }
      renderer.render(scene, cam)
    }
    id = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      reset()
      dispose(scene)
      renderer.dispose()
    }
  }, [index, run, round, p, keys])
  function lineUp() {
    update(raceState())
    pause(false)
    start(true)
    restart((n) => n + 1)
  }
  const button = (k: string, title: string, icon: React.ReactNode) => (
    <button
      aria-label={title}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        keys.add(k)
      }}
      onLostPointerCapture={() => keys.delete(k)}
    >
      {icon}
    </button>
  )
  const lap = Math.min(laps, Math.floor(hud.meters / route.length) + 1)
  return (
    <div className="gl-arena race-arena">
      <canvas ref={canvas} aria-label="Race island" />
      <div className="arena-bar">
        <button onClick={exit}>← Plaza</button>
        <b>
          <Flag size={16} /> {run ? track.name : 'Race Island'}
        </b>
        {run ? (
          <button aria-label="Pause race" onClick={() => pause(!paused)}>
            <Pause size={16} />
          </button>
        ) : (
          <span />
        )}
      </div>
      {!run ? (
        <div className="race-select">
          <h2>Pick your circuit</h2>
          <div className="race-routes">
            {tracks.map((tr, i) => (
              <button key={tr.name} aria-pressed={i === index} onClick={() => select(i)}>
                <svg viewBox="-168 -143 336 286">
                  <path
                    d={makePath(i).d}
                    stroke={'#' + tr.accent.toString(16).padStart(6, '0')}
                    strokeWidth={14}
                    fill="none"
                  />
                </svg>
                <strong>{tr.name}</strong>
                <small>
                  {tr.land} · {Math.round(makePath(i).length)} m
                </small>
              </button>
            ))}
          </div>
          <div className="race-start">
            <span>
              2 laps · 1 CPU rival
              <br />
              WASD or arrows · Shift for boost
            </span>
            <button className="gl-primary" onClick={lineUp}>
              <Play size={16} /> Start race
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="race-info">
            <strong>{hud.meters >= hud.bot ? '1st' : '2nd'} / 2</strong> Lap {lap}/{laps} ·{' '}
            {Math.max(0, hud.elapsed).toFixed(1)}s
          </div>
          <svg className="race-map" viewBox="-168 -143 336 286">
            <path d={route.d} fill="none" stroke="white" strokeWidth="7" />
            {[hud.bot, hud.meters].map((dist, i) => {
              const point =
                route.points[
                  Math.floor((dist / route.length) * route.points.length) % route.points.length
                ].position
              return (
                <circle
                  key={i}
                  cx={point.x}
                  cy={point.z}
                  r="15"
                  fill={i ? '#ff5024' : '#0bc5ff'}
                  stroke="#101218"
                  strokeWidth="4"
                />
              )
            })}
          </svg>
          <div className="race-speed">
            <b>{Math.round(hud.speed * 3.6)}</b> km/h <progress max="100" value={hud.boost} /> BOOST
          </div>
          {hud.elapsed < 0 && !paused && (
            <strong className="race-count">{Math.ceil(-hud.elapsed)}</strong>
          )}
          {(paused || hud.finish) && (
            <div className="race-result">
              <h2>{hud.finish || 'Paused'}</h2>
              <p>{Math.max(0, hud.elapsed).toFixed(2)} seconds</p>
              {!hud.finish && <button onClick={() => pause(false)}>Resume</button>}
              <button onClick={lineUp}>
                <RotateCcw size={16} /> Race again
              </button>
              <button
                onClick={() => {
                  pause(false)
                  start(false)
                }}
              >
                Tracks
              </button>
            </div>
          )}
          {!paused &&
            !hud.finish &&
            (p.touch === 'On' || (p.touch === 'Auto' && matchMedia('(pointer:coarse)').matches)) && (
              <div className="race-touch">
                {button('arrowleft', 'Left', <ArrowLeft />)}
                {button('arrowright', 'Right', <ArrowRight />)}
                {button('shift', 'Boost', 'Boost')}
                {button('arrowdown', 'Brake', <ArrowDown />)}
                {button('arrowup', 'Gas', <ArrowUp />)}
              </div>
            )}
        </>
      )}
    </div>
  )
}
function pathFor(i: number) {
  const { samples, length } = makeTrack(i)
  const points = samples.filter((_, n) => n % 5 === 0)
  return {
    points,
    length,
    d: 'M' + points.map(({ position: v }) => v.x.toFixed(1) + ',' + v.z.toFixed(1)).join('L') + 'Z',
  }
}
const routes = tracks.map((_, i) => pathFor(i))
function makePath(i: number) {
  return routes[i]
}
