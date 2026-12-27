// Horizontal sections of the hood, from crown to chin. Units are design pixels.
const shell = [
  44, 78, 106, 130, 152, 169, 185, 199, 210, 218, 224, 228, 232, 235, 235, 232, 226, 208, 177, 145, 112,
  80, 44,
]
const visor = [34, 60, 83, 105, 123, 137, 147, 155, 160, 160, 158, 139, 108, 74, 37]
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number) => Math.max(0, Math.min(1, x))
function contour(widths: number[], step: number) {
  const path = new Path2D()
  for (const side of [1, -1]) {
    for (let j = 0; j < widths.length; j++) {
      const i = side === 1 ? j : widths.length - j - 1
      const x = widths[i] * side
      path.lineTo(x, (i + (side === 1 ? 0 : 1)) * step)
      path.lineTo(x, (i + (side === 1 ? 1 : 0)) * step)
    }
  }
  path.closePath()
  return path
}
export function mount(canvas: HTMLCanvasElement, paused: boolean) {
  const ctx = canvas.getContext('2d')!
  const hood = contour(shell, 20),
    face = contour(visor, 20)
  const sections = Array.from(document.querySelectorAll<HTMLElement>('.glitch-landing main>section'))
  let frame = 0,
    last = 0,
    time = 0,
    gaze = 0,
    cursor: { x: number; y: number } | null = null,
    pullX = 0,
    pullY = 0,
    pitch = 0,
    eyeLift = 0,
    attention = 0
  let stops: number[] = [],
    size = 0,
    phone = false,
    route = scrollY,
    speed = 0,
    turn = -0.95,
    wake = -0.95,
    phase = 0,
    bank = 0
  function measure() {
    size = canvas.clientWidth
    phone = innerWidth <= 800
    canvas.width = canvas.height = Math.min(1080, Math.ceil(size * Math.min(devicePixelRatio, 1.8)))
    stops = sections.map((s) => s.getBoundingClientRect().top + scrollY)
    if (paused) draw(0)
  }
  function pointer(e: PointerEvent) {
    cursor = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY }
  }
  function release() {
    cursor = null
  }
  function paint(t: number, turn: number, tilt: number, effort: number) {
    const c = ctx
    const scale = canvas.width / 700
    c.resetTransform()
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2)
    c.rotate(tilt)
    const pulse = Math.sin(phase)
    c.scale(1 + effort * pulse * 0.028, 1 - effort * pulse * 0.028)
    const glitch = t % 5.8 > 5.61
    const yaw = turn * 32 + gaze * 14 + effort * pulse * 7
    const nod = Math.sin(t * 1.9) * 5 + pitch * (31 - 2 * effort) + effort * Math.cos(phase) * 4
    const ink = '#0b0c0b'
    // Loose blocks drift away from the back of the hood.
    for (let i = 0; i < 13; i++) {
      const u = (t * 0.28 + i * 0.381) % 1
      const y =
        ((i * 97) % 337) - 166 + Math.sin(t * 2 + i) * 11 + effort * Math.sin(phase - 4 * u) * 42 * u
      const x = -Math.tanh(wake * 3) * (191 + 131 * u - y * y * 0.0017)
      c.globalAlpha = (1 - u * u) * Math.min(1, Math.abs(wake) * 2)
      c.fillStyle = i % 3 === 0 ? ink : i % 3 === 1 ? '#a4a5a1' : '#fff'
      c.fillRect(x, y, (i % 4 === 0 ? 42 : 20) * (1 - u * 0.5), 18 * (1 - u * 0.4))
    }
    c.globalAlpha = 1
    function layer(path: Path2D, x: number, y: number, s: number, fill: string | CanvasGradient) {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      c.fillStyle = fill
      c.fill(path)
      c.restore()
    }
    const light = c.createLinearGradient(-148, -201, 137, 171)
    light.addColorStop(0, '#fff')
    light.addColorStop(0.36, '#f5f5f1')
    light.addColorStop(0.69, '#cccdca')
    light.addColorStop(1, '#888b87')
    layer(hood, -yaw * 0.8, -202, 0.99, '#929590')
    layer(hood, -yaw * 0.56, -219, 1, '#dadcd7')
    layer(hood, 0, -233, 1, light)
    c.save()
    c.clip(hoodTranslated)
    // Tapered horizontal ink bands model the light across each plane.
    for (let i = 0; i < shell.length * 3; i++) {
      const y = (i * 20) / 3 - 232
      const edge = shell[Math.floor(i / 3)]
      const start = -edge + Math.max(0, 105 - y * 0.54 + Math.sin(i * 0.085 + t) * 18 + gaze * 20)
      c.fillStyle = ink
      c.fillRect(start, y, edge - start, 1.45 + y * 0.002)
      c.fillRect(edge - 34 - y * 0.08, y, 70, 1.8)
      if (glitch && (i % 13 === 2 || i % 19 === 0)) c.fillRect(-edge, y, edge * 2, 4)
    }
    c.restore()
    const x = yaw,
      y = -127 + nod
    layer(face, x * 0.81, y - 34, 1.17, '#878986')
    layer(face, x * 0.93, y - 21, 1.13, '#fff')
    layer(face, x, y - 7, 1.055, '#d7d9d5')
    layer(face, x, y, 1, ink)
    c.save()
    c.translate(x, y)
    c.clip(face)
    c.fillStyle = '#ffffff16'
    for (let i = 0; i < 300; i += 6.667) c.fillRect(-160, i, 320, 1)
    const blink = 1 - 0.93 * Math.pow(Math.max(0, Math.cos(1.63 * t - 2.6)), 100)
    for (const side of [-1, 1]) {
      const h = 59 * blink
      c.fillStyle = '#fff'
      c.fillRect(side * 62 - 26 + yaw * 0.33 + gaze * 17, 166 + nod * 0.32 + eyeLift * 26 - h / 2, 52, h)
    }
    c.restore()
    if (glitch) {
      for (let i = 0; i < 4; i++) {
        const y = 90 + Math.floor((Math.floor(t * 19) * 61 + i * 117) % 490)
        c.resetTransform()
        c.drawImage(
          canvas,
          40 * scale,
          y * scale,
          610 * scale,
          11 * scale,
          (40 + (i % 2 ? 30 : -25)) * scale,
          y * scale,
          610 * scale,
          11 * scale,
        )
      }
    }
  }
  const hoodTranslated = new Path2D()
  hoodTranslated.addPath(hood, new DOMMatrix().translate(0, -233))
  // Each waypoint gives the character a horizontal position, altitude and scale.
  const path = [
    [0.73, 0.52, 1],
    [0.77, 0.44, 0.82],
    [0.24, 0.5, 0.76],
    [0.77, 0.42, 0.75],
    [0.773, 0.59, 0.72],
    [0.25, 0.51, 0.83],
    [0.75, 0.48, 0.78],
    [0.24, 0.55, 0.72],
    [0.76, 0.47, 0.78],
    [0.25, 0.52, 0.62],
  ]
  function draw(dt: number) {
    // Filter wheel steps and touch deltas in seconds so different refresh rates
    // produce the same swim. The face leads, and the trailing pixels follow.
    const delta = scrollY - route
    if (paused || Math.abs(delta) > innerHeight * 1.6) route = scrollY
    else route += delta * (1 - Math.exp(-dt * 15))
    const scroll = route
    const velocity = ((scrollY - scroll) * 15) / innerHeight
    speed += (velocity - speed) * (1 - Math.exp(-dt * 10))
    const effort = paused ? 0 : Math.tanh(Math.abs(speed) * 1.4)
    phase += dt * (2.05 + effort * 5.6)
    let i = 0
    while (i < stops.length - 1 && scroll >= stops[i + 1]) i++
    const next = Math.min(i + 1, path.length - 1)
    const p = clamp((scroll - stops[i]) / (stops[i + 1] - stops[i] || 1))
    const ease = paused ? Number(p >= 0.5) : p
    const at = (key: number) => mix(path[i][key], path[next][key], ease)
    const span = path[next][0] - path[i][0]
    const cross = Math.abs(span) > 0.3
    const arc = paused ? 0 : Math.sin(p * Math.PI) ** 2
    const stroke = Math.sin(phase)
    const bend = cross ? 0 : 0.044 * (i % 2 ? -1 : 1)
    const x = at(0) + bend * arc
    const follow = 1 - Math.exp(-dt * 7)
    // Follow the tangent of the swim, including the smaller same-side arcs.
    // Scrolling back reverses both the vertical look and the leading eye.
    const tangent = span + bend * Math.PI * Math.sin(2 * Math.PI * p)
    const lateral = phone && i === 0 ? x - 0.5 + p * tangent : tangent
    const side = Math.tanh(lateral * Math.sign(speed) * 9)
    const vertical = Math.tanh(speed * 3)
    const intent = Math.tanh(Math.abs(speed) * 3)
    const shrink = phone ? clamp(scroll / stops[1]) : 0
    const exit = Math.max(0, scroll - stops.at(-1)!)
    const left = phone ? mix(0.5, 0.5 + (x - 0.5) * 1.32, shrink) : x
    const top = phone
      ? mix(0.49, 0.08, shrink) + 0.025 * arc
      : at(1) + arc * ((cross ? -0.15 : 0.075) * Math.cos(p * Math.PI) + 0.026 * stroke)
    const k = phone ? mix(1, 0.31, shrink) - 0.07 * arc * shrink : at(2) - (cross ? 0.18 : 0.03) * arc
    // Use the floating head as the origin, regardless of which side it occupies.
    const radius = Math.max(65, size * k * 0.32)
    const dx = cursor ? cursor.x - innerWidth * left : 0
    const dy = cursor ? cursor.y - (innerHeight * top - exit + radius * 0.16) : 0
    const distance = Math.hypot(dx, dy, radius * 0.44)
    const aim = dx / distance
    const targetY = dy / distance
    attention += follow * (Number(!!cursor) - attention)
    const heading = mix(mix(Math.tanh((0.5 - x) * 8), aim, attention), side, intent)
    const bodyFollow = 1 - Math.exp(-dt * 5)
    pullX += bodyFollow * (aim * (1 - intent) - pullX)
    pullY += bodyFollow * (targetY * (1 - intent) - pullY)
    const eyeFollow = 1 - Math.exp(-dt * 20)
    gaze += eyeFollow * (mix(aim, side, intent) - gaze)
    eyeLift += eyeFollow * (mix(targetY, vertical, intent) - eyeLift)
    turn += follow * (heading - turn)
    wake += (turn - wake) * (1 - Math.exp(-dt * 4))
    pitch += follow * (eyeLift - pitch)
    const lean =
      effort *
      (0.11 * stroke + 0.16 * Math.tanh(speed) * Math.cos(p * Math.PI)) *
      (cross ? Math.sign(span) : 1)
    bank += follow * (lean * 0.65 + turn * pitch * 0.13 + pullX * 0.08 - bank)
    const bob = paused ? 0 : Math.sin(time * 1.85) * 11 * k
    const drift = Math.min(40, radius * 0.17)
    const tx =
      drift * pullX + innerWidth * left - size / 2 + (paused ? 0 : Math.sin(time * 1.19) * 8 * k)
    const ty = drift * pullY + innerHeight * top - size / 2 + bob - exit
    // Keep moving ink out of the way while crossing text on narrow screens.
    canvas.style.opacity = String(1 - (phone ? 0.72 * shrink : cross ? 0.12 : 0) * arc ** 4)
    canvas.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + k + ')'
    paint(time, paused ? heading : turn, bank + Math.sin(time * 1.85 + 0.75) * 0.05, effort)
  }
  function tick(now: number) {
    const dt = Math.min(0.064, (now - last) / 1000)
    last = now
    time += dt
    draw(dt)
    frame = requestAnimationFrame(tick)
  }
  function scroll() {
    if (paused) draw(0)
  }
  function pause(value: boolean) {
    paused = value
    cancelAnimationFrame(frame)
    if (paused) {
      pullX = pullY = attention = time = bank = gaze = pitch = eyeLift = phase = speed = 0
      wake = -0.95
      draw(0)
    } else {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  const observer = new ResizeObserver(measure)
  sections.forEach((s) => observer.observe(s))
  document.addEventListener('pointerleave', release)
  window.addEventListener('blur', release)
  addEventListener('resize', measure)
  addEventListener('pointermove', pointer)
  addEventListener('scroll', scroll)
  measure()
  pause(paused)
  return {
    pause,
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('pointerleave', release)
      window.removeEventListener('blur', release)
      removeEventListener('resize', measure)
      removeEventListener('pointermove', pointer)
      removeEventListener('scroll', scroll)
    },
  }
}
