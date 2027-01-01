import { venues, type Player } from '../../land-model'

export type Landmark = {
  x: number
  z: number
  angle: number
  kind: 'tree' | 'cherry' | 'shop' | 'tower'
  color: number
  size: number
}
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
export const extent = 530
const half = extent / 2
const tau = Math.PI * 2
export function chart(marks: Landmark[] = []) {
  const image = document.createElement('canvas')
  image.width = image.height = extent * 2
  const c = image.getContext('2d')!
  c.scale(2, 2)
  c.translate(half, half)
  function dot(x: number, y: number, r: number, color: string) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  let seed = 91
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const ocean = c.createLinearGradient(0, -half, 0, half)
  ocean.addColorStop(0, '#2c91ae')
  ocean.addColorStop(1, '#15516f')
  c.fillStyle = ocean
  c.fillRect(-half, -half, extent, extent)
  for (let i = 0; i < 1400; i++)
    rect(random() * extent - half, random() * extent - half, random() * 10, 1, '#ffffff38')
  // The playable square fits inside a stepped shoreline, including the corner spawns.
  for (let i = 0; i < 4; i++) {
    for (let j = -230; j <= 230; j += 9) {
      const h = 231 + random() * 12
      rect(j, 219, 11, h - 210, '#53c7c7')
      rect(j, 219, 11, h - 215, '#d9fbdf')
      rect(j, 219, 11, h - 217, '#ffdda5')
      rect(j, 219, 11, h - 223, '#86c372')
    }
    c.rotate(tau / 4)
  }
  rect(-223, -223, 446, 446, '#8bcb78')
  for (let i = 0; i < 400; i++)
    dot(random() * 412 - 206, random() * 412 - 206, random() * 17 + 3, i % 2 ? '#519d6433' : '#cef08b44')
  for (let i = 0; i < 2500; i++)
    rect(
      random() * 442 - 221,
      random() * 442 - 221,
      random() * 3 + 1,
      1.2,
      i % 3 ? '#265a4840' : '#fff8c8a0',
    )
  for (const v of venues) {
    const d = Math.hypot(v.x, v.z)
    c.save()
    c.rotate(-Math.atan2(v.x, v.z))
    rect(-9, 0, 18, d, '#638c64')
    rect(-7.5, 0, 15, d, '#ffedc4')
    for (const k of [-1, 1]) rect(k * 6.5, 0, 1, d, hex(v.color))
    for (let i = 30; i < d; i += 9) rect(-0.65, i, 1.3, 4, '#ae836e')
    c.restore()
    dot(v.x, v.z, 32, '#375d55')
    dot(v.x, v.z, 30, hex(v.color))
    dot(v.x, v.z, 28, '#ffe4ae')
    dot(v.x, v.z, 15, '#cc9066')
    dot(v.x, v.z, 12, '#fff4d5')
  }
  ;['#426f5f', '#ffcf71', '#ffebc9', '#e1ae85', '#ffe9b7', '#b67a65', '#3aadb2', '#7cfeee'].forEach(
    (col, i) => dot(0, 0, [42, 40, 38, 29, 27, 11, 10, 7][i], col),
  )
  for (const m of marks) {
    c.save()
    c.translate(m.x, m.z)
    const r = m.size * 0.36
    if (m.kind === 'tree' || m.kind === 'cherry') {
      const cherry = m.kind === 'cherry'
      dot(1.5, 2, r + 0.8, '#1c593d65')
      dot(0, 0, r, cherry ? '#ca5272' : '#175d50')
      dot(-0.6, -0.8, r * 0.8, cherry ? '#fa8caa' : '#228263')
      dot(-1, -1.5, r * 0.48, cherry ? '#ffd3d2' : '#60ae64')
    } else if (m.kind === 'tower') {
      dot(1, 2, 5, '#805444')
      dot(0, 0, 4.5, '#fff7ce')
      dot(0, 0, 3.5, hex(m.color))
      dot(-0.5, -0.5, 1, 'white')
    } else {
      c.rotate(-m.angle)
      rect(-5, -4, 13, 12, '#472f41a6')
      rect(-6, -5, 12, 10, '#fff0d3')
      rect(-5.2, -4, 10.4, 8, hex(m.color))
      rect(-5, 0, 10, 4, '#36233a40')
      rect(-5, -1, 10, 1, '#ffffff85')
    }
    c.restore()
  }
  for (let i = -250; i <= 250; i += 50) {
    rect(i, -half, 0.7, extent, '#fff2')
    rect(-half, i, extent, 0.7, '#fff2')
  }
  return image
}
export function miniChart(image: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = small.height = 360
  const c = small.getContext('2d')!
  c.scale(360 / extent, 360 / extent)
  c.drawImage(image, 0, 0, extent, extent)
  c.translate(half, half)
  c.textAlign = 'center'
  c.font = '900 38px monospace'
  for (const [i, v] of venues.entries()) {
    c.beginPath()
    c.arc(v.x, v.z, 27, 0, tau)
    c.fillStyle = '#131622'
    c.fill()
    c.strokeStyle = 'white'
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = 'white'
    c.fillText(String(i + 1), v.x, v.z + 13)
  }
  return small
}

export function drawRadar(
  c: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  x: number,
  z: number,
  yaw: number,
  players: Player[],
) {
  c.drawImage(image, 0, 0)
  c.save()
  const s = image.width / extent
  c.scale(s, s)
  c.translate(half, half)
  for (const player of players) {
    c.beginPath()
    c.arc(player.x, player.y, 8, 0, tau)
    c.fillStyle = '#7efcff'
    c.fill()
    c.strokeStyle = '#111827'
    c.lineWidth = 3
    c.stroke()
  }
  c.translate(x, z)
  c.rotate(-yaw)
  const cone = c.createRadialGradient(0, 0, 0, 0, 0, 87)
  cone.addColorStop(0, '#ffffffed')
  cone.addColorStop(1, '#ffffff00')
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, 87, -2.18, -0.96)
  c.fillStyle = cone
  c.fill()
  c.beginPath()
  c.moveTo(0, -29)
  c.lineTo(20, 19)
  c.lineTo(0, 10)
  c.lineTo(-20, 19)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = '#16182a'
  c.lineWidth = 10
  c.stroke()
  c.fillStyle = '#fff'
  c.fill()
  c.restore()
}
