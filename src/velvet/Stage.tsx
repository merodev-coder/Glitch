import { useEffect, useRef } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { SignalView } from '../../signal'
import { framePacer } from '../land/timing'
import { dispose } from '../land/world'
import { patron } from './cast'
import { club } from './club'
import { brass, glow, tools } from './sculpt'
type Props = {
  room?: SignalView
  mask: number
  mode: string
  motion: boolean
  shadows: boolean
  resolution: number
  fps: number
}
const layouts = [[], [0], [-1, 1], [-1, 0, 1]]
export function seating(v: SignalView) {
  return v.seats
    .slice(v.me + 1)
    .concat(v.seats.slice(0, v.me))
    .map((s, i) => ({
      ...s,
      index: (v.me + 1 + i) % v.seats.length,
      place: layouts[v.seats.length - 1][i],
    }))
}
export function Stage(props: Props) {
  const cv = useRef<HTMLCanvasElement>(null)
  const state = useRef(props)
  state.current = props
  useEffect(() => {
    const c = cv.current!
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(39, 1, 0.1, 32)
    const renderer = new T.WebGLRenderer({
      canvas: c,
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.01
    renderer.shadowMap.enabled = props.shadows
    renderer.shadowMap.type = T.PCFShadowMap
    const pmrem = new T.PMREMGenerator(renderer),
      roomEnv = new RoomEnvironment()
    const env = pmrem.fromScene(roomEnv, 0.045)
    roomEnv.dispose()
    pmrem.dispose()
    scene.environment = env.texture
    scene.environmentIntensity = 0.084
    const kit = tools(),
      dust = club(scene, kit)
    const cast = Array.from({ length: 4 }, (_, i) => patron(i, kit))
    cast.forEach((actor) => scene.add(actor.root))
    const { add, box, ring, ball, bake } = kit
    const group = new T.Group()
    scene.add(group)
    const cards = Array.from({ length: 2 }, (_, i) => {
      const g = new T.Group()
      add(g, new RoundedBoxGeometry(0.284, 0.016, 0.402, 3, 0.008), 0x64132e)
      for (const side of [-1, 1]) {
        box(g, brass, side * 0.126, 0.009, 0, 0.005, 0.002, 0.364)
        box(g, brass, 0, 0.009, side * 0.181, 0.256, 0.002, 0.005)
      }
      ring(g, brass, 0, 0.01, 0, 0.081, 0.004).rotation.x = Math.PI / 2
      box(g, brass, 0, 0.01, 0, 0.075, 0.002, 0.075).rotation.y = 0.785
      bake(g)
      g.position.x = i * 0.324 - 0.162
      g.rotation.y = i * 0.24 - 0.13
      group.add(g)
      return g
    })
    const dice = Array.from({ length: 3 }, (_, i) => {
      const g = new T.Group()
      add(g, new RoundedBoxGeometry(0.202, 0.202, 0.202, 4, 0.024), 0x541630)
      const dots = glow(0xffdf92)
      for (const x of [-0.053, 0, 0.053])
        for (const y of [-0.053, 0, 0.053]) {
          if (x * y !== 0 || x === y) ball(g, dots, x, y, 0.102, 0.014)
          if (x === y) ball(g, dots, x, 0.102, y, 0.014)
          if (y) ball(g, dots, 0.102, y, x, 0.014)
        }
      bake(g)
      g.position.x = (i - 1) * 0.284
      group.add(g)
      return g
    })
    const spot = new T.PointLight(0xffbc54, 0, 3.1)
    scene.add(spot)
    const pace = framePacer()
    let id = 0,
      version = -1,
      move = 0,
      px = 0,
      py = 0
    function look(e: PointerEvent) {
      px = e.clientX / innerWidth - 0.5
      py = e.clientY / innerHeight - 0.5
    }
    window.addEventListener('pointermove', look)
    function draw(ms: number) {
      id = requestAnimationFrame(draw)
      const { mask, room: v, motion, resolution, mode, fps } = state.current
      if (!pace(ms, fps)) return
      const w = c.clientWidth,
        h = c.clientHeight
      if (!w || !h) return
      const scale = (Math.min(1.5, devicePixelRatio, 1660 / w) * resolution) / 100
      if (c.width !== Math.floor(w * scale) || c.height !== Math.floor(h * scale))
        renderer.setSize(w * scale, h * scale, false)
      const t = motion ? ms * 0.001 : 0
      dust.rotation.y = t * 0.033
      const lobby = !v || v.stage === 'lobby'
      const select = v ? v.seats[v.me].mask : mask
      const players = lobby ? [{ mask: select, place: 0, index: -1 }] : seating(v!)
      const active = v?.stage === 'turn' ? v.turn : v?.reveal?.winner
      const focus = players.find((x) => x.index === active)
      cast.forEach((a) => (a.root.visible = false))
      for (const { mask: k, place: d, index } of players) {
        const actor = cast[k],
          { head, body, gaze, arms, root } = actor
        const current = focus?.index === index
        root.visible = true
        root.position.set(lobby ? 0 : d * 1.82, 0, lobby ? -0.8 : d ? -1.08 : -2.17)
        root.rotation.y = lobby ? -0.22 + Math.sin(t * 0.51) * 0.15 : -d * 0.82
        const beat = Math.sin(t * 1.83 + k)
        head.position.y = 1.396 + 0.014 * beat
        head.rotation.set(
          0.1 + Math.sin(t * 0.93 + k) * 0.036 + (current ? 0.099 : 0),
          d * 0.33 + Math.sin(t * 0.89 + k) * 0.136 + (motion ? px * 0.15 : 0),
          0.042 * Math.sin(t + k) + (current ? -0.06 : 0),
        )
        body.scale.y = 1 + 0.013 * beat
        gaze.scale.y = Math.max(0.04, Math.min(1, Math.abs(((t + k * 1.4) % 4.7) - 1.64) * 13))
        gaze.position.x = motion ? px * 0.025 : 0
        arms.forEach((a, i) => {
          a.rotation.x = -0.028 * (1 + beat) - (current && i === 0 ? 0.164 : 0)
          a.rotation.y = 0.041 * Math.sin(t + i + k)
        })
      }
      spot.intensity = focus ? 2.3 : 0
      spot.position.set((focus?.place || 0) * 1.54, 1.99, focus?.place ? -0.16 : -1.24)
      if (version !== (v?.version ?? -1)) {
        version = v?.version ?? -1
        move = ms
      }
      const progress = motion ? Math.max(0, 1 - (ms - move) / 530) : 0
      const claim = v?.claim,
        origin = players.find((x) => x.index === claim?.owner)?.place
      const echo = (v?.mode ?? mode) === 'Echo'
      group.visible = !lobby && !!claim
      cards.forEach((o, i) => {
        o.visible = !echo && i < (claim?.count || 1)
        o.position.x = claim?.count === 1 ? 0 : i * 0.32 - 0.16
      })
      dice.forEach((o, i) => {
        o.visible = echo
        o.rotation.set(progress * 10 * (i + 1), 0.33 * i + progress * 7, 0)
      })
      group.position.set(
        (origin || 0) * 1.3 * progress,
        (echo ? 0.113 : 0.017) + Math.sin(progress * Math.PI) * 0.32,
        progress * (origin === undefined ? 1.62 : origin ? -0.79 : -1.51),
      )
      group.rotation.y = progress * 2
      cam.aspect = w / h
      const close = lobby && cam.aspect > 1.25
      cam.fov = lobby
        ? close
          ? 32
          : 39
        : Math.max(39, (2 * Math.atan(0.536 / cam.aspect) * 180) / Math.PI)
      cam.position.set(motion ? px * 0.18 : 0, lobby ? 1.57 : 2.05, lobby ? 3.85 : 4.76)
      cam.lookAt(
        close ? -1.06 : 0,
        (lobby ? 1.12 : 0.76) + (motion ? py * 0.073 : 0),
        lobby ? -0.8 : -0.53,
      )
      cam.updateProjectionMatrix()
      renderer.render(scene, cam)
    }
    id = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointermove', look)
      scene.remove(dust)
      dust.geometry.dispose()
      dust.material.dispose()
      dispose(scene)
      scene.traverse((obj) => {
        if (obj instanceof T.Light) obj.dispose()
      })
      env.dispose()
      renderer.dispose()
    }
  }, [])
  return <canvas aria-label="Velvet Signal 3D club" ref={cv} />
}
