// sidechess: the invisible layer over the desktop board. The board is a grid
// of cell boxes, each square `k` columns by `m` rows, and this layer is laid
// out at the same size over it, so a fraction of it is a square exactly. Press on
// a piece, drag, release on a square; or click a piece, then where it goes.
// While a piece is held it says which square is beneath, and the board draws
// the piece there. Display indices, top-left 0.
//
// It also times, on the drawing side, how long the board takes to show what
// the pointer did: a press until the piece is picked up, a move until the
// held piece is drawn there, a release until the move is on the board. The
// times ride along with the next message (a message of their own could take
// the place of a pointer's: one goes per frame).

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
  /** Where the board draws the held piece, as this layer sent it. */
  hx?: number
  hy?: number
}

type Drag = { from: number; over: number; x: number; y: number }

type Timing = {
  /** What is waiting to be seen, and since when. */
  pick: { i: number; at: number } | null
  hold: { x: number; y: number; at: number }[]
  drop: { at: number } | null
  /** Finished measures, sent with the next message. */
  done: string[]
  /** Pointer moves and this layer's own drawings while a piece is held. */
  moves: number
  renders: number
  heldAt: number
}

const timings = new WeakMap<object, Timing>()

const Overlay: ClientModule<OverlayProps, Drag | null> = (p, surface) => {
  const { Box } = surface.elements
  const k = Math.max(1, p.k)
  const m = Math.max(1, p.m)
  let t = timings.get(surface)
  if (!t) {
    t = { pick: null, hold: [], drop: null, done: [], moves: 0, renders: 0, heldAt: 0 }
    timings.set(surface, t)
  }
  const now = Date.now()
  // What this drawing shows, against what was waiting for it.
  if (t.pick && p.sel === t.pick.i) {
    t.done.push(`pick ${now - t.pick.at}`)
    t.pick = null
  }
  if (t.hold.length && typeof p.hx === 'number' && typeof p.hy === 'number') {
    const hit = t.hold.findIndex(h => h.x === p.hx && h.y === p.hy)
    if (hit >= 0) {
      t.done.push(`hold ${now - t.hold[hit]!.at}`)
      t.hold.splice(0, hit + 1)
    }
  }
  if (t.drop && (!p.interactive || p.sel === -1)) {
    t.done.push(`drop ${now - t.drop.at}`)
    t.drop = null
  }
  if (surface.state) t.renders++
  if (t.done.length > 40) t.done.splice(0, t.done.length - 40)
  const timing = t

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
  // A message, with the measures so far.
  const send = (data: { [key: string]: number | string }) => {
    const perf = timing.done.splice(0)
    surface.post(perf.length ? { ...data, perf, at: Date.now() } : { ...data, at: Date.now() })
  }

  surface.onPointer(ev => {
    if (p.over) {
      if (ev.type === 'up') send({ t: 'tap' })
      return
    }
    if (!p.interactive) return
    const drag = surface.state ?? null
    if (ev.type === 'down' && (!ev.button || ev.button === 'left')) {
      const i = squareAt(ev)
      if (i < 0) return
      const { x, y } = at(ev)
      timing.pick = { i, at: Date.now() }
      timing.moves = 0
      timing.renders = 0
      timing.heldAt = Date.now()
      send({ t: 'down', i, x: round(x), y: round(y) })
      surface.setState({ from: i, over: i, x, y })
      return
    }
    // The held piece follows the pointer: say where it is whenever it has
    // gone a quarter of a cell, or onto another square.
    if (ev.type === 'move' && drag) {
      timing.moves++
      const i = squareAt(ev)
      const { x, y } = at(ev)
      // The board places the piece to a quarter of a cell.
      const cell = (v: number, n: number) => Math.round(v * 8 * n * 4)
      if (i !== drag.over || cell(x, k) !== cell(drag.x, k) || cell(y, m) !== cell(drag.y, m)) {
        timing.hold.push({ x: round(x), y: round(y), at: Date.now() })
        if (timing.hold.length > 30) timing.hold.shift()
        send({ t: 'over', i, from: drag.from, x: round(x), y: round(y) })
        surface.setState({ from: drag.from, over: i, x, y })
      }
      return
    }
    if (ev.type === 'up' && drag) {
      const held = Date.now() - timing.heldAt
      if (held > 150) timing.done.push(`rate ${Math.round((timing.moves * 1000) / held)} ${Math.round((timing.renders * 1000) / held)}`)
      timing.hold = []
      timing.drop = { at: Date.now() }
      send({ t: 'up', i: squareAt(ev), from: drag.from })
      surface.setState(null)
      return
    }
    // A release whose press went elsewhere (the click that focused the pane):
    // a click on that square.
    if (ev.type === 'up' && !drag) {
      const i = squareAt(ev)
      if (i >= 0) send({ t: 'down', i })
    }
  })

  return <Box width="100%" height="100%" />
}

export default Overlay
