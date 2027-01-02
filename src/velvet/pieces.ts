import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { SignalView } from '../../signal'
import { brass, glow, type Tools } from './sculpt'

function face(i: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 272
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff4cc'
  c.fillRect(0, 0, 192, 272)
  c.lineWidth = 6
  c.strokeStyle = '#a15a2b'
  c.strokeRect(9, 9, 174, 254)
  c.font = '136px Georgia'
  c.fillStyle = '#651335'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(['☀', '☾', '★', '♦'][i], 96, 137)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map })
}
export function pieces(scene: T.Scene, { add, box, ring, ball, bake }: Tools) {
  const group = new T.Group()
  scene.add(group)
  const faces = [0, 1, 2, 3].map(face)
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
    const front = add(g, new T.PlaneGeometry(0.28, 0.398), faces[0], 0, -0.009, 0)
    front.rotation.x = Math.PI / 2
    group.add(g)
    return { g, front }
  })
  const dots = glow(0xffdf92)
  const dice = Array.from({ length: 12 }, () => {
    const g = new T.Group()
    add(g, new RoundedBoxGeometry(0.196, 0.196, 0.196, 3, 0.022), 0x701635)
    for (const x of [-0.053, 0, 0.053])
      for (const y of [-0.053, 0, 0.053]) {
        if (y === x && x) ball(g, dots, x, y, 0.098, 0.014)
        if (x * y !== 0 || x === y) ball(g, dots, x, y, -0.098, 0.014)
        if (x * y !== 0) ball(g, dots, -0.098, y, x, 0.014)
        if (x === y) ball(g, dots, 0.098, y, x, 0.014)
        if (!x && !y) ball(g, dots, x, 0.098, y, 0.016)
        if (x) ball(g, dots, x, -0.098, y, 0.014)
      }
    bake(g)
    group.add(g)
    return g
  })
  return {
    dispose() {
      for (const mat of faces) {
        mat.map?.dispose()
        mat.dispose()
      }
    },
    draw(v: SignalView | undefined, progress: number, origin: number | undefined) {
      const c = v?.claim
      group.visible = !!c
      if (!c) return
      const reveal = v.reveal?.shown,
        echo = v.mode === 'Echo'
      const fly = reveal ? 0 : progress
      group.position.set(
        (origin || 0) * 1.3 * fly,
        (echo ? 0.112 : 0.02) + Math.sin(progress * Math.PI) * 0.32 + (reveal ? 0.16 : 0),
        fly * (origin === undefined ? 1.62 : origin ? -0.79 : -1.51),
      )
      group.rotation.y = fly * 2
      cards.forEach(({ g, front }, i) => {
        g.visible = !echo && i < c.count
        if (!g.visible) return
        g.position.x = c.count === 1 ? 0 : (i - 0.5) * (reveal ? 0.54 : 0.32)
        g.rotation.set(reveal ? Math.PI * (1 - progress) * 1.235 : 0, reveal ? 0 : i * 0.24 - 0.13, 0)
        g.scale.setScalar(reveal ? 1.7 : 1)
        if (reveal) front.material = faces[reveal[i]]
      })
      const count = reveal?.length ?? c.count
      dice.forEach((o, i) => {
        o.visible = echo && i < count
        if (!o.visible) return
        const n = reveal?.[i] ?? c.face
        const cols = count > 6 ? Math.ceil(count / 2) : count
        o.position.set(
          ((i % cols) - (cols - 1) / 2) * 0.239,
          0,
          count > 6 ? (i >= cols ? 0.134 : -0.134) : 0,
        )
        const half = Math.PI / 2
        o.rotation.set(
          [0, 0, -half, 0, 0, half, Math.PI][n] + progress * 10 * (i + 1),
          0,
          [0, 0, 0, half, -half, 0, 0][n] + progress * 7,
        )
      })
    },
  }
}
