import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Mounted as MountedOf } from 'claude-code/testing'
import { tallSquareSvg } from '../hooks/svgboard.ts'
import { SOUND_PACKS, THEMES, cleanSettings } from '../hooks/style.ts'
import { SOUNDS, soundAsset, soundOfSan } from '../hooks/sounds.ts'
import { materialOf, replay } from '../hooks/chess.ts'
import { moveLines } from '../hooks/movelist.ts'
import { applyMsg, clockState, formatClock, gameState, newRoom, openSeeks, parseMsg, timeWinner } from '../hooks/room.ts'
import Clock from '../hooks/clock.tsx'
import Overlay from '../hooks/overlay.tsx'
import { makeAccountCode, readAccountCode } from '../hooks/account.ts'

const PANE = {
  plugin: 'sidechess',
  component: 'Pane',
  requestId: 'claude-chess',
  props: {
    title: '♟ Claude Chess',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const LEADERS = JSON.stringify({
  top: [
    { rank: 1, nick: 'kral_ali', r: 1650, g: 30, w: 20, l: 8, d: 2, me: false, id: 'aaaa1111' },
    { rank: 2, nick: 'zeynep', r: 1540, g: 12, w: 7, l: 5, d: 0, me: false, id: 'bbbb2222' },
  ],
  me: null,
})

type Sent = { method: string; url: string; body: string }

type Mounted = MountedOf<'desktop', 'Pane'>

// The desktop board is a picture with an invisible layer over it: a move is
// a press on the piece, a drag, and a release on the square, as with a mouse.
// The pane is 60 columns wide here: a square is 5 columns by 2 rows.
const cellOf = (square: string, asWhite: boolean) => {
  const file = 'abcdefgh'.indexOf(square.charAt(0))
  const rank = Number(square.charAt(1)) - 1
  const col = asWhite ? file : 7 - file
  const row = asWhite ? 7 - rank : rank
  return { x: col * 5 + 2, y: row * 2 + 1, fine: { x: col * 5 + 2.5, y: row * 2 + 1 } }
}
async function drag(ui: Mounted, from: string, to: string, asWhite: boolean) {
  const a = cellOf(from, asWhite)
  const b = cellOf(to, asWhite)
  await ui.pointer({ type: 'down', ...a, button: 'left', in: 'board' })
  await ui.pointer({ type: 'move', ...b, button: 'left', in: 'board' })
  // While held, the piece follows the pointer and the square beneath is framed.
  expect(JSON.stringify(await ui.drawn())).toContain('pgfloat')
  expect(JSON.stringify(await ui.drawn())).toContain('rgba(255,255,255,.9)')
  await ui.pointer({ type: 'up', ...b, button: 'left', in: 'board' })
}

function world(on: On, stored?: Record<string, unknown>) {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  // These tests read the Turkish screens; English, the default, has its own.
  const seeded = (stored ?? {}) as Record<string, unknown>
  mock.store(on, { ...seeded, settings: { lang: 'tr', ...((seeded.settings as object | undefined) ?? {}) } })
  const sent: Sent[] = []
  on('command.register', () => ({ value: { command: 'chess' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  const played: string[] = []
  on('audio.play', (_, e) => {
    const clip = e.clip as { asset?: string }
    played.push(clip.asset ?? '')
    return { value: undefined }
  })
  // ntfy.sh, played by the test: nobody else is online.
  on('http.fetch', (_, e) => {
    const method = e.init?.method ?? 'GET'
    sent.push({ method, url: e.url, body: typeof e.init?.body === 'string' ? e.init.body : '' })
    // The leaderboard server, with two players.
    if (e.url.includes('/v1/top')) return { value: { status: 200, ok: true, headers: {}, text: LEADERS } }
    return { value: { status: 200, ok: true, headers: {}, text: method === 'POST' ? '{"id":"x1","event":"message","message":"{}"}' : '' } }
  })
  return { clock, sent, played }
}

test('lobby draws on every surface', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ key: 'quick' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /puan 1200/ })).toBeDefined()
    await ui.unmount()
  }
})

test('quick match: nobody online, a rated opponent takes the seat and the game plays', async ($, on) => {
  const { clock, sent, played } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'quick' })
  await clock.settle()
  expect(sent.some(s => s.method === 'POST' && /claudechess-lobby-v2$/.test(s.url) && s.body.includes('"seek"'))).toBe(true)
  expect(await ui.find({ type: 'Text', text: /Rakip aranıyor/ })).toBeDefined()

  // Nobody is waiting: after a few seconds' search an opponent sits down.
  for (let i = 0; i < 8; i++) await clock.advance(1500)
  // The seek was withdrawn and an opponent with a nick and a rating sits down.
  expect(sent.some(s => s.body.includes('"gone"'))).toBe(true)
  expect(await ui.find({ key: 'resign' })).toBeDefined()

  let mine = await ui.find({ type: 'Text', text: /^Sıra sende/ })
  if (!mine) {
    // The opponent has white: let them think.
    for (let i = 0; i < 10 && !mine; i++) {
      await clock.advance(1000)
      mine = await ui.find({ type: 'Text', text: /^Sıra sende/ })
    }
  }
  expect(mine).toBeDefined()
  const white = !(await ui.find({ type: 'Text', text: /^1\. / }))
  const [from, to] = white ? ['e2', 'e4'] : ['e7', 'e5']
  await drag(ui, from, to, white)
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: white ? /1\. e4/ : /1\. \S+\s+e5/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /düşünüyor/ })).toBeDefined()

  // The opponent answers within its thinking time.
  for (let i = 0; i < 12; i++) await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /^Sıra sende/ })).toBeDefined()

  // The pane closes mid-animation and opens again: the board still plays.
  await ui.unmount()
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A drop whose press never arrived still moves: it carries where it came from.
  const [from2, to2] = white ? ['d2', 'd4'] : ['d7', 'd6']
  const disp = (sq: string) => {
    const c = cellOf(sq, white)
    return Math.floor(c.fine.y / 2) * 8 + Math.floor(c.fine.x / 5)
  }
  await ui2.post({ t: 'up', i: disp(to2), from: disp(from2) }, { in: 'board' })
  await clock.settle()
  expect(await ui2.find({ type: 'Text', text: white ? /2\. d4/ : /2\. \S+\s+d6/ })).toBeDefined()
  for (let i = 0; i < 12; i++) await clock.advance(1000)

  // Resigning ends the game and moves the rating.
  await ui2.press({ key: 'resign' })
  await clock.settle()
  expect(await ui2.find({ type: 'Text', text: /Kaybettin/ })).toBeDefined()
  // Sounds: the start, the moves, the loss.
  expect(played).toContain('sounds/packs/A/start.wav')
  expect(played).toContain('sounds/packs/A/move.wav')
  expect(played).toContain('sounds/packs/A/lose.wav')
  // Pack A is the default, and nothing else played.
  expect(played.every(a => a.startsWith('sounds/packs/A/'))).toBe(true)
  // A game against the stand-in is never reported to the leaderboard.
  expect(sent.some(s => s.url.includes('/v1/result'))).toBe(false)
  expect(await ui2.find({ key: 'rematch' })).toBeDefined()
  // Back in the lobby the record shows the loss.
  await ui2.press({ key: 'lobby' })
  await clock.settle()
  expect(await ui2.find({ type: 'Text', text: /1M 0B/ })).toBeDefined()
  await ui2.unmount()
})

