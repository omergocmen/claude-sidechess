// Claude Chess: the rules of chess, pure (no `$`, no network).
// Squares are 0..63, a1 = 0, h1 = 7, a8 = 56. Pieces are FEN letters:
// uppercase white, lowercase black.

export type Side = 'w' | 'b'

export type Position = {
  board: (string | null)[]
  turn: Side
  castling: string
  ep: number
  half: number
  full: number
}

export type Move = {
  from: number
  to: number
  piece: string
  captured: string | null
  promo?: string
  flag?: 'ep' | 'castle' | 'double'
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

type Dir = readonly (readonly [number, number])[]
const N_D: Dir = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
const K_D: Dir = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
const B_D: Dir = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const R_D: Dir = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export const sideOf = (p: string): Side => (p === p.toUpperCase() ? 'w' : 'b')
export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w')
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1)
export const sqName = (sq: number) => 'abcdefgh'.charAt(sq & 7) + String((sq >> 3) + 1)
export const parseSq = (s: string) => {
  const f = 'abcdefgh'.indexOf(s[0] ?? '')
  const r = Number(s[1]) - 1
  return f < 0 || !(r >= 0 && r < 8) ? -1 : r * 8 + f
}

export function fromFen(fen: string): Position {
  const [placement = '8/8/8/8/8/8/8/8', turn, castling, ep, half, full] = fen.trim().split(/\s+/)
  const board: (string | null)[] = new Array(64).fill(null)
  const rows = placement.split('/')
  for (let i = 0; i < 8; i++) {
    let f = 0
    for (const ch of rows[i] ?? '') {
      if (/\d/.test(ch)) f += Number(ch)
      else board[(7 - i) * 8 + f++] = ch
    }
  }
  return {
    board,
    turn: turn === 'b' ? 'b' : 'w',
    castling: !castling || castling === '-' ? '' : castling,
    ep: ep && ep !== '-' ? parseSq(ep) : -1,
    half: Number(half ?? 0) || 0,
    full: Number(full ?? 1) || 1,
  }
}

export const startPosition = () => fromFen(START_FEN)

export function isAttacked(board: (string | null)[], sq: number, by: Side): boolean {
  const f = sq & 7
  const r = sq >> 3
  const up = by === 'w'
  const pawn = up ? 'P' : 'p'
  for (const df of [-1, 1]) {
    const s = at(f + df, up ? r - 1 : r + 1)
    if (s >= 0 && board[s] === pawn) return true
  }
  const knight = up ? 'N' : 'n'
  for (const [df, dr] of N_D) {
    const s = at(f + df, r + dr)
    if (s >= 0 && board[s] === knight) return true
  }
  const king = up ? 'K' : 'k'
  for (const [df, dr] of K_D) {
    const s = at(f + df, r + dr)
    if (s >= 0 && board[s] === king) return true
  }
  const [bish, rook, queen] = up ? ['B', 'R', 'Q'] : ['b', 'r', 'q']
  for (const [dirs, slider] of [[B_D, bish], [R_D, rook]] as const) {
    for (const [df, dr] of dirs) {
      let ff = f + df
      let rr = r + dr
      while (true) {
        const s = at(ff, rr)
        if (s < 0) break
        const p = board[s]
        if (p) {
          if (p === slider || p === queen) return true
          break
        }
        ff += df
        rr += dr
      }
    }
  }
  return false
}

export function kingSq(board: (string | null)[], side: Side): number {
  const k = side === 'w' ? 'K' : 'k'
  return board.indexOf(k)
}

export function inCheck(pos: Position): boolean {
  const k = kingSq(pos.board, pos.turn)
  return k >= 0 && isAttacked(pos.board, k, other(pos.turn))
}

