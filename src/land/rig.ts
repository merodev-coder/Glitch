import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Look, Slot } from '../../land-model'
export function rig(l: Look) {
  const root = new T.Group(),
    mat = new T.MeshLambertMaterial({ vertexColors: true })
  const color = (k: Slot, ...c: number[]) => c[l[k] || 0]
  const skin = color('Skin', 0xf4b47e, 0xad6042, 0xffdbc5, 0xc57a51, 0x643628, 0xf8aea7)
  const hair = color('Hair', 0x272234, 0xb74d20, 0xdddff6, 0xf25aa5, 0x46282a)
  const shirt = color('Shirt', 0xf6f4ed, 0x24c5ce, 0xf6465c, 0x9358ff, 0xffa61b)
  const pants = color('Pants', 0x29263e, 0x3877b0, 0x425e40, 0x7a2d61)
  const shoe = color('Shoes', 0xf6f4ee, 0x27273a, 0xa5f544, 0xe73550),
    black = 0x141320
  const pieces: T.BufferGeometry[] = []
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    round = 0,
  ) {
    const g = round
      ? new RoundedBoxGeometry(w, h, d, 1, round)
      : new T.BoxGeometry(w, h, d).toNonIndexed()
    g.rotateZ(tilt)
    g.translate(x, y, z)
    const v = new Float32Array(g.attributes.position.count * 3),
      col = new T.Color(c)
    for (let i = 0; i < v.length; i += 3) col.toArray(v, i)
    g.setAttribute('color', new T.BufferAttribute(v, 3))
    pieces.push(g)
  }
  function part(x: number, y: number) {
    const mesh = new T.Mesh(mergeGeometries(pieces), mat)
    pieces.splice(0).forEach((g) => g.dispose())
    mesh.position.set(x, y, 0)
    mesh.castShadow = true
    root.add(mesh)
    return mesh
  }
  // Local +Z faces forward. Each limb rotates about its shoulder or hip.
  box(shirt, 0, 1.51, 0, 1.08, 1.07, 0.64, 0, 0.045)
  box(black, 0, 1, 0, 1.1, 0.13, 0.65)
  box(shirt, 0, 1.91, -0.35, 0.9, 0.46, 0.31, 0, 0.09)
  box(black, 0, 1.45, -0.334, 0.58, 0.38, 0.03)
  for (const s of [-1, 1]) {
    box(shirt, s * 0.105, 1.47, -0.36, 0.073, 0.105, 0.02)
    box(black, s * 0.125, 1.83, 0.333, 0.036, 0.31, 0.035)
  }
  box(black, 0, 1.32, 0.332, 0.57, 0.17, 0.035)
  box(shirt, 0, 1.34, 0.36, 0.5, 0.13, 0.028)
  box(skin, 0, 2.43, 0, 0.89, 0.84, 0.82, 0, 0.105)
  for (const s of [-1, 1]) {
    box(skin, s * 0.45, 2.41, 0, 0.1, 0.17, 0.12)
    box(black, s * 0.176, 2.45, 0.414, 0.065, l.Face === 1 && s === 1 ? 0.035 : 0.125, 0.021)
    if (l.Face === 2) box(black, s * 0.18, 2.55, 0.423, 0.17, 0.04, 0.022, s * 0.29)
    if (l.Face === 3) box(0xe47975, s * 0.27, 2.33, 0.416, 0.15, 0.05, 0.017)
    if (l.Glasses)
      box(
        color('Glasses', 0, black, 0x715242, 0x48ebfc),
        s * 0.19,
        2.46,
        0.449,
        0.35,
        l.Glasses === 2 ? 0.23 : 0.18,
        0.069,
        0,
        0.03,
      )
  }
  if (l.Glasses) box(black, 0, 2.49, 0.44, 0.83, 0.04, 0.04)
  box(black, 0, 2.26, 0.413, 0.17, 0.032, 0.02)
  for (const s of [-1, 1]) box(black, s * 0.102, 2.29, 0.413, 0.076, 0.033, 0.02, 0.74 * s)
  if (l.Mask)
    box(color('Mask', 0, black, 0x5afdd9, 0x933bf9), 0, 2.235, 0.41, 0.79, 0.298, 0.119, 0, 0.04)
  box(hair, 0, 2.79, -0.02, 0.98, 0.29, 0.95, 0, 0.07)
  if (l.Hair !== 4) {
    box(hair, 0, 2.54, -0.357, 0.97, 0.55, 0.31)
    for (const s of [-1, 1]) box(hair, s * 0.423, 2.64, 0, 0.15, 0.42, 0.64, s * 0.06)
    for (let i = 0; i < 6; i++) {
      const x = i * 0.163 - 0.405
      box(hair, x, 2.81 + Math.sin(i * 3.8) * 0.065, 0.365, 0.217, 0.34, 0.28, 0.32 - x * 0.3, 0.025)
      box(hair, x, 2.97 + 0.06 * Math.cos(i * 3), -0.08, 0.265, 0.22, 0.76, 0.28, 0.035)
      box(hair, x, 2.345 + Math.sin(i * 3) * 0.045, -0.42, 0.184, 0.21, 0.16, 0.22)
    }
  }
  const body = part(0, 0)
  const limbs: ReturnType<typeof part>[] = []
  for (const side of [-1, 1]) {
    box(shirt, 0, -0.16, 0, 0.46, 0.55, 0.63, 0, 0.04)
    box(skin, 0, -0.7, 0, 0.424, 0.56, 0.555, 0, 0.046)
    box(black, 0, -0.38, 0, 0.47, 0.072, 0.64)
    if (l.Watch && side === 1) {
      box(black, 0, -0.684, 0, 0.45, 0.16, 0.58)
      box(color('Watch', 0, 0xc4cbce, 0xf4b326, 0x12fbc0), 0.239, -0.68, 0, 0.06, 0.21, 0.211)
    }
    limbs.push(part(side * 0.776, 1.94))
    box(pants, 0, -0.41, 0, 0.52, 0.86, 0.593, 0, 0.032)
    box(0x171622, side * 0.226, -0.42, 0, 0.096, 0.34, 0.46)
    box(shoe, 0, -0.85, 0.083, 0.534, 0.245, 0.77, 0, 0.044)
    box(0x212133, 0, -0.972, 0.083, 0.54, 0.068, 0.776)
    box(0xffffff, 0, -0.83, 0.476, 0.3, 0.048, 0.018)
    limbs.push(part(side * 0.274, 1))
  }
  return {
    root,
    pose(t: number, moving: boolean, jump = false) {
      const swing = jump ? 0.4 : moving ? Math.sin(t * 12) * 0.69 : Math.sin(t * 2) * 0.025
      limbs.forEach((m, i) => {
        m.rotation.x = (i === 0 || i === 3 ? 1 : -1) * swing
        m.rotation.z = i % 2 ? 0 : (i === 0 ? -1 : 1) * (jump ? 1.35 : 0.083)
      })
      body.position.y = moving ? Math.abs(swing) * 0.12 : Math.sin(t * 2) * 0.012
    },
    dispose() {
      root.removeFromParent()
      for (const m of [body, ...limbs]) m.geometry.dispose()
      mat.dispose()
    },
  }
}
export function lights(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xffebca, 2.15)
  sun.position.set(40, 70, 35)
  scene.add(new T.HemisphereLight(0xfff9ff, 0xc4b2d9, 1.86), sun)
  return sun
}