test('private room shows a code to share', async ($, on) => {
  const { clock, sent } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'private' })
  await clock.settle()
  const code = await ui.find({ type: 'Text', text: /^[A-Z0-9]{6}$/ })
  expect(code).toBeDefined()
  expect(sent.some(s => s.url.endsWith(`claudechess-room2-${code!.text.toLowerCase()}`) && s.body.includes('"open"'))).toBe(true)
  // A private room never falls back to a bot.
  for (let i = 0; i < 15; i++) await clock.advance(3000)
  expect(await ui.find({ key: 'resign' })).toBeUndefined()
  await ui.unmount()
})

test('quick match finds a waiting human, joins, and plays over the relay', async ($, on) => {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  // The waiting player is this person's other session on the same machine:
  // the shared store even holds its id. This session must not reuse it.
  mock.store(on, { settings: { lang: 'tr' }, profile: { id: 'opp000000001', nick: 'omer', rating: 1300, games: 3, wins: 2, losses: 1, draws: 0 } })
  on('command.register', () => ({ value: { command: 'chess' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))

  // A tiny ntfy.sh in memory, with another player already waiting.
  const topics: Record<string, { id: string; message: string }[]> = {}
  let seq = 0
  const post = (topic: string, body: object | string) => {
    const message = typeof body === 'string' ? body : JSON.stringify(body)
    ;(topics[topic] ??= []).push({ id: `m${++seq}`, message })
  }
  const OPP = 'opp000000001'
  const ROOM = 'claudechess-room2-zzzz22'
  post(ROOM, { v: 1, t: 'open', p: OPP, nick: 'selin_06', r: 1260, tc: 5 })
  // Someone else waits for a 1-minute game: not mine (5 by default).
  post('claudechess-lobby-v2', { v: 1, t: 'seek', p: 'opp000000009', nick: 'hizli', r: 1250, room: 'YYYY33', tc: 1 })
  post('claudechess-lobby-v2', { v: 1, t: 'seek', p: OPP, nick: 'selin_06', r: 1260, room: 'ZZZZ22', tc: 5 })
  post(ROOM, 'not json at all')
  let myId = ''
  on('http.fetch', (_, e) => {
    const url = new URL(e.url)
    const topic = url.pathname.split('/')[1]!
    if ((e.init?.method ?? 'GET') === 'POST') {
      const body = String(e.init?.body ?? '')
      post(topic, body)
      const msg = JSON.parse(body) as { t: string; p: string; nick: string; r: number }
      // The waiting player seats the first one who knocks, and plays white.
      if (topic === ROOM && msg.t === 'join') {
        myId = msg.p
        post(ROOM, { v: 1, t: 'start', p: OPP, guest: { id: msg.p, nick: msg.nick, r: msg.r } })
        post(ROOM, { v: 1, t: 'move', p: OPP, g: 0, n: 0, m: 'd2d4' })
      }
      return { value: { status: 200, ok: true, headers: {}, text: '{}' } }
    }
    const since = url.searchParams.get('since') ?? 'all'
    const list = topics[topic] ?? []
    const from = /^m\d+$/.test(since) ? list.findIndex(x => x.id === since) + 1 : 0
    const text = list.slice(from).map(x => JSON.stringify({ id: x.id, event: 'message', time: 0, message: x.message })).join('\n')
    return { value: { status: 200, ok: true, headers: {}, text } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'quick' })
  for (let i = 0; i < 3; i++) await clock.advance(1500)

  expect(myId).not.toBe('')
  expect(myId).not.toBe(OPP)
  expect(JSON.stringify(await ui.drawn())).toContain('omer')
  expect(JSON.stringify(await ui.drawn())).toContain('1300')
  expect(topics['claudechess-lobby-v2']!.some(x => x.message.includes('"gone"') && x.message.includes('ZZZZ22'))).toBe(true)
  expect(await ui.find({ type: 'Text', text: /selin_06/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1\. d4/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Sıra sende/ })).toBeDefined()

  // My reply goes out on the room topic with the right ply.
  await drag(ui, 'd7', 'd5', false)
  await clock.settle()
  const mine = topics[ROOM]!.map(x => x.message).filter(m => m.includes('"move"') && m.includes(myId))
  // Black's first move: no clock runs yet, the full 5 minutes go with it.
  expect(mine).toEqual([JSON.stringify({ v: 1, t: 'move', p: myId, g: 0, n: 1, m: 'd7d5', c: 300_000 })])

  // The opponent's next move arrives by polling, and a forged one is ignored.
  post(ROOM, { v: 1, t: 'move', p: 'someone-else', g: 0, n: 2, m: 'e2e4' })
  post(ROOM, { v: 1, t: 'move', p: OPP, g: 0, n: 2, m: 'c2c4' })
  for (let i = 0; i < 2; i++) await clock.advance(3600)
  // The move list keeps its columns, numbered pairs of one width.
  expect(await ui.find({ type: 'Text', text: /^1\. d4 +d5 +2\. c4$/ })).toBeDefined()

  // Surfaces with no cell board draw squares as buttons.
  for (const surface of ['vscode', 'mobile'] as const) {
    const other = await $.ui.mount({ ...PANE, surface })
    expect(await other.find({ key: 'sq-c4' })).toBeDefined()
    await other.unmount()
  }
  await ui.unmount()
})

test('settings change the look and the leaderboard lists the best', async ($, on) => {
  const { clock, sent } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'settings' })
    if (surface === 'mobile') {
      // Neon, set on the surfaces before, cycles on to Gece.
      await ui.press({ key: 'theme' })
      expect(await ui.find({ type: 'Button', text: /Tema: Gece/ })).toBeDefined()
    } else {
      expect(await ui.select({ key: 'theme', value: 'neon' })).toBeDefined()
      expect(await ui.select({ key: 'pieces', value: 'harf' })).toBeDefined()
    }
    await ui.press({ key: 'sound' })
    expect(await ui.find({ type: 'Button', text: /Ses: kapalı/ })).toBeDefined()
    await ui.press({ key: 'sound' })
    await ui.press({ key: 'back' })
    await ui.press({ key: 'leaders' })
    await clock.settle()
    expect(await ui.find({ type: 'Text', text: /kral_ali/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /1650/ })).toBeDefined()
    await ui.press({ key: 'back-leaders' })
    expect(await ui.find({ key: 'quick' })).toBeDefined()
    await ui.unmount()
  }
  expect(sent.some(s => /\/v1\/top\?n=25&uid=[a-z0-9]{24}$/.test(s.url))).toBe(true)
})

