import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Mounted as MountedOf } from 'claude-code/testing'
import { tallSquareSvg } from '../hooks/svgboard.ts'
import { SOUND_PACKS, THEMES, cleanSettings } from '../hooks/style.ts'
import { SOUNDS, soundAsset, soundOfSan } from '../hooks/sounds.ts'
import { materialOf, replay } from '../hooks/chess.ts'
import { moveLines } from '../hooks/movelist.ts'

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
  mock.store(on, stored)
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
  expect(sent.some(s => s.method === 'POST' && /claudechess-lobby-v1$/.test(s.url) && s.body.includes('"seek"'))).toBe(true)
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
  expect(sent.some(s => s.url.endsWith(`claudechess-room-${code!.text.toLowerCase()}`) && s.body.includes('"open"'))).toBe(true)
  // A private room never falls back to a bot.
  for (let i = 0; i < 15; i++) await clock.advance(3000)
  expect(await ui.find({ key: 'resign' })).toBeUndefined()
  await ui.unmount()
})

test('quick match finds a waiting human, joins, and plays over the relay', async ($, on) => {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  // The waiting player is this person's other session on the same machine:
  // the shared store even holds its id. This session must not reuse it.
  mock.store(on, { profile: { id: 'opp000000001', nick: 'omer', rating: 1300, games: 3, wins: 2, losses: 1, draws: 0 } })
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
  const ROOM = 'claudechess-room-zzzz22'
  post(ROOM, { v: 1, t: 'open', p: OPP, nick: 'selin_06', r: 1260 })
  post('claudechess-lobby-v1', { v: 1, t: 'seek', p: OPP, nick: 'selin_06', r: 1260, room: 'ZZZZ22' })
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
  expect(topics['claudechess-lobby-v1']!.some(x => x.message.includes('"gone"') && x.message.includes('ZZZZ22'))).toBe(true)
  expect(await ui.find({ type: 'Text', text: /selin_06/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1\. d4/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Sıra sende/ })).toBeDefined()

  // My reply goes out on the room topic with the right ply.
  await drag(ui, 'd7', 'd5', false)
  await clock.settle()
  const mine = topics[ROOM]!.map(x => x.message).filter(m => m.includes('"move"') && m.includes(myId))
  expect(mine).toEqual([JSON.stringify({ v: 1, t: 'move', p: myId, g: 0, n: 1, m: 'd7d5' })])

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
  expect(cleanSettings({ theme: 'neon', pieces: 'harf', sound: false, anim: true })).toEqual({ theme: 'neon', pieces: 'harf', sound: false, pack: 'A', anim: true })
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
