// Table units are decimetres. A 9-foot table has a 254 × 127 cm playing surface.
export const X = 12.7,
  Z = 6.35,
  R = 0.286
export const pockets = [
  [-X, -Z],
  [0, -Z],
  [X, -Z],
  [-X, Z],
  [0, Z],
  [X, Z],
]
export const pocketNames = [
  'Top left',
  'Top centre',
  'Top right',
  'Bottom left',
  'Bottom centre',
  'Bottom right',
]
export type Ball = { id: number; x: number; z: number; vx: number; vz: number; out: boolean }
const ball = (id: number, x: number, z: number): Ball => ({ id, x, z, vx: 0, vz: 0, out: false })
export function rack() {
  const balls = [ball(0, -X / 2, 0)]
  const ids = [1, 12, 5, 7, 8, 13, 15, 2, 14, 3, 9, 6, 11, 10, 4]
  for (let col = 0; col < 5; col++)
    for (let j = 0; j <= col; j++)
      balls.push(ball(ids.shift()!, X / 2 + col * R * 1.735, (2 * j - col) * R * 1.002))
  return {
    balls,
    turn: 0,
    solid: -1,
    running: false,
    hand: false,
    breaking: true,
    first: -1,
    rail: false,
    rails: new Set<number>(),
    sunk: [] as number[],
    called: -1,
    eight: -1,
    win: -1,
    message: 'Break the rack',
    readyEight: false,
  }
}
export type Table = ReturnType<typeof rack>
export const solid = (n: number) => n > 0 && n < 8
export function remaining(t: Table, seat: number) {
  return t.balls.filter(
    (b) => !b.out && b.id !== 0 && b.id !== 8 && (t.solid === -1 || solid(b.id) === (seat === t.solid)),
  )
}
export function available(t: Table, x: number, z: number, id = 0) {
  return (
    Math.abs(x) < X - R &&
    Math.abs(z) < Z - R &&
    !pockets.some(([a, b]) => Math.hypot(x - a, z - b) < 0.68) &&
    !t.balls.some((b) => !b.out && b.id !== id && Math.hypot(x - b.x, z - b.z) < R * 2 + 0.005)
  )
}
function spot(t: Table, id: number) {
  const b = t.balls.find((b) => b.id === id)!
  for (let j = 0; j < 150; j++) {
    const x = ((id ? 1 : -1) * X) / 2 + ((j % 15) - 7) * 0.6,
      z = Math.floor(j / 15) * 0.6
    if (available(t, x, z, id)) {
      Object.assign(b, { x, z, out: false, vx: 0, vz: 0 })
      return
    }
  }
}
export function shoot(t: Table, angle: number, power: number) {
  if (t.running || t.hand || t.win >= 0) return false
  t.readyEight = remaining(t, t.turn).length === 0 && t.solid !== -1
  if (t.readyEight && t.called < 0) {
    t.message = 'Call a pocket for the 8'
    return false
  }
  const v = 5 + Math.max(1, Math.min(100, power)) * 0.57
  t.balls[0].vx = v * Math.cos(angle)
  t.balls[0].vz = v * Math.sin(angle)
  t.first = -1
  t.rail = false
  t.rails.clear()
  t.sunk = []
  t.eight = -1
  t.running = true
  t.message = 'Rolling…'
  return true
}
export function settle(t: Table) {
  t.running = false
  const object = t.sunk.filter((n) => n !== 0 && n !== 8)
  const wrong =
    t.first < 1 ||
    (t.readyEight
      ? t.first !== 8
      : t.first === 8 || (t.solid !== -1 && solid(t.first) !== (t.turn === t.solid)))
  const foul = t.sunk.includes(0)
    ? 'Scratch'
    : wrong
      ? t.first === -1
        ? 'No contact'
        : 'Wrong first ball'
      : t.breaking && !t.sunk.length && t.rails.size < 4
        ? 'Soft break'
        : !t.sunk.length && !t.rail
          ? 'No rail after contact'
          : ''
  const eight = t.sunk.includes(8)
  if (eight && !t.breaking) {
    t.message = foul || (!t.readyEight ? 'Early 8' : t.eight !== t.called ? 'Wrong pocket' : '')
    t.win = t.message ? 1 - t.turn : t.turn
    if (!t.message) t.message = '8 in the called pocket'
    return
  }
  if (eight) spot(t, 8)
  if (!foul && !t.breaking && t.solid === -1 && object.length)
    t.solid = solid(object[0]) ? t.turn : 1 - t.turn
  const keep = object.some((id) => t.solid === -1 || solid(id) === (t.solid === t.turn)) || eight
  if (foul || !keep) t.turn = 1 - t.turn
  t.breaking = false
  t.called = -1
  t.hand = !!foul
  if (t.balls[0].out) spot(t, 0)
  t.message = foul ? foul + ' · Ball in hand' : keep ? 'Pocketed · Shoot again' : 'Turn passed'
}
export function step(t: Table, dt: number) {
  if (!t.running) return
  let moving = false
  for (const b of t.balls) {
    if (b.out) continue
    b.x += b.vx * dt
    b.z += b.vz * dt
    const pocket = pockets.findIndex(
      ([x, z]) => (b.x - x) ** 2 + (b.z - z) ** 2 < (x === 0 ? 0.6 : 0.72) ** 2,
    )
    if (pocket !== -1) {
      b.out = true
      b.vx = b.vz = 0
      t.sunk.push(b.id)
      if (b.id === 8) t.eight = pocket
      continue
    }
    if (Math.abs(b.x) > X - R || Math.abs(b.z) > Z - R) {
      if (t.first > 0) t.rail = true
      if (b.id) t.rails.add(b.id)
      if (Math.abs(b.x) > X - R) {
        b.x = Math.sign(b.x) * (X - R)
        b.vx *= -0.82
      }
      if (Math.abs(b.z) > Z - R) {
        b.z = Math.sign(b.z) * (Z - R)
        b.vz *= -0.82
      }
    }
    const speed = Math.hypot(b.vx, b.vz)
    if (speed > 0) {
      const f = Math.max(0, 1 - dt * (2.55 / speed + 0.28))
      b.vx *= f
      b.vz *= f
      moving = true
    }
  }
  for (let i = 0; i < t.balls.length; i++) {
    const a = t.balls[i]
    if (a.out) continue
    for (let j = i + 1; j < t.balls.length; j++) {
      const b = t.balls[j]
      if (b.out) continue
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d2 = dx * dx + dz * dz
      if (d2 >= 4 * R * R || d2 === 0) continue
      const d = Math.sqrt(d2),
        nx = dx / d,
        nz = dz / d,
        overlap = (2 * R - d) / 2
      a.x -= nx * overlap
      a.z -= nz * overlap
      b.x += nx * overlap
      b.z += nz * overlap
      const approach = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz
      if (approach <= 0) continue
      if (!a.id && t.first === -1) t.first = b.id
      const impulse = approach * 0.985
      a.vx -= nx * impulse
      a.vz -= nz * impulse
      b.vx += nx * impulse
      b.vz += nz * impulse
    }
  }
  if (!moving) settle(t)
}
export function guide(balls: Ball[], a: number) {
  const from = balls[0],
    dx = Math.cos(a),
    dz = Math.sin(a)
  let d = Math.min(
    (Math.sign(dx) * (X - R) - from.x) / (dx || 1e-10),
    (Math.sign(dz || 1) * (Z - R) - from.z) / (dz || 1e-10),
  )
  if (Math.abs(dx) < 1e-8) d = (Math.sign(dz) * (Z - R) - from.z) / dz
  let hit: Ball | undefined
  for (const b of balls) {
    if (!b.id || b.out) continue
    const x = b.x - from.x,
      z = b.z - from.z
    const proj = x * dx + z * dz,
      offset = x * dz - z * dx
    if (proj <= 0 || Math.abs(offset) > R * 2) continue
    const contact = proj - Math.sqrt(Math.max(0, 4 * R * R - offset * offset))
    if (contact < d) {
      hit = b
      d = contact
    }
  }
  return { x: from.x + dx * d, z: from.z + dz * d, hit }
}
// CPU searches for unobstructed direct pots using the cue ball's contact point.
export function plan(t: Table) {
  const cue = t.balls[0]
  let choices = remaining(t, t.turn)
  if (!choices.length) choices = t.balls.filter((b) => b.id === 8)
  const nearest = choices.sort(
    (a, b) => Math.hypot(a.x - cue.x, a.z - cue.z) - Math.hypot(b.x - cue.x, b.z - cue.z),
  )[0]
  let best = {
    angle: Math.atan2(nearest.z - cue.z, nearest.x - cue.x),
    power: 40,
    pocket: 0,
    score: Infinity,
  }
  for (const b of choices)
    for (const [index, [x, z]] of pockets.entries()) {
      const d = Math.hypot(x - b.x, z - b.z),
        dx = (x - b.x) / d,
        dz = (z - b.z) / d
      const tx = b.x - dx * R * 2,
        tz = b.z - dz * R * 2,
        a = Math.atan2(tz - cue.z, tx - cue.x)
      const alignment = Math.cos(a) * dx + Math.sin(a) * dz
      if (alignment < 0.45 || guide(t.balls, a).hit !== b) continue
      if (
        t.balls.some((q) => {
          if (q === b || q.out || !q.id) return false
          const u = q.x - b.x,
            v = q.z - b.z,
            p = u * dx + v * dz
          return p > 0 && p < d && Math.abs(u * dz - v * dx) < R * 2
        })
      )
        continue
      const distance = Math.hypot(tx - cue.x, tz - cue.z)
      const score = (d + distance) / alignment
      if (score < best.score)
        best = { angle: a, power: Math.min(75, 11 + score * 0.85), pocket: index, score }
    }
  return best
}
