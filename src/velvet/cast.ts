import * as T from 'three'
import { brass as gold, brassLight as light, ink, porcelain as ivory, glow, type Tools } from './sculpt'
export const silk = [0x8e2036, 0x135d62, 0x343969, 0x653272]
const accents = [0xffb54e, 0x55ffe2, 0xa7ceff, 0xf385ff]
export function patron(k: number, { add, ball, line, plate, bake, ring }: Tools) {
  const root = new T.Group(),
    head = new T.Group(),
    gaze = new T.Group(),
    body = new T.Group()
  root.add(body, head)
  head.add(gaze)
  const cloth = silk[k],
    gem = glow(accents[k]),
    mask = [0xa33c20, 0x266467, 0x1c2035, 0xe5cbac][k]
  const owl = k === 1,
    ram = k === 3,
    cat = k === 0
  // Curved brocade jacket, double lapels, wing collar and chain.
  ball(body, cloth, 0, 0.36, 0, 0.62, 0.63, 0.32)
  ball(body, ink, 0, 0.96, 0, 0.205, 0.32, 0.2)
  plate(body, ivory, 0.304, [-0.235, 0.918], [0.235, 0.918], [0, 0.23])
  for (let n = 0; n < 4; n++) ball(body, gold, 0, 0.7 - n * 0.115, 0.352, 0.025)
  for (const d of [-1, 1]) {
    ball(body, cloth, d * 0.53, 0.395, 0, 0.223, 0.495, 0.24).rotation.z = d * 0.31
    plate(
      body,
      ink,
      0.349,
      [d * 0.175, 0.96],
      [d * 0.48, 0.769],
      [d * 0.32, 0.7],
      [d * 0.4, 0.61],
      [d * 0.035, 0.138],
    )
    line(body, gold, 0.009, [d * 0.18, 0.938, 0.39], [d * 0.13, 0.66, 0.39], [d * 0.035, 0.15, 0.39])
    plate(body, ivory, 0.392, [d * 0.23, 0.965], [d * 0.015, 0.842], [d * 0.136, 0.74])
    ball(body, ink, d * 0.102, 0.825, 0.455, 0.123, 0.08, 0.054).rotation.z = d * 0.18
    for (let i = 0; i < 2; i++)
      line(
        body,
        gold,
        0.008,
        [d * 0.35, 0.58, 0.404],
        [d * 0.46, 0.48 - i * 0.07, 0.407],
        [d * 0.55, 0.58, 0.34],
      )
    ball(body, gold, d * 0.35, 0.58, 0.41, 0.035)
  }
  ball(body, gold, 0, 0.825, 0.478, 0.064, 0.073, 0.041)
  ball(body, gem, 0, 0.825, 0.514, 0.036, 0.047, 0.016)
  bake(body)
  const arms = [-1, 1].map((d) => {
    const a = new T.Group()
    root.add(a)
    a.position.set(d * 0.635, 0.158, 0.084)
    ball(a, cloth, -d * 0.097, 0, 0.235, 0.169, 0.154, 0.355).rotation.y = -d * 0.42
    for (const [i, c] of [gold, ivory, ink].entries()) {
      const cuff = add(
        a,
        new T.CylinderGeometry(0.139, 0.14, 0.05, 24),
        c,
        -d * (0.19 + 0.016 * i),
        0,
        0.463 + i * 0.041,
      )
      cuff.rotation.set(Math.PI / 2, 0, d * 0.38)
    }
    ball(a, ink, -d * 0.293, -0.034, 0.664, 0.155, 0.103, 0.155)
    for (let i = 0; i < 4; i++) {
      const x = -d * (0.18 + i * 0.065)
      ball(a, ink, x, -0.065, 0.79, 0.038, 0.051, 0.103 + Math.sin(i) * 0.027).rotation.y = -d * 0.09
      if (i === 1) ring(a, gold, x, -0.067, 0.805, 0.046, 0.009)
    }
    ball(a, ink, -d * 0.422, -0.031, 0.67, 0.06, 0.066, 0.1).rotation.y = d * -0.64
    bake(a)
    return a
  })
  // Sculpted enamel masks and separate floating pupils.
  head.position.y = 1.47
  ball(head, ink, 0, 0, -0.03, 0.458, 0.49, 0.419)
  ball(head, mask, 0, 0.013, 0.023, 0.461, 0.475, 0.405)
  ball(head, ink, 0, -0.199, 0.246, 0.32, 0.274, 0.192)
  for (const d of [-1, 1]) {
    const side = new T.Group()
    side.scale.x = d
    head.add(side)
    if (ram) {
      const curve = new T.CatmullRomCurve3(
        [
          [0.275, 0.296, -0.08],
          [0.56, 0.45, -0.06],
          [0.742, 0.245, 0.024],
          [0.707, -0.045, 0.072],
          [0.54, -0.129, 0.187],
          [0.46, 0.04, 0.225],
          [0.555, 0.095, 0.24],
        ].map((p) => new T.Vector3(...p)),
      )
      for (let i = 0; i < 34; i++) {
        const v = curve.getPoint(i / 34),
          size = 0.169 * (1 - i / 38)
        const horn = add(
          side,
          new T.CylinderGeometry(size * 0.983, size, 0.093, 24),
          i % 5 ? 0x342035 : gold,
          ...v.toArray(),
        )
        horn.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), curve.getTangent(i / 34))
      }
    } else if (!owl) {
      const tall = cat ? 0.655 : 0.89
      plate(side, mask, 0.008, [0.093, 0.32], [0.436, tall], [0.422, 0.124])
      plate(side, ink, 0.05, [0.174, 0.332], [0.4, tall - 0.079], [0.367, 0.208])
      line(side, gold, 0.013, [0.213, 0.359, 0.096], [0.37, tall - 0.157, 0.096], [0.351, 0.31, 0.096])
      if (cat) line(side, ink, 0.017, [0.4, 0.484, 0], [0.43, 0.665, 0], [0.474, 0.756, 0])
      else for (let j = 0; j < 3; j++) boxEar(0.394, 0.417 + j * 0.062)
    }
    function boxEar(x: number, y: number) {
      ball(side, gold, x, y, 0.048, 0.057, 0.014, 0.051)
    }
    if (owl) {
      for (let i = 0; i < 5; i++) {
        const f = ball(side, i % 2 ? gold : mask, 0.375, 0.22 - i * 0.097, 0.114, 0.095, 0.251, 0.105)
        f.rotation.z = -0.51 - i * 0.097
      }
      ring(side, gold, 0.223, 0.023, 0.396, 0.211, 0.033)
      ring(side, light, 0.223, 0.023, 0.433, 0.187, 0.007)
      ball(side, ink, 0.223, 0.023, 0.405, 0.181, 0.183, 0.043)
      for (let j = 0; j < 5; j++)
        line(
          side,
          gold,
          0.013,
          [0.065, 0.136 + j * 0.028, 0.442 - j * 0.02],
          [0.274, 0.261 + j * 0.022, 0.33 - j * 0.02],
          [0.533, 0.327 + j * 0.046, 0.12],
        )
    } else {
      plate(
        side,
        mask,
        0.29,
        [0.011, 0.193],
        [0.443, 0.158],
        [0.363, -0.134],
        [0.118, -0.309],
        [0.056, -0.156],
      )
      ball(side, ink, 0.199, 0.027, 0.366, 0.174, 0.106, 0.073).rotation.z = 0.24
      line(side, gold, 0.021, [0.054, 0.065, 0.453], [0.245, 0.148, 0.423], [0.458, 0.243, 0.326])
      line(side, light, 0.009, [0.084, -0.043, 0.437], [0.266, -0.086, 0.404], [0.414, -0.015, 0.329])
      for (let j = 0; j < 3; j++) {
        line(
          side,
          gold,
          0.007,
          [0.193, -0.189 - j * 0.035, 0.381],
          [0.302, -0.144 - j * 0.024, 0.38],
          [0.371, -0.098 - j * 0.026, 0.342],
        )
      }
    }
    const x = d * (owl ? 0.223 : 0.196),
      y = owl ? 0.022 : 0.024,
      z = owl ? 0.452 : 0.437
    ball(gaze, gem, x, y, z, owl ? 0.104 : 0.089, owl ? 0.105 : 0.044, 0.024).rotation.z = d * 0.22
    ball(gaze, ink, x, y, z + 0.022, owl ? 0.055 : 0.014, owl ? 0.073 : 0.043, 0.012)
    ball(gaze, glow(0xffffea), x - 0.024, y + 0.019, z + 0.033, 0.015)
    if (!owl) {
      ball(side, ram ? ivory : mask, 0.093, -0.18, 0.46, 0.13, 0.109, cat ? 0.108 : 0.184)
      if (cat)
        for (let j = 0; j < 3; j++)
          line(
            side,
            light,
            0.004,
            [0.15, -0.19, 0.55],
            [0.354, -0.178 - j * 0.043, 0.502],
            [0.6, -0.123 - j * 0.101, 0.439],
          )
    }
    line(side, gold, 0.013, [0.033, 0.215, 0.417], [0.122, 0.326, 0.319], [0.107, 0.465, 0.114])
    ring(side, gold, 0.424, -0.214, 0.085, 0.072, 0.012)
    ball(side, gem, 0.424, -0.31, 0.085, 0.027, 0.062, 0.026)
    bake(side)
  }
  if (owl) {
    plate(head, gold, 0.472, [0, 0.113], [0.094, -0.095], [0, -0.289], [-0.094, -0.095])
    for (let i = -2; i <= 2; i++)
      ball(head, ivory, i * 0.074, -0.3 + Math.abs(i) * 0.027, 0.34, 0.048, 0.109, 0.046).rotation.z =
        i * 0.19
  } else {
    const tip = cat ? 0.567 : 0.642
    ball(head, ink, 0, -0.142, tip, 0.093, 0.062, 0.039)
    line(head, gold, 0.009, [0, -0.173, tip], [0, -0.249, tip - 0.03], [0, -0.284, 0.447])
    line(head, light, 0.009, [-0.145, -0.26, 0.437], [0, -0.298, 0.451], [0.145, -0.26, 0.437])
  }
  plate(head, gold, 0.421, [-0.056, 0.252], [0, 0.347], [0.056, 0.252], [0, 0.126])
  ball(head, gem, 0, 0.246, 0.463, 0.024, 0.043, 0.012)
  bake(head)
  bake(gaze)
  return { root, body, head, gaze, arms }
}
