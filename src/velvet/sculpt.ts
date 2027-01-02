import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
type Pos = [number, number, number]
export const brass = 0xd59446,
  brassLight = 0xffd68a,
  ink = 0x100f1c,
  porcelain = 0xfce5c3
export const glow = (color: number) => new T.MeshBasicMaterial({ color })
export function tools() {
  const paints = new Map<number, T.Material>()
  function paint(color: number | T.Material) {
    if (typeof color !== 'number') return color
    const metal = color === brass || color === brassLight
    if (!paints.has(color))
      paints.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: metal ? 0.29 : 0.71,
          metalness: metal ? 0.62 : 0.09,
        }),
      )
    return paints.get(color)!
  }
  function add(g: T.Object3D, geo: T.BufferGeometry, c: number | T.Material, x = 0, y = 0, z = 0) {
    const o = new T.Mesh(geo, paint(c))
    o.position.set(x, y, z)
    g.add(o)
    return o
  }
  function ball(
    g: T.Object3D,
    c: number | T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
  ) {
    const o = add(g, new T.SphereGeometry(1, w > 0.19 ? 28 : 14, w > 0.19 ? 18 : 10), c, x, y, z)
    o.scale.set(w, h, d)
    return o
  }
  function ring(
    g: T.Object3D,
    c: number | T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
  ) {
    return add(g, new T.TorusGeometry(r, t, 7, 64), c, x, y, z)
  }
  function box(
    g: T.Object3D,
    c: number | T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    return add(g, new T.BoxGeometry(w, h, d), c, x, y, z)
  }
  function line(g: T.Object3D, c: number | T.Material, r: number, ...path: Pos[]) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    return add(g, new T.TubeGeometry(curve, path.length * 5, r, 7, false), c)
  }
  function plate(g: T.Object3D, c: number | T.Material, z: number, ...points: [number, number][]) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    shape.closePath()
    return add(
      g,
      new T.ExtrudeGeometry(shape, {
        depth: 0.025,
        bevelThickness: 0.009,
        bevelSize: 0.009,
        bevelSegments: 2,
      }),
      c,
      0,
      0,
      z,
    )
  }
  // Collapse static details of each independently animated body part by finish.
  function bake(g: T.Group) {
    const batches = new Map<T.Material, T.BufferGeometry[]>()
    for (const obj of g.children.slice()) {
      if (!(obj instanceof T.Mesh)) continue
      obj.updateMatrix()
      const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
      geo.applyMatrix4(obj.matrix)
      if (!batches.has(obj.material)) batches.set(obj.material, [])
      batches.get(obj.material)!.push(geo)
      g.remove(obj)
    }
    for (const [mat, list] of batches) {
      const mesh = add(g, mergeGeometries(list), mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  }
  return { add, ball, line, box, ring, plate, bake }
}
export type Tools = ReturnType<typeof tools>
