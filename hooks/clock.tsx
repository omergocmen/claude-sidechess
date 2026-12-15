// sidechess: one player's clock, as chess.com draws it beside the name. It
// counts down by itself on the surface's frame clock, so a ticking clock
// never redraws the pane (a drawing that reads the time is drawn again every
// second, the whole board with it).

import type { ClientModule } from 'claude-code'

export type ClockProps = {
  /** What this side had left when `since` was, in ms. */
  ms: number
  /** Whether this clock is running now. */
  running: boolean
  /** When the running turn began, ms since epoch. */
  since: number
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

const Clock: ClientModule<ClockProps, number> = (p, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.setState(0)
    // Looked at ten times a second while it runs, drawn again only when
    // what it shows changes: once a second, ten times in the last 20.
    surface.every(100, () => {
      const q = live.get(surface)
      if (!q?.running) return
      const text = formatClock(leftOf(q))
      if (text !== shown.get(surface)) surface.setState((surface.state ?? 0) + 1)
    })
  }
  live.set(surface, p)
  const left = leftOf(p)
  shown.set(surface, formatClock(left))
  const low = p.running && left < 10_000
  const bg = low ? '#C0392B' : p.running ? '#FFFFFF' : '#2B2A27'
  const fg = low ? '#FFFFFF' : p.running ? '#1A1A1A' : '#9E9D9A'
  return (
    <Box width="100%" height="100%" backgroundColor={bg} justifyContent="flex-end" paddingX={1}>
      <Text bold color={fg}>
        {formatClock(left)}
      </Text>
    </Box>
  )
}

// Each clock's latest props, which its frame clock reads: the module is
// shared by both clocks on the board.
const live = new WeakMap<object, ClockProps>()
const shown = new WeakMap<object, string>()
const leftOf = (p: ClockProps) => (p.running ? p.ms - (Date.now() - p.since) : p.ms)

export default Clock
