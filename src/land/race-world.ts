import * as T from 'three'
import { sign } from './world'
import type { Track } from './track'
function car(paint: number) {
  const car = new T.Group()
  function part(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, roughness: 0.48 }),
    )
    mesh.position.set(x, y, z)
    car.add(mesh)
    return mesh
  }
  const black = 0x111728
  part(black, 0, 0.4, 0, 2, 0.35, 4.2)
  part(paint, 0, 0.77, 0, 2.08, 0.54, 4.25)
  part(0x17334c, 0, 1.16, -0.22, 1.78, 0.56, 2.1)
  part(paint, 0, 1.46, -0.28, 1.78, 0.1, 1.72)
  part(black, 0, 1.35, -1.97, 2.26, 0.13, 0.45)
  part(black, 0, 0.77, -2.135, 1.93, 0.42, 0.04)
  part(0xf9f9fc, 0, 0.74, -2.17, 0.6, 0.21, 0.03)
  for (const side of [-1, 1]) {
    part(black, side * 0.67, 1.19, -1.86, 0.09, 0.34, 0.08)
    part(0xffffff, side * 0.22, 1.52, -0.28, 0.13, 0.02, 1.71)
    part(0xffffff, side * 0.22, 1.05, 1.5, 0.13, 0.02, 1.21)
    part(paint, side * 1.1, 1.18, 0.62, 0.28, 0.15, 0.23)
    part(0xff0030, side * 0.66, 0.86, -2.18, 0.5, 0.17, 0.04).material.emissive.setHex(0xff1a0d)
    part(0xfff6ba, side * 0.65, 0.79, 2.14, 0.58, 0.19, 0.09)
    for (const z of [-1.32, 1.32]) {
      const tire = new T.Mesh(
        new T.CylinderGeometry(0.45, 0.45, 0.34, 14),
        new T.MeshLambertMaterial({ color: black }),
      )
      tire.rotation.z = Math.PI / 2
      tire.position.set(side * 0.94, 0.47, z)
      car.add(tire)
      part(0xa2bed4, side * 1.12, 0.47, z, 0.02, 0.42, 0.42)
    }
  }
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x08162a, transparent: true, opacity: 0.42, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(1.58, 2.64, 1)
  shadow.position.y = 0.03
  car.add(shadow)
  return car
}
export function buildRace(scene: T.Scene, track: Track) {
  const { samples, route, index, at } = track
  const night = index === 3
  scene.background = new T.Color(route.sky)
  scene.fog = new T.Fog(night ? 0x573581 : route.sky, 64, 260)
  const sun = new T.DirectionalLight(0xffebda, 2.1)
  sun.position.set(18, 32, 8)
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xc8b7ff, 1.8))
  const ocean = new T.Mesh(
    new T.PlaneGeometry(2400, 2400),
    new T.MeshBasicMaterial({ color: night ? 0x101038 : 0x29bada }),
  )
  ocean.rotation.x = -Math.PI / 2
  ocean.position.y = -3
  scene.add(ocean)
  // Share the same irregular coastline across the beach and the two bands of surf.
  function coast(radius: number, height: number) {
    const geo = new T.CylinderGeometry(radius, radius + 6, height, 144)
    const points = geo.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = points.getZ(i)
      const a = Math.atan2(z, x)
      const f = 1 + (6 * Math.sin(a * 5) + 4 * Math.cos(a * 9) + 2 * Math.sin(a * 17)) / 192
      points.setXYZ(i, x * f, points.getY(i), z * f)
    }
    geo.computeVertexNormals()
    return geo
  }
  for (const [r, color] of [
    [209, night ? 0x352070 : 0x50dce2],
    [197, night ? 0x7044aa : 0xd9fbef],
  ]) {
    const surf = new T.Mesh(coast(r, 0.2), new T.MeshBasicMaterial({ color }))
    surf.position.y = r === 197 ? -2.85 : -2.94
    scene.add(surf)
  }
  const island = new T.Mesh(coast(192, 5), new T.MeshLambertMaterial({ color: route.ground }))
  island.position.y = -3.2
  scene.add(island)
  const vertices: number[] = [],
    colors: number[] = []
  function strip(i: number, x1: number, x2: number, y1: number, y2: number, color: number) {
    const next = (i + 1) % samples.length,
      shade = new T.Color(color)
    for (const [j, x, y] of [
      [i, x1, y1],
      [next, x1, y1],
      [i, x2, y2],
      [next, x1, y1],
      [next, x2, y2],
      [i, x2, y2],
    ]) {
      const s = samples[j]
      vertices.push(s.position.x + x * s.right.x, s.position.y + y, s.position.z + x * s.right.z)
      colors.push(shade.r, shade.g, shade.b)
    }
  }
  const shapes = [new T.BoxGeometry(), new T.ConeGeometry(0.5, 1, 8), new T.DodecahedronGeometry(0.5)]
  const batches = shapes.map(() => [] as { matrix: T.Matrix4; color: T.Color }[])
  const dummy = new T.Object3D()
  function prop(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    shape = 0,
    angle = 0,
  ) {
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(0, angle, 0)
    dummy.updateMatrix()
    batches[shape].push({ matrix: dummy.matrix.clone(), color: new T.Color(color) })
  }
  for (const [i, s] of samples.entries()) {
    strip(i, -9, 9, 0, 0, night ? 0x29283f : 0x414553)
    if (i % 10 < 4) strip(i, -0.1, 0.1, 0.02, 0.02, 0xfff6ca)
    if (i < 2)
      for (let cell = -10; cell < 10; cell++)
        strip(i, cell * 0.62, (cell + 1) * 0.62, 0.035, 0.035, (cell + i) % 2 ? 0x121421 : 0xffffff)
    for (const side of [-1, 1]) {
      strip(i, side * 6, side * 6.23, 0.02, 0.02, 0xffffff)
      strip(i, side * 6.23, side * 7, 0.025, 0.025, i % 6 < 3 ? 0xfff5de : route.accent)
      strip(i, side * 8.45, side * 8.45, 0, 0.87, i % 16 < 8 ? 0xe7edf2 : route.accent)
      strip(i, side * 8.45, side * 8.9, 0.87, 0.87, night ? 0x6efaff : 0xf8fafb)
      strip(i, side * 8.9, side * 8.9, 0.87, -28, night ? 0x3a3659 : 0x657083)
      if (i % 18 === 0) {
        const p = s.position.clone().addScaledVector(s.right, side * 8.7)
        prop(0x141c30, p.x, p.y + 1, p.z, 0.23, 2, 0.23)
        prop(route.accent, p.x, p.y + 2, p.z, 0.44, 0.48, 0.44)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  let seed = 38
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 610; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * 185,
      x = r * Math.cos(a),
      z = r * Math.sin(a)
    if (samples.some((s) => (s.position.x - x) ** 2 + (s.position.z - z) ** 2 < 16 ** 2)) continue
    const h = 8 + rand() * 19
    if (index === 3) {
      const height = h * 2.6
      prop(route.hill, x, height / 2 - 1, z, 9, height, 9)
      for (let k = 2; k < height - 1; k += 4)
        prop(i % 2 ? 0xa665f7 : 0x2098de, x, k, z, 9.12, 0.48, 9.12)
    } else if (index === 1) {
      prop(i % 2 ? route.hill : 0xdd7445, x, h * 0.25, z, 13, h, 12, 2)
      prop(0xffb46b, x, h * 0.66, z, 7, h * 0.18, 8, 2)
    } else if (index === 2) {
      prop(0x215262, x, h * 0.26, z, 8, h * 0.78, 8, 1)
      prop(0xf2fcff, x, h * 0.52, z, 6, h * 0.58, 6, 1)
    } else {
      prop(0x9c5634, x, h * 0.25 - 1, z, 0.86, h * 0.52, 0.85)
      for (let k = 0; k < 5; k++)
        prop(
          k % 2 ? 0x22a573 : 0x62d65c,
          x + Math.sin(k * 1.26) * 2,
          h * 0.49,
          z + Math.cos(k * 1.26) * 2,
          3.6,
          2.3,
          6.7,
          2,
          k * 1.26,
        )
    }
  }
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48,
      r = 200 + rand() * 45
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    const ridge = Math.sin(3 * a + index) + 0.45 * Math.cos(7 * a)
    if (ridge < 0.1 || night) {
      const size = rand() * 11 + 3
      prop(night ? 0x553d82 : 0x79778a, x, -3, z, size, size * 0.72, size * 1.23, 2, a)
    } else {
      const h = 10 + (rand() * 41 + 25) * ridge
      const w = 25 + rand() * 39
      prop(route.hill, x, h * 0.38 - 3, z, w, h, w, 1, a)
      if (index === 2) prop(0xffffff, x, h * 0.77 - 3, z, w * 0.27, h * 0.27, w * 0.27, 1, a)
    }
  }
  for (let i = 0; i < 480; i++) {
    const a = rand() * Math.PI * 2,
      r = 218 + rand() * 310
    prop(
      night ? 0x6953a9 : 0x95f6f6,
      Math.sin(a) * r,
      -2.92,
      Math.cos(a) * r,
      3 + rand() * 10,
      0.04,
      0.8,
      0,
      a,
    )
  }
  for (const [i, batch] of batches.entries()) {
    if (!batch.length) continue
    const mesh = new T.InstancedMesh(shapes[i], new T.MeshLambertMaterial(), batch.length)
    batch.forEach(({ matrix, color }, n) => {
      mesh.setMatrixAt(n, matrix)
      mesh.setColorAt(n, color)
    })
    scene.add(mesh)
  }
  const start = at(0)
  for (const side of [-1, 1]) {
    const p = start.position.clone().addScaledVector(start.right, 7.65)
    const pole = new T.Mesh(
      new T.BoxGeometry(0.8, 7, 0.8),
      new T.MeshLambertMaterial({ color: route.accent }),
    )
    pole.position.copy(p)
    pole.position.y += 3.5
    scene.add(pole)
  }
  const gate = sign('GLITCH   //   RACING', '#141623', '#ffffff')
  gate.scale.setScalar(1.68)
  gate.position.copy(start.position)
  gate.position.y += 6.6
  gate.rotation.y = Math.atan2(-start.dir.x, -start.dir.z)
  scene.add(gate)
  const cars = [car(0xff462e), car(0x27bcff)]
  scene.add(...cars)
  return cars
}
