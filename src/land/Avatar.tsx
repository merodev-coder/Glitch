import { useRef, useState, useEffect } from 'react'
import * as T from 'three'
import { rig, lights } from './rig'
import { item, wardrobe, type Look, type Wallet, type Slot } from '../../land-model'
function Avatar({ look }: { look: Look }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(look)
  useEffect(() => {
    const c = canvas.current!
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(34, 1, 0.1, 20)
    const renderer = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true })
    renderer.setSize(420, 420, false)
    lights(scene)
    const model = rig(JSON.parse(key))
    scene.add(model.root)
    cam.position.set(2, 2.4, 5.8)
    cam.lookAt(0, 1.55, 0)
    let frame = 0,
      angle = 0
    c.onpointermove = (e) => {
      if (e.buttons) angle += e.movementX * 0.025
    }
    function show(t: number) {
      model.root.rotation.y = angle + Math.sin(t * 0.0007) * 0.32
      model.pose(t * 0.001, false)
      renderer.render(scene, cam)
      frame = requestAnimationFrame(show)
    }
    frame = requestAnimationFrame(show)
    return () => {
      cancelAnimationFrame(frame)
      model.dispose()
      renderer.dispose()
    }
  }, [key])
  return <canvas className="gl-preview" ref={canvas} />
}
export function Closet({ w, buy, slots }: { w: Wallet; buy: (s: string) => void; slots: Slot[] }) {
  const [slot, pick] = useState<Slot>(slots[0]),
    [idx, preview] = useState(w.look[slots[0]] ?? 0)
  const sku = slot + '-' + idx,
    cost = w.items.includes(sku) ? 0 : item(sku).price
  return (
    <div className="gl-closet">
      <div>
        <Avatar look={{ ...w.look, [slot]: idx }} />
        <p>
          {w.bonus} demo · {w.points} earned
        </p>
      </div>
      <section>
        <div className="gl-tabs">
          {slots.map((s) => (
            <button
              key={s}
              aria-pressed={slot === s}
              onClick={() => {
                pick(s)
                preview(w.look[s] ?? 0)
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {wardrobe[slot].map((x, i) => (
          <button className="gl-option" key={x} aria-pressed={idx === i} onClick={() => preview(i)}>
            {x}
            <span>
              {(w.look[slot] ?? 0) === i
                ? 'Equipped'
                : w.items.includes(slot + '-' + i)
                  ? 'Owned'
                  : item(slot + '-' + i).price + ' pts'}
            </span>
          </button>
        ))}
        <button
          className="gl-primary"
          disabled={cost > w.bonus + w.points || (w.look[slot] ?? 0) === idx}
          onClick={() => buy(sku)}
        >
          {cost ? 'Buy & wear · ' + cost + ' pts' : 'Equip'}
        </button>
        <p>
          {cost > w.bonus
            ? 'Uses ' + (cost - w.bonus) + ' earned points.'
            : 'Demo points are spent first.'}{' '}
          Earn with /daily or /work. Try /give points for demo credit.
        </p>
      </section>
    </div>
  )
}
