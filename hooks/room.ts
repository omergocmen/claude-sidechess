// Claude Chess: a room is a list of messages on an ntfy.sh topic, and its
// state is what those messages add up to. Pure: the reducer, the wire
// format and Elo. Every message from the wire is untrusted.

import { type Side, findMove, replay } from './chess.ts'
import type { Player, Room } from '../types'

export type { Mode, Player, Room } from '../types'

export type Msg =
  | { v: 1; t: 'open'; p: string; nick: string; r: number; tc?: number }
  | { v: 1; t: 'join'; p: string; nick: string; r: number }
  | { v: 1; t: 'start'; p: string; guest: Player }
  /** `c`: the time the mover has left after this move, in ms (timed games). */
  | { v: 1; t: 'move'; p: string; g: number; n: number; m: string; c?: number }
  /** Side `s` ran out of time with `n` moves on the board; `p` saw it. */
  | { v: 1; t: 'flag'; p: string; g: number; n: number; s: Side }
  | { v: 1; t: 'resign'; p: string; g: number }
  | { v: 1; t: 'rematch'; p: string; g: number }
  | { v: 1; t: 'leave'; p: string }

// v2: games have clocks. An older version, which plays untimed, never meets one.
export const LOBBY_TOPIC = 'claudechess-lobby-v2'
export const topicOf = (code: string) => `claudechess-room2-${code.toLowerCase()}`

/** The time controls offered, minutes per player. */
export const TIME_CONTROLS = [1, 5, 10] as const
export const cleanTc = (x: unknown): number => (x === 1 || x === 5 || x === 10 ? x : 0)

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function makeCode(rand: () => number = Math.random): string {
  let s = ''
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]
  return s
}
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const isCode = (code: string) => /^[A-Z0-9]{6}$/.test(code)

export function makeId(rand: () => number = Math.random): string {
  let s = ''
  for (let i = 0; i < 12; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]
  return s
}

const str = (x: unknown, max = 40): x is string => typeof x === 'string' && x.length > 0 && x.length <= max
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const cleanNick = (x: unknown) => (typeof x === 'string' ? x.replace(/[^\p{L}\p{N}_.\- ]/gu, '').slice(0, 20) : '') || 'anonim'
const cleanRating = (x: unknown) => (num(x) ? Math.max(100, Math.min(3000, Math.round(x))) : 1200)

/** Parses one untrusted wire body into a message, or null. */
export function parseMsg(body: string): Msg | null {
  let o: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(body)
    if (!parsed || typeof parsed !== 'object') return null
    o = parsed as Record<string, unknown>
  } catch {
    return null
  }
  if (o.v !== 1 || !str(o.p, 24)) return null
  const p = o.p
  switch (o.t) {
    case 'open':
      return { v: 1, t: 'open', p, nick: cleanNick(o.nick), r: cleanRating(o.r), tc: cleanTc(o.tc) }
    case 'join':
      return { v: 1, t: 'join', p, nick: cleanNick(o.nick), r: cleanRating(o.r) }
    case 'start': {
      const g = o.guest as Record<string, unknown> | undefined
      if (!g || !str(g.id, 24)) return null
      return { v: 1, t: 'start', p, guest: { id: g.id, nick: cleanNick(g.nick), r: cleanRating(g.r) } }
    }
    case 'move': {
      if (!num(o.g) || !num(o.n) || !str(o.m, 5)) return null
      const msg: Msg = { v: 1, t: 'move', p, g: o.g, n: o.n, m: o.m }
      if (num(o.c)) msg.c = Math.max(0, Math.min(3_600_000, Math.round(o.c)))
      return msg
    }
    case 'flag':
      if (!num(o.g) || !num(o.n) || (o.s !== 'w' && o.s !== 'b')) return null
      return { v: 1, t: 'flag', p, g: o.g, n: o.n, s: o.s }
    case 'resign':
    case 'rematch':
      if (!num(o.g)) return null
      return { v: 1, t: o.t, p, g: o.g }
    case 'leave':
      return { v: 1, t: 'leave', p }
    default:
      return null
  }
}

export function newRoom(init: Partial<Room> & Pick<Room, 'mode' | 'me'>): Room {
  return {
    code: '', cursor: 'all', host: null, guest: null, game: 0, flip: 0, moves: [],
    resigned: null, votes: [], rated: false, seekUntil: 0, isPublic: false, bot: null,
    left: false, note: '', tc: 0, clock: [], turnAt: 0, flagged: null, sync: 0,
    ...init,
  }
}

