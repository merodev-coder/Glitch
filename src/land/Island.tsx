import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { edge, games, venues, type Player } from '../../land-model'
import { gamepad, type Preferences } from './Settings'
import { world, sign, dispose } from './world'
import { rig } from './rig'
import { attachLook } from './mouse-look'
type Position = { x: number; y: number; heading?: number }
type Props = {
  p: Preferences
  me: Player
  players: Player[]
  paused: boolean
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
      scale = 1,
      fastWindows = 0,
      dy = 0,
      height = 0,
      frame = 0,
      prev = 0,
      epoch = performance.now(),
      frames = 0,
      nearest = -1,
      first = false
    const pos = live.current.pos
    let previousX = pos.x,
      previousZ = pos.y
    function down(e: KeyboardEvent) {
      if (live.current.paused) return
      const k = e.key.toLowerCase()
      if (k === 'v' && !e.repeat) live.current.switchView()
      if (k === 'e' && nearest >= 0) live.current.enter(games[nearest])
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
      const scale = live.current.p.sensitivity * 0.00009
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
      if (document.hidden || (p.fps && t - prev < 1000 / p.fps - 2.5)) return
      const dt = Math.min(0.08, (t - (prev || t)) / 1000)
      prev = t
      if (paused) {
        reset()
        if (document.pointerLockElement === c) document.exitPointerLock()
      }
      if (!p.autoScale) scale = 1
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
        first = !first
        pitch = first ? 0.02 : 0.235
      }
      renderer.shadowMap.enabled = p.shadows
      if (Math.hypot(pos.x - previousX, pos.y - previousZ) > 12) {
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
        dist = ((pressed.has('shift') ? 16 : 9) * dt) / Math.max(speed, 1)
      if (pressed.has(' ') && height === 0) dy = 9
      dy -= 25 * dt
      height = Math.max(0, height + dy * dt)
      if (speed) {
        if (!blocked(pos.x + dist * vx, pos.y)) pos.x = clamp(pos.x + dist * vx, -edge, edge)
        if (!blocked(pos.x, pos.y + dist * vz)) pos.y = clamp(pos.y + dist * vz, -edge, edge)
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
      cam.position.set(
        pos.x + behindX * back,
        (first ? 2.42 : 1.65) + height + Math.sin(pitch) * back,
        pos.y + behindZ * back,
      )
      cam.rotation.set(-pitch, yaw, 0, 'YXZ')
      const people = [me, ...players.slice(0, p.resolution <= 55 ? 12 : 32)]
      for (const id of actors.keys()) if (!people.some((q) => q.id === id)) drop(id)
      for (const person of people) {
        const own = person === me,
          v = own ? pos : person,
          key = JSON.stringify(person.look)
        let actor = actors.get(person.id)
        if (!actor || actor.key !== key) {
          if (actor) drop(person.id)
          actor = { model: rig(person.look), label: sign(person.name), key }
          actor.model.root.position.set(v.x, 0.16, v.y)
          actor.model.root.rotation.y = v.heading ?? Math.PI
          scene.add(actor.model.root, actor.label)
          actors.set(person.id, actor)
        }
        const { model, label } = actor,
          r = model.root
        const distance = Math.hypot(v.x - r.position.x, v.y - r.position.z)
        const k = own || distance > 18 ? 1 : 1 - Math.exp(-dt * 5)
        r.position.x += (v.x - r.position.x) * k
        r.position.z += (v.y - r.position.z) * k
        r.position.y = 0.16 + (own ? height : 0)
        r.visible = !own || back > (w < h ? 4 : 2.9)
        const angle = (v.heading ?? Math.PI) - r.rotation.y
        r.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 14)
        model.pose(
          p.motion ? t * 0.001 : 0,
          p.motion && (own ? speed > 0.1 : distance > 0.12),
          own && height > 0,
        )
        label.visible = p.tags && !own && r.position.distanceTo(cam.position) < 35
        label.position.copy(r.position)
        label.position.y += 3.65
        label.scale.setScalar(0.25)
        label.quaternion.copy(cam.quaternion)
      }
      city.animate(p.motion ? t * 0.001 : 1, pos.x, pos.y)
      renderer.render(scene, cam)
      map.clearRect(0, 0, 200, 200)
      map.lineWidth = 4
      map.font = 'bold 16px monospace'
      map.textAlign = 'center'
      for (const [i, v] of venues.entries()) {
        const x = 100 + v.x * 0.43,
          z = 100 + v.z * 0.43
        map.strokeStyle = '#ffffff66'
        map.beginPath()
        map.moveTo(100, 100)
        map.lineTo(x, z)
        map.stroke()
        map.fillStyle = '#' + v.color.toString(16).padStart(6, '0')
        map.beginPath()
        map.arc(x, z, 14, 0, 7)
        map.fill()
        map.fillStyle = 'white'
        map.fillText(String(i + 1), x, z + 6)
      }
      for (const v of players) map.fillRect(98 + v.x * 0.43, 98 + v.y * 0.43, 4, 4)
      map.save()
      map.translate(100 + pos.x * 0.43, 100 + pos.y * 0.43)
      map.rotate(-yaw)
      map.fillStyle = '#fff'
      map.beginPath()
      map.moveTo(0, -10)
      map.lineTo(7, 8)
      map.lineTo(0, 5)
      map.lineTo(-7, 8)
      map.fill()
      map.restore()
      frames++
      if (t - epoch > 1000) {
        measure(c.width + ' × ' + c.height + ' · ' + Math.round((frames * 1000) / (t - epoch)) + ' FPS')
        if (p.autoScale && t - epoch < 1600 && !paused) {
          const ratio = (frames * 1000) / (t - epoch) / Math.min(60, p.fps || 60)
          fastWindows = ratio > 0.96 ? fastWindows + 1 : 0
          if (ratio < 0.8) scale = Math.max(0.55, scale - 0.1)
          if (fastWindows >= 4) {
            scale = Math.min(1, scale + 0.05)
            fastWindows = 0
          }
        }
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
          Enable hardware acceleration for the 3D plaza. Games are still available below.
        </p>
      )}
      <button className="gl-map" aria-label="Travel map" onClick={() => props.enter('Travel')}>
        <canvas width="200" height="200" ref={mini} />
        <span>Travel ↗</span>
      </button>
      <button className="gl-view" onClick={props.switchView}>
        {p.camera} · V
      </button>
      {near >= 0 && (
        <button className="gl-play" onClick={() => props.enter(games[near])}>
          E · Play {games[near]}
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
