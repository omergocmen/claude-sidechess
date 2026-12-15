// sidechess: the invisible layer over the desktop board. The board is a grid
// of cell boxes, each square `k` columns by `m` rows, and this layer is laid
// out at the same size over it, so a fraction of it is a square exactly. Press on
// a piece, drag, release on a square; or click a piece, then where it goes.
// While a piece is held it says which square is beneath, and the board draws
// the piece there. Display indices, top-left 0.

import type { ClientModule, ClientPointerEvent } from 'claude-code'

export type OverlayProps = {
  /** False while it is not the player's turn: the pointer selects nothing. */
  interactive: boolean
  /** A square's width in columns and height in rows. */
  k: number
  m: number
  /** The game is over: a click shows or hides the result card. */
  over?: boolean
}

type Drag = { from: number; over: number; x: number; y: number }

const Overlay: ClientModule<OverlayProps, Drag | null> = (p, surface) => {
  const { Box } = surface.elements
  const k = Math.max(1, p.k)
  const m = Math.max(1, p.m)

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
    const drag = surface.state ?? null
    if (ev.type === 'down' && (!ev.button || ev.button === 'left')) {
      const i = squareAt(ev)
      if (i < 0) return
      const { x, y } = at(ev)
      surface.post({ t: 'down', i, x: round(x), y: round(y) })
      surface.setState({ from: i, over: i, x, y })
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
        surface.setState({ from: drag.from, over: i, x, y })
      }
      return
    }
    if (ev.type === 'up' && drag) {
      surface.post({ t: 'up', i: squareAt(ev), from: drag.from })
      surface.setState(null)
      return
    }
    // A release whose press went elsewhere (the click that focused the pane):
    // a click on that square.
    if (ev.type === 'up' && !drag) {
      const i = squareAt(ev)
      if (i >= 0) surface.post({ t: 'down', i })
    }
  })

  return <Box width="100%" height="100%" />
}

export default Overlay