/** Who wins when `flagged` runs out of time: the other side, unless it has
 * only its king left, which is a draw. */
export function timeWinner(board: readonly (string | null)[], flagged: Side): Side | null {
  const other: Side = flagged === 'w' ? 'b' : 'w'
  const theirs = board.filter(p => p && (p === p.toUpperCase() ? 'w' : 'b') === other && p.toLowerCase() !== 'k')
  return theirs.length ? other : null
}

/** m:ss, and under 20 s the tenths too (0:09.4), as chess.com shows it. */
export function formatClock(ms: number): string {
  const t = Math.max(0, ms)
  if (t < 20_000) {
    const tenths = Math.floor(t / 100)
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}`
  }
  const s = Math.ceil(t / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A room as an older version stored it, with what it lacks filled in. */
export function fixRoom(room: Room): Room {
  return {
    ...room,
    tc: cleanTc(room.tc),
    clock: Array.isArray(room.clock) ? room.clock.slice(0, room.moves.length) : [],
    turnAt: typeof room.turnAt === 'number' ? room.turnAt : 0,
    flagged: room.flagged === 'w' || room.flagged === 'b' ? room.flagged : null,
    sync: typeof room.sync === 'number' ? room.sync : room.moves.length,
  }
}

/** Who made move `i` (every game starts from the usual position). */
export const moverOf = (i: number): Side => (i % 2 === 0 ? 'w' : 'b')

/** The clocks: what each side had left when the current turn began, and
 * which one is running (none before each side has made a move, as on
 * lichess, none once the game is over or untimed). Live time is `w` or `b`
 * less what has passed since `since`; the drawing never reads the time. */
export function clockState(room: Room): { w: number; b: number; running: Side | null; since: number; tc: number } {
  const tc = cleanTc(room.tc)
  const base = tc * 60_000
  const left = { w: base, b: base }
  const clock = room.clock ?? []
  for (let i = 0; i < room.moves.length; i++) {
    const c = clock[i]
    if (typeof c === 'number') left[moverOf(i)] = c
  }
  const over = gameState(room).over
  const running = tc > 0 && !over && room.moves.length >= 2 ? moverOf(room.moves.length) : null
  return { w: left.w, b: left.b, running, since: room.turnAt ?? 0, tc }
}

/** Who plays white this game. */
export function whiteId(room: Room): string | undefined {
  const hostWhite = (room.game + room.flip) % 2 === 0
  return (hostWhite ? room.host : room.guest)?.id
}

export function sideOfPlayer(room: Room, id: string): Side | null {
  if (room.mode === 'local') return null
  if (!room.host || !room.guest) return null
  const w = whiteId(room)
  if (id === w) return 'w'
  if (id === room.host.id || id === room.guest.id) return 'b'
  return null
}

export function mySide(room: Room): Side | null {
  return sideOfPlayer(room, room.me)
}

export function opponent(room: Room): Player | null {
  if (!room.host || !room.guest) return null
  return room.host.id === room.me ? room.guest : room.host
}

export type GameState = ReturnType<typeof gameState>

export function gameState(room: Room) {
  const r = replay(room.moves)
  const over = r.outcome.over || room.resigned !== null || room.left || !!room.flagged
  let winner: Side | null = null
  let reason = ''
  if (room.flagged) {
    winner = timeWinner(r.pos.board, room.flagged)
    reason = 'time'
  } else if (room.resigned) {
    winner = room.resigned === 'w' ? 'b' : 'w'
    reason = 'resign'
  } else if (r.outcome.over) {
    winner = r.outcome.winner
    reason = r.outcome.reason
  } else if (room.left) {
    const opp = opponent(room)
    winner = opp ? (sideOfPlayer(room, opp.id) === 'w' ? 'b' : 'w') : null
    reason = 'left'
  }
  return { ...r, over, winner, reason }
}

/** Applies one message; returns the same object when nothing changed. */
export function applyMsg(room: Room, msg: Msg): Room {
  switch (msg.t) {
    case 'open':
      if (room.host) return room
      return { ...room, host: { id: msg.p, nick: msg.nick, r: msg.r }, tc: cleanTc(msg.tc) }
    case 'start':
      if (!room.host || room.guest || msg.p !== room.host.id || msg.guest.id === room.host.id) return room
      return { ...room, guest: msg.guest }
    case 'join':
      return room
    case 'move': {
      // My own move, given back by the relay: everything before it is settled.
      if (msg.g === room.game && msg.p === room.me && msg.n < room.moves.length && room.moves[msg.n] === msg.m) {
        const sync = Math.max(room.sync ?? 0, msg.n + 1)
        return sync === room.sync ? room : { ...room, sync }
      }
      if (msg.g !== room.game || msg.n !== room.moves.length) return room
      const gs = gameState(room)
      if (gs.over) return room
      if (room.mode !== 'local' && sideOfPlayer(room, msg.p) !== gs.pos.turn) return room
      if (!findMove(gs.pos, msg.m)) return room
      const was = clockState(room)
      const mover = moverOf(room.moves.length)
      // Nobody gains time by saying so: no more than the mover had.
      const c = typeof msg.c === 'number' ? Math.min(msg.c, was[mover]) : was[mover]
      const clock = [...(room.clock ?? []).slice(0, room.moves.length), c]
      while (clock.length < room.moves.length + 1) clock.unshift(was.tc * 60_000)
      const mine = msg.p === room.me
      return { ...room, moves: [...room.moves, msg.m], clock, sync: mine ? (room.sync ?? 0) : room.moves.length + 1 }
    }
    case 'flag': {
      if (msg.g !== room.game || !room.tc || !sideOfPlayer(room, msg.p)) return room
      if (gameState(room).over) return room
      if (msg.n === room.moves.length && moverOf(room.moves.length) === msg.s) return { ...room, flagged: msg.s }
      // My last move had not reached the relay when the flag did: the flag
      // came first there, so it stands, and my move is taken back.
      const unsent = (room.sync ?? room.moves.length) <= msg.n
      if (msg.n === room.moves.length - 1 && moverOf(msg.n) === msg.s && unsent && sideOfPlayer(room, room.me) === msg.s) {
        return { ...room, moves: room.moves.slice(0, msg.n), clock: (room.clock ?? []).slice(0, msg.n), flagged: msg.s }
      }
      return room
    }
    case 'resign': {
      const side = sideOfPlayer(room, msg.p)
      if (msg.g !== room.game || !side || gameState(room).over) return room
      return { ...room, resigned: side }
    }
    case 'rematch': {
      if (msg.g !== room.game || !sideOfPlayer(room, msg.p) || room.votes.includes(msg.p)) return room
      if (!gameState(room).over || room.left) return room
      const votes = [...room.votes, msg.p]
      if (votes.length < 2) return { ...room, votes }
      return { ...room, game: room.game + 1, moves: [], resigned: null, votes: [], rated: false, clock: [], flagged: null, sync: 0, delta: null }
    }
    case 'leave': {
      if (msg.p === room.me || !sideOfPlayer(room, msg.p)) return room
      if (gameState(room).over) return { ...room, note: 'Rakip odadan ayrıldı.' }
      return { ...room, left: true }
    }
  }
}

/** One line of ntfy's poll output, or null for anything else. */
export function parseNtfyLine(line: string): { id: string; body: string; time: number } | null {
  try {
    const o = JSON.parse(line) as Record<string, unknown>
    if (o.event !== 'message' || typeof o.id !== 'string' || typeof o.message !== 'string') return null
    return { id: o.id, body: o.message, time: typeof o.time === 'number' ? o.time : 0 }
  } catch {
    return null
  }
}

export type Seek = { p: string; nick: string; r: number; room: string; time: number; tc: number }

/** Lobby messages: seeks still open (no `gone` for their room). */
export function openSeeks(lines: { body: string; time: number }[], me: string): Seek[] {
  const gone = new Set<string>()
  const seeks: Seek[] = []
  for (const l of lines) {
    let o: Record<string, unknown>
    try {
      o = JSON.parse(l.body) as Record<string, unknown>
    } catch {
      continue
    }
    if (o.v !== 1 || typeof o.room !== 'string' || !isCode(o.room)) continue
    if (o.t === 'gone') gone.add(o.room)
    if (o.t === 'seek' && typeof o.p === 'string' && o.p !== me) {
      seeks.push({ p: o.p, nick: cleanNick(o.nick), r: cleanRating(o.r), room: o.room, time: l.time, tc: cleanTc(o.tc) })
    }
  }
  return seeks.filter(s => !gone.has(s.room))
}

/** New rating after one game. score: 1 win, 0.5 draw, 0 loss. */
export function elo(mine: number, theirs: number, score: number, games: number): number {
  const k = games < 20 ? 40 : 24
  const expected = 1 / (1 + Math.pow(10, (theirs - mine) / 400))
  return Math.max(100, Math.round(mine + k * (score - expected)))
}
