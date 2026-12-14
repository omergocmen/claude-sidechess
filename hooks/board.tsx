// sidechess: the board, drawn as one block of cells by a Client surface
// module, with its effects: a sliding piece, a capture burst, a pulsing
// check, confetti for a win, a curtain for a loss, a wave for a draw.
// The hooks module computes what to show; this only lays it out, animates
// it on the surface's frame clock and reports the square clicked.

import type { ClientModule } from 'claude-code'

export type BoardCell = { g: string; bg: string; fg: string }

export type BoardProps = {
  /** 64 cells in display order, top-left first. */
  cells: BoardCell[]
  /** Rank labels top to bottom, file labels left to right. */
  ranks: string[]
  files: string[]
  /** One square's size in cells. */
  w: number
  h: number
  /** The last move, to animate once per key; display indices. */
  anim: { key: string; path: number[]; g: string; fg: string; cap: string; capFg: string; capture: boolean } | null
  /** The king in check, display index, or -1. */
  check: number
  fx: { key: string; kind: 'win' | 'lose' | 'draw' } | null
  motion: boolean
  interactive: boolean
}

const LABEL = 2
const FRAME_MS = 40
const ANIM_MAX = 60
const FX_MAX = 95
const BURST = ['#FFFFFF', '#FFF3B0', '#FFD166', '#FF9F43', '#FF6B35']
const CONFETTI = ['#FF4D6D', '#FFD166', '#06D6A0', '#4CC9F0', '#B794F4', '#FF9F1C']
const SPARKS = ['✦', '✧', '★', '•', '✺', '❖']

/** Per instance: which move and result were last animated, and how far along. */
type Clock = { ak: string; af: number; fk: string; ff: number }

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.replace('#', ''), 16)
  const pb = parseInt(b.replace('#', ''), 16)
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return a
  const k = Math.max(0, Math.min(1, t))
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k)
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('')
}

