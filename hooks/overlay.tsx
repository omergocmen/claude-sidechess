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
}

type Drag = { from: number; over: number }

const Overlay: ClientModule<OverlayProps, Drag | null> = (p, surface) => {
  const { Box } = surface.elements
  const k = Math.max(1, p.k)
  const m = Math.max(1, p.m)

  const squareAt = (ev: ClientPointerEvent): number => {
    const x = ev.fine?.x ?? ev.x + 0.5
    const y = ev.fine?.y ?? ev.y + 0.5
    // The layer covers the board exactly; it may count its own cells, so
    // map by the fraction of the region the pointer is at.
    const cols = surface.columns > 0 ? surface.columns : 8 * k
    const rows = surface.rows > 0 ? surface.rows : 8 * m
    const col = Math.floor((x / cols) * 8)
    const row = Math.floor((y / rows) * 8)
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1
    return row * 8 + col
  }

  surface.onPointer(ev => {
    if (!p.interactive) return
    const drag = surface.state ?? null
    if (ev.type === 'down' && (!ev.button || ev.button === 'left')) {
      const i = squareAt(ev)
      if (i < 0) return
      surface.post({ t: 'down', i })
      surface.setState({ from: i, over: i })
      return
    }
    if (ev.type === 'move' && drag) {
      const i = squareAt(ev)
      if (i !== drag.over) {
        surface.post({ t: 'over', i, from: drag.from })
        surface.setState({ from: drag.from, over: i })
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
