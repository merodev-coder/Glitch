import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { makeHand } from './hands'

function mascot() {
  const group = new T.Group()
  const core = new T.Group()
  group.add(core)
  const shades = ['#c89fff', '#ffe2f0', '#ffac90', '#8448e6', '#e09af2', '#ffb2a4']
  const paints = shades.map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.48,
        roughness: 0.23,
        metalness: 0.3,
      }),
  )
  const unit = 0.183
  const block = new RoundedBoxGeometry(unit, unit, 0.42, 2, 0.012)
  const cells = new T.InstancedMesh(
    block,
    new T.MeshStandardMaterial({ metalness: 0.25, roughness: 0.25 }),
    400,
  )
  let k = 0
  const widths = [2, 4, 5, 6, 7, 7, 8, 8, 8, 8, 7, 6, 5, 4, 3, 1]
  const cut = [-1, -1, -1, -1, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, -1, -1]
  const face = new T.MeshStandardMaterial({ color: 0x10071c, roughness: 0.85 })
  for (const [r, w] of widths.entries()) {
    const y = (7.5 - r) * unit
    if (cut[r] >= 0) {
      const band = new T.Mesh(new T.BoxGeometry((cut[r] * 2 + 1) * unit, unit + 0.003, 0.21), face)
      band.position.set(0, y, 0.02)
      core.add(band)
    }
    const extra = [0, 0, 0, 1, 0, 2, 0, 1, 0, 2, 0, 0, 2, 0, 0, 0][r]
    for (let i = -w - extra; i <= w; i++) {
      if (Math.abs(i) <= cut[r]) continue
      const edge = Math.abs(i) >= w
      const z = edge ? -0.1 : 0.035 + (Math.abs(i) === cut[r] + 1 ? -0.07 : 0)
      cells.setMatrixAt(k, new T.Matrix4().makeTranslation(i * unit, y, z))
      cells.setColorAt(
        k++,
        new T.Color(
          shades[(i > 3 ? 2 : i < -3 ? 0 : 1) + (r > 10 || Math.abs(i) === cut[r] + 1 ? 3 : 0)],
        ),
      )
    }
  }
  cells.count = k
  core.add(cells)
  const eyes = new T.Group()
  core.add(eyes)
  eyes.position.set(0, -0.22, 0.19)
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(
      new RoundedBoxGeometry(0.33, 0.355, 0.13, 3, 0.035),
      new T.MeshBasicMaterial({ color: 0xffe5ab }),
    )
    eye.position.x = side * 0.375
    eyes.add(eye)
  }
  const chips = [
    [-10, 4],
    [-11, 1],
    [-9, -3],
    [-8, -5],
    [-8, 6],
  ].map(([x, y], i) => {
    const chip = new T.Mesh(block, paints[i])
    chip.position.set(x * unit, y * unit, 0.05)
    group.add(chip)
    return chip
  })
  return {
    group,
    move(t: number, x: number, y: number) {
      group.rotation.set(
        0.06 * Math.sin(0.91 * t) - y * 0.13,
        0.19 * Math.sin(t * 0.81) + x * 0.27,
        0.035 * Math.sin(t * 1.4),
      )
      group.position.set(x * 0.09, 0.12 * Math.sin(1.72 * t) + y * 0.08, 0)
      eyes.scale.y = 1 - 0.95 * Math.pow(Math.max(0, Math.cos(t * 1.41 + 2)), 190)
      chips.forEach((c, i) => {
        c.position.z = 0.21 * Math.sin(t * 1.6 + i)
        c.rotation.y = t * 0.8 + i
        c.scale.setScalar(0.79 + 0.18 * Math.sin(t * 2 + i))
      })
    },
  }
}
const fragmentShader = `
uniform sampler2D picture;
uniform float time;
uniform vec2 size;
uniform vec2 center;
uniform vec2 eyes;
varying vec2 v;
float noise(float n){return fract(sin(n*17.11)*1743.43);}
void main(){
 vec2 p=v;
 float tick=floor(time*14.);
 float strip=floor(p.y*114.);
 float burst=step(.81,noise(floor(time*2.6)));
 float offset=(noise(strip+tick)-.5)*step(.92,noise(13.*strip+tick))*(.008+.053*burst);
 p.x+=offset;
 vec2 d=vec2(.0007+abs(offset)*.39,0.);
 vec4 c=texture2D(picture,p);
 c.r=texture2D(picture,p+d).r;
 c.b=texture2D(picture,p-d).b;
 float alpha=max(c.a,max(c.r,c.b));
 float hand=smoothstep(.126,.145,abs(p.x-.5));
 vec2 cell=fract(p*size/clamp(size.x/233.,3.,8.))-.5;
 float l=dot(c.rgb,vec3(.27,.59,.14));
 float dotMask=1.-smoothstep(.32,.5,length(cell)-l*.09);
 c.rgb=pow(max(c.rgb,vec3(0.)),vec3(.46))*mix(1.,.29+.71*dotMask,hand);
 vec2 pt=(p-.5)*vec2(16.,5.5)-center;
 float glow=exp(-1.25*abs(length(pt)-1.15))*(1.-smoothstep(1.2,3.,length(pt)));
 vec3 halo=glow*mix(vec3(.27,.08,.56),vec3(.75,.22,.13),smoothstep(-1.,1.,pt.x));
 float eye=length(vec2(abs(pt.x-eyes.x)-.375,pt.y-eyes.y));
 halo+=vec3(1.,.26,.1)*exp(-eye*5.)*.65;
 c.rgb+=halo*(1.-.79*alpha);
 alpha=max(alpha,max(halo.r,halo.b));
 float lines=step(.945,noise(strip*7.+tick))*(1.-hand)*burst;
 c.rgb+=vec3(.32,.26,.36)*lines*c.a;
 gl_FragColor=vec4(c.rgb,alpha);
}`
export function mount(canvas: HTMLCanvasElement, paused: boolean) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
  })
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-8, 8, 2.75, -2.75, 0.1, 50)
  camera.position.z = 12
  const left = makeHand(true),
    right = makeHand(false),
    hood = mascot()
  world.add(left.root, right.root, hood.group, new T.HemisphereLight(0xfff0fc, 0x604699, 1.16))
  const key = new T.DirectionalLight(0xffeee7, 2.1)
  key.position.set(0, 5, 3)
  const rim = new T.DirectionalLight(0x968aff, 3.5)
  rim.position.set(-2, 2, -2)
  const violet = new T.PointLight(0xc69aff, 11, 7),
    peach = new T.PointLight(0xffb18a, 10, 7)
  world.add(key, rim, violet, peach)
  const target = new T.WebGLRenderTarget(1, 1, { samples: 2 })

  const eyeAnchor = new T.Vector3()
  const uniforms = {
    center: { value: new T.Vector2() },
    eyes: { value: new T.Vector2() },
    time: { value: 0 },
    size: { value: new T.Vector2() },
    picture: { value: target.texture },
  }
  const plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      fragmentShader,
      vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    }),
  )
  const mouse = new T.Vector2(),
    look = new T.Vector2()
  let frame = 0,
    last = 0,
    time = 0,
    visible = true
  function draw() {
    left.move(time, look.x, look.y)
    right.move(time, look.x, look.y)
    hood.move(time, look.x, look.y)
    violet.position.set(-1.65, hood.group.position.y, 0.96)
    peach.position.set(1.7, hood.group.position.y, 0.86)
    uniforms.time.value = time
    const pos = hood.group.position
    uniforms.center.value.set(pos.x, pos.y)
    eyeAnchor.set(0, -0.22, 0.19).applyQuaternion(hood.group.quaternion)
    uniforms.eyes.value.set(eyeAnchor.x, eyeAnchor.y)
    renderer.setRenderTarget(target)
    renderer.render(world, camera)
    renderer.setRenderTarget(null)
    renderer.render(plane, camera)
  }
  function loop(now: number) {
    if (!visible || paused || document.hidden) return
    frame = requestAnimationFrame(loop)
    if (now - last < 30) return
    time += Math.min(0.06, (now - last) / 1000)
    last = now
    look.lerp(mouse, 0.075)
    draw()
  }
  function play() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(loop)
  }
  const resize = new ResizeObserver(() => {
    const w = Math.max(1, Math.min(Math.round(canvas.clientWidth * devicePixelRatio), 1920)),
      h = Math.round((w * 5.5) / 16)
    uniforms.size.value.set(w, h)
    renderer.setSize(w, h, false)
    target.setSize(w, h)
    draw()
  })
  const observer = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    play()
  })
  const aim = (e: PointerEvent) =>
    mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  resize.observe(canvas)
  observer.observe(canvas)
  window.addEventListener('pointermove', aim)
  document.addEventListener('visibilitychange', play)
  return {
    pause(value: boolean) {
      paused = value
      play()
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      resize.disconnect()
      window.removeEventListener('pointermove', aim)
      document.removeEventListener('visibilitychange', play)
      for (const obj of [world, plane])
        obj.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose()
            o.material.dispose()
            if (o instanceof T.InstancedMesh) o.dispose()
          }
        })
      target.dispose()
      renderer.dispose()
    },
  }
}
