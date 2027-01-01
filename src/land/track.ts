import { CatmullRomCurve3, Vector3 } from 'three'

export const tracks = [
  {
    name: 'Palm Bay',
    land: 'Tropical coast',
    sky: 0x79c9fc,
    ground: 0xf9d995,
    accent: 0x00b89f,
    hill: 0x399e72,
    height: 3,
    path: [
      [0, 95],
      [-96, 86],
      [-132, 26],
      [-110, -45],
      [-39, -105],
      [65, -102],
      [130, -49],
      [119, 17],
      [58, 37],
    ],
  },
  {
    name: 'Ember Pass',
    land: 'Red rock canyon',
    sky: 0xffba86,
    ground: 0xefaa69,
    accent: 0xff6236,
    hill: 0xbb5840,
    height: 9,
    path: [
      [0, 104],
      [-95, 102],
      [-137, 58],
      [-115, -40],
      [-66, -106],
      [-18, -66],
      [20, -86],
      [90, -116],
      [131, -64],
      [82, -14],
      [135, 46],
      [99, 105],
    ],
  },
  {
    name: 'Frostline',
    land: 'Alpine heights',
    sky: 0xb4c9f9,
    ground: 0xe1f1ff,
    accent: 0x5458eb,
    hill: 0x708cbd,
    height: 13,
    path: [
      [0, 112],
      [-102, 108],
      [-136, 53],
      [-58, 0],
      [-131, -69],
      [-86, -115],
      [5, -78],
      [91, -118],
      [144, -62],
      [108, -15],
      [45, 1],
      [80, 63],
      [55, 106],
    ],
  },
  {
    name: 'Nova Nights',
    land: 'Neon skyline',
    sky: 0x241953,
    ground: 0x302856,
    accent: 0xff46bf,
    hill: 0x171538,
    height: 5,
    path: [
      [0, 123],
      [-116, 113],
      [-148, 37],
      [-84, 4],
      [-110, -66],
      [-60, -118],
      [10, -106],
      [10, -25],
      [58, -28],
      [98, -115],
      [141, -75],
      [145, 44],
      [90, 110],
    ],
  },
]
export const laps = 2
export function makeTrack(index: number) {
  const route = tracks[index]
  const curve = new CatmullRomCurve3(
    route.path.map(
      ([x, z], i) =>
        new Vector3(x, route.height * (1 + Math.sin((i * 4 * Math.PI) / route.path.length)), z),
    ),
    true,
  )
  curve.arcLengthDivisions = 1200
  const length = curve.getLength()
  const samples = Array.from({ length: 720 }, (_, i) => {
    const t = i / 720,
      position = curve.getPointAt(t),
      dir = curve.getTangentAt(t)
    const right = new Vector3(-dir.z, 0, dir.x).normalize()
    return { position, dir, right }
  })
  function at(m: number) {
    const f = ((((m % length) + length) % length) / length) * samples.length
    const a = Math.floor(f) % samples.length,
      b = (a + 1) % samples.length
    const { position, dir, right } = samples[a],
      next = samples[b],
      t = f - Math.floor(f)
    return {
      position: position.clone().lerp(next.position, t),
      dir: dir.clone().lerp(next.dir, t).normalize(),
      right: right.clone().lerp(next.right, t).normalize(),
    }
  }
  const bends = samples.map(({ right }, i) => right.dot(samples[(i + 15) % samples.length].dir))
  function bend(m: number) {
    return bends[Math.floor(((((m % length) + length) % length) * 720) / length) % 720]
  }
  return { samples, length, at, bend, route, index }
}
export type Track = ReturnType<typeof makeTrack>
export function raceState() {
  return {
    meters: 0,
    speed: 0,
    side: -2.3,
    lateral: 0,
    bot: 0,
    cpuSpeed: 0,
    cpuSide: 2.3,
    elapsed: -3,
    finish: '',
    boost: 100,
    boosting: false,
  }
}
export type Race = ReturnType<typeof raceState>
export function advance(r: Race, track: Track, dt: number, gas: number, turn: number, boost: boolean) {
  if (r.finish) return
  r.elapsed += dt
  if (r.elapsed < 0) return
  const bend = track.bend(r.meters)
  r.boosting = boost && r.boost > 0 && gas > 0
  r.boost = Math.min(100, Math.max(0, r.boost + dt * (r.boosting ? -38 : 5)))
  const off = Math.abs(r.side) > 6.15
  const top = off ? 19 : r.boosting ? 59 : 43
  r.speed = Math.max(
    0,
    r.speed + dt * (gas < 0 ? -31 : gas === 0 ? -9 : r.speed > top ? -25 : r.boosting ? 24 : 14),
  )
  if (r.speed > top && r.speed - top < 1) r.speed = top
  // Steering changes line through the bend. At speed, the outside verge pushes back.
  const drift = -bend * r.speed * r.speed * 0.012
  r.lateral += ((turn * 14 + drift) * Math.min(1, r.speed * 0.13) - r.lateral) * (1 - Math.exp(-dt * 8))
  r.side += r.lateral * dt
  if (Math.abs(r.side) > 7.15) {
    r.side = Math.sign(r.side) * 7.15
    r.lateral *= -0.22
    r.speed *= 0.83
  }
  const future = track.bend(r.bot + 18)
  const pace = 34 + track.index * 1.7 - Math.abs(future) * 12
  r.cpuSpeed += Math.min(dt * (r.bot < 40 ? 17 : 12), Math.max(-dt * 19, pace - r.cpuSpeed))
  r.cpuSide +=
    ((Math.abs(r.bot - r.meters) < 9
      ? r.side < 0
        ? 2.35
        : -2.35
      : future * 4 + Math.sin(r.bot * 0.032)) -
      r.cpuSide) *
    dt *
    2
  const gap = r.bot - r.meters
  if (Math.abs(gap) < 4.1 && Math.abs(r.side - r.cpuSide) < 2.08) {
    if (gap > 0 && r.speed > r.cpuSpeed) r.speed = r.cpuSpeed * 0.91
    else if (gap < 0 && r.cpuSpeed > r.speed) r.cpuSpeed = r.speed * 0.91
    r.side = r.cpuSide + (r.side < r.cpuSide ? -2.09 : 2.09)
  }
  r.meters += dt * r.speed
  r.bot += dt * r.cpuSpeed
  if (Math.max(r.bot, r.meters) >= track.length * laps)
    r.finish = r.meters >= r.bot ? 'You win' : 'CPU wins'
}
