// One authoritative table per invitation. Only view() crosses the network.
export const masks = ['The Lynx', 'The Oracle', 'The Jackal', 'The Ram']
export const suits = ['Sun', 'Moon', 'Star', 'Prism']
export type Mode = 'Seals' | 'Echo'
type Seat = { id: string; name: string; mask: number; score: number; hand: number[]; seen: number }
type Claim = { owner: number; count: number; face: number; hidden: number[] }
type Reveal = { winner: number; loser: number; why: string; shown: number[] }
type Room = {
  code: string
  mode: Mode
  seats: Seat[]
  stage: 'lobby' | 'turn' | 'reveal' | 'final'
  turn: number
  version: number
  round: number
  target: number
  claim: Claim | null
  reveal: Reveal | null
  until: number
  log: string[]
}
export type Action = {
  kind: 'host' | 'join' | 'start' | 'play' | 'call' | 'accept' | 'leave' | 'rematch'
  mode?: Mode
  mask?: number
  code?: string
  version?: number
  cards?: number[]
  face?: number
  count?: number
  bots?: boolean
}
export type SignalView = ReturnType<typeof view>
export type SignalReply = { room?: SignalView; error?: string }
const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
const code = () => Array.from({ length: 7 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rand(32)]).join('')
function view(r: Room, id: string, now: number) {
  const me = r.seats.findIndex((s) => s.id === id)
  const { claim } = r
  return {
    host: r.seats.findIndex((s) => s.id),
    me,
    code: r.code,
    version: r.version,
    mode: r.mode,
    stage: r.stage,
    round: r.round,
    target: r.target,
    turn: r.turn,
    time: Math.max(0, r.until - now),
    reveal: r.reveal,
    log: r.log,
    claim: claim ? { owner: claim.owner, count: claim.count, face: claim.face } : null,
    seats: r.seats.map((s, i) => ({
      name: s.name,
      mask: s.mask,
      score: s.score,
      bot: !s.id || now - s.seen > 20000,
      count: s.hand.length,
      hand: i === me ? s.hand : [],
    })),
  }
}
const echo = (r: Room) => r.mode === 'Echo'
function next(r: Room, i: number, now: number) {
  r.turn = i
  r.until = now + (r.seats[i].id ? 45000 : 2400)
  r.version++
}
function deal(r: Room, first: number, now: number) {
  r.round++
  r.claim = null
  r.reveal = null
  r.stage = 'turn'
  r.target = echo(r) ? 1 : rand(3)
  const deck = Array.from({ length: 20 }, (_, i) => Math.floor(i / 6))
  for (const seat of r.seats)
    seat.hand = echo(r)
      ? Array.from({ length: 3 }, () => 1 + rand(6))
      : Array.from({ length: 4 }, () => deck.splice(rand(deck.length), 1)[0])
  r.log = ['Round ' + r.round + ' · ' + (echo(r) ? 'Ones echo any face' : suits[r.target] + ' seal')]
  next(r, first, now)
}
function record(r: Room, line: string) {
  r.log = [line, ...r.log.slice(0, 5)]
}
function resolve(r: Room, now: number, accept: boolean) {
  const c = r.claim!
  const shown = echo(r) ? r.seats.flatMap((s) => s.hand) : c.hidden
  const total = shown.filter((v) => v === c.face || v === (echo(r) ? 1 : 3)).length
  const valid = total >= c.count
  const winner = valid || accept ? c.owner : r.turn,
    loser = winner === r.turn ? c.owner : r.turn
  const why = accept
    ? 'Last seal accepted'
    : (valid ? 'True claim' : 'Bluff caught') + (echo(r) ? ' · ' + total + ' matches' : '')
  r.reveal = { winner, loser, why, shown }
  record(r, r.seats[winner].name + ' wins a key')
  r.stage = ++r.seats[winner].score === 3 ? 'final' : 'reveal'
  r.until = now + 5700
  r.version++
}
function act(r: Room, a: Action, now: number) {
  const s = r.seats[r.turn],
    c = r.claim
  if (a.kind === 'call' && c) {
    resolve(r, now, false)
    return true
  }
  if (a.kind === 'accept' && c && !echo(r) && !r.seats[c.owner].hand.length) {
    resolve(r, now, true)
    return true
  }
  if (a.kind !== 'play') return false
  if (echo(r)) {
    const { count = 0, face = 0 } = a
    if (
      !Number.isInteger(face) ||
      face < 2 ||
      face > 6 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > r.seats.length * 3 ||
      (c && count * 10 + face <= c.count * 10 + c.face)
    )
      return false
    r.claim = { owner: r.turn, count, face, hidden: [] }
    record(r, s.name + ' bid ' + count + ' × ' + face)
  } else {
    const cards = a.cards
    if (
      (c && !r.seats[c.owner].hand.length) ||
      !Array.isArray(cards) ||
      cards.length < 1 ||
      cards.length > 2 ||
      new Set(cards).size !== cards.length ||
      cards.some((i) => !Number.isInteger(i) || i < 0 || i >= s.hand.length)
    )
      return false
    r.claim = { owner: r.turn, count: cards.length, face: r.target, hidden: cards.map((i) => s.hand[i]) }
    s.hand = s.hand.filter((_, i) => !cards.includes(i))
    record(r, s.name + ' claimed ' + cards.length + ' × ' + suits[r.target])
  }
  next(r, (r.turn + 1) % r.seats.length, now)
  return true
}
// Bots base decisions on their own hand and public information only.
function auto(r: Room, now: number) {
  const s = r.seats[r.turn],
    c = r.claim
  if (echo(r)) {
    const faces = [2, 3, 4, 5, 6].map((face) => ({
      face,
      own: s.hand.filter((v) => v === 1 || v === face).length,
    }))
    if (c && (c.count > faces[c.face - 2].own + r.seats.length - 1 + rand(2) || rand(6) === 0))
      return act(r, { kind: 'call' }, now)
    const fav = faces.sort((a, b) => b.own - a.own)[0]
    const count = Math.max(
      1,
      fav.own + rand(r.seats.length),
      c ? c.count + Number(fav.face <= c.face) : 0,
    )
    return act(
      r,
      count > r.seats.length * 3 ? { kind: 'call' } : { kind: 'play', face: fav.face, count },
      now,
    )
  }
  const honest = s.hand.flatMap((v, i) => (v === r.target || v === 3 ? [i] : []))
  if (c && (!r.seats[c.owner].hand.length || rand(10) < (c.count === 2 ? 4 : 2)))
    return act(r, { kind: 'call' }, now)
  const cards = honest.length && rand(5) !== 0 ? honest.slice(0, 2) : [rand(s.hand.length)]
  return act(r, { kind: 'play', cards }, now)
}
function tick(r: Room, now: number) {
  if (r.stage === 'reveal' && now >= r.until) deal(r, r.reveal!.loser, now)
  if (
    r.stage === 'turn' &&
    (now >= r.until || (now - r.seats[r.turn].seen > 20000 && r.seats[r.turn].id))
  )
    auto(r, now)
}
function seat(id: string, name: string, mask: number, now: number): Seat {
  return { id, name: name.slice(0, 32), mask, score: 0, seen: now, hand: [] }
}
export function tables() {
  const rooms = new Map<string, Room>()
  function leave(r: Room, i: number, now: number) {
    const s = r.seats[i]
    if (r.stage === 'lobby' || r.stage === 'final') {
      r.seats.splice(i, 1)
      if (r.stage === 'final') {
        r.stage = 'lobby'
        r.seats = r.seats.filter((s) => s.id)
        r.claim = null
        r.reveal = null
        r.round = 0
        r.seats.forEach((s) => {
          s.score = 0
          s.hand = []
        })
      }
    } else {
      s.id = ''
      s.name = masks[s.mask]
      if (r.turn === i && r.stage === 'turn') r.until = now + 2000
    }
    r.version++
    if (!r.seats.some((s) => s.id)) rooms.delete(r.code)
  }
  return function visit(id: string, name: string, a?: Action, now = Date.now()): SignalReply {
    let r: Room | undefined
    for (const table of rooms.values()) {
      for (let i = table.seats.length - 1; i >= 0; i--) {
        const s = table.seats[i]
        if (s?.id && now - s.seen > 90000) leave(table, i, now)
      }
      if (table.seats.some((s) => s.id === id)) r = table
    }
    if (!r) {
      if (!a || a.kind === 'leave') return {}
      if (a.kind !== 'host' && a.kind !== 'join') return { error: 'Table expired. Open a new one.' }
      if (a.kind === 'host') {
        if (rooms.size >= 300) return { error: 'All tables are busy.' }
        let key = code()
        while (rooms.has(key)) key = code()
        r = {
          code: key,
          mode: a.mode === 'Echo' ? 'Echo' : 'Seals',
          seats: [],
          stage: 'lobby',
          turn: 0,
          version: 0,
          round: 0,
          target: 0,
          claim: null,
          reveal: null,
          until: 0,
          log: [],
        }
        rooms.set(key, r)
      } else r = rooms.get(a.code ?? '')
      if (!r || r.stage !== 'lobby' || r.seats.length >= 4)
        return { error: 'Check the code. The table may be full or already playing.' }
      const free = masks.map((_, i) => i).filter((i) => !r!.seats.some((s) => s.mask === i))
      r.seats.push(seat(id, name, free.includes(a.mask ?? -1) ? a.mask! : free[0], now))
      r.version++
    } else {
      const i = r.seats.findIndex((s) => s.id === id)
      if (a?.kind === 'leave') {
        leave(r, i, now)
        return {}
      }
      r.seats[i].seen = now
      tick(r, now)
      if (a) {
        let error = ''
        if (a.code !== r.code || r.version !== a.version) error = 'Table changed. Try again.'
        else if (
          i === r.seats.findIndex((s) => s.id) &&
          ((a.kind === 'start' && r.stage === 'lobby') || (a.kind === 'rematch' && r.stage === 'final'))
        ) {
          if (a.bots === true) {
            for (let j = 0; j < 4; j++)
              if (!r.seats.some((s) => s.mask === j)) r.seats.push(seat('', masks[j], j, now))
          }
          if (r.seats.length < 2) error = 'Invite someone or add the house players.'
          else {
            r.seats.forEach((s) => (s.score = 0))
            r.round = 0
            deal(r, i, now)
          }
        } else if (i !== r.turn || r.stage !== 'turn' || !act(r, a, now))
          error = 'That move is unavailable.'
        if (error) return { room: view(r, id, now), error }
      }
    }
    return { room: view(r, id, now) }
  }
}
