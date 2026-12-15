// Claude Chess: the fallback opponent. A small alpha-beta search whose
// strength follows a rating and whose taste follows a style. Pure.

import {
  type Move, type Position, type Side,
  inCheck, kingSq, legalMoves, makeMove, noisyMoves, other, sideOf, toUci,
} from './chess.ts'
import type { BotProfile, Style } from '../types'

export type { BotProfile, Style } from '../types'

const VALUE: Record<string, number> = { P: 100, N: 320, B: 335, R: 500, Q: 910, K: 0 }

// Piece-square tables from white's point of view, a1 first.
const PST: Record<string, number[]> = {
  P: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, -20, -20, 10, 10, 5,
    5, -5, -10, 0, 0, -10, -5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, 5, 10, 25, 25, 10, 5, 5,
    10, 10, 20, 30, 30, 20, 10, 10,
    50, 50, 50, 50, 50, 50, 50, 50,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  N: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  B: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  R: [
    0, 0, 0, 5, 5, 0, 0, 0,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    5, 10, 10, 10, 10, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  Q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -10, 5, 5, 5, 5, 5, 0, -10,
    0, 0, 5, 5, 5, 5, 0, -5,
    -5, 0, 5, 5, 5, 5, 0, -5,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  K: [
    20, 30, 10, 0, 0, 10, 30, 20,
    20, 20, 0, 0, 0, 0, 20, 20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
  ],
}

const val = (p: string) => VALUE[p.toUpperCase()] ?? 0
const pst = (kind: string, idx: number) => PST[kind]?.[idx] ?? 0

const dist = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)))

/** Score in centipawns from the side to move's point of view. */
export function evaluate(pos: Position, style: Style): number {
  const { board } = pos
  const kings: Record<Side, number> = { w: kingSq(board, 'w'), b: kingSq(board, 'b') }
  let score = 0
  const pawnFiles: Record<Side, number[]> = { w: new Array(8).fill(0), b: new Array(8).fill(0) }
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq]
    if (!p) continue
    const side = sideOf(p)
    const kind = p.toUpperCase()
    const idx = side === 'w' ? sq : (7 - (sq >> 3)) * 8 + (sq & 7)
    let v = val(kind) + pst(kind, idx)
    if (kind === 'P') pawnFiles[side][sq & 7] = (pawnFiles[side][sq & 7] ?? 0) + 1
    const enemyKing = kings[other(side)]
    const ownKing = kings[side]
    if (kind !== 'K' && kind !== 'P' && enemyKing >= 0) {
      if (style === 'aggressive') v += Math.max(0, 4 - dist(sq, enemyKing)) * 9
      if (style === 'solid' && ownKing >= 0) v += Math.max(0, 3 - dist(sq, ownKing)) * 6
    }
    if (style === 'positional' && kind !== 'K') v += pst(kind, idx) * 0.4
    score += side === 'w' ? v : -v
  }
  for (const side of ['w', 'b'] as const) {
    let s = 0
    for (let f = 0; f < 8; f++) {
      const n = pawnFiles[side][f] ?? 0
      if (n > 1) s -= (style === 'positional' ? 22 : 12) * (n - 1)
      if (n && !(pawnFiles[side][f - 1] ?? 0) && !(pawnFiles[side][f + 1] ?? 0)) s -= style === 'positional' ? 15 : 8
    }
    const k = kings[side]
    if (k >= 0 && style !== 'aggressive') {
      const dir = side === 'w' ? 8 : -8
      const pawn = side === 'w' ? 'P' : 'p'
      for (const d of [dir - 1, dir, dir + 1]) {
        const s2 = k + d
        if (s2 >= 0 && s2 < 64 && Math.abs((s2 & 7) - (k & 7)) <= 1 && board[s2] === pawn) s += style === 'solid' ? 14 : 7
      }
    }
    score += side === 'w' ? s : -s
  }
  return pos.turn === 'w' ? score : -score
}

const MATE = 100000

type Search = { nodes: number; limit: number; style: Style; deadline: number; stop: boolean }

/** Counts a node; past the deadline the search winds down. The search runs
 * on the mod's only thread, so it must never hold it for long. */
