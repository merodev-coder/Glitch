import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Cross sections measured along the wrist-to-fingertip axis: x, centre y, radii y/z.
type Ring = [number, number, number, number]
function loft(rings: Ring[]) {
  const pts: number[] = [],
    tri: number[] = [],
    sides = 24
  for (const [i, [x, y, h, d]] of rings.entries()) {
    for (let j = 0; j < sides; j++) {
      const angle = (j * 2 * Math.PI) / sides
      pts.push(x, y + h * Math.cos(angle), d * Math.sin(angle))
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      if (i) tri.push(a - sides, b - sides, a, b - sides, b, a)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  return geo
}
export function makeHand(robot: boolean) {
  const root = new T.Group(),
    palm = new T.Group()
  root.add(palm)
  const surface = new T.MeshStandardMaterial({
    color: robot ? 0xd8d6f2 : 0xffc9b1,
    metalness: robot ? 0.37 : 0.04,
    roughness: robot ? 0.32 : 0.62,
  })
  const joint = new T.MeshStandardMaterial({ color: 0x242037, metalness: 0.78, roughness: 0.25 })
  const sphere = new T.SphereGeometry(1, 24, 16)
  function mesh(
    group: T.Group,
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    metal = false,
  ) {
    const m = new T.Mesh(shape, metal ? joint : surface)
    group.add(m)
    m.position.set(x, y, z)
    return m
  }
  function oval(
    g: T.Group,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    dark = false,
  ) {
    mesh(g, sphere, x, y, z, dark).scale.set(a, b, c)
  }
  mesh(
    root,
    loft([
      [-5, -0.18, 1.05, 0.84],
      [-2, -0.05, 0.77, 0.6],
      [-0.55, 0, 0.59, 0.42],
      [0, 0, 0.56, 0.38],
      [0.34, 0, 0.44, 0.32],
    ]),
    0,
    0,
    0,
  )
  if (robot) {
    oval(root, 0, 0, 0, 0.54, 0.57, 0.43, true)
    for (const x of [-0.46, -0.28])
      mesh(root, new T.CylinderGeometry(0.59, 0.59, 0.1, 32), x, 0, 0, x < -0.4).rotation.z = Math.PI / 2
  }
  mesh(
    palm,
    loft([
      [-0.25, 0, 0.38, 0.27],
      [0.03, 0, 0.54, 0.38],
      [0.45, -0.01, 0.72, 0.42],
      [1.03, -0.03, 0.85, 0.43],
      [1.4, -0.03, 0.83, 0.36],
      [1.62, 0.12, 0.6, 0.29],
      [1.72, 0.23, 0.31, 0.19],
      [1.77, 0.27, 0.01, 0.01],
    ]),
    0,
    0,
    0,
  )
  if (robot) {
    const plate = mesh(palm, new RoundedBoxGeometry(1.42, 1.04, 0.34, 4, 0.16), 0.84, 0.12, 0.29)
    plate.rotation.z = 0.08
    for (const x of [0.37, 1.28]) oval(palm, x, 0.32, 0.465, 0.056, 0.056, 0.024, true)
  } else oval(palm, 0.84, -0.39, 0.12, 0.71, 0.43, 0.34)
  const poses: Array<(t: number, reach: number) => void> = []
  // Each finger rotates at its own metacarpal and two interphalangeal joints.
  function digit(index: number, start: number[], lengths: number[], radius: number, angles: number[]) {
    let parent = palm
    const bones: T.Group[] = []
    for (const [j, len] of lengths.entries()) {
      const bone = new T.Group()
      parent.add(bone)
      bones.push(bone)
      if (!j) bone.position.set(start[0], start[1], start[2])
      else bone.position.x = lengths[j - 1]
      const last = j === lengths.length - 1
      const r = radius * (1 - j * 0.087)
      if (robot) {
        oval(bone, 0, 0, 0, r * 0.91, r * 0.93, r * 0.96, true)
        mesh(bone, new RoundedBoxGeometry(len - 0.09, r * 1.92, r * 1.88, 4, r * 0.78), len / 2, 0, 0)
        if (!last) oval(bone, len - 0.04, 0, 0, 0.11, r * 0.87, r * 0.87, true)
      } else {
        const sections: Ring[] = [
          [-r * 0.94, 0, 0.01, 0.01],
          [-r * 0.57, 0, 0.83 * r, 0.81 * r],
          [0, 0, r, r],
          [len * 0.32, 0.012, r * 1.01, r * 0.98],
          [len * 0.72, 0.005, r * 0.93, r * 0.94],
          [len, 0, r * 0.94, r * 0.94],
          [len + r * 0.58, 0, r * 0.74, r * 0.77],
          [len + r * 0.86, 0, r * 0.38, r * 0.43],
          [len + r * 0.92, 0, 0.01, 0.01],
        ]
        mesh(bone, loft(sections), 0, 0, 0)
      }
      parent = bone
    }
    poses.push((t, reach) => {
      const flex = 0.085 * Math.sin(t * 1.73 + index * 1.25) + 0.05 * Math.sin(t * 2.71 + index * 0.3)
      bones.forEach((bone, j) => {
        const curl = index === 0 ? 0.42 : 1
        bone.rotation.z = angles[j] + curl * (flex * (j + 1) * 0.65 + reach * (j ? 0.19 : 0.09))
        bone.rotation.y =
          (index === 4 ? -0.16 : index * 0.105) * (j ? 0.45 : 1) + 0.045 * Math.cos(t + index + j)
      })
    })
  }
  digit(
    3,
    [1.22, -0.56, -0.17],
    [0.7, 0.47, 0.31],
    0.154,
    robot ? [-0.88, -0.93, -0.65] : [-0.67, -0.61, -0.36],
  )
  digit(
    2,
    [1.43, -0.28, -0.08],
    [0.92, 0.59, 0.4],
    0.184,
    robot ? [-0.66, -0.95, -0.68] : [-0.64, -0.36, -0.26],
  )
  digit(
    1,
    [1.53, 0.1, 0.03],
    [1.01, 0.69, 0.45],
    0.197,
    robot ? [-0.49, -0.88, -0.44] : [-0.48, -0.37, -0.2],
  )
  digit(
    0,
    [1.51, 0.51, 0.04],
    [1.05, 0.7, 0.49],
    0.205,
    robot ? [0.09, -0.11, -0.13] : [0.05, -0.12, -0.15],
  )
  digit(
    4,
    robot ? [0.48, -0.4, 0.26] : [0.66, -0.35, 0.36],
    [0.83, 0.65, 0.51],
    0.25,
    robot ? [-1.08, 0.42, 0.37] : [-1.19, 0.93, -0.09],
  )
  root.scale.x = robot ? 1 : -1
  return {
    root,
    move(t: number, x: number, y: number) {
      const a = robot ? t : t * 0.82 + 2.3
      const reach = (Math.sin(a * 1.34) + Math.sin(0.63 * a) * 0.48) * 0.59
      const side = robot ? -1 : 1
      root.position.set(side * (6.37 - reach * 0.29) + x * 0.13, robot ? 0.92 : -0.99, 0)
      root.position.y += Math.sin(a) * 0.13 + y * 0.13
      root.rotation.z = (robot ? -0.29 : -0.174) + 0.04 * Math.sin(a * 0.91)
      palm.rotation.z = (robot ? 0.012 : 0.01) + 0.045 * Math.sin(a * 1.33) + side * y * 0.075
      palm.rotation.x = (robot ? 0.23 : -0.39) + 0.12 * Math.cos(a * 0.87) + x * 0.12
      palm.rotation.y = 0.1 * Math.sin(a * 0.74) - x * 0.09
      for (const pose of poses) pose(a, reach)
    },
  }
}