test('every square picture stays under the Svg limit', () => {
  for (const theme of Object.values(THEMES)) {
    const source = tallSquareSvg({
      light: true, theme, piece: 'q', style: 'staunton', letter: '', last: true, selected: true, target: true,
      check: true, drop: true, burst: true, seed: 64, ghost: false, lift: 'Q',
    })
    expect(source.length).toBeLessThan(131072)
  }
})

test('the player bars count what each side took and who leads', () => {
  expect(materialOf(replay([]).pos.board)).toEqual({ byWhite: [], byBlack: [], lead: 0 })
  // Pawn for pawn: even.
  expect(materialOf(replay(['e2e4', 'd7d5', 'e4d5', 'd8d5']).pos.board)).toEqual({ byWhite: ['p'], byBlack: ['P'], lead: 0 })
  // A pawn takes the rook and becomes a queen: the pawn counts as taken.
  const m = materialOf(replay(['e2e4', 'd7d5', 'e4d5', 'c7c6', 'd5c6', 'g8f6', 'c6b7', 'e7e6', 'b7a8q']).pos.board)
  expect(m.byWhite).toEqual(['r', 'p', 'p', 'p'])
  expect(m.byBlack).toEqual(['P'])
  expect(m.lead).toBe(16)
})

test('the move list keeps numbered pairs in columns and marks the last move', () => {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']
  const text = (segs: { t: string }[]) => segs.map(s => s.t).join('')
  const lines = moveLines(sans, 2, 4)
  expect(lines.map(text)).toEqual(['1. e4      e5      2. Nf3     Nc6', '3. Bb5'])
  expect(lines[1]!.filter(s => 'last' in s).map(s => s.t)).toEqual(['Bb5'])
  // Only the newest lines are kept.
  expect(moveLines(sans, 1, 2).map(text)).toEqual(['2. Nf3     Nc6', '3. Bb5'])
  expect(moveLines([], 3, 4)).toEqual([])
})

