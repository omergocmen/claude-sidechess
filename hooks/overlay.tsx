// sidechess: the layer over the desktop board. The board is a grid of cell
// boxes, each square `k` columns by `m` rows, and this layer is laid out at
// the same size over it, so a fraction of it is a square exactly. Press on a
// piece, drag, release on a square; or click a piece, then where it goes.
// Display indices, top-left 0.
//
// The pane reaches the screen some 200 ms after a press (measured in a real
// game: it redraws ten times a second, the whole board each time), while
// this layer draws on its own, about fifty times a second. So the first
// answer to the hand is drawn here: the square pressed is marked at once,
// the square under a held piece is lit as the pointer goes, and a drop marks
// both squares until the board has caught up.

import type { ClientModule, ClientPointerEvent } from 'claude-code'

export type OverlayProps = {
  /** False while it is not the player's turn: the pointer selects nothing. */
  interactive: boolean
  /** A square's width in columns and height in rows. */
  k: number
  m: number
  /** The game is over: a click shows or hides the result card. */
  over?: boolean
  /** The selected square as the board draws it, display index, -1 for none. */
  sel?: number
  /** Whether the board draws a held piece now. */
  holding?: boolean
  /** 64 characters in display order, '1' where a piece of mine stands. */
  own?: string
  /** Moves made so far: when it changes, the board has drawn the drop. */
  ply?: number
}

type Local = {
  /** A piece held under the pointer: where from, the square beneath, the pointer. */
  drag: { from: number; over: number; x: number; y: number } | null
  /** A drop the board has not drawn yet, and the moves made by then. */
  dropped: { from: number; to: number; at: number; ply: number; ticks?: number } | null
  /** The press was a click on a square with no piece of mine: its release says nothing more. */
  clicked?: boolean
}

// Squares this layer marks are framed, not filled: the square's picture and
// its piece lie under the layer, and a frame leaves them in view.
const PRESSED = '#F6F669'
const BENEATH = '#FFFFFF'
const LANDED = '#F6F669'
/** The most a drop's mark waits for the board, in ms. */
const DROP_WAIT = 1000

// Each layer's latest state, which its timer reads.
const armed = new WeakSet<object>()

const Overlay: ClientModule<OverlayProps, Local> = (p, surface) => {
  const { Box } = surface.elements
  const k = Math.max(1, p.k)
  const m = Math.max(1, p.m)
  const st: Local = surface.state ?? { drag: null, dropped: null }
  const ply = p.ply ?? 0
  // A drop the board never answers (a move it refused) is let go after a while.
  if (!armed.has(surface)) {
    armed.add(surface)
    // Counted in the timer's own ticks: the surface's clock, whichever it is.
    surface.every(200, () => {
      const now = surface.state
      const d = now?.dropped
      if (!now || !d) return
      const ticks = (d.ticks ?? 0) + 1
      surface.setState({ ...now, dropped: ticks * 200 >= DROP_WAIT ? null : { ...d, ticks } })
    })
  }

  // Where the pointer is, as a fraction of the board (0..1 across and down):
  // the layer covers the board exactly and may count its own cells.
  const at = (ev: ClientPointerEvent) => {
    const cols = surface.columns > 0 ? surface.columns : 8 * k
    const rows = surface.rows > 0 ? surface.rows : 8 * m
    return { x: (ev.fine?.x ?? ev.x + 0.5) / cols, y: (ev.fine?.y ?? ev.y + 0.5) / rows }
  }
  const squareAt = (ev: ClientPointerEvent): number => {
    const { x, y } = at(ev)
    const col = Math.floor(x * 8)
    const row = Math.floor(y * 8)
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1
    return row * 8 + col
  }
  const round = (v: number) => Math.round(v * 1000) / 1000

  surface.onPointer(ev => {
    if (p.over) {
      if (ev.type === 'up') surface.post({ t: 'tap' })
      return
    }
    if (!p.interactive) return
    const now = surface.state ?? { drag: null, dropped: null }
    const drag = now.drag
    if (ev.type === 'down' && (!ev.button || ev.button === 'left')) {
      const i = squareAt(ev)
      if (i < 0) return
      const { x, y } = at(ev)
      surface.post({ t: 'down', i, x: round(x), y: round(y) })
      if (p.own && p.own.charAt(i) !== '1') {
        // Not a piece of mine: the second click of a click-click move, whose
        // squares are marked at once.
        const from = p.sel ?? -1
        surface.setState({ drag: null, dropped: from >= 0 ? { from, to: i, at: Date.now(), ply } : null, clicked: true })
        return
      }
      surface.setState({ drag: { from: i, over: i, x, y }, dropped: null, clicked: false })
      return
    }
    // The held piece follows the pointer: say where it is whenever it has
    // gone a quarter of a cell, or onto another square.
    if (ev.type === 'move' && drag) {
      const i = squareAt(ev)
      const { x, y } = at(ev)
      // The board places the piece to a quarter of a cell.
      const cell = (v: number, n: number) => Math.round(v * 8 * n * 4)
      if (i !== drag.over || cell(x, k) !== cell(drag.x, k) || cell(y, m) !== cell(drag.y, m)) {
        surface.post({ t: 'over', i, from: drag.from, x: round(x), y: round(y) })
        surface.setState({ drag: { from: drag.from, over: i, x, y }, dropped: null })
      }
      return
    }
    if (ev.type === 'up' && drag) {
      const to = squareAt(ev)
      surface.post({ t: 'up', i: to, from: drag.from })
      const moved = to >= 0 && to !== drag.from
      surface.setState({ drag: null, dropped: moved ? { from: drag.from, to, at: Date.now(), ply } : null })
      return
    }
    // A release whose press went elsewhere (the click that focused the pane):
    // a click on that square.
    if (ev.type === 'up' && !drag) {
      if (now.clicked) {
        surface.setState({ ...now, clicked: false })
        return
      }
      const i = squareAt(ev)
      if (i >= 0) surface.post({ t: 'down', i })
    }
  })

  // The board has caught up with a drop once the move is on it; a move it
  // refused is let go by the timer above.
  let dropped = st.dropped
  if (dropped && dropped.ply !== ply) dropped = null

  const marks: { i: number; color: string }[] = []
  if (st.drag) {
    // Pressed: marked until the board draws the selection itself.
    if (p.sel !== st.drag.from) marks.push({ i: st.drag.from, color: PRESSED })
    if (st.drag.over >= 0 && st.drag.over !== st.drag.from) marks.push({ i: st.drag.over, color: BENEATH })
  } else if (dropped) {
    marks.push({ i: dropped.from, color: LANDED }, { i: dropped.to, color: LANDED })
  }

  return (
    <Box width="100%" height="100%" position="relative">
      {marks.map(({ i, color }) => (
        <Box key={`mk${i}`} position="absolute" left={(i % 8) * k} top={Math.floor(i / 8) * m} width={k} height={m} borderStyle={color === BENEATH ? 'round' : 'bold'} borderColor={color} />
      ))}
    </Box>
  )
}

export default Overlay
