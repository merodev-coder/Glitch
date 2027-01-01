import { framePacer, frameBudget } from './timing'
import { chart, drawRadar, miniChart } from './atlas'
import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { edge, shopSlots, venues, type Player } from '../../land-model'
import { gamepad, type Preferences } from './Settings'
import { world, sign, dispose } from './world'
import { rig } from './rig'
import { attachLook } from './mouse-look'
type Position = { x: number; y: number; heading?: number }
type Props = {
  atlas: { current: HTMLCanvasElement }
  p: Preferences
  me: Player
  players: Player[]
  paused: boolean
  freeze: boolean
  enter: (s: string) => void
  pos: Position
  measure: (s: string) => void
  switchView: () => void
}
const clamp = T.MathUtils.clamp
export function Island(props: Props) {
  const live = useRef(props)
  live.current = props
  const canvas = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null),
    keys = useRef(new Set<string>())
  const [near, setNear] = useState(-1),
    [error, fail] = useState(false)
  const { p, paused } = props
  const pad = p.touch === 'On' || (p.touch === 'Auto' && matchMedia('(pointer:coarse)').matches)
  useEffect(() => {
    const c = canvas.current!,
      map = mini.current!.getContext('2d')!,
      pressed = keys.current
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({
        canvas: c,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch {
      fail(true)
      return
    }
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(63, 1, 0.06, 600),
      city = world(scene)
    live.current.atlas.current = chart(city.marks)
    const radar = miniChart(live.current.atlas.current)
    let lastRadar = 0
    renderer.shadowMap.type = T.PCFShadowMap
    const actors = new Map<
      string,
      { model: ReturnType<typeof rig>; label: ReturnType<typeof sign>; key: string }
    >()
    function drop(id: string) {
      const a = actors.get(id)!
      a.label.removeFromParent()
      dispose(a.label)
      a.model.dispose()
      actors.delete(id)
    }
    let yaw = 0,
      pitch = 0.235,
      zoom = 0,
      chase = Infinity,
      scale = 1,
      dy = 0,
      height = 0,
      frame = 0,
      prev = 0,
      epoch = performance.now(),
      frames = 0,
      nearest = -1,
      first = false
    const pace = framePacer(),
      budget = frameBudget()
    const pos = live.current.pos
    let lastMe: Player | undefined,
      lastPlayers: Player[] | undefined,
      limit = 0
    let people: Player[] = []
    let previousX = pos.x,
      previousZ = pos.y
    function down(e: KeyboardEvent) {
      if (live.current.paused) return
      const k = e.key.toLowerCase()
      if (k === 'v' && !e.repeat) live.current.switchView()
      if (k === 'e' && nearest >= 0) live.current.enter(venues[nearest].label)
      if (k === ' ') e.preventDefault()
      pressed.add(k)
    }
    function up(e: KeyboardEvent) {
      pressed.delete(e.key.toLowerCase())
    }
    function reset() {
      pressed.clear()
    }
    function look(dx: number, dy: number) {
      const scale = live.current.p.sensitivity * 0.00013
      yaw -= dx * scale
      pitch = clamp(pitch + dy * scale, first ? -1.35 : -0.06, 1.18)
    }
    const detachLook = attachLook(c, () => live.current.paused, look)
    c.onwheel = (e) => {
      const base = live.current.p.distance
      zoom = clamp(zoom + e.deltaY * 0.008, 4 - base, 22 - base)
    }
    // Camera rays sample many points per frame. Only check blockers in the current tile.
    const cells = new Map<number, typeof city.obstacles>()
    const tile = (n: number) => Math.floor(n / 12)
    for (const o of city.obstacles) {
      for (let x = tile(o.x - o.w); x <= tile(o.x + o.w); x++)
        for (let z = tile(o.z - o.d); z <= tile(o.z + o.d); z++) {
          const id = x * 128 + z
          if (!cells.has(id)) cells.set(id, [])
          cells.get(id)!.push(o)
        }
    }
    function blocked(x: number, z: number) {
      const local = cells.get(tile(x) * 128 + tile(z))
      if (local)
        for (const o of local) if (Math.abs(x - o.x) < o.w && Math.abs(z - o.z) < o.d) return true
      return false
    }
    function draw(t: number) {
      frame = requestAnimationFrame(draw)
      const { p, paused, me, players, measure } = live.current
      if (document.hidden) return
      budget.sample(t)
      if (paused && live.current.freeze) {
        reset()
        if (document.pointerLockElement === c) document.exitPointerLock()
        epoch = t
        prev = t
        frames = 0
        return
      }
      if (!pace(t, p.fps)) return
      const dt = Math.min(0.08, (t - (prev || t)) / 1000)
      prev = t
      if (paused) {
        reset()
        if (document.pointerLockElement === c) document.exitPointerLock()
      }
      if (!p.autoScale && scale !== 1) {
        scale = 1
        budget.reset()
      }
      if (cam.fov !== p.fov) {
        cam.fov = p.fov
        cam.updateProjectionMatrix()
      }
      const w = c.clientWidth,
        h = c.clientHeight,
        dpr = (Math.min(1.5, devicePixelRatio) * Math.max(40, p.resolution * scale)) / 100
      if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
        renderer.setSize(Math.floor(w * dpr), Math.floor(h * dpr), false)
        cam.aspect = w / h
        cam.updateProjectionMatrix()
      }
      if (first !== (p.camera === 'First person')) {
        chase = Infinity
        first = !first
        pitch = first ? 0.02 : 0.235
      }
      renderer.shadowMap.enabled = p.shadows
      if (Math.hypot(pos.x - previousX, pos.y - previousZ) > 12) {
        chase = Infinity
        yaw = pos.y > 80 ? Math.PI : 0
        pitch = first ? 0.02 : 0.22
      }
      previousX = pos.x
      previousZ = pos.y
      const held = (i: number) =>
        Number(pressed.has(p.keys[i]) || pressed.has('arrow' + ['up', 'left', 'down', 'right'][i]))
      const [a, b] = paused ? [0, 0] : gamepad(p)
      const forward = held(0) - held(2) - b,
        side = held(3) - held(1) + a
      const vx = side * Math.cos(yaw) - forward * Math.sin(yaw),
        vz = -forward * Math.cos(yaw) - side * Math.sin(yaw)
      const speed = Math.hypot(vx, vz),
        dist = ((pressed.has('shift') ? 22 : 12) * dt) / Math.max(speed, 1)
      if (pressed.has(' ') && height === 0) dy = 9
      dy -= 25 * dt
      height = Math.max(0, height + dy * dt)
      if (speed) {
        const steps = Math.max(1, Math.ceil((speed * dist) / 0.45))
        for (let step = 0; step < steps; step++) {
          const x = pos.x + (dist * vx) / steps
          const z = pos.y + (dist * vz) / steps
          if (!blocked(x, pos.y)) pos.x = clamp(x, -edge, edge)
          if (!blocked(pos.x, z)) pos.y = clamp(z, -edge, edge)
        }
        pos.heading = Math.atan2(vx, vz)
      }
      if (first) pos.heading = yaw + Math.PI
      const n = venues.findIndex((v) => Math.hypot(pos.x - v.x, pos.y - v.z) < 10)
      if (n !== nearest) {
        nearest = n
        setNear(n)
      }
      const behindX = Math.sin(yaw) * Math.cos(pitch),
        behindZ = Math.cos(yaw) * Math.cos(pitch)
      let back = first ? 0 : clamp(p.distance + zoom, 4, 22) + (w < h ? 2 : 0)
      for (let f = 0.3; f < back; f += 0.28)
        if (blocked(pos.x + behindX * f, pos.y + behindZ * f)) {
          back = Math.max(0.2, f - 0.35)
          break
        }
      // Pull in immediately to prevent clipping. Ease back after clearing an obstacle.
      chase = chase >= back || !p.motion ? back : back - (back - chase) * Math.exp(-dt * 15)
      back = chase
      cam.position.set(
        pos.x + behindX * back,
        (first ? 2.42 : 1.65) + height + Math.sin(pitch) * back,
        pos.y + behindZ * back,
      )
      cam.rotation.set(-pitch, yaw, 0, 'YXZ')
      // The roster changes only on network snapshots and wardrobe changes.
      const maxPeople = p.resolution <= 55 ? 12 : 32
      if (lastMe !== me || lastPlayers !== players || limit !== maxPeople) {
        lastMe = me
        lastPlayers = players
        limit = maxPeople
        people = [me, ...players.slice(0, limit)]
        const ids = new Set(people.map((v) => v.id))
        for (const id of actors.keys()) if (!ids.has(id)) drop(id)
        for (const person of people) {
          const v = person === me ? pos : person
          const key = person.name + '|' + JSON.stringify(person.look)
          const actor = actors.get(person.id)
          if (actor?.key === key) continue
          if (actor) drop(person.id)
          const model = rig(person.look),
            label = sign(person.name)
          model.root.position.set(v.x, 0.16, v.y)
          model.root.rotation.y = v.heading ?? Math.PI
          label.scale.setScalar(0.25)
          scene.add(model.root, label)
          actors.set(person.id, { model, label, key })
        }
      }
      for (const person of people) {
        const own = person === me,
          v = own ? pos : person
        const { model, label } = actors.get(person.id)!,
          r = model.root
        const distance = Math.hypot(v.x - r.position.x, v.y - r.position.z)
        const k = own || distance > 18 ? 1 : 1 - Math.exp(-dt * 5)
        r.position.x += (v.x - r.position.x) * k
        r.position.z += (v.y - r.position.z) * k
        r.position.y = 0.16 + (own ? height : 0)
        r.visible = !own || back > (w < h ? 4 : 2.9)
        const angle = (v.heading ?? Math.PI) - r.rotation.y
        r.rotation.y +=
          Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * (own ? 24 : 14)))
        if (r.visible)
          model.pose(
            p.motion ? t * 0.001 : 0,
            p.motion && (own ? speed > 0.1 : distance > 0.12),
            own && height > 0,
          )
        label.visible = p.tags && !own && r.position.distanceTo(cam.position) < 35
        if (!label.visible) continue
        label.position.copy(r.position)
        label.position.y += 3.65
        label.quaternion.copy(cam.quaternion)
      }
      city.animate(p.motion ? t * 0.001 : 1, pos.x, pos.y)
      renderer.render(scene, cam)
      if (!paused && t - lastRadar >= 33) {
        drawRadar(map, radar, pos.x, pos.y, yaw, players)
        lastRadar = t
      }
      frames++
      if (t - epoch > 1000) {
        const actual = (frames * 1000) / (t - epoch)
        measure(
          Math.round(actual) +
            ' FPS · ' +
            (1000 / actual).toFixed(1) +
            ' ms · ' +
            c.width +
            ' × ' +
            c.height,
        )
        if (p.autoScale && t - epoch < 1600 && !paused) scale = budget.update(actual, p.fps)
        frames = 0
        epoch = t
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', reset)
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      detachLook()
      c.onwheel = null
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', reset)
      for (const id of actors.keys()) drop(id)
      dispose(scene)
      city.sun.shadow.dispose()
      renderer.dispose()
    }
  }, [])
  return (
    <>
      <canvas className="gl-world" ref={canvas} />
      {error && (
        <p className="gl-error">
          Enable hardware acceleration for the 3D plaza. The games also require WebGL.
        </p>
      )}
      <button
        className={pad ? 'gl-map touch-map' : 'gl-map'}
        aria-keyshortcuts="M"
        aria-label="Travel map"
        onClick={() => props.enter('Travel')}
      >
        <canvas width="360" height="360" ref={mini} />
        <span>
          <kbd>M</kbd> Island map
        </span>
      </button>
      <button className="gl-view" onClick={props.switchView}>
        {p.camera} · V
      </button>
      {near >= 0 && (
        <button className="gl-play" onClick={() => props.enter(venues[near].label)}>
          E · {shopSlots(venues[near].label) ? 'Enter' : 'Play'} {venues[near].label}
        </button>
      )}
      {pad && !paused && (
        <div
          className="gl-pad"
          style={{ opacity: p.opacity / 100, gridTemplateColumns: 'repeat(3,' + p.size + 'px)' }}
        >
          {['↑', '←', '↓', '→', 'Jump'].map((a, i) => (
            <button
              key={i}
              style={{ height: p.size }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                keys.current.add(i === 4 ? ' ' : p.keys[i])
              }}
              onLostPointerCapture={() => keys.current.delete(i === 4 ? ' ' : p.keys[i])}
            >
              {a}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
