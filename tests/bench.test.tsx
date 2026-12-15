// Times the desktop drag path in the test host: overlay pointer -> ui.message
// -> state -> redraw, and what one redraw of the pane hands the surface.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

// The test runner prints what a test logs; the mod's own lib has no console.
declare const console: { log: (line: string) => void }

const PANE = {
  plugin: 'sidechess', component: 'Pane', requestId: 'claude-chess',
  props: { title: '♟ Claude Chess', isFocused: true, bodyColumns: 110, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
} as const

const ME = 'me0000000001'
const MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5', 'a4b3', 'd7d6', 'c2c3', 'e8g8', 'h2h3', 'c6a5', 'b3c2', 'c7c5', 'd2d4', 'd8c7', 'b1d2', 'c5d4', 'c3d4', 'a5c6', 'd2b3', 'a6a5', 'c1e3', 'a5a4', 'b3d2', 'c8d7', 'a1c1', 'c7b7', 'd2f1', 'f8c8', 'f1g3', 'g7g6', 'd1d2', 'c6b4']
function world(on: On) {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  mock.store(on, {
    settings: { lang: 'tr' },
    room: {
      savedAt: 1_800_000_000_000 - 60_000,
      room: {
        mode: 'bot', code: '', me: ME, cursor: 'all', host: { id: ME, nick: 'ben', r: 1200 }, guest: { id: 'bot', nick: 'kemal_34', r: 1210 },
        game: 0, flip: 0, moves: MOVES, resigned: null, votes: [], rated: false, seekUntil: 0, isPublic: true,
        bot: { nick: 'kemal_34', rating: 1210, style: 'solid' }, left: false, note: '',
      },
    },
  })
  on('command.register', () => ({ value: { command: 'chess' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '' } }))
  return { clock }
}

test('bench: drag steps on the desktop board', { timeoutMs: 60_000 }, async ($, on) => {
  const { clock } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'resume' })
  await clock.settle()
  // 110 columns: squares 13 x 5. Pick up the knight on f3 (display row 5, col 5).
  const k = 13, m = 5
  const cell = (row: number, col: number) => ({ x: col * k + 3, y: row * m + 2, fine: { x: col * k + 3.5, y: row * m + 2.5 } })
  let draws = 0
  const t0 = performance.now()
  await ui.pointer({ type: 'down', ...cell(5, 5), button: 'left', in: 'board' })
  const path: [number, number][] = [[5, 4], [5, 3], [4, 3], [4, 4], [3, 4], [3, 5], [4, 5], [4, 6], [3, 6], [4, 7]]
  const steps = 30
  for (let i = 0; i < steps; i++) {
    const [r, c] = path[i % path.length]!
    await ui.pointer({ type: 'move', ...cell(r, c), button: 'left', in: 'board' })
    draws++
  }
  const t1 = performance.now()
  // Moves within one square (e4) change nothing after the first.
  const s0 = performance.now()
  for (let i = 0; i < 10; i++) await ui.pointer({ type: 'move', ...cell(4, 4), button: 'left', in: 'board' })
  const s1 = performance.now()
  // The same steps posted straight to the hooks, without the overlay module.
  const p0 = performance.now()
  for (let i = 0; i < steps; i++) {
    const [r, c] = path[i % path.length]!
    await ui.post({ t: 'over', i: r * 8 + c, from: 5 * 8 + 5 }, { in: 'board' })
  }
  const p1 = performance.now()
  // A redraw with nothing changed: the pane drawn again.
  const q0 = performance.now()
  for (let i = 0; i < 10; i++) await ui.redraw()
  const q1 = performance.now()
  console.log(`POST over_ms=${((p1 - p0) / steps).toFixed(2)} redraw_ms=${((q1 - q0) / 10).toFixed(2)}`)
  const tree = JSON.stringify(await ui.drawn())
  // The drop on its own pawn (e4): let go, nothing moves.
  await ui.pointer({ type: 'up', ...cell(4, 4), button: 'left', in: 'board' })
  // A real move: press, two steps, drop on e5 (row 3, col 4). Timed from the
  // release until the move stands and its sound was asked for.
  await ui.pointer({ type: 'down', ...cell(5, 5), button: 'left', in: 'board' })
  await ui.pointer({ type: 'move', ...cell(4, 5), button: 'left', in: 'board' })
  await ui.pointer({ type: 'move', ...cell(3, 4), button: 'left', in: 'board' })
  const d0 = performance.now()
  await ui.pointer({ type: 'up', ...cell(3, 4), button: 'left', in: 'board' })
  const d1 = performance.now()
  expect(await ui.find({ type: 'Text', text: /21\. Nxe5/ })).toBeDefined()
  console.log(`BENCH drag_step_ms=${((t1 - t0) / steps).toFixed(2)} same_square_step_ms=${((s1 - s0) / 10).toFixed(2)} drop_ms=${(d1 - d0).toFixed(1)} tree_bytes=${tree.length} plies=${MOVES.length}`)
  expect(draws).toBe(steps)
  await ui.unmount()
})

test('the layer frames a pressed piece and a drop in the real host', { timeoutMs: 30_000 }, async ($, on) => {
  const { clock } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'resume' })
  await clock.settle()
  const k = 13, m = 5
  const cell = (row: number, col: number) => ({ x: col * k + 3, y: row * m + 2, fine: { x: col * k + 3.5, y: row * m + 2.5 } })
  const frames = async () => {
    const t = JSON.stringify(await ui.drawn({ in: 'board' }))
    return t.split('"borderColor":"#F6F669"').length - 1
  }
  // The knight on f3 (display row 5, col 5) is pressed: framed on the layer.
  await ui.pointer({ type: 'down', ...cell(5, 5), button: 'left', in: 'board' })
  const pressed = JSON.stringify(await ui.drawn({ in: 'board' }))
  // The pane may have drawn the selection already; either the layer or the
  // board shows it, and the layer never fills a square.
  expect(pressed).not.toContain('backgroundColor')
  await ui.pointer({ type: 'move', ...cell(4, 5), button: 'left', in: 'board' })
  // Dropped on h5 (row 3, col 7), where a knight cannot go: the board refuses
  // it, and the layer lets its frames go within a second or so.
  await ui.pointer({ type: 'up', ...cell(3, 7), button: 'left', in: 'board' })
  await clock.settle()
  expect(await frames()).toBe(2)
  await ui.advance(1200)
  expect(await frames()).toBe(0)
  // Nf3-h4 (row 4, col 7): framed until the board has the move, then let go.
  await ui.pointer({ type: 'down', ...cell(5, 5), button: 'left', in: 'board' })
  await ui.pointer({ type: 'move', ...cell(4, 6), button: 'left', in: 'board' })
  await ui.pointer({ type: 'up', ...cell(4, 7), button: 'left', in: 'board' })
  await clock.settle()
  const tree = JSON.stringify(await ui.drawn())
  expect(tree).toContain('Nh4')
  expect(await frames()).toBe(0)
  await ui.unmount()
})
