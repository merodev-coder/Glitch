import { festival } from './festival'
import type { Landmark } from './atlas'
import * as T from 'three'
import { venues } from '../../land-model'
import { lights } from './rig'
export function sign(text: string, bg = '#141526', fg = '#fff') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const c = canvas.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, 512, 96)
  c.fillStyle = fg
  c.font = 'bold 50px monospace'
  c.textAlign = 'center'
  c.fillText(text, 256, 65, 470)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.Mesh(new T.PlaneGeometry(10, 1.875), new T.MeshBasicMaterial({ map, side: T.DoubleSide }))
}
export function dispose(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Sprite) {
      o.geometry?.dispose()
      o.material.map?.dispose()
      o.material.dispose()
      if (o instanceof T.InstancedMesh) o.dispose()
    }
  })
}
export function world(scene: T.Scene) {
  const marks: Landmark[] = []
  const sun = lights(scene)
  sun.position.set(-35, 65, 30)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 150 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.07
  sun.shadow.bias = -0.0004
  scene.add(sun.target)
  scene.fog = new T.FogExp2(0xc3dbff, 0.0062)
  const sky = new T.Mesh(
    new T.SphereGeometry(480, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying float h; void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying float h; void main(){gl_FragColor=vec4(mix(vec3(.88,.91,1.),vec3(.17,.46,.94),smoothstep(.0,.52,h)),1.);}',
    }),
  )
  scene.add(sky)
  let seed = 354
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tau = 2 * Math.PI,
    ink = 0x242446,
    stone = 0xf5dbb7,
    teal = 0x29cad6,
    gold = 0xffbc42
  const forms = [
    new T.BoxGeometry(),
    new T.CylinderGeometry(0.5, 0.5, 1, 48),
    new T.ConeGeometry(0.5, 1, 8),
    new T.DodecahedronGeometry(0.5),
    new T.CylinderGeometry(0.32, 0.5, 1, 8),
  ]
  const groups = new Map<string, { form: number; colors: number[]; matrices: T.Matrix4[] }>()
  const dummy = new T.Object3D()
  function add(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    form = 0,
  ) {
    const key = form + ':' + (w > 50 ? 'ground' : Math.floor(x / 75) + ':' + Math.floor(z / 75))
    let g = groups.get(key)
    if (!g) {
      g = { form, colors: [], matrices: [] }
      groups.set(key, g)
    }
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, angle, 0)
    dummy.scale.set(w, h, d)
    dummy.updateMatrix()
    g.matrices.push(dummy.matrix.clone())
    g.colors.push(c)
  }
  const obstacles: { x: number; z: number; w: number; d: number }[] = []
  function block(x: number, z: number, w: number, d = w) {
    obstacles.push({ x, z, w: w / 2 + 0.56, d: d / 2 + 0.56 })
  }
  function disc(c: number, x: number, z: number, d: number, h: number) {
    add(c, x, h - 0.12, z, d, 0.24, d, 0, 1)
  }
  const pink = 0xff84b2
  function tree(x: number, z: number, h: number, cherry = false) {
    marks.push({ kind: cherry ? 'cherry' : 'tree', x, z, angle: 0, color: 0, size: h })
    add(0x704337, x, h * 0.28, z, h * 0.12, h * 0.56, h * 0.12)
    if (cherry) {
      for (let i = -1; i <= 1; i++)
        add(
          [0xe65592, pink, 0xffabcd][i + 1],
          x + i * h * 0.22,
          h * (i === 0 ? 0.87 : 0.68),
          z + i * h * 0.06,
          h * 0.67,
          h * 0.56,
          h * 0.69,
          i,
          3,
        )
    } else
      for (let i = 0; i < 3; i++)
        add(
          [0x096863, 0x16916d, 0x42b876][i],
          x,
          h * (0.45 + i * 0.2),
          z,
          h * (0.65 - 0.12 * i),
          h * 0.56,
          h * (0.65 - 0.12 * i),
          0,
          2,
        )
    block(x, z, h * 0.12)
  }
  function lamp(x: number, z: number) {
    block(x, z, 0.52)
    add(ink, x, 2.1, z, 0.17, 4.2, 0.17)
    add(ink, x, 0.4, z, 0.52, 0.8, 0.52)
    add(gold, x, 0.9, z, 0.4, 0.2, 0.4)
    add(0xffec9f, x, 4.35, z, 0.73, 0.93, 0.73)
    add(ink, x, 5, z, 1.25, 0.55, 1.25, 0, 2)
    add(gold, x, 5.29, z, 0.19, 0.28, 0.19)
  }
  function tower(x: number, z: number, h: number, c: number) {
    marks.push({ kind: 'tower', x, z, angle: 0, color: c, size: h })
    add(stone, x, h / 2, z, 6, h, 6, 0, 1)
    for (const k of [0.16, 0.85, 0.98]) add(gold, x, h * k, z, 6.34, 0.42, 6.34, 0, 1)
    add(c, x, h + 3.6, z, 8, 8, 8, 0, 2)
    add(gold, x, h + 7.9, z, 0.18, 2, 0.18)
    add(c, x + 1.05, h + 8.5, z, 2, 1.2, 0.1)
    for (const i of [-1, 1]) add(ink, x, h * 0.7, z + i * 2.97, 1.25, 3, 0.15)
    block(x, z, 5)
  }
  function banner(text: string, x: number, y: number, z: number, angle = 0) {
    const m = sign(text)
    m.position.set(x, y, z)
    m.rotation.y = angle
    scene.add(m)
  }
  function shop(x: number, z: number, c: number, angle: number, h: number) {
    marks.push({ kind: 'shop', x, z, angle, color: c, size: h })
    const w = 11
    function piece(color: number, u: number, y: number, v: number, a: number, b: number, d: number) {
      add(
        color,
        x + u * Math.cos(angle) + v * Math.sin(angle),
        y,
        z - u * Math.sin(angle) + v * Math.cos(angle),
        a,
        b,
        d,
        angle,
      )
    }
    piece(stone, 0, h / 2, 0, w, h, 9)
    piece(c, 0, h + 0.25, 0, w + 0.8, 0.65, 9.7)
    piece(0xfff4dd, 0, h - 0.25, 0, w + 0.42, 0.35, 9.5)
    piece(0x443348, 0, 5.16, 4.62, w, 0.34, 0.37)
    for (const side of [-1, 1]) {
      piece(0xfff4dc, side * 5.23, h / 2, 4.6, 0.45, h, 0.5)
      piece(0x56353b, side * 3.54, 1.02, 4.91, 3.65, 0.48, 0.9)
      for (let i = -2; i <= 2; i++)
        piece(i % 2 ? 0xff909e : 0x3eb776, side * 3.54 + 0.67 * i, 1.35, 4.98, 0.62, 0.32, 0.65)
    }
    piece(ink, 0, 0.42, 0, w, 0.8, 9.1)
    piece(ink, 0, 2, 4.54, 2.25, 4, 0.2)
    for (const u of [-3.55, 3.55]) {
      piece(0x285379, u, 2.4, 4.56, 3.3, 2.65, 0.23)
      piece(0x77d8ef, u, 2.6, 4.7, 2.92, 2.12, 0.08)
      piece(0xffffff, u, 2.4, 4.8, 0.15, 2.7, 0.12)
    }
    for (let i = -5; i <= 5; i++) piece(i % 2 ? c : 0xfff6db, i, 4.6, 5.28, 1, 0.65, 2.1)
    for (let j = 6; j < h - 1; j += 3.8)
      for (let k = -1; k <= 1; k++) {
        piece(ink, k * 3, j + 0.55, 4.58, 1.8, 2.35, 0.23)
        piece(0xffda77, k * 3, j + 0.55, 4.73, 1.42, 1.95, 0.08)
        piece(c, k * 3, j - 0.68, 4.75, 2.3, 0.32, 0.54)
      }
    block(x, z, Math.abs(Math.sin(angle)) > 0.8 ? 9 : w, Math.abs(Math.sin(angle)) > 0.8 ? w : 9)
  }
  add(0x63bf79, 0, -0.51, 0, 460, 1, 460)
  add(0x3dd3de, 0, -2, 0, 900, 0.5, 900)
  for (let i = 0; i < 86; i++) {
    const a = (i * tau) / 86,
      r = 270 + rand() * 52,
      h = 30 + rand() * 90
    add(0x758fc7, Math.sin(a) * r, h * 0.38, Math.cos(a) * r, 70, h, 60, a, 2)
    add(0xffffff, Math.sin(a) * r, h * 0.79, Math.cos(a) * r, 15, h * 0.22, 13, a, 2)
  }
  for (let i = 0; i < 64; i++) {
    const a = rand() * tau,
      r = 85 + rand() * 155,
      y = 32 + rand() * 43
    for (let j = -1; j <= 1; j++)
      add(0xfff8ff, r * Math.sin(a) + j * 9, y - Math.abs(j) * 3, r * Math.cos(a), 22, 11, 15, a, 3)
  }
  for (const [i, v] of venues.entries()) {
    const r = Math.hypot(v.x, v.z),
      a = Math.atan2(v.x, v.z),
      dx = Math.cos(a),
      dz = -Math.sin(a)
    add(0xe3caaa, v.x / 2, 0.008 + i * 0.004, v.z / 2, 15, 0.02, r, a)
    // A colour-coded string of lanterns marks each road out of the plaza.
    for (const distance of [44, r - 34]) {
      for (const side of [-1, 1]) {
        const x = (distance * v.x) / r + side * 6.7 * dx,
          z = (distance * v.z) / r + side * 6.7 * dz
        add(ink, x, 4.6, z, 0.23, 9.2, 0.23)
        add(gold, x, 9.2, z, 0.55, 0.55, 0.55, 0, 3)
        block(x, z, 0.25)
      }
      for (let k = -20; k <= 20; k++) {
        const d = k * 0.335,
          h = 7.1 + 1.85 * (k / 20) ** 2
        const x = (distance * v.x) / r + d * dx,
          z = (distance * v.z) / r + d * dz
        add(ink, x, h, z, 0.36, 0.11, 0.11, a)
        if (k % 4 === 0) {
          add(k % 8 ? v.color : gold, x, h - 0.55, z, 0.68, 0.94, 0.68, a, 3)
          add(ink, x, h - 1, z, 0.4, 0.16, 0.4, a)
        }
      }
    }
    for (const side of [-1, 1]) {
      add(v.color, v.x / 2 + side * 6.7 * dx, 0.04, v.z / 2 + side * 6.7 * dz, 0.26, 0.05, r, a)
      for (let d = 42; d < r - 30; d += 16) {
        const x = (d * v.x) / r,
          z = (d * v.z) / r
        lamp(x + side * 6 * dx, z + side * 6 * dz)
        tree(x + side * 10 * dx, z + side * 10 * dz, 7 + rand() * 6, d % 3 === 0)
        if (d % 32 === 10)
          shop(x + side * 19 * dx, z + side * 19 * dz, v.color, a - (side * Math.PI) / 2, 9 + rand() * 9)
      }
    }
    disc(v.color, v.x, v.z, 62, 0.085)
    disc(0xf5e0bd, v.x, v.z, 60, 0.11)
    disc(ink, v.x, v.z, 15, 0.13)
    disc(v.color, v.x, v.z, 13, 0.15)
    const s = v.z > 0 ? -1 : 1
    const z = v.z - s * 15
    shop(v.x, z, v.color, s === 1 ? 0 : Math.PI, 10)
    for (const k of [-1, 1]) {
      tower(v.x + k * 10, z, 14 + (i % 2) * 6, v.color)
      for (let n = -1; n <= 1; n++)
        shop(v.x + k * 25, v.z + n * 14, v.color, (-k * Math.PI) / 2, 9 + rand() * 9)
    }
    banner(v.label.toUpperCase(), v.x, 7, z + s * 4.95, s === 1 ? 0 : Math.PI)
    if (i === 3) {
      add(ink, v.x, 15, z, 9, 9, 9, 0, 3)
      banner('8', v.x, 15, z - 4.5, Math.PI)
    } else if (i === 2) {
      for (const offset of [-4, 4]) {
        for (let k = 0; k < 18; k++)
          add(
            [0xe32d54, 0xffffff, 0x245ce9, 0xffffff][k % 4],
            v.x + offset,
            1.9 + k * 0.45,
            z + 5.53,
            1.12,
            0.46,
            1.12,
            0,
            1,
          )
        for (const h of [1.58, 9.97]) add(ink, v.x + offset, h, z + 5.53, 1.35, 0.38, 1.35, 0, 1)
      }
      banner('BARBER', v.x, 11.8, z + 1)
    } else if (i === 0)
      for (let j = 0; j < 10; j++)
        for (let k = 0; k < 4; k++)
          add((k + j) % 2 ? ink : 0xffffff, v.x + j - 4.5, 11.1 + k, z, 1, 1, 0.3)
    else if (i === 1) {
      add(v.color, v.x, 13.7, z, 5, 6.4, 1.1)
      add(v.color, v.x, 15.4, z, 9, 2.9, 1.1)
      add(ink, v.x, 16.5, z + 0.1, 2.3, 0.9, 1.25)
      add(ink, v.x, 13.8, z + 0.6, 2, 0.95, 0.18)
      for (const k of [-1, 1]) add(0xffffff, v.x + k * 0.48, 13.8, z + 0.72, 0.33, 0.4, 0.08)
    } else {
      for (const k of [-1, 1]) {
        add(ink, v.x + k * 2.22, 12.75, z, 4, 3.3, 1)
        add(0x6be7ed, v.x + k * 2.22, 12.75, z - 0.56, 3.2, 2.5, 0.14)
        add(0xffffff, v.x + k * 2.22 - 0.7, 13.3, z - 0.66, 0.43, 0.68, 0.1)
      }
      add(ink, v.x, 13.85, z, 10, 0.6, 1)
    }
    if (i === 1 || i === 2 || i === 4)
      banner(
        i === 1 ? 'CLOTHING' : i === 2 ? 'HAIR + FACE' : 'ACCESSORIES',
        v.x,
        3.4,
        z + s * 6.7,
        s === 1 ? 0 : Math.PI,
      )
  }
  for (let i = 0; i < 800; i++) {
    const x = rand() * 442 - 221,
      z = rand() * 442 - 221
    if (
      Math.hypot(x, z) < 56 ||
      venues.some(
        (v) =>
          Math.hypot(v.x - x, v.z - z) < 38 || Math.abs(v.x * z - v.z * x) / Math.hypot(v.x, v.z) < 23,
      )
    )
      continue
    tree(x, z, 5 + rand() * 14, i % 5 === 0)
  }
  // Central promenade
  for (const [i, c] of [ink, gold, 0xc69c91, 0xffe1bc, 0xe4bba8, 0xfce1c5].entries())
    disc(c, 0, 0, [81, 80, 79, 76, 56, 54][i], 0.09 + i * 0.011)
  // Concentric paving, with a mosaic border at each entrance.
  for (const radius of [11, 14, 17, 20, 23, 27, 30, 34, 38]) {
    for (let i = 0; i < 80; i++) {
      const a = (i * tau) / 80
      add(
        radius === 27 ? ink : 0xd4a681,
        Math.sin(a) * radius,
        0.152,
        Math.cos(a) * radius,
        (radius * tau) / 80 + 0.03,
        0.012,
        radius === 27 ? 0.18 : 0.052,
        a,
      )
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = (i * tau) / 40,
      x = Math.sin(a),
      z = Math.cos(a)
    add(0xc09a86, x * 32, 0.151, z * 32, 0.07, 0.012, 8, a)
    add(0xe6b987, x * 18, 0.151, z * 18, 0.055, 0.012, 17, a)
    add(ink, x * 25, 0.156, z * 25, 1.34, 0.033, 1.34, a + 0.785)
    add(gold, x * 25, 0.16, z * 25, 1, 0.035, 1, a + 0.785)
    if (venues.some((v) => (v.x * x + v.z * z) / Math.hypot(v.x, v.z) > 0.943)) continue
    if (i === 0) continue // Keep the spawn and default camera sightline clear.
    const r = i === 1 || i === 39 ? 43 : 36
    if (r === 43) lamp(x * 39, z * 39)
    else if (i % 2 === 0) lamp(x * 31, z * 31)
    else {
      for (const side of [-1, 1])
        add(ink, x * 30.5 + side * z * 1.5, 0.53, z * 30.5 - side * x * 1.5, 0.28, 0.77, 1.25, a)
      for (const side of [-1, 0, 1])
        add(0xb16339, x * (30.5 + side * 0.4), 0.91, z * (30.5 + side * 0.4), 4, 0.16, 0.37, a)
      add(0xa85b35, x * 31.16, 1.38, z * 31.16, 4, 0.78, 0.19, a)
      block(x * 30.5, z * 30.5, 2.25)
    }
    add(0xae877a, x * r, 0.61, z * r, 5.3, 1, 4.8, a)
    add(0xffedc7, x * r, 1.15, z * r, 5.57, 0.24, 5, a)
    add(0x42b16f, x * r, 1.32, z * r, 5.1, 0.35, 4.5, a)
    tree(x * r, z * r, 11 + rand() * 6, i % 3 !== 1)
    block(x * r, z * r, 5)
    for (let j = 0; j < 14; j++)
      add(
        j % 2 ? pink : gold,
        x * r + rand() * 4 - 2,
        1.62,
        z * r + rand() * 4 - 2,
        0.56,
        0.5,
        0.52,
        a,
        3,
      )
    if (i % 2 && r === 36)
      shop(x * 49, z * 49, [0xff597e, teal, 0xac79ff, gold][i % 4], a + Math.PI, 10 + rand() * 11)
  }
  for (const s of [-1, 1]) tower(s * 10, -40, 18, 0x6654ce)
  add(stone, 0, 10, -40, 18, 4, 3)
  add(gold, 0, 12, -40, 18, 0.45, 3.4)
  banner('GLITCH LAND', 0, 10, -38.3)
  for (let i = -4; i <= 4; i++) add(stone, i * 2, 12.7, -40, 1.2, 1.25, 3)
  disc(ink, 0, 0, 18, 0.46)
  disc(gold, 0, 0, 17.6, 0.63)
  disc(stone, 0, 0, 17.3, 1)
  disc(0x28d9eb, 0, 0, 16, 1.03)
  disc(ink, 0, 0, 6, 1.6)
  disc(gold, 0, 0, 5, 1.78)
  block(0, 0, 16)
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    add(i % 3 ? 0xfbe8ce : 0xffc94b, 8.54 * Math.sin(a), 1.03, 8.54 * Math.cos(a), 1.42, 0.26, 0.88, a)
    if (i % 3 === 0) {
      add(ink, 8.68 * Math.sin(a), 0.77, 8.68 * Math.cos(a), 0.68, 0.68, 0.68, a + 0.78)
      add(teal, 8.83 * Math.sin(a), 0.77, 8.83 * Math.cos(a), 0.61, 0.43, 0.61, a + 0.78)
    }
  }
  const animateFestival = festival(scene)
  const mat = new T.MeshLambertMaterial()
  for (const g of groups.values()) {
    const mesh = new T.InstancedMesh(forms[g.form], mat, g.matrices.length)
    g.matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new T.Color(g.colors[i]))
    })
    mesh.receiveShadow = true
    mesh.castShadow = true
    scene.add(mesh)
  }
  const gem = new T.Mesh(
    new T.OctahedronGeometry(2.6),
    new T.MeshStandardMaterial({ color: 0x9740ef, emissive: 0x5404ba, flatShading: true }),
  )
  gem.scale.y = 1.6
  scene.add(gem)
  const rings = [0x52ffff, 0xff95ff, 0xffffff].map((color, i) => {
    const m = new T.Mesh(
      new T.TorusGeometry(5 + i * 0.66, 0.105, 6, 72),
      new T.MeshBasicMaterial({ color }),
    )
    m.position.y = 6.5
    scene.add(m)
    return m
  })
  return {
    sun,
    obstacles,
    marks,
    animate(t: number, x: number, z: number) {
      animateFestival(t, x, z)
      sky.position.set(x, 0, z)
      sun.position.set(x - 35, 65, z + 30)
      sun.target.position.set(x, 0, z)
      gem.rotation.y = t
      gem.position.y = 6.7 + Math.sin(t * 2) * 0.45
      rings.forEach((m, i) => m.rotation.set(1.1 + i * 0.9, t * 0.4 + i * 1.9, 0.25))
    },
  }
}
