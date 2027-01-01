import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { pockets, R, X, Z, guide, type Table } from './billiards'
export const inks = [
  '#fffdf0',
  '#f4bd12',
  '#2550d3',
  '#ef352c',
  '#8d37b2',
  '#fa7011',
  '#129251',
  '#841e26',
  '#11111b',
]
function ballMap(id: number) {
  const el = document.createElement('canvas')
  el.width = 512
  el.height = 256
  const c = el.getContext('2d')!
  c.fillStyle = '#fffcef'
  c.fillRect(0, 0, 512, 256)
  if (id) {
    c.fillStyle = inks[id > 8 ? id - 8 : id]
    c.fillRect(0, id > 8 ? 69 : 0, 512, id > 8 ? 118 : 256)
    for (const x of [128, 384]) {
      c.fillStyle = '#fffce9'
      c.beginPath()
      c.arc(x, 128, 45, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#111'
      c.font = '900 57px Arial'
      c.textAlign = 'center'
      c.fillText(String(id), x, 148)
    }
  }
  const map = new T.CanvasTexture(el)
  map.colorSpace = T.SRGBColorSpace
  return map
}
export function poolWorld(scene: T.Scene, t: Table) {
  const light = new T.DirectionalLight(0xfff4d7, 2.45)
  light.position.set(-3, 14, 4)
  scene.add(light, new T.HemisphereLight(0xe3edff, 0x9f8b80, 1.55))
  const box = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.08,
  ) => {
    const m = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), new T.MeshLambertMaterial({ color }))
    m.position.set(x, y, z)
    scene.add(m)
    return m
  }
  const disc = (r: number, color: number) => {
    const m = new T.Mesh(new T.CircleGeometry(r, 36), new T.MeshBasicMaterial({ color }))
    m.rotation.x = -Math.PI / 2
    scene.add(m)
    return m
  }
  box(0x0a101a, 0, -0.97, 0, 28.6, 1.48, 15.98, 0.6)
  box(0x95623a, 0, -0.56, 0, 28.58, 0.23, 15.94)
  box(0x583329, 0, -0.25, 0, 28.45, 1.18, 15.78, 0.41)
  box(0x096858, 0, 0.08, 0, 26.65, 0.5, 13.94)
  const cloth = box(0x087d70, 0, 0.28, 0, 25.7, 0.22, 13, 0.07)
  const tex = document.createElement('canvas')
  tex.width = 1024
  tex.height = 512
  const brush = tex.getContext('2d')!
  const lightPool = brush.createRadialGradient(512, 256, 30, 512, 256, 535)
  lightPool.addColorStop(0, '#16a68a')
  lightPool.addColorStop(1, '#05604f')
  brush.fillStyle = lightPool
  brush.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 28000; i++) {
    brush.fillStyle = i % 2 ? '#05243716' : '#ffffff14'
    brush.fillRect(Math.random() * 1024, Math.random() * 512, 1.3, 0.85)
  }
  brush.fillStyle = '#07393533'
  brush.textAlign = 'center'
  brush.font = '900 52px monospace'
  brush.fillText('GLITCH', 512, 272)
  brush.fillStyle = '#ffffff33'
  brush.fillRect(256, 0, 1, 512)
  brush.beginPath()
  brush.arc(765, 256, 5, 0, Math.PI * 2)
  brush.fill()
  const felt = new T.CanvasTexture(tex)
  felt.colorSpace = T.SRGBColorSpace
  cloth.material.color.set(0xffffff)
  cloth.material.map = felt
  const base = 0.4
  for (const k of [-1, 1]) {
    box(0x054e4b, k * (X + 0.26), base + 0.13, 0, 0.64, 0.36, 11.35)
    for (const j of [-1, 1]) box(0x075e53, j * 6.32, base + 0.13, k * (Z + 0.24), 11.36, 0.36, 0.64)
    for (let i = -3; i <= 3; i++)
      if (i) box(0xffd682, (i * X) / 4, 0.43, k * 7.38, 0.15, 0.04, 0.15).rotation.y = Math.PI / 4
    for (let i = -1; i <= 1; i++)
      box(0xffd682, k * 13.72, 0.43, (i * Z) / 2, 0.15, 0.04, 0.15).rotation.y = Math.PI / 4
  }
  const holes = pockets.map(([x, z]) => {
    const brass = disc(0.9, 0xbc8657)
    brass.position.set(x, 0.73, z)
    const rim = disc(0.84, 0x15181f)
    rim.position.set(x, 0.74, z)
    const hole = disc(0.65, 0x030609)
    hole.position.set(x, 0.75, z)
    return rim
  })
  const balls = t.balls.map((b) => {
    const mesh = new T.Mesh(
      new T.SphereGeometry(R, 36, 24),
      new T.MeshPhongMaterial({ map: ballMap(b.id), shininess: 55, specular: 0x858585 }),
    )
    mesh.rotation.x = -1.15
    scene.add(mesh)
    const shadow = disc(0.31, 0x03473e)
    return { mesh, shadow }
  })
  const stick = new T.Group()
  for (const [length, r1, r2, color, offset] of [
    [6, 0.062, 0.12, 0xffda95, 3.19],
    [3, 0.12, 0.15, 0x5a2424, 7.69],
    [0.13, 0.065, 0.065, 0x3e93cf, 0.13],
    [0.24, 0.155, 0.155, 0xffc75a, 9.22],
  ]) {
    const part = new T.Mesh(
      new T.CylinderGeometry(r1, r2, length, 16),
      new T.MeshPhongMaterial({ color }),
    )
    part.rotation.z = -Math.PI / 2
    part.position.x = -offset
    stick.add(part)
  }
  scene.add(stick)
  const ghost = new T.Mesh(
    new T.RingGeometry(R * 0.87, R, 32),
    new T.MeshBasicMaterial({ color: 0xffffff }),
  )
  ghost.rotation.x = -Math.PI / 2
  scene.add(ghost)
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(0.038, 6, 4),
    new T.MeshBasicMaterial({ color: 0xf5fff9 }),
    125,
  )
  dots.frustumCulled = false
  scene.add(dots)
  const mat = new T.Matrix4()
  return function render(angle: number, power: number, canAim: boolean, elapsed: number, stroke = 0) {
    const cue = t.balls[0]
    t.balls.forEach((b, i) => {
      const { mesh, shadow } = balls[i]
      mesh.visible = shadow.visible = !b.out
      mesh.position.set(b.x, base + R, b.z)
      shadow.position.set(b.x + 0.038, base, b.z - 0.027)
      const speed = Math.hypot(b.vx, b.vz)
      if (speed)
        mesh.rotateOnWorldAxis(new T.Vector3(b.vz / speed, 0, -b.vx / speed), (speed * elapsed) / R)
    })
    holes.forEach((m, i) => m.material.color.setHex(t.called === i ? 0xffc25b : 0x15181f))
    stick.visible = ghost.visible = dots.visible = canAim
    if (!canAim) return
    const dx = Math.cos(angle),
      dz = Math.sin(angle),
      back = R + 0.04 + power * 0.013 * (1 - stroke ** 2)
    stick.position.set(cue.x - back * dx, base + R, cue.z - back * dz)
    stick.rotation.set(0, -angle, -0.083, 'YXZ')
    const g = guide(t.balls, angle)
    ghost.position.set(g.x, base + R, g.z)
    let n = 0
    const distance = Math.hypot(g.x - cue.x, g.z - cue.z)
    for (let i = 0.44; i < distance - R; i += 0.25)
      dots.setMatrixAt(n++, mat.makeTranslation(cue.x + i * dx, base + R, cue.z + i * dz))
    if (g.hit)
      for (let i = 1; i < 5; i += 0.4)
        dots.setMatrixAt(
          n++,
          mat.makeTranslation(g.x + (g.hit.x - g.x) * i, base + R, g.z + (g.hit.z - g.z) * i),
        )
    dots.count = n
    dots.instanceMatrix.needsUpdate = true
  }
}
