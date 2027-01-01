import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2
// Combine each multicolour balloon into one draw call.
function balloon(color: number) {
  const parts: T.BufferGeometry[] = []
  function add(geometry: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.translate(x, y, z)
    const col = new T.Color(tint)
    const data = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) col.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    parts.push(g)
  }
  for (let i = 0; i < 12; i++)
    add(
      new T.SphereGeometry(5.5, 3, 9, (tau * i) / 12, tau / 12, 0, 2.65).scale(1, 1.17, 1),
      i % 2 ? color : 0xfff0ce,
      0,
      0,
      0,
    )
  add(new T.CylinderGeometry(2.6, 1.5, 2.1, 12), color, 0, -6.5, 0)
  add(new T.CylinderGeometry(1.9, 1.5, 1.9, 8), 0xa95639, 0, -10.2, 0)
  add(new T.CylinderGeometry(2, 2, 0.38, 8), 0xffbc49, 0, -9.3, 0)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) add(new T.BoxGeometry(0.12, 2, 0.12), 0x43393f, x, -8.4, z)
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  )
  parts.forEach((p) => p.dispose())
  return mesh
}

export function festival(scene: T.Scene) {
  const balloons = [0xef456e, 0x7442ea, 0xff8522, 0x0b99b0, 0xd8346b].map((color, i) => {
    const m = balloon(color)
    m.scale.setScalar([1.14, 0.85, 0.96, 1.2, 1.35][i])
    scene.add(m)
    return m
  })
  const drop = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), 240)
  drop.instanceMatrix.setUsage(T.DynamicDrawUsage)
  drop.boundingSphere = new T.Sphere(new T.Vector3(0, 3, 0), 11)
  const point = new T.Object3D()
  const palette = [0x43d9ff, 0x75efff, 0xfcffff, 0xc1fbff].map((c) => new T.Color(c))
  for (let i = 0; i < drop.count; i++) drop.setColorAt(i, palette[i % 4])
  scene.add(drop)
  // Windblown petals animate on the GPU, in one batch.
  const petals = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 } },
      vertexShader: `
      uniform float clock;
      varying vec3 tint;
      void main(){
        vec3 start=instanceMatrix[3].xyz;
        float t=clock+start.z;
        float a=t*2.3+start.x;
        float h=mod(start.y-clock*1.4,15.);
        vec3 p=start+vec3(2.*sin(.8*t)+sin(a)*.38,h-start.y,cos(t)*1.1);
        p+=vec3(position.x*.135,position.y*.033+position.x*sin(a)*.09,position.z*.08);
        tint=mix(vec3(1.,.37,.59),vec3(1.,.89,.78),.5+.5*cos(a));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: 'varying vec3 tint; void main(){gl_FragColor=vec4(tint,1.);}',
    }),
    360,
  )
  for (let i = 0; i < petals.count; i++) {
    const a = i * 2.39996,
      r = 12 + ((i * 17) % 31)
    petals.setMatrixAt(i, new T.Matrix4().makeTranslation(Math.sin(a) * r, i % 15, Math.cos(a) * r))
  }
  scene.add(petals)
  return (t: number, x: number, z: number) => {
    balloons.forEach((m, i) => {
      const a = [-0.52, 0.65, 1.82, 3.27, 4.4][i] + Math.sin(0.055 * t + i) * 0.085
      const r = 91 + i * 8
      m.position.set(r * Math.sin(a), 32 + Math.sin(0.53 * t + i) * 2 + i * 1.7, -r * Math.cos(a))
      m.rotation.set(0.05 * Math.sin(t + i), 0.09 * t, 0.052 * Math.cos(0.74 * t + i))
    })
    petals.material.uniforms.clock.value = t
    drop.visible = x * x + z * z < 110 * 110
    if (!drop.visible) return
    for (let i = 0; i < drop.count; i++) {
      const jet = Math.floor(i / 20)
      const a = (jet * tau) / 12
      const u = ((i % 20) / 20 + t * 0.8 + jet * 0.31) % 1
      const r = 2.75 + u * 4.65
      const h = 1.63 + u * (1 - u) * (jet % 2 ? 7 : 10) - 0.6 * u
      point.position.set(Math.sin(a) * r, h, Math.cos(a) * r)
      point.scale.setScalar(0.136 - 0.053 * u)
      point.scale.z *= 1.55
      point.rotation.set(Math.atan((2 * u - 1) * 1.8), a, 0, 'YXZ')
      point.updateMatrix()
      drop.setMatrixAt(i, point.matrix)
    }
    drop.instanceMatrix.needsUpdate = true
  }
}
