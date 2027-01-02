import * as T from 'three'
import { brass as gold, brassLight as light, ink, glow, type Tools } from './sculpt'
function paint(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function cloth() {
  return paint(1024, (c) => {
    const bg = c.createRadialGradient(512, 512, 0, 512, 512, 512)
    bg.addColorStop(0, '#23665e')
    bg.addColorStop(1, '#061d24')
    c.fillStyle = bg
    c.fillRect(0, 0, 1024, 1024)
    const pixels = c.getImageData(0, 0, 1024, 1024)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = Math.random() * 23 - 11
      for (let j = 0; j < 3; j++) pixels.data[i + j] += grain
    }
    c.putImageData(pixels, 0, 0)
    c.translate(512, 512)
    c.strokeStyle = '#d5aa60'
    c.fillStyle = '#ecd094'
    c.lineWidth = 2
    for (const r of [123, 131, 143, 436, 466, 472, 498]) {
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * Math.PI)
      c.stroke()
    }
    for (let i = 0; i < 64; i++) {
      c.rotate(Math.PI / 32)
      c.beginPath()
      c.moveTo(-19, 436)
      c.lineTo(0, 464)
      c.lineTo(19, 436)
      c.stroke()
      c.fillRect(-1, 141, 2, i % 4 ? 9 : 26)
      if (!(i % 4)) {
        c.beginPath()
        c.moveTo(-10, 172)
        c.lineTo(0, 147)
        c.lineTo(10, 172)
        c.lineTo(0, 244)
        c.closePath()
        c.stroke()
      }
    }
    c.textAlign = 'center'
    c.font = 'italic 106px Georgia'
    c.fillText('VS', -8, 24)
    c.font = '18px Georgia'
    c.fillText('G L I T C H', 0, 66)
  })
}
export function club(scene: T.Scene, { box, add, line, ring, ball, bake }: Tools) {
  const set = new T.Group()
  scene.add(set)
  scene.background = new T.Color(0x110d1b)
  scene.fog = new T.FogExp2(0x29152a, 0.053)
  const flare = paint(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.19, '#ffffff55')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  function halo(x: number, y: number, z: number, color: number, w: number, h = w) {
    const spark = new T.Sprite(
      new T.SpriteMaterial({
        map: flare,
        color,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity: 0.62,
      }),
    )
    spark.position.set(x, y, z)
    spark.scale.set(w, h, 1)
    scene.add(spark)
  }
  const amber = glow(0xffdf99),
    teal = glow(0x53e1cf)
  // Illuminated observatory and a layered night skyline behind the players.
  const sky = paint(1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1024)
    g.addColorStop(0, '#03122e')
    g.addColorStop(0.64, '#196978')
    g.addColorStop(1, '#ff995c')
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 1200; i++) {
      c.fillStyle = '#ffd690aa'
      c.fillRect(Math.random() * 1024, Math.random() * 700, 1, 1)
    }
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < 1024;) {
        const y = 410 + j * 80 + Math.random() * 310,
          w = 12 + Math.random() * 42
        c.fillStyle = ['#234253', '#10253a', '#101325'][j]
        c.fillRect(x, y, w, 1024 - y)
        if (x % 2 > 1) c.fillRect(x + w / 2, y - 33, 1, 35)
        for (let u = 3; u < w - 2; u += 5)
          for (let v = y + 8; v < 1024; v += 10)
            if (Math.random() < 0.29) {
              c.fillStyle = Math.random() < 0.36 ? '#ffd479' : '#67cfde'
              c.fillRect(x + u, v, 1.9, 4)
            }
        x += w
      }
  })
  add(scene, new T.PlaneGeometry(24, 13), new T.MeshBasicMaterial({ map: sky }), 0, 2, -8)
  for (let i = -3; i <= 3; i++) {
    const x = i * 3.12
    box(set, ink, x, 1, -4.72, 0.34, 8, 0.46)
    for (const d of [-1, 1]) {
      box(set, gold, x + d * 0.141, 1, -4.46, 0.034, 8, 0.06)
      box(set, 0x590f2d, x + d * 0.345, 1, -4.6, 0.31, 8, 0.25)
      for (let j = 0; j < 3; j++)
        ball(set, 0x590f2d, x + d * (0.27 + j * 0.12), 1, -4.47, 0.116, 5, 0.155)
    }
    box(set, amber, x, 1.9, -4.15, 0.11, 1.48, 0.12)
    halo(x, 1.9, -4.1, 0xff7922, 2.55, 4.2)
    for (const y of [1.14, 2.66]) ball(set, gold, x, y, -4.13, 0.115, 0.173, 0.115)
    if (i < 3) {
      for (const r of [1.028, 1.1, 1.33]) ring(set, gold, x + 1.56, 1.9, -4.6, r, 0.021)
      for (const off of [-0.78, 0, 0.78]) box(set, gold, x + 1.56 + off, 1.6, -4.58, 0.028, 6, 0.028)
    }
  }
  box(set, 0x240d18, 0, -1.5, -4.2, 20, 5, 0.32)
  for (let i = -22; i <= 22; i++) {
    ball(set, 0x411225, i * 0.29, -0.03, -3.92, 0.164, 1.25, 0.21)
    ball(set, gold, i * 0.29, 0.6, -3.709, 0.024)
  }
  box(set, gold, 0, 1, -3.97, 20, 0.079, 0.3)
  for (const d of [-1, 1]) {
    // Side cabinets with decanters and light strips.
    for (let j = 0; j < 4; j++) {
      const y = 0.34 + j * 0.77
      box(set, ink, d * 4.53, y, -2.65, 2.74, 0.13, 0.6)
      box(set, amber, d * 4.53, y + 0.064, -2.32, 2.74, 0.019, 0.034)
      for (let i = 0; i < 9; i++) {
        const x = d * (3.32 + i * 0.29),
          h = 0.185 + Math.random() * 0.23
        const c = [0x61263b, 0x184445, 0x9f5021][(i + j) % 3]
        ball(set, c, x, y + h * 0.62, -2.53, 0.106, h * 0.62, 0.11)
        box(set, c, x, y + h * 1.29, -2.53, 0.076, 0.194, 0.076)
        box(set, gold, x, y + h * 1.29 + 0.1, -2.53, 0.092, 0.046, 0.088)
        box(set, 0xc19252, x, y + h * 0.6, -2.419, 0.135, 0.086, 0.014)
      }
    }
  }
  for (const r of [0.83, 0.89, 1.08]) ring(set, r === 0.89 ? amber : gold, 0, 1.7, -3.59, r, 0.013)
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24
    line(
      set,
      gold,
      0.009,
      [0.92 * Math.cos(a), 1.7 + 0.92 * Math.sin(a), -3.61],
      [(i % 4 ? 1 : 1.27) * Math.cos(a), 1.7 + (i % 4 ? 1 : 1.27) * Math.sin(a), -3.61],
    )
  }
  // Padded rail, printed felt, glass table lanterns.
  add(set, new T.CylinderGeometry(2.13, 2.09, 0.22, 96), 0x361721, 0, -0.12, 0)
  const surface = add(
    scene,
    new T.CircleGeometry(2, 128),
    new T.MeshStandardMaterial({ map: cloth(), roughness: 0.96 }),
    0,
    0.001,
    0,
  )
  surface.rotation.x = -Math.PI / 2
  surface.receiveShadow = true
  for (const [r, t, c] of [
    [2.058, 0.093, 0x4a1f22],
    [1.99, 0.015, gold],
    [2.15, 0.012, gold],
  ]) {
    ring(set, c, 0, -0.03, 0, r, t).rotation.x = Math.PI / 2
  }
  for (const d of [-1, 1]) {
    const x = d * 1.018,
      z = -1.27
    for (const [y, r, h, c] of [
      [0.043, 0.125, 0.07, gold],
      [0.19, 0.073, 0.285, amber],
      [0.35, 0.102, 0.04, gold],
      [0.398, 0.036, 0.085, gold],
    ] as const) {
      add(set, new T.CylinderGeometry(r, r, h, 24), c, x, y, z)
    }
    for (let k = 0; k < 4; k++)
      box(
        set,
        gold,
        x + 0.082 * Math.cos(k * 1.57),
        0.2,
        z + 0.082 * Math.sin(k * 1.57),
        0.011,
        0.29,
        0.011,
      )
    halo(x, 0.21, z + 0.11, 0xff8612, 1.2)
    const lamp = new T.PointLight(0xff8021, 0.82, 3)
    lamp.position.set(x, 0.39, z)
    scene.add(lamp)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < [4, 7, 3][j]; i++) {
        const x = d * (1.34 + 0.137 * j),
          z = 0.398 + (j % 2) * 0.171
        add(
          set,
          new T.CylinderGeometry(0.084, 0.084, 0.031, 24),
          j === 1 ? 0x922443 : 0x205862,
          x,
          0.021 + i * 0.033,
          z,
        )
        ring(set, light, x, 0.031 + i * 0.033, z, 0.084, 0.003).rotation.x = Math.PI / 2
      }
  }
  for (const d of [-1, 1]) box(set, teal, d * 2.45, 1.94, -4.25, 0.012, 4, 0.014)
  bake(set)
  for (const o of set.children) o.castShadow = false
  const key = new T.SpotLight(0xffc589, 35, 13, 0.91, 0.84)
  key.position.set(-1.3, 4.6, 2.1)
  key.target.position.set(0, 0, -0.65)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0005
  key.shadow.normalBias = 0.013
  scene.add(key, key.target, new T.HemisphereLight(0xffdebd, 0x502146, 0.18))
  const rim = new T.PointLight(0x12eeff, 34, 9)
  rim.position.set(1, 2.87, -3.5)
  scene.add(rim)
  const fill = new T.DirectionalLight(0x87dfff, 0.43)
  fill.position.set(3, 1, 1)
  scene.add(fill)
  const dust = new T.BufferGeometry()
  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 185 }, () => [
        Math.random() * 9 - 4.5,
        Math.random() * 4,
        Math.random() * 5 - 4,
      ]).flat(),
      3,
    ),
  )
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({ color: 0xffcd78, size: 0.014, transparent: true, opacity: 0.61 }),
  )
  scene.add(motes)
  return motes
}