function pseudoMoves(pos: Position): Move[] {
  const out: Move[] = []
  const { board, turn } = pos
  const enemy = other(turn)
  const push = (from: number, to: number, extra: Partial<Move> = {}) => {
    out.push({ from, to, piece: board[from]!, captured: board[to] ?? null, ...extra })
  }
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq]
    if (!p || sideOf(p) !== turn) continue
    const f = sq & 7
    const r = sq >> 3
    const kind = p.toUpperCase()
    if (kind === 'P') {
      const dir = turn === 'w' ? 1 : -1
      const startRank = turn === 'w' ? 1 : 6
      const lastRank = turn === 'w' ? 7 : 0
      const addPawn = (to: number, extra: Partial<Move> = {}) => {
        if (to >> 3 === lastRank) for (const promo of ['q', 'r', 'b', 'n']) push(sq, to, { ...extra, promo })
        else push(sq, to, extra)
      }
      const one = at(f, r + dir)
      if (one >= 0 && !board[one]) {
        addPawn(one)
        const two = at(f, r + 2 * dir)
        if (r === startRank && two >= 0 && !board[two]) push(sq, two, { flag: 'double' })
      }
      for (const df of [-1, 1]) {
        const to = at(f + df, r + dir)
        if (to < 0) continue
        const t = board[to]
        if (t && sideOf(t) === enemy) addPawn(to)
        else if (!t && to === pos.ep) {
          out.push({ from: sq, to, piece: p, captured: turn === 'w' ? 'p' : 'P', flag: 'ep' })
        }
      }
    } else if (kind === 'N' || kind === 'K') {
      for (const [df, dr] of kind === 'N' ? N_D : K_D) {
        const to = at(f + df, r + dr)
        if (to < 0) continue
        const t = board[to]
        if (!t || sideOf(t) === enemy) push(sq, to)
      }
      if (kind === 'K') {
        const base = turn === 'w' ? 0 : 56
        const [kc, qc, rook] = turn === 'w' ? ['K', 'Q', 'R'] : ['k', 'q', 'r']
        if (sq === base + 4 && !isAttacked(board, sq, enemy)) {
          if (
            pos.castling.includes(kc) && board[base + 7] === rook &&
            !board[base + 5] && !board[base + 6] &&
            !isAttacked(board, base + 5, enemy) && !isAttacked(board, base + 6, enemy)
          ) push(sq, base + 6, { flag: 'castle' })
          if (
            pos.castling.includes(qc) && board[base] === rook &&
            !board[base + 1] && !board[base + 2] && !board[base + 3] &&
            !isAttacked(board, base + 3, enemy) && !isAttacked(board, base + 2, enemy)
          ) push(sq, base + 2, { flag: 'castle' })
        }
      }
    } else {
      const dirs = kind === 'B' ? B_D : kind === 'R' ? R_D : [...B_D, ...R_D]
      for (const [df, dr] of dirs) {
        let ff = f + df
        let rr = r + dr
        while (true) {
          const to = at(ff, rr)
          if (to < 0) break
          const t = board[to]
          if (t) {
            if (sideOf(t) === enemy) push(sq, to)
            break
          }
          push(sq, to)
          ff += df
          rr += dr
        }
      }
    }
  }
  return out
}

const RIGHTS: Record<number, string> = { 0: 'Q', 7: 'K', 4: 'KQ', 56: 'q', 63: 'k', 60: 'kq' }

export function makeMove(pos: Position, m: Move): Position {
  const board = pos.board.slice()
  const white = pos.turn === 'w'
  board[m.to] = m.promo ? (white ? m.promo.toUpperCase() : m.promo.toLowerCase()) : m.piece
  board[m.from] = null
  if (m.flag === 'ep') board[(m.from & ~7) | (m.to & 7)] = null
  if (m.flag === 'castle') {
    const base = m.from & ~7
    if ((m.to & 7) === 6) {
      board[base + 5] = board[base + 7] ?? null
      board[base + 7] = null
    } else {
      board[base + 3] = board[base] ?? null
      board[base] = null
    }
  }
  let castling = pos.castling
  for (const sq of [m.from, m.to]) {
    const lost = RIGHTS[sq]
    if (lost) for (const c of lost) castling = castling.replace(c, '')
  }
  return {
    board,
    turn: other(pos.turn),
    castling,
    ep: m.flag === 'double' ? (m.from + m.to) >> 1 : -1,
    half: m.piece.toUpperCase() === 'P' || m.captured ? 0 : pos.half + 1,
    full: pos.turn === 'b' ? pos.full + 1 : pos.full,
  }
}

// The legal moves of positions a game replay ended on: the board drawn,
// asked again on every redraw. Nothing else is kept, so the bot's search
// leaves no trace here.
const knownLegal = new WeakMap<Position, Move[]>()

export function legalMoves(pos: Position): Move[] {
  const known = knownLegal.get(pos)
  if (known) return known
  return pseudoMoves(pos).filter(m => {
    const next = makeMove(pos, m)
    const k = kingSq(next.board, pos.turn)
    return k >= 0 && !isAttacked(next.board, k, next.turn)
  })
}

/** The legal captures and promotions alone: only those are tried for
 * legality, which is most of what making every move costs. */
export function noisyMoves(pos: Position): Move[] {
  return pseudoMoves(pos).filter(m => {
    if (!m.captured && !m.promo && m.flag !== 'ep') return false
    const next = makeMove(pos, m)
    const k = kingSq(next.board, pos.turn)
    return k >= 0 && !isAttacked(next.board, k, next.turn)
  })
}

export const toUci = (m: Move) => sqName(m.from) + sqName(m.to) + (m.promo ?? '')

export function findMove(pos: Position, uci: string): Move | undefined {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return undefined
  return legalMoves(pos).find(m => toUci(m) === uci)
}

export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1
  const moves = legalMoves(pos)
  if (depth === 1) return moves.length
  let n = 0
  for (const m of moves) n += perft(makeMove(pos, m), depth - 1)
  return n
}