test('a move sounds by what it is: check, castling, promotion, capture', () => {
  expect(soundOfSan('e4')).toBe('move')
  expect(soundOfSan('Nf3')).toBe('move')
  expect(soundOfSan('exd5')).toBe('capture')
  expect(soundOfSan('Qh5+')).toBe('check')
  expect(soundOfSan('Qxf7#')).toBe('check')
  expect(soundOfSan('O-O')).toBe('castle')
  expect(soundOfSan('O-O-O')).toBe('castle')
  expect(soundOfSan('O-O+')).toBe('check')
  expect(soundOfSan('e8=Q')).toBe('promote')
  expect(soundOfSan('bxa8=N')).toBe('promote')
  expect(soundOfSan('exd8=Q+')).toBe('check')
  expect(soundAsset('B', 'castle')).toBe('sounds/packs/B/castle.wav')
  // Every pack names every sound.
  expect(Object.keys(SOUND_PACKS).sort()).toEqual(['A', 'B', 'C', 'D', 'eski'])
  expect(SOUNDS.length).toBe(12)
})

test('the sound pack setting: A by default, only known packs kept', () => {
  expect(cleanSettings(null).pack).toBe('A')
  expect(cleanSettings({ pack: 'C' }).pack).toBe('C')
  expect(cleanSettings({ pack: 'eski' }).pack).toBe('eski')
  expect(cleanSettings({ pack: 'Z' }).pack).toBe('A')
  expect(cleanSettings({ pack: 'toString' }).pack).toBe('A')
  expect(cleanSettings({ theme: 'constructor' }).theme).toBe('ahsap')
  // Settings stored by the version before keep everything else.
  expect(cleanSettings({ theme: 'neon', pieces: 'harf', sound: false, anim: true })).toEqual({ theme: 'neon', pieces: 'harf', sound: false, pack: 'A', anim: true, tc: 5, lang: 'en' })
})

test('the pack is chosen in the settings on every surface and heard at once', async ($, on) => {
  const { played } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'settings' })
    expect(await ui.select({ key: 'pack', value: 'C' })).toBeDefined()
    expect(played[played.length - 1]).toBe('sounds/packs/C/move.wav')
    expect(await ui.select({ key: 'pack', value: 'B' })).toBeDefined()
    expect(played[played.length - 1]).toBe('sounds/packs/B/move.wav')
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
  // The mobile app has no Select: the button cycles B, C, D, Eski, A.
  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  await ui.press({ key: 'settings' })
  expect(await ui.find({ type: 'Button', text: /Ses: B · Kulüp/ })).toBeDefined()
  await ui.press({ key: 'pack' })
  expect(await ui.find({ type: 'Button', text: /Ses: C · Derin/ })).toBeDefined()
  await ui.press({ key: 'pack' })
  expect(played[played.length - 1]).toBe('sounds/packs/D/move.wav')
  await ui.press({ key: 'pack' })
  expect(played[played.length - 1]).toBe('sounds/packs/eski/move.wav')
  await ui.press({ key: 'pack' })
  expect(await ui.find({ type: 'Button', text: /Ses: A · Turnuva/ })).toBeDefined()
  // With the sound off nothing plays, not even the sample.
  await ui.press({ key: 'sound' })
  const before = played.length
  await ui.press({ key: 'pack' })
  expect(played.length).toBe(before)
  await ui.unmount()
})

