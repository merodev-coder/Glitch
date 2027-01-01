import { useEffect, useRef, useState } from 'react'
import { games, type Player } from '../../land-model'
import { Avatar } from './Avatar'
import { gamepad, type Preferences } from './Settings'
const doors = [
  [21, 38],
  [50, 24],
  [79, 37],
  [76, 76],
  [24, 78],
]
const labels = ['Turbo Ridge', 'Crown Keep', 'Pulse Range', 'Eight Ball', 'Neon XO']
export function Island({
  p,
  me,
  players,
  paused,
  enter,
  pos,
  measure,
}: {
  p: Preferences
  me: Player
  players: Player[]
  paused: boolean
  enter: (s: string) => void
  pos: { x: number; y: number }
  measure: (s: string) => void
}) {
  const scene = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const goal = useRef<number[]>([]),
    keys = useRef(new Set<string>()),
    destination = useRef('')
  const [, redraw] = useState(0),
    [walk, walking] = useState(false)
  const pad = p.touch === 'On' || (p.touch === 'Auto' && matchMedia('(pointer:coarse)').matches)
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext('2d')!,
      el = scene.current!
    const art = new Image()
    art.src = '/land.png'
    const base = document.createElement('canvas')
    let frame = 0,
      prev = 0,
      epoch = performance.now(),
      frames = 0
    const pressed = keys.current
    function down(e: KeyboardEvent) {
      pressed.add(e.key.toLowerCase())
    }
    function up(e: KeyboardEvent) {
      pressed.delete(e.key.toLowerCase())
    }
    function clear() {
      pressed.clear()
    }
    function draw(t: number) {
      frame = requestAnimationFrame(draw)
      if (t - prev < 1000 / p.fps - 2) return
      const dt = Math.min(0.06, (t - (prev || t)) / 1000)
      prev = t
      const width = Math.round(((el.clientWidth * p.resolution) / 100) * Math.min(2, devicePixelRatio))
      if (c.width !== width) {
        c.width = width
        c.height = (width * 9) / 16
      }
      if (art.naturalWidth) {
        if (base.width !== c.width || base.height !== c.height) {
          base.width = c.width
          base.height = c.height
          base.getContext('2d')!.drawImage(art, 0, 0, c.width, c.height)
        }
        ctx.drawImage(base, 0, 0)
        if (p.motion) {
          ctx.save()
          ctx.scale(c.width / 1600, c.height / 900)
          ctx.globalCompositeOperation = 'lighter'
          for (let i = 1; i <= 84; i++) {
            const x = ((i * 137) % 1600) + 12 * Math.sin(t / 1300 + i),
              y = 900 - ((t * 0.019 + i * 73) % 900)
            ctx.fillStyle = 'rgba(255,219,158,' + (0.45 + 0.42 * Math.sin(t / 520 + i)) + ')'
            ctx.beginPath()
            ctx.arc(x, y, 1 + (i % 3), 0, 7)
            ctx.fill()
          }
          ctx.translate(800, 393)
          ctx.rotate(t * 0.0006)
          ctx.strokeStyle = '#fbaeff'
          ctx.lineWidth = 3
          ctx.shadowBlur = 15
          ctx.shadowColor = '#d62aff'
          ctx.beginPath()
          ctx.ellipse(0, 0, 42, 15, 0, 0, 6.28)
          ctx.stroke()
          ctx.restore()
        }
      }
      frames++
      if (t - epoch >= 1000) {
        measure(c.width + ' × ' + c.height + ' · ' + Math.round((frames * 1000) / (t - epoch)) + ' FPS')
        frames = 0
        epoch = t
      }
      if (paused) return
      const held = (i: number) =>
        Number(pressed.has(p.keys[i]) || pressed.has('arrow' + ['up', 'left', 'down', 'right'][i]))
      const [a, b] = gamepad(p)
      let dx = held(3) - held(1) + a,
        dy = held(2) - held(0) + b
      const manual = !!(dx || dy)
      if (manual) {
        goal.current = []
        destination.current = ''
      } else if (goal.current.length) {
        dx = goal.current[0] - pos.x
        dy = (goal.current[1] - pos.y) * 0.6
      }
      const d = Math.hypot(dx, dy)
      walking(!!d)
      if (!d && !goal.current.length) return
      if (!manual && d < 0.75) {
        goal.current = []
        walking(false)
        if (destination.current) {
          enter(destination.current)
          destination.current = ''
        }
        return
      }
      const f = manual ? (dt * 24) / Math.max(1, d) : Math.min(1, (dt * 24) / d)
      pos.x = Math.min(83, Math.max(17, pos.x + dx * f))
      pos.y = Math.min(80, Math.max(22, pos.y + (dy * f) / 0.6))
      redraw((v) => v + 1)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      clear()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [p, paused, pos, measure, enter])
  return (
    <>
      <div ref={scene} className="gl-scene">
        <canvas
          ref={canvas}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            goal.current = [
              Math.min(83, Math.max(17, ((e.clientX - r.left) / r.width) * 100)),
              Math.min(80, Math.max(22, ((e.clientY - r.top) / r.height) * 100)),
            ]
            destination.current = ''
          }}
        />
        {doors.map(([x, y], i) => (
          <button
            className="gl-door"
            key={i}
            style={{ left: x + '%', top: y + '%' }}
            onClick={() => {
              goal.current = [x, y]
              destination.current = games[i]
            }}
          >
            <small>0{i + 1}</small> {labels[i]} <span>↗</span>
          </button>
        ))}
        {[...players, me].map((w) => {
          const own = me.id === w.id,
            o = own ? pos : w
          return (
            <div
              key={w.id}
              className={'gl-player ' + (own ? 'mine' : 'peer')}
              style={{ left: o.x + '%', top: o.y + '%', zIndex: Math.round(o.y) }}
            >
              {p.tags && (
                <span>
                  {own ? 'You' : w.name}
                  {w.game ? ' · ' + w.game : ''}
                </span>
              )}
              <Avatar look={w.look} walk={own && walk && p.motion} />
              {p.shadows && <i />}
            </div>
          )
        })}
      </div>
      {pad && !paused && (
        <div
          className="gl-pad"
          style={{ opacity: p.opacity / 100, gridTemplateColumns: 'repeat(3,' + p.size + 'px)' }}
        >
          {['↑', '←', '↓', '→'].map((a, i) => (
            <button
              key={i}
              style={{ height: p.size }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                keys.current.add(p.keys[i])
              }}
              onLostPointerCapture={() => keys.current.delete(p.keys[i])}
            >
              {a}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