const Board: ClientModule<BoardProps, Clock> = (p, surface) => {
  const { Box, Text } = surface.elements
  const sw = p.w
  const sh = p.h
  const motion = p.motion && !surface.isMotionReduced

  // A new move or a new result starts its animation; what is already on the
  // board when the instance mounts is only noted.
  const animKey = p.anim?.key ?? ''
  const fxKey = p.fx?.key ?? ''
  let clock = surface.state
  if (!clock) {
    clock = { ak: animKey, af: ANIM_MAX + 1, fk: fxKey, ff: FX_MAX + 1 }
    surface.setState(clock)
    // One frame clock for the instance's life; it redraws only while
    // something moves.
    surface.every(FRAME_MS, () => {
      const c = surface.state
      if (!c || (c.af > ANIM_MAX && c.ff > FX_MAX)) return
      surface.setState({ ...c, af: c.af + 1, ff: c.ff + 1 })
    })
  } else if (animKey !== clock.ak || fxKey !== clock.fk) {
    clock = {
      ak: animKey,
      af: animKey !== clock.ak && motion ? 0 : animKey !== clock.ak ? ANIM_MAX + 1 : clock.af,
      fk: fxKey,
      ff: fxKey !== clock.fk && motion ? 0 : fxKey !== clock.fk ? FX_MAX + 1 : clock.ff,
    }
    surface.setState(clock)
  }
  const af = motion ? clock.af : ANIM_MAX + 1
  const ff = motion ? clock.ff : FX_MAX + 1

  if (p.interactive) {
    surface.onPointer(ev => {
      if (ev.type !== 'down' || (ev.button && ev.button !== 'left')) return
      const col = Math.floor((ev.x - LABEL) / sw)
      const row = Math.floor(ev.y / sh)
      if (col < 0 || col > 7 || row < 0 || row > 7) return
      surface.post({ t: 'sq', i: row * 8 + col })
    })
  }

  // ----- what each cell shows this frame -----
  const cells = p.cells.map(c => ({ ...c }))
  const anim = p.anim
  if (anim && af <= ANIM_MAX && anim.path.length >= 2) {
    const steps = anim.path.length - 1
    const slide = Math.max(2, steps * 2)
    const to = anim.path[steps]!
    const target = cells[to]
    if (af < slide && target) {
      // The piece travels square by square; its landing square still shows
      // what stood there.
      target.g = anim.cap || ' '
      target.fg = anim.capFg
      const at = anim.path[Math.min(steps, Math.floor(af / 2))]!
      const moving = cells[at]
      if (moving) {
        moving.g = anim.g
        moving.fg = anim.fg
        moving.bg = mix(moving.bg, '#FFFFFF', 0.18)
      }
    } else if (target) {
      const k = af - slide
      if (anim.capture && k < BURST.length) {
        target.bg = mix(target.bg, BURST[k]!, 0.85)
        if (k < 2) {
          target.g = '✸'
          target.fg = '#B00020'
        }
        if (k < 3) {
          const tr = Math.floor(to / 8)
          const tc = to % 8
          for (let i = 0; i < 64; i++) {
            const r = Math.floor(i / 8)
            const c = i % 8
            const d = Math.max(Math.abs(r - tr), Math.abs(c - tc))
            const cell = cells[i]
            if (cell && d === k + 1) cell.bg = mix(cell.bg, '#FFB347', 0.55)
          }
        }
      } else if (!anim.capture && k < 3) {
        target.bg = mix(target.bg, '#FFFFFF', 0.35 * (1 - k / 3))
      }
    }
    if (p.check >= 0 && af >= slide && af < slide + 32) {
      const king = cells[p.check]
      if (king && Math.floor((af - slide) / 4) % 2 === 0) king.bg = '#FF1F1F'
    }
  }
  const fx = p.fx
  if (fx && ff <= FX_MAX) {
    for (let i = 0; i < 64; i++) {
      const cell = cells[i]
      if (!cell) continue
      const r = Math.floor(i / 8)
      const c = i % 8
      if (fx.kind === 'win') {
        if (ff < 10) cell.bg = mix(cell.bg, '#FFD700', 0.45 * (1 - ff / 10))
        // Two flakes per file, falling at their own pace.
        const a = (Math.floor(ff / 2) + c * 5) % 12 - 2
        const b = (Math.floor(ff / 3) + c * 7 + 3) % 12 - 2
        if (ff < FX_MAX - 5 && (a === r || b === r)) {
          const color = CONFETTI[(c * 3 + r + Math.floor(ff / 6)) % CONFETTI.length]!
          if (cell.g === ' ' || cell.g === '●') {
            cell.g = SPARKS[(c + r + Math.floor(ff / 4)) % SPARKS.length]!
            cell.fg = color
          }
          cell.bg = mix(cell.bg, color, 0.28)
        }
      } else if (fx.kind === 'lose') {
        const fade = ff < 45 ? 1 : Math.max(0, (FX_MAX - ff) / (FX_MAX - 45))
        if (r <= ff / 3) cell.bg = mix(cell.bg, '#000000', 0.5 * fade)
      } else if ((r + c) % 16 === Math.floor(ff / 2) % 16 || (r + c) % 16 === (Math.floor(ff / 2) + 15) % 16) {
        cell.bg = mix(cell.bg, '#9FC5E8', 0.6)
      }
    }
  }

  // ----- layout -----
  const mid = Math.floor((sh - 1) / 2)
  const left = Math.floor((sw - 1) / 2)
  const blank = ' '.repeat(sw)
  const lines = []
  for (let r = 0; r < 8; r++) {
    for (let k = 0; k < sh; k++) {
      const squares = []
      for (let c = 0; c < 8; c++) {
        const cell = cells[r * 8 + c] ?? { g: ' ', bg: '#000000', fg: '#ffffff' }
        const text = k === mid ? ' '.repeat(left) + cell.g + ' '.repeat(sw - left - 1) : blank
        squares.push(
          <Text backgroundColor={cell.bg} color={cell.fg} bold>
            {text}
          </Text>,
        )
      }
      lines.push(
        <Box flexDirection="row">
          <Text dimColor>{k === mid ? (p.ranks[r] ?? ' ') + ' ' : '  '}</Text>
          {squares}
        </Box>,
      )
    }
  }
  lines.push(
    <Box flexDirection="row">
      <Text>{'  '}</Text>
      {p.files.map(f => (
        <Text dimColor>{' '.repeat(left) + f + ' '.repeat(sw - left - 1)}</Text>
      ))}
    </Box>,
  )
  return <Box flexDirection="column">{lines}</Box>
}

export default Board