// A bot game saved by an earlier session, me white, my move.
const ME = 'me0000000001'
const savedBotGame = (moves: string[]) => ({
  savedAt: 1_800_000_000_000 - 60_000,
  room: {
    mode: 'bot', code: '', me: ME, cursor: 'all',
    host: { id: ME, nick: 'ben', r: 1200 }, guest: { id: 'bot', nick: 'kemal_34', r: 1210 },
    game: 0, flip: 0, moves, resigned: null, votes: [], rated: false, seekUntil: 0, isPublic: true,
    bot: { nick: 'kemal_34', rating: 1210, style: 'solid' }, left: false, note: '',
  },
})
// Display index of a square for white: a8 is 0, h1 is 63.
const at = (sq: string) => (8 - Number(sq.charAt(1))) * 8 + 'abcdefgh'.indexOf(sq.charAt(0))

test('castling and promotion play their own sounds, from the chosen pack', async ($, on) => {
  const { clock, played } = world(on, {
    settings: { theme: 'ahsap', pieces: 'dolu', sound: true, pack: 'B', anim: true },
    room: savedBotGame(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']),
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'resume' })
  await clock.settle()
  // The king goes two squares right: short castling.
  await ui.post({ t: 'down', i: at('e1') }, { in: 'board' })
  await ui.post({ t: 'up', i: at('g1'), from: at('e1') }, { in: 'board' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /4\. O-O/ })).toBeDefined()
  expect(played).toContain('sounds/packs/B/castle.wav')
  expect(played).not.toContain('sounds/packs/B/move.wav')
  await ui.unmount()
})

test('a pawn reaching the last rank asks for its piece and sounds the promotion', async ($, on) => {
  const { clock, played } = world(on, {
    room: savedBotGame(['e2e4', 'd7d5', 'e4d5', 'c7c6', 'd5c6', 'g8f6', 'c6b7', 'e7e6']),
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'resume' })
  await clock.settle()
  await ui.post({ t: 'down', i: at('b7') }, { in: 'board' })
  await ui.post({ t: 'up', i: at('a8'), from: at('b7') }, { in: 'board' })
  await clock.settle()
  expect(await ui.find({ key: 'promo-q' })).toBeDefined()
  await ui.press({ key: 'promo-q' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /5\. bxa8=Q/ })).toBeDefined()
  expect(played).toContain('sounds/packs/A/promote.wav')
  await ui.unmount()
})

test('a piece dropped where it cannot go stays put and says no', async ($, on) => {
  const { clock, played } = world(on, {
    settings: { theme: 'ahsap', pieces: 'dolu', sound: true, pack: 'C', anim: true },
    room: savedBotGame(['e2e4', 'e7e5']),
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'resume' })
  await clock.settle()
  // The knight on g1 cannot reach g4.
  await ui.post({ t: 'down', i: at('g1') }, { in: 'board' })
  await ui.post({ t: 'up', i: at('g4'), from: at('g1') }, { in: 'board' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /2\. / })).toBeUndefined()
  // Every pack plays the default pack's "no".
  expect(played).toContain('sounds/packs/A/illegal.wav')
  await ui.unmount()
})

