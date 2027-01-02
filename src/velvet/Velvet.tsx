import { playMove } from './foley'
import { useState, useEffect, useMemo } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  KeyRound,
  Sun,
  Moon,
  Star,
  Diamond,
  Users,
  Spade,
  Dices,
} from 'lucide-react'
import {
  tables,
  masks,
  suits,
  type Action,
  type Mode,
  type SignalReply,
  type SignalView,
} from '../../signal'
import { Stage, seating } from './Stage'
import type { Preferences } from '../land/Settings'
import './velvet.css'
type Props = {
  p: Preferences
  online: boolean
  send: (a: Action) => void
  exit: () => void
  reply?: SignalReply
  link: () => void
}
const die = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
const sigils = [Sun, Moon, Star, Diamond]
function Score({ n }: { n: number }) {
  return (
    <span className="vs-keys" aria-label={n + ' of 3 keys'}>
      {[0, 1, 2].map((i) => (
        <KeyRound size={14} key={i} opacity={i < n ? 1 : 0.28} />
      ))}
    </span>
  )
}
function Move({ v, send, busy }: { v: SignalView; send: (a: Action) => void; busy: boolean }) {
  const c = v.claim,
    last = !!c && !v.seats[c.owner].count
  const [cards, pick] = useState<number[]>([])
  const [face, setFace] = useState(c && c.face < 6 ? c.face + 1 : 2)
  const [count, setCount] = useState(c ? c.count + Number(c.face === 6) : 1)
  const mine = v.me === v.turn && !busy
  const you = v.seats[v.me]
  const echo = v.mode === 'Echo'
  const illegal = count > v.seats.length * 3 || (!!c && c.count * 10 + c.face >= count * 10 + face)
  return (
    <div className="vs-move">
      <div className="vs-hand">
        <div className="vs-me">
          <b>You</b>
          <Score n={you.score} />
        </div>
        {you.hand.map((n, i) => {
          const Icon = sigils[n]
          return echo ? (
            <span key={i} className="vs-die" data-wild={n === 1}>
              {die[n]}
            </span>
          ) : (
            <button
              className="vs-card"
              key={i}
              disabled={!mine || last}
              aria-pressed={cards.includes(i)}
              onClick={() =>
                pick(cards.includes(i) ? cards.filter((x) => x !== i) : [...cards.slice(-1), i])
              }
            >
              <Icon size={24} />
              {suits[n]}
            </button>
          )
        })}
      </div>
      {mine ? (
        <div className="vs-plays">
          {echo && (
            <div className="vs-bid">
              <select aria-label="Quantity" value={count} onChange={(e) => setCount(+e.target.value)}>
                {Array.from({ length: v.seats.length * 3 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>{' '}
              ×
              <select aria-label="Die face" value={face} onChange={(e) => setFace(+e.target.value)}>
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {die[n]} {n}
                  </option>
                ))}
              </select>
            </div>
          )}
          {c && (
            <button className="vs-danger" onClick={() => send({ kind: 'call' })}>
              Call bluff
            </button>
          )}
          {last ? (
            <button className="vs-go" onClick={() => send({ kind: 'accept' })}>
              Concede key
            </button>
          ) : (
            <button
              className="vs-go"
              disabled={echo ? illegal : !cards.length}
              onClick={() => send(echo ? { kind: 'play', face, count } : { kind: 'play', cards })}
            >
              {echo
                ? illegal
                  ? 'Raise bid'
                  : (c ? 'Raise' : 'Bid') + ' ' + count + ' × ' + face
                : cards.length
                  ? 'Claim ' + cards.length + ' × ' + suits[v.target]
                  : 'Pick 1 or 2'}
            </button>
          )}
        </div>
      ) : (
        <small>{busy ? 'Sending…' : v.seats[v.turn].name + ' is thinking'}</small>
      )}
    </div>
  )
}
export default function Velvet({ p, online, send, exit, link, reply }: Props) {
  const [mode, choose] = useState<Mode>('Seals'),
    [mask, wear] = useState(1),
    [entry, enter] = useState('')
  const [local, setLocal] = useState<SignalReply>(),
    [busy, wait] = useState(false),
    [copied, copy] = useState(false)
  const [panel, show] = useState(''),
    [fill, bots] = useState(true)
  const visit = useMemo(() => tables(), [])
  const response = local ?? reply
  const v = response?.room
  const [notice, notify] = useState('')
  useEffect(() => {
    if (response?.error) notify(response.error)
    else if (v) notify('')
  }, [response?.error, !!v])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(''), 3200)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const playing = v && v.stage !== 'lobby',
    echo = (v?.mode ?? mode) === 'Echo'
  const challenge = v?.claim
  useEffect(() => {
    if (v) playMove(v, p)
  }, [v?.version, v?.code])
  const owner = v && v.host === v.me
  useEffect(() => {
    if (!local) return
    const timer = setInterval(() => setLocal(visit('guest', 'You')), 240)
    return () => clearInterval(timer)
  }, [!!local, visit])
  useEffect(() => {
    wait(false)
  }, [reply])
  useEffect(() => {
    if (!busy) return
    const timeout = setTimeout(() => wait(false), 4000)
    return () => clearTimeout(timeout)
  }, [busy])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') show((s) => (s ? '' : v ? 'Leave table' : ''))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [!!v])
  useEffect(() => {
    if (!v) show((current) => (current === 'Leave table' ? '' : current))
  }, [!!v])
  function action(a: Action) {
    const move = { code: v?.code, version: v?.version, ...a }
    if (local) setLocal(visit('guest', 'You', move))
    else {
      wait(true)
      send(move)
    }
  }
  function solo() {
    const h = visit('guest', 'You', { kind: 'host', mask, mode }).room!
    setLocal(visit('guest', 'You', { kind: 'start', version: h.version, code: h.code, bots: true }))
  }
  return (
    <div className={'vs ' + (playing ? 'vs-live' : 'vs-foyer')}>
      <Stage
        room={v}
        mode={mode}
        mask={mask}
        motion={p.motion}
        fps={p.fps}
        shadows={p.shadows}
        resolution={p.resolution}
      />
      <header>
        {v ? (
          <button onClick={() => show('Leave table')}>
            <ArrowLeft size={15} /> Leave
          </button>
        ) : (
          <small>GLITCH</small>
        )}
        {playing && (
          <div className="vs-title">
            <small>
              Round {v.round} · {echo ? 'Echo' : 'Seals'}
            </small>
            <b>{echo ? 'Ones are wild' : suits[v.target] + ' seal'}</b>
          </div>
        )}
        <div>
          {playing && (
            <button aria-label="Round history" onClick={() => show('Round history')}>
              <History size={16} />
            </button>
          )}
          <button onClick={() => show('How to play')}>
            <BookOpen size={16} /> Rules
          </button>
        </div>
      </header>
      {!playing ? (
        <section className="vs-menu">
          <small>Private club &nbsp; / &nbsp; 01</small>
          <h1>
            Velvet <em>Signal</em>
          </h1>
          {!v ? (
            <>
              <div className="vs-modes">
                <button aria-pressed={!echo} onClick={() => choose('Seals')}>
                  <Spade size={17} />
                  Seals
                </button>
                <button aria-pressed={echo} onClick={() => choose('Echo')}>
                  <Dices size={18} />
                  Echo
                </button>
              </div>
              <p>
                {echo
                  ? 'Hide three dice. Raise the bid or expose a bluff.'
                  : 'Play your cards face down. Claim the table’s symbol or bluff your way through.'}{' '}
                First to three keys wins.
              </p>
              <div className="vs-mask">
                <button aria-label="Previous mask" onClick={() => wear((mask + 3) % 4)}>
                  <ChevronLeft />
                </button>
                <b>{masks[mask]}</b>
                <button aria-label="Next mask" onClick={() => wear((mask + 1) % 4)}>
                  <ChevronRight />
                </button>
              </div>
              {online ? (
                <>
                  <button
                    className="vs-go"
                    disabled={busy}
                    onClick={() => action({ kind: 'host', mode, mask })}
                  >
                    <Users size={17} />
                    Create table
                  </button>
                  <div className="vs-modes">
                    <input
                      aria-label="Table code"
                      placeholder="Table code"
                      value={entry}
                      onChange={(e) => enter(e.target.value.trim().toUpperCase())}
                      maxLength={7}
                    />
                    <button
                      disabled={entry.length !== 7 || busy}
                      onClick={() => action({ kind: 'join', mask, code: entry })}
                    >
                      Join
                    </button>
                  </div>
                </>
              ) : (
                <button className="vs-go" onClick={link}>
                  <Users size={17} />
                  Link Discord to play with friends
                </button>
              )}
              <button disabled={busy} onClick={solo}>
                Play against the house
              </button>
            </>
          ) : (
            <>
              <p>{v.mode} · Share this table code with friends in your Discord voice channel.</p>
              <button
                className="vs-code"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(v.code)
                    copy(true)
                  } catch {
                    show('Table code')
                  }
                }}
              >
                {v.code} <Copy size={15} />
                {copied && ' Copied'}
              </button>
              {v.seats.map((s, i) => (
                <div className="vs-row" key={i}>
                  <b>
                    {s.name}
                    {i === v.me ? ' (you)' : ''}
                  </b>
                  <span>{masks[s.mask]}</span>
                </div>
              ))}
              {owner ? (
                <>
                  {v.seats.length < 4 && (
                    <label>
                      <input type="checkbox" checked={fill} onChange={(e) => bots(e.target.checked)} />{' '}
                      Fill empty seats with house players
                    </label>
                  )}
                  <button
                    className="vs-go"
                    disabled={busy || (!fill && v.seats.length < 2)}
                    onClick={() => action({ kind: 'start', bots: fill })}
                  >
                    Start {v.mode}
                  </button>
                </>
              ) : (
                <p>Waiting for the host to start…</p>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <div className="vs-players">
            {seating(v).map((s) => (
              <div
                className="vs-label"
                key={s.mask}
                data-active={s.index === v.turn}
                style={{ left: 50 + s.place * 26 + '%' }}
              >
                <b>{s.name}</b>
                <Score n={s.score} />
                <small>
                  {s.bot ? 'CPU · ' : ''}
                  {s.count} {echo ? 'dice' : 'cards'}
                </small>
              </div>
            ))}
          </div>
          {v.stage === 'turn' ? (
            <div className="vs-desk">
              <div className="vs-status" aria-live="polite">
                <b>
                  {v.me === v.turn ? 'Your turn' : v.seats[v.turn].name + '’s turn'} ·{' '}
                  {Math.ceil(v.time / 1000)}s
                </b>
                <span>
                  {challenge
                    ? (challenge.owner === v.me
                        ? 'You claim '
                        : v.seats[challenge.owner].name + ' claims ') +
                      challenge.count +
                      ' × ' +
                      (echo ? die[challenge.face] + ' ' + challenge.face : suits[challenge.face])
                    : echo
                      ? 'Bid on all ' + v.seats.length * 3 + ' dice'
                      : 'Claim ' + suits[v.target] + ' · Prism is wild'}
                </span>
              </div>
              <Move key={v.version} v={v} send={action} busy={busy} />
            </div>
          ) : (
            v.reveal && (
              <div className="vs-award">
                <small>{v.reveal.why}</small>
                <h2>
                  {v.me === v.reveal.winner ? 'You win' : v.seats[v.reveal.winner].name + ' wins'}{' '}
                  {v.stage === 'final' ? 'the match' : 'a key'}
                </h2>
                <div className={echo ? 'vs-roll' : ''}>
                  {v.reveal.shown.map((n) => (echo ? die[n] : suits[n])).join(' ')}
                </div>
                {v.stage === 'final' ? (
                  <div className="vs-modes">
                    {owner ? (
                      <button
                        className="vs-go"
                        disabled={busy}
                        onClick={() => action({ kind: 'rematch' })}
                      >
                        Rematch
                      </button>
                    ) : (
                      <span>Waiting for host</span>
                    )}
                    <button onClick={exit}>Return to club</button>
                  </div>
                ) : (
                  <span>Dealing in {Math.ceil(v.time / 1000)}s</span>
                )}
              </div>
            )
          )}
        </>
      )}
      {notice && <aside role="alert">{notice}</aside>}
      {panel && (
        <div className="vs-veil" onClick={() => show('')}>
          <section role="dialog" aria-label={panel} onClick={(e) => e.stopPropagation()}>
            <h2>{panel}</h2>
            {panel === 'Leave table' ? (
              <>
                <p>
                  {local
                    ? 'End this practice game?'
                    : 'Leave this table? A house player will take over during a match.'}
                </p>
                <button className="vs-danger" onClick={exit}>
                  Leave now
                </button>
              </>
            ) : panel === 'Table code' ? (
              <p>{v?.code}</p>
            ) : panel === 'Round history' ? (
              v?.log.map((s, i) => <p key={i}>{s}</p>)
            ) : (
              <>
                <p>
                  Win three keys. On your turn, challenge the last claim or play on. Call a bluff
                  correctly and the key is yours. A true claim earns its maker a key if challenged.
                </p>
                <p>
                  {echo
                    ? 'Echo · Each player rolls three dice. Bid on how many dice across all hands show a face from two through six. Ones count for every face. Raise the quantity, or keep it and raise the face. A bid is true if at least that many match.'
                    : 'Seals · Everyone gets four cards. Play one or two face down. Your claim is always the round symbol. Prisms match anything. One wrong card makes a bluff. When someone empties their hand, the next player must challenge or concede the key.'}
                </p>
                <p>
                  The losing player opens the next round. The house plays for you after 45 seconds. The
                  clock keeps running with this panel open.
                </p>
              </>
            )}
            <button onClick={() => show('')}>Back</button>
          </section>
        </div>
      )}
    </div>
  )
}
