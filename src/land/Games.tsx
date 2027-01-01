import { framePacer } from './timing'
import { Chess, type Square } from 'chess.js'
import { useEffect, useRef, useState } from 'react'
import type { Match } from '../../land-model'
import { gamepad, tone, type Preferences } from './Settings'
export function Board({
  game,
  table,
  id,
  send,
}: {
  game: string
  table?: Match
  id: string
  send: (s: string) => void
}) {
  const [local, set] = useState<string[]>([]),
    [from, select] = useState<Square>()
  const [solo, practice] = useState(false)
  const remote = table && !solo ? table : undefined
  const moves = remote?.moves ?? local
  const chess = game === 'Chess',
    board = new Chess()
  if (chess) for (const step of moves) board.move(step)
  const turn = moves.length % 2
  const mark = (i: number) =>
    moves.indexOf(String(i)) < 0 ? '' : moves.indexOf(String(i)) % 2 ? 'O' : 'X'
  const line = chess
    ? undefined
    : ['012', '345', '678', '036', '147', '258', '048', '246'].find(
        (s) => mark(+s[0]) && [...s].every((n) => mark(+n) === mark(+s[0])),
      )
  const who = chess ? ['White', 'Black'] : ['X', 'O']
  const result = chess
    ? board.isCheckmate()
      ? who[1 - turn] + ' wins'
      : board.isGameOver() || moves.length >= 300
        ? 'Draw'
        : ''
    : line
      ? mark(+line[0]) + ' wins'
      : moves.length === 9
        ? 'Draw'
        : ''
  const seat = remote?.seats.indexOf(id) ?? turn
  const waiting = remote && remote.seats.length < 2
  function act(step: string) {
    if (remote) send(step)
    else set(step === 'reset' ? [] : [...moves, step])
    select(undefined)
  }
  return (
    <div className="gl-board">
      <p>
        {remote ? (seat < 0 ? 'Spectating' : 'You play ' + who[seat]) : 'Pass & play'} ·{' '}
        {result ||
          (waiting
            ? 'Waiting for another player'
            : who[turn] + ' to move' + (chess && board.inCheck() ? ' · Check' : ''))}
      </p>
      <div className={chess ? 'chess' : 'xo'}>
        {chess
          ? board
              .board()
              .flat()
              .map((piece, i) => {
                const sq = ('abcdefgh'[i % 8] + (8 - Math.floor(i / 8))) as Square
                const legal =
                  from &&
                  board
                    .moves({ square: from, verbose: true })
                    .find((m) => m.to === sq && (!m.promotion || m.promotion === 'q'))
                return (
                  <button
                    aria-label={sq}
                    key={sq}
                    className={(i + Math.floor(i / 8)) % 2 ? 'dark' : ''}
                    aria-pressed={sq === from || !!legal}
                    onClick={() => {
                      if (!result && !waiting && seat === turn) {
                        if (legal) act(legal.san)
                        else select(piece?.color === board.turn() ? sq : undefined)
                      }
                    }}
                  >
                    {piece
                      ? String.fromCodePoint(
                          (piece.color === 'w' ? 9812 : 9818) + 'kqrbnp'.indexOf(piece.type),
                        )
                      : ''}
                  </button>
                )
              })
          : Array.from({ length: 9 }, (_, i) => (
              <button
                key={i}
                disabled={!!result || waiting || seat !== turn || !!mark(i)}
                onClick={() => act(String(i))}
              >
                {mark(i)}
              </button>
            ))}
      </div>
      {!waiting && (!remote || result) && seat >= 0 && (
        <button onClick={() => act('reset')}>New match</button>
      )}
      {table && (
        <button
          onClick={() => {
            practice(!solo)
            select(undefined)
          }}
        >
          {solo ? 'Return to table' : 'Local pass & play'}
        </button>
      )}
    </div>
  )
}
export function Arcade({ game, p }: { game: string; p: Preferences }) {
  const ref = useRef<HTMLCanvasElement>(null),
    [round, restart] = useState(0),
    [score, show] = useState('')
  const pool = game === 'Pool',
    race = game === 'Circuit'
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    canvas.width = (720 * p.resolution) / 100
    canvas.height = (400 * p.resolution) / 100
    ctx.scale(p.resolution / 100, p.resolution / 100)
    const pace = framePacer()
    let frame = 0,
      last = 0,
      time = 0,
      x = 360,
      y = 160,
      points = 0,
      over = '',
      held = false,
      shots = 0,
      started = false
    const keys = new Set<string>()
    const down = (e: KeyboardEvent) => {
        keys.add(e.key.toLowerCase())
        started = true
      },
      up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase())
    const ball = (x: number, y: number, c: string) => ({ x, y, c, vx: 0, vy: 0, gone: false })
    const white = ball(170, 200, 'white')
    const balls = [
      white,
      ball(490, 200, '#ffd327'),
      ball(516, 185, '#ef445c'),
      ball(516, 215, '#339bff'),
      ball(542, 200, '#121523'),
    ]
    const pockets = [
      [12, 12],
      [360, 10],
      [708, 12],
      [12, 388],
      [360, 390],
      [708, 388],
    ]
    const aim = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      return [((e.clientX - r.left) * 720) / r.width, ((e.clientY - r.top) * 400) / r.height]
    }
    const moving = () => balls.some((b) => !b.gone && Math.hypot(b.vx, b.vy) > 3)
    function hit() {
      tone(p, 840)
      if (p.vibrate) navigator.vibrate?.(20)
    }
    canvas.onpointerdown = (e) => {
      if (over) return
      started = true
      const [a, b] = aim(e)
      if (pool) {
        if (moving()) return
        const d = Math.hypot(a - white.x, b - white.y)
        if (d < 8) return
        const k = Math.min(3, 750 / d)
        white.vx = (a - white.x) * k
        white.vy = (b - white.y) * k
        shots++
        hit()
      } else if (race) {
        held = true
        x = a
        canvas.setPointerCapture(e.pointerId)
      } else if (Math.hypot(a - x, b - y) < (p.assist ? 47 : 30)) {
        points++
        hit()
        x = 55 + Math.random() * 610
        y = 60 + Math.random() * 280
      }
    }
    canvas.onpointermove = (e) => {
      if (race && held) x = aim(e)[0]
    }
    canvas.onpointerup = canvas.onpointercancel = () => {
      held = false
    }
    function dot(a: number, b: number, r: number, c: string) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(a, b, r, 0, 7)
      ctx.fill()
    }
    function car(a: number, b: number, c: string) {
      ctx.fillStyle = '#121424'
      ctx.fillRect(a - 24, b - 22, 48, 46)
      ctx.fillStyle = c
      ctx.fillRect(a - 19, b - 35, 38, 70)
      ctx.fillStyle = '#273447'
      ctx.fillRect(a - 15, b - 15, 30, 25)
      ctx.fillStyle = 'white'
      ctx.fillRect(a - 13, b - 32, 8, 5)
      ctx.fillRect(a + 5, b - 32, 8, 5)
    }
    function draw(t: number) {
      if (!over) frame = requestAnimationFrame(draw)
      if (!pace(t, p.fps)) return
      const dt = Math.min(0.05, (t - (last || t)) / 1000)
      last = t
      if (started) time += dt
      ctx.fillStyle = pool ? '#116154' : race ? '#303442' : '#252638'
      ctx.fillRect(0, 0, 720, 400)
      if (pool) {
        for (const [a, b] of pockets) dot(a, b, 22, '#101119')
        for (let step = 0; step < 5; step++) {
          for (const b of balls) {
            if (b.gone) continue
            b.x += (b.vx * dt) / 5
            b.y += (b.vy * dt) / 5
            const drag = Math.exp((-1.05 * dt) / 5)
            b.vx *= drag
            b.vy *= drag
            if (Math.hypot(b.vx, b.vy) < 3) b.vx = b.vy = 0
            if (pockets.some(([a, c]) => Math.hypot(a - b.x, c - b.y) < 23)) {
              if (b === white) {
                Object.assign(b, ball(170, 200, 'white'))
                shots++
              } else {
                b.gone = true
                hit()
                if (b.c === '#121523')
                  over = balls.slice(1).every((q) => q.gone) ? 'Table cleared!' : 'Eight ball too early'
              }
              continue
            }
            if (b.x < 13 || b.x > 707) {
              b.vx *= -0.93
              b.x = Math.min(707, Math.max(13, b.x))
            }
            if (b.y < 13 || b.y > 387) {
              b.vy *= -0.93
              b.y = Math.min(387, Math.max(13, b.y))
            }
          }
          for (let i = 0; i < balls.length; i++)
            for (const b of balls.slice(i + 1)) {
              const a = balls[i],
                dx = b.x - a.x,
                dy = b.y - a.y,
                d = Math.hypot(dx, dy)
              if (a.gone || b.gone || !d || d > 26) continue
              const v = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / (d * d)
              if (v > 0) {
                a.vx -= v * dx
                a.vy -= v * dy
                b.vx += v * dx
                b.vy += v * dy
              }
            }
        }
        for (const b of balls)
          if (!b.gone) {
            dot(b.x, b.y, 13, b.c)
            dot(b.x - 3, b.y - 4, 4, '#ffffff90')
          }
        show(over || shots + ' shots · Tap toward the pocket. Sink black last.')
      } else if (race) {
        const side =
          gamepad(p)[0] +
          Number(keys.has(p.keys[3]) || keys.has('arrowright')) -
          Number(keys.has(p.keys[1]) || keys.has('arrowleft'))
        if (side) started = true
        x = Math.max(120, Math.min(600, x + side * dt * 420))
        for (const a of [0, 630]) {
          ctx.fillStyle = '#267251'
          ctx.fillRect(a, 0, 90, 400)
        }
        for (let j = -1; j < 8; j++) {
          ctx.fillStyle = 'white'
          for (const a of [270, 450]) ctx.fillRect(a, j * 60 + ((time * 360) % 60), 5, 28)
        }
        for (let i = 0; i < 28; i++) {
          const a = 180 + 180 * [0, 1, 2, 0, 2, 1, 1, 0, 2, 1, 0][i % 11],
            b = (time - i * 0.72) * 345 - 90
          car(a, b, '#fe7252')
          if (Math.abs(x - a) < 45 && Math.abs(b - 320) < 65)
            over = 'Crash · ' + Math.floor(time * 50) + ' m'
        }
        car(x, 320, '#6ffad7')
        if (time >= 20) over = 'Finish · 1,000 m!'
        show(
          over ||
            (started ? Math.floor(time * 50) + ' / 1,000 m' : 'Dodge traffic · Drag or steer to start'),
        )
      } else {
        if (started) {
          x += Math.sin(time * 4) * dt * 110
          y += Math.cos(time * 4) * dt * 95
        }
        for (let r = 5; r; r--) dot(x, y, r * (p.assist ? 9 : 6), r % 2 ? '#ff5667' : 'white')
        show(
          (started ? Math.ceil(20 - time) + ' s' : 'Hit a target to start') + ' · ' + points + ' hits',
        )
        if (time >= 20) {
          over = 'done'
          show('Time up · ' + points + ' hits')
        }
      }
      if (over) cancelAnimationFrame(frame)
    }
    frame = requestAnimationFrame(draw)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [game, p, round, race, pool])
  return (
    <>
      <p>{score}</p>
      <canvas ref={ref} className="gl-game" />
      <button onClick={() => restart(round + 1)}>Restart</button>
    </>
  )
}