test('the clocks: each move carries its mover\'s time, a flag ends the game, a lone king cannot win on time', () => {
  const host = { id: 'host00000001', nick: 'a', r: 1200 }
  const guest = { id: 'gues00000001', nick: 'b', r: 1200 }
  let room = newRoom({ mode: 'online', me: host.id, code: 'ABCD23', host, guest, tc: 1 })
  expect(clockState(room)).toMatchObject({ w: 60_000, b: 60_000, running: null, tc: 1 })
  room = applyMsg(room, { v: 1, t: 'move', p: host.id, g: 0, n: 0, m: 'e2e4', c: 60_000 })
  // No clock runs until each side has moved once.
  expect(clockState(room).running).toBe(null)
  room = applyMsg(room, { v: 1, t: 'move', p: guest.id, g: 0, n: 1, m: 'e7e5', c: 57_300 })
  expect(clockState(room)).toMatchObject({ w: 60_000, b: 57_300, running: 'w' })
  // A flag for the wrong ply, or from a stranger, counts for nothing.
  expect(applyMsg(room, { v: 1, t: 'flag', p: guest.id, g: 0, n: 1, s: 'w' })).toBe(room)
  expect(applyMsg(room, { v: 1, t: 'flag', p: 'zzzz00000001', g: 0, n: 2, s: 'w' })).toBe(room)
  const flagged = applyMsg(room, { v: 1, t: 'flag', p: guest.id, g: 0, n: 2, s: 'w' })
  expect(gameState(flagged)).toMatchObject({ over: true, winner: 'b', reason: 'time' })
  // A move after the flag is refused.
  expect(applyMsg(flagged, { v: 1, t: 'move', p: host.id, g: 0, n: 2, m: 'g1f3', c: 1000 })).toBe(flagged)
  // The flag message survives the wire; a move keeps its clock.
  expect(parseMsg(JSON.stringify({ v: 1, t: 'flag', p: guest.id, g: 0, n: 2, s: 'w' }))).toMatchObject({ t: 'flag', s: 'w', n: 2 })
  expect(parseMsg(JSON.stringify({ v: 1, t: 'move', p: guest.id, g: 0, n: 2, m: 'g1f3', c: 1234.6 }))).toMatchObject({ c: 1235 })
  expect(parseMsg(JSON.stringify({ v: 1, t: 'open', p: guest.id, nick: 'x', r: 1000, tc: 10 }))).toMatchObject({ tc: 10 })
  // My move that never reached the relay before the opponent's flag is taken back.
  const mine = { ...room, me: host.id, sync: 2 }
  const moved = applyMsg(mine, { v: 1, t: 'move', p: host.id, g: 0, n: 2, m: 'g1f3', c: 10 })
  expect(moved.moves.length).toBe(3)
  const lost = applyMsg(moved, { v: 1, t: 'flag', p: guest.id, g: 0, n: 2, s: 'w' })
  expect(lost.moves.length).toBe(2)
  expect(gameState(lost).reason).toBe('time')
  // Once the relay gave it back, the move stands and the late flag does not.
  const synced = applyMsg(moved, { v: 1, t: 'move', p: host.id, g: 0, n: 2, m: 'g1f3', c: 10 })
  expect(synced.sync).toBe(3)
  expect(applyMsg(synced, { v: 1, t: 'flag', p: guest.id, g: 0, n: 2, s: 'w' })).toBe(synced)
  // Out of time loses to anything that can mate; against a lone king it is a draw.
  const board: (string | null)[] = Array(64).fill(null)
  board[4] = 'K'
  board[60] = 'k'
  board[59] = 'q'
  expect(timeWinner(board, 'w')).toBe('b')
  expect(timeWinner(board, 'b')).toBe(null)
  const bare = { ...newRoom({ mode: 'local', me: host.id, host, guest, tc: 1 }), flagged: 'w' as const }
  expect(gameState(bare)).toMatchObject({ winner: 'b', reason: 'time' })
  // A move cannot claim more time than its mover had.
  const greedy = applyMsg(room, { v: 1, t: 'move', p: host.id, g: 0, n: 2, m: 'g1f3', c: 999_999 })
  expect(clockState(greedy).w).toBe(60_000)
  // How a clock reads.
  expect(formatClock(300_000)).toBe('5:00')
  expect(formatClock(61_001)).toBe('1:02')
  expect(formatClock(9_450)).toBe('0:09.4')
  expect(formatClock(-5)).toBe('0:00.0')
  // Seeks carry their time control.
  const seeks = openSeeks([{ body: JSON.stringify({ v: 1, t: 'seek', p: guest.id, nick: 'b', r: 1200, room: 'ABCD23', tc: 10 }), time: 0 }], host.id)
  expect(seeks[0]!.tc).toBe(10)
})

test('a timed game against the stand-in: the clock shows, my time runs out, I lose on time', async ($, on) => {
  const { clock, played } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'tc1' })).toBeDefined()
  expect(await ui.find({ key: 'tc10' })).toBeDefined()
  await ui.press({ key: 'tc1' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /1 dakikalık/ })).toBeDefined()
  await ui.press({ key: 'quick' })
  await clock.settle()
  for (let i = 0; i < 8; i++) await clock.advance(1500)
  expect(await ui.find({ key: 'resign' })).toBeDefined()
  // Each bar holds its clock, a surface module of its own, at 1:00.
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('clock.tsx')
  expect(drawn).toContain('"ms":60000')

  let mine = await ui.find({ type: 'Text', text: /^Sıra sende/ })
  for (let i = 0; i < 10 && !mine; i++) {
    await clock.advance(1000)
    mine = await ui.find({ type: 'Text', text: /^Sıra sende/ })
  }
  expect(mine).toBeDefined()
  const white = !(await ui.find({ type: 'Text', text: /^1\. / }))
  await drag(ui, white ? 'e2' : 'e7', white ? 'e4' : 'e5', white)
  await clock.settle()
  // A one-minute stand-in answers quickly.
  for (let i = 0; i < 4 && !(await ui.find({ type: 'Text', text: /^Sıra sende/ })); i++) await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /^Sıra sende/ })).toBeDefined()
  // Now I sit on my hands for a minute.
  for (let i = 0; i < 62; i++) await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /Kaybettin/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /süren bitti/ })).toBeDefined()
  expect(played).toContain('sounds/packs/A/lose.wav')
  // The result card lies over the board: the loss, how, both players, the rating change.
  const over = JSON.stringify(await ui.drawn())
  expect(over).toContain('Kaybettin')
  expect(over).toContain('Süren bitti')
  expect(over).toContain('#D45545')
  expect(over).toContain('1 dakika')
  expect(over).toMatch(/−\d+/)
  // A click on the board puts it away to show the position, another brings it back.
  await ui.post({ t: 'tap' }, { in: 'board' })
  await clock.settle()
  expect(JSON.stringify(await ui.drawn())).not.toContain('Süren bitti')
  await ui.post({ t: 'tap' }, { in: 'board' })
  await clock.settle()
  expect(JSON.stringify(await ui.drawn())).toContain('Süren bitti')
  await ui.unmount()
})