function visit(s: Search) {
  s.nodes++
  if ((s.nodes & 15) === 0 && Date.now() > s.deadline) s.stop = true
}

function ordered(moves: Move[]): Move[] {
  return moves
    .map(m => ({ m, k: (m.captured ? val(m.captured) * 10 - val(m.piece) : 0) + (m.promo ? 800 : 0) }))
    .sort((a, b) => b.k - a.k)
    .map(x => x.m)
}

function quiesce(pos: Position, alpha: number, beta: number, s: Search, depth: number): number {
  visit(s)
  const stand = evaluate(pos, s.style)
  if (depth <= 0 || s.stop || s.nodes > s.limit) return stand
  if (stand >= beta) return stand
  if (stand > alpha) alpha = stand
  for (const m of ordered(noisyMoves(pos))) {
    if (s.stop) break
    const v = -quiesce(makeMove(pos, m), -beta, -alpha, s, depth - 1)
    if (v >= beta) return v
    if (v > alpha) alpha = v
  }
  return alpha
}

function negamax(pos: Position, depth: number, alpha: number, beta: number, s: Search, qDepth: number, ply: number): number {
  visit(s)
  if (depth <= 0 || s.stop || s.nodes > s.limit) {
    // A leaf: its moves are made only when it is in check, to see a mate.
    // Making them all, every leaf, was most of the search's time.
    if (inCheck(pos) && legalMoves(pos).length === 0) return -MATE + ply
    return qDepth > 0 && !s.stop ? quiesce(pos, alpha, beta, s, qDepth) : evaluate(pos, s.style)
  }
  const moves = legalMoves(pos)
  if (moves.length === 0) return inCheck(pos) ? -MATE + ply : 0
  let best = -Infinity
  for (const m of ordered(moves)) {
    const v = -negamax(makeMove(pos, m), depth - 1, -beta, -alpha, s, qDepth, ply + 1)
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}

export type Strength = { depth: number; qDepth: number; noise: number; blunder: number; limit: number }

export function strengthFor(rating: number): Strength {
  if (rating < 800) return { depth: 1, qDepth: 0, noise: 160, blunder: 0.2, limit: 4000 }
  if (rating < 1100) return { depth: 2, qDepth: 0, noise: 90, blunder: 0.11, limit: 12000 }
  if (rating < 1400) return { depth: 2, qDepth: 2, noise: 50, blunder: 0.06, limit: 20000 }
  if (rating < 1700) return { depth: 2, qDepth: 4, noise: 28, blunder: 0.03, limit: 30000 }
  if (rating < 2000) return { depth: 3, qDepth: 4, noise: 16, blunder: 0.015, limit: 25000 }
  return { depth: 3, qDepth: 5, noise: 8, blunder: 0.005, limit: 30000 }
}

export type BotChoice = { uci: string; eval: number }

/**
 * Picks the bot's move. `rand` is injectable so tests are repeatable.
 * `eval` is the bot's own view of the position after its best line, in
 * centipawns for the bot.
 */
export function chooseMove(pos: Position, profile: BotProfile, rand: () => number = Math.random, budgetMs = Infinity): BotChoice | null {
  const moves = legalMoves(pos)
  if (moves.length === 0) return null
  const st = strengthFor(profile.rating)
  const s: Search = { nodes: 0, limit: st.limit, style: profile.style, deadline: Date.now() + budgetMs, stop: false }
  // Deeper and deeper; when the time is up the last depth searched whole stands.
  let scored = ordered(moves).map(m => ({ m, v: 0 }))
  for (let depth = 1; depth <= st.depth; depth++) {
    s.nodes = 0
    const next: { m: Move; v: number }[] = []
    for (const x of scored) {
      const v = -negamax(makeMove(pos, x.m), depth - 1, -Infinity, Infinity, s, st.qDepth, 1)
      if (s.stop && depth > 1) break
      next.push({ m: x.m, v })
    }
    if (next.length < scored.length) break
    scored = next.sort((a, b) => b.v - a.v)
    if (s.stop) break
  }
  const best = scored[0]!
  // Style flavours on top of the search.
  const flavoured = scored.map(x => {
    let bonus = 0
    if (profile.style === 'aggressive' && (x.m.captured || inCheck(makeMove(pos, x.m)))) bonus += 25
    if (profile.style === 'solid' && x.m.captured && best.v > 150) bonus += 20 // trades when ahead
    if (profile.style === 'positional' && x.m.flag === 'castle') bonus += 30
    return { ...x, w: x.v + bonus + (rand() * 2 - 1) * st.noise }
  })
  flavoured.sort((a, b) => b.w - a.w)
  let pick = flavoured[0]!
  // A human slip now and then: something playable but not the best.
  if (rand() < st.blunder && scored.length > 2 && Math.abs(best.v) < MATE / 2) {
    const sloppy = scored.filter(x => x.v < best.v - 60 && x.v > best.v - 450)
    if (sloppy.length) pick = { ...sloppy[Math.floor(rand() * sloppy.length)]!, w: 0 }
  }
  return { uci: toUci(pick.m), eval: best.v }
}

/** How long a human might think over a move in a game of `tc` minutes, in
 * ms. A person does not answer every move in a second: the opening goes by
 * in one to two and a half, the middlegame takes a few seconds more the more
 * there is to choose from, and now and then a long think. Only `quick`
 * moves (taking back what was just taken, or the one legal move) come fast.
 * Shorter games, quicker; the search's own time is inside it. */
export function thinkTime(ply: number, legalCount: number, rand: () => number = Math.random, tc = 5, quick = false): number {
  const pace = tc === 1 ? 0.35 : tc === 10 ? 1.5 : 1
  let ms: number
  if (quick) ms = 400 + rand() * 800
  else if (ply < 10) ms = 800 + rand() * 1700
  else {
    ms = 1200 + Math.min(legalCount, 40) * 25 + rand() * 3000
    if (rand() < 0.08) ms = 7000 + rand() * 5000
  }
  return Math.round(ms * pace)
}

/** How long the search may hold the thread in a game of `tc` minutes, in ms. */
export const searchBudget = (tc: number) => (tc === 1 ? 90 : tc === 10 ? 300 : 180)

const FIRST = [
  'kerem', 'mert', 'emre', 'burak', 'can', 'deniz', 'ece', 'selin', 'zeynep', 'onur', 'baris', 'yigit',
  'cem', 'irem', 'tolga', 'ahmet', 'elif', 'kaan', 'efe', 'ozan', 'lucas', 'mateo', 'anna', 'ivan',
  'arjun', 'yuki', 'leon', 'nina', 'pavel', 'diego', 'omar', 'sofia', 'jonas', 'mila', 'tariq', 'eren',
]
const WORDS = ['knight', 'pawn', 'gambit', 'rook', 'endgame', 'blitz', 'fianchetto', 'sicilian', 'tempo', 'zugzwang', 'castle', 'bishop']

export function makeBotProfile(playerRating: number, rand: () => number = Math.random): BotProfile {
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]!
  const n = pick(FIRST)
  const forms = [
    () => `${n}_${pick(['1903', '1905', '1907', '1967', '34', '06', '35', '16'])}`,
    () => `${n}${Math.floor(88 + rand() * 18)}`,
    () => `${pick(WORDS)}_${n}`,
    () => `${n}.${pick(WORDS)}`,
    () => `${n.charAt(0).toUpperCase()}${n.slice(1)}${pick(['Chess', 'Plays', 'TR', 'GM', 'Dev'])}`,
    () => `${n}${pick(['x', 'xx', '_', ''])}${Math.floor(rand() * 900 + 100)}`,
  ]
  const rating = Math.max(400, Math.round(playerRating + (rand() * 2 - 1) * 70))
  const style = pick<Style>(['aggressive', 'positional', 'solid'])
  return { nick: pick(forms)(), rating, style }
}

/** Should the bot give up? Only when clearly lost, and not every time. */
export function shouldResign(botEval: number, ply: number, rand: () => number = Math.random): boolean {
  return ply > 30 && botEval < -1100 && rand() < 0.35
}