export function san(pos: Position, m: Move, legal = legalMoves(pos)): string {
  let s: string
  if (m.flag === 'castle') s = (m.to & 7) === 6 ? 'O-O' : 'O-O-O'
  else {
    const kind = m.piece.toUpperCase()
    const capture = Boolean(m.captured)
    if (kind === 'P') {
      s = (capture ? sqName(m.from).charAt(0) + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '')
    } else {
      const rivals = legal.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from)
      let dis = ''
      if (rivals.length) {
        const sameFile = rivals.some(o => (o.from & 7) === (m.from & 7))
        const sameRank = rivals.some(o => o.from >> 3 === m.from >> 3)
        if (!sameFile) dis = sqName(m.from).charAt(0)
        else if (!sameRank) dis = sqName(m.from).charAt(1)
        else dis = sqName(m.from)
      }
      s = kind + dis + (capture ? 'x' : '') + sqName(m.to)
    }
  }
  const next = makeMove(pos, m)
  if (inCheck(next)) s += legalMoves(next).length ? '+' : '#'
  return s
}

const positionKey = (p: Position) => p.board.map(x => x ?? '.').join('') + p.turn + p.castling + p.ep

export type Outcome =
  | { over: false; check: boolean }
  | { over: true; winner: Side | null; reason: 'checkmate' | 'stalemate' | 'fifty' | 'material' | 'repetition' }

export type Replay = {
  pos: Position
  sans: string[]
  last: Move | null
  outcome: Outcome
  /** How many of the moves given were legal and applied. */
  applied: number
}

function insufficient(board: (string | null)[]): boolean {
  const rest = board.filter(p => p && p.toUpperCase() !== 'K') as string[]
  if (rest.length === 0) return true
  if (rest.length === 1 && /[nNbB]/.test(rest[0] ?? '')) return true
  return false
}

export function outcomeOf(pos: Position, keys: string[]): Outcome {
  const legal = legalMoves(pos)
  const check = inCheck(pos)
  if (legal.length === 0) {
    return check
      ? { over: true, winner: other(pos.turn), reason: 'checkmate' }
      : { over: true, winner: null, reason: 'stalemate' }
  }
  if (pos.half >= 100) return { over: true, winner: null, reason: 'fifty' }
  if (insufficient(pos.board)) return { over: true, winner: null, reason: 'material' }
  const key = positionKey(pos)
  if (keys.filter(k => k === key).length >= 3) return { over: true, winner: null, reason: 'repetition' }
  return { over: false, check }
}

type Run = Replay & { keys: readonly string[]; moves: readonly string[] }

// Replays done lately, by their moves: every redraw and every message asks
// for the same game again, most often with one move more. Results are
// shared, so nothing that reads them may change them.
const runs = new Map<string, Run>()
const RUNS_KEPT = 12

function remember(key: string, run: Run): Run {
  runs.delete(key)
  runs.set(key, run)
  if (runs.size > RUNS_KEPT) runs.delete(runs.keys().next().value as string)
  return run
}

/** Plays a list of UCI moves from the start; stops at the first illegal one. */
export function replay(moves: readonly string[]): Replay {
  const key = moves.join(' ')
  const hit = runs.get(key)
  if (hit) return remember(key, hit)
  // Carry on from the longest game already played that this one starts with.
  let from: Run | null = null
  for (const run of runs.values()) {
    if (run.applied === run.moves.length && run.moves.length <= moves.length && (!from || run.moves.length > from.moves.length) && run.moves.every((m, i) => m === moves[i])) from = run
  }
  let pos = from ? from.pos : startPosition()
  const sans: string[] = from ? [...from.sans] : []
  const keys = from ? [...from.keys] : [positionKey(pos)]
  let last: Move | null = from ? from.last : null
  let applied = from ? from.applied : 0
  for (const uci of moves.slice(applied)) {
    const legal = legalMoves(pos)
    const m = legal.find(x => toUci(x) === uci)
    if (!m) break
    sans.push(san(pos, m, legal))
    pos = makeMove(pos, m)
    keys.push(positionKey(pos))
    last = m
    applied++
  }
  const legal = legalMoves(pos)
  knownLegal.set(pos, legal)
  return remember(key, { pos, sans, last, outcome: outcomeOf(pos, keys), applied, keys, moves: [...moves] })
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const FULL_SET: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }

/** What each side has taken, by counting what is missing from the board,
 * strongest first (a promoted pawn counts as taken, as on chess.com), and
 * how far white is ahead in material. */
export function materialOf(board: readonly (string | null)[]): { byWhite: string[]; byBlack: string[]; lead: number } {
  const count: Record<string, number> = {}
  let lead = 0
  for (const p of board) {
    if (!p) continue
    count[p] = (count[p] ?? 0) + 1
    lead += (p === p.toUpperCase() ? 1 : -1) * (VALUE[p.toLowerCase()] ?? 0)
  }
  const missing = (side: 'w' | 'b') =>
    ['q', 'r', 'b', 'n', 'p'].flatMap(t => {
      const letter = side === 'w' ? t.toUpperCase() : t
      return Array.from({ length: Math.max(0, (FULL_SET[t] ?? 0) - (count[letter] ?? 0)) }, () => letter)
    })
  return { byWhite: missing('b'), byBlack: missing('w'), lead }
}