test('the clock module draws its time, counts down while it runs and redraws only when the text changes', () => {
  let state: number | undefined
  let sets = 0
  const timers: (() => void)[] = []
  const surface = {
    elements: { Box: 'Box', Text: 'Text' },
    get state() { return state },
    setState: (v: number) => { state = v; sets++ },
    every: (_ms: number, fn: () => void) => { timers.push(fn) },
  }
  const draw = (props: { ms: number; running: boolean; since: number }) =>
    JSON.stringify((Clock as unknown as (p: typeof props, s: typeof surface) => unknown)(props, surface))
  expect(draw({ ms: 300_000, running: false, since: 0 })).toContain('5:00')
  expect(timers.length).toBe(1)
  sets = 0
  // A still clock never asks to be drawn again.
  for (let i = 0; i < 20; i++) timers[0]!()
  expect(sets).toBe(0)
  // A running one, started 3.2 s ago, shows the time left.
  const since = Date.now() - 3200
  expect(draw({ ms: 60_000, running: true, since })).toContain('0:57')
  timers[0]!()
  expect(sets).toBe(0)
  expect(draw({ ms: 8_000, running: true, since: Date.now() })).toContain('#C0392B')
})

test('the nick is changed from the lobby, and an account moves to another computer by its code', async ($, on) => {
  const { clock } = world(on)
  const copied: string[] = []
  on('ui.copy', (_, e) => {
    copied.push(String((e as { text?: unknown }).text ?? ''))
    return { value: { copied: true } }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The lobby says where the name is changed.
  await ui.press({ key: 'rename' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Hesap$/ })).toBeDefined()
  // A name the leaderboard would refuse is refused here, with the reason.
  await ui.input({ key: 'nick', text: 'iki kelime' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /boşluk/ })).toBeDefined()
  await ui.input({ key: 'nick', text: 'Ayşe.G' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Ayşe\.G · puan 1200/ })).toBeDefined()

  // The account code: copied, and it reads back as this account.
  await ui.press({ key: 'account-copy' })
  await clock.settle()
  expect(copied[0]).toMatch(/^SC1-/)
  // This install's own code reads back whole, with its real ids.
  expect(readAccountCode(copied[0]!)).toMatchObject({ nick: 'Ayşe.G', rating: 1200 })

  // Another computer's account is pasted: nothing changes before the yes.
  const other = makeAccountCode({ uid: 'zzzz1111yyyy2222xxxx3333', secret: 'k9j8h7g6f5d4s3a2p1o0i9u8', nick: 'evdeki_ayse', rating: 1450, games: 80, wins: 50, losses: 25, draws: 5 })
  await ui.input({ key: 'account-paste', text: 'yanlış bir şey' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /hesap kodu değil/ })).toBeDefined()
  await ui.input({ key: 'account-paste', text: other })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Ayşe\.G · puan 1200/ })).toBeDefined()
  expect(await ui.find({ key: 'account-yes' })).toBeDefined()
  await ui.press({ key: 'account-yes' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^evdeki_ayse · puan 1450 · 50G 25M 5B/ })).toBeDefined()
  // Its code is now the one copied: the same id, so the same leaderboard row.
  await ui.press({ key: 'account-copy' })
  await clock.settle()
  expect(copied[1]).toBe(other)
  // The account it replaced can be gone back to.
  await ui.press({ key: 'account-back' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Ayşe\.G · puan 1200/ })).toBeDefined()
  await ui.unmount()
})

test('the board layer answers the hand at once: pressed, beneath, landed', () => {
  let state: unknown
  let listener: ((ev: Record<string, unknown>) => void) | null = null
  const posts: unknown[] = []
  const surface = {
    elements: { Box: 'Box' },
    columns: 80,
    rows: 40,
    get state() { return state },
    setState: (v: unknown) => { state = v },
    onPointer: (fn: (ev: Record<string, unknown>) => void) => { listener = fn; return () => undefined },
    every: () => () => undefined,
    post: (d: unknown) => { posts.push(d) },
  }
  // A white piece on display square 52 (e2 for white), the rest empty.
  const own = '0'.repeat(52) + '1' + '0'.repeat(11)
  const draw = (props: Record<string, unknown>) =>
    JSON.stringify((Overlay as unknown as (p: unknown, s: unknown) => unknown)({ interactive: true, k: 10, m: 5, sel: -1, holding: false, own, ply: 0, ...props }, surface))
  const yellow = (tree: string) => tree.split('"borderColor":"#F6F669"').length - 1
  const at = (i: number) => ({ x: (i % 8) * 10 + 5, y: Math.floor(i / 8) * 5 + 2 })
  draw({})
  // Pressed: the square is framed in this very drawing, before the board answers.
  listener!({ type: 'down', button: 'left', ...at(52) })
  let tree = draw({})
  expect(yellow(tree)).toBe(1)
  // Framed, never filled: the piece beneath stays in view.
  expect(tree).not.toContain('backgroundColor')
  expect(posts.at(-1)).toMatchObject({ t: 'down', i: 52 })
  // The board has drawn the selection: the layer's own frame goes.
  expect(yellow(draw({ sel: 52, holding: true }))).toBe(0)
  // Held over another square: that square is framed.
  listener!({ type: 'move', ...at(36) })
  tree = draw({ sel: 52, holding: true })
  expect(tree).toContain('"borderColor":"#FFFFFF"')
  // Dropped: both squares framed at once, while the board still shows the
  // piece held or not yet picked up.
  listener!({ type: 'up', ...at(36) })
  expect(yellow(draw({ sel: 52, holding: true }))).toBe(2)
  expect(yellow(draw({ sel: -1, holding: false }))).toBe(2)
  expect(posts.at(-1)).toMatchObject({ t: 'up', i: 36, from: 52 })
  // The move is on the board: the frames go.
  expect(yellow(draw({ sel: -1, interactive: false, ply: 1 }))).toBe(0)
  // A press on a square with no piece of mine, after one was selected: the
  // second click of a click-click move, framed at once too; its release
  // sends nothing more.
  draw({ sel: 52, ply: 2 })
  const sent = posts.length
  listener!({ type: 'down', button: 'left', ...at(44) })
  expect(yellow(draw({ sel: 52, ply: 2 }))).toBe(2)
  listener!({ type: 'up', ...at(44) })
  expect(posts.length).toBe(sent + 1)
})

test('in English, every screen speaks English: lobby, settings, account, leaderboard, a room, a game and its end', async ($, on) => {
  const { clock } = world(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The words of the Turkish screens; none may be left once English is chosen.
  const TURKISH = /(^|[^\p{L}])(Sıra|sende|Rakip|rakip|Ayarlar|Hesap|Kaydet|Vazgeç|Devam|Katıl|Lobi|puan|Yenile|Geri|Tema|Taşlar|Ses|Efektler|açık|kapalı|Kaybettin|Kazandın|Berabere|teslim|Teslim|Rövanş|dakika|dakikalık|Süresiz|tıkla|Hızlı|Arkadaşla|Sıralama|düşünüyor|Beyaz|Siyah|Çık|Terfi|oyuncular|Yükleniyor|odasına|kopyala|Takma|karakter|eşleş|dk|bitti)(?=$|[^\p{L}])/u
  const check = async (where: string) => {
    const tree = JSON.stringify(await ui.drawn()).replace(/Türkçe/g, '')
    const hit = tree.match(TURKISH)
    expect(hit ? `${where}: ${hit[2]}` : null).toBe(null)
  }
  // One press in the lobby, and the mod speaks English from then on.
  await ui.press({ key: 'lang' })
  await clock.settle()
  expect(await ui.find({ key: 'quick' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /closest-rated/ })).toBeDefined()
  await check('lobby')
  await ui.press({ key: 'settings' })
  await clock.settle()
  await check('settings')
  await ui.input({ key: 'nick', text: 'ab' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /at least 3/ })).toBeDefined()
  await ui.input({ key: 'account-paste', text: 'nope' })
  await clock.settle()
  await check('account error')
  await ui.press({ key: 'back' })
  await clock.settle()
  await ui.press({ key: 'leaders' })
  await clock.settle()
  await check('leaderboard')
  await ui.press({ key: 'back-leaders' })
  await clock.settle()
  await ui.press({ key: 'private' })
  await clock.settle()
  await check('private room')
  await ui.press({ key: 'cancel' })
  await clock.settle()
  // A game: the bars, the status, the buttons; then resigned, the result card.
  await ui.press({ key: 'tc1' })
  await clock.settle()
  await ui.press({ key: 'quick' })
  await clock.settle()
  for (let i = 0; i < 8 && !(await ui.find({ key: 'resign' })); i++) await clock.advance(1500)
  expect(await ui.find({ key: 'resign' })).toBeDefined()
  await check('game')
  await ui.press({ key: 'resign' })
  await clock.settle()
  expect(JSON.stringify(await ui.drawn())).toContain('You lost')
  await check('result')
  // And back to Turkish from the settings.
  await ui.press({ key: 'lobby' })
  await clock.settle()
  await ui.press({ key: 'settings' })
  await clock.settle()
  await ui.press({ key: 'lang-tr' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Ayarlar$/ })).toBeDefined()
  await ui.unmount()
})

test('a new player meets the mod in English', async ($, on) => {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  mock.store(on, {})
  on('command.register', () => ({ value: { command: 'chess' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('audio.play', () => ({ value: undefined }))
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /closest-rated/ })).toBeDefined()
  // The lobby offers Turkish in one press.
  await ui.press({ key: 'lang' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /dakikalık/ })).toBeDefined()
  await ui.unmount()
})
