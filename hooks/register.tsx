import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Leader, Profile, Settings, Ui } from '../types'
import { type Side, legalMoves, materialOf, replay, sqName } from './chess.ts'
import { moveLines, pairWidth } from './movelist.ts'
import { PIECE_SETS, SOUND_PACKS, THEMES, cleanSettings, inkOf } from './style.ts'
import { type Sound, soundAsset, soundOfSan } from './sounds.ts'
import { floatingPieceSvg, resultCardSvg, squareColor, squareSvg, tallSquareSvg } from './svgboard.ts'
import { chooseMove, makeBotProfile, searchBudget, shouldResign, thinkTime } from './bot.ts'
import { makeAccountCode, nickProblem, readAccountCode } from './account.ts'
import { L, getLang, nameOf, record, setLang } from './i18n.ts'
import {
  type Msg, type Room,
  LOBBY_TOPIC, TIME_CONTROLS, applyMsg, clockState, elo, fixRoom, formatClock, gameState, isCode, makeCode, makeId,
  moverOf, mySide, newRoom, normalizeCode, openSeeks, opponent, parseMsg, parseNtfyLine, topicOf,
} from './room.ts'

type $ = EngineInterface

const PANE = 'claude-chess'
const NTFY = 'https://ntfy.sh'
// The leaderboard: server/leaderboard.js, run by the mod's author.
const LEADERS = 'http://80.208.221.194:8787'
// How long a quick match looks for a person before a stand-in sits down:
// a few seconds, as any search takes.
const SEEK_MIN_MS = 4000
const SEEK_SPREAD_MS = 5000
// How far a waiting person's rating may be from yours to be paired.
const MATCH_RANGE = 300
const JOIN_WAIT_MS = 10_000
const KEEP_ROOM_MS = 11 * 60 * 60 * 1000

const roomAtom = atom({ plugin: 'sidechess', key: 'room' } as const, null, { shape: 'room-1' })
const UI0: Ui = { selected: -1, promo: null, busy: '', error: '', resumable: null, view: 'lobby', leaders: [], leadersState: 'idle', leaderMe: null }
const uiAtom = atom({ plugin: 'sidechess', key: 'ui' } as const, UI0, { shape: 'ui-2' })
const settingsAtom = atom({ plugin: 'sidechess', key: 'settings' } as const, cleanSettings(null), { shape: 'settings-2' })
const profileAtom = atom({ plugin: 'sidechess', key: 'profile' } as const, null, { shape: 'profile-1' })

// Module variables are only bookkeeping for timers; a reload starts them
// over and session.start picks the work up again from $.state.
let loopToken = 0
let botToken = 0
let botPending = false
let flagToken = 0
// The live connection to the room's topic (see streamRoom).
let streamToken = 0
let streamCode = ''
let streamLive = false
// When the stream last said anything (ntfy sends a keepalive every 45 s).
let streamHeard = 0
// Relay messages already applied, by id: the stream and the poll may both bring one.
const seenIds = new Set<string>()
// Network rounds run one after another, never two at once.
let tickChain: Promise<unknown> = Promise.resolve()


// ---------- profile ----------

async function loadProfile($: $): Promise<Profile> {
  const have = await read($, profileAtom)
  if (have) return have
  // Nick, rating and stats are shared by every session; the player id is this
  // session's own, so two sessions on one machine can play each other.
  const stored = (await $.store.get('profile')) as Partial<Profile> | undefined
  const p: Profile = {
    nick: `oyuncu_${Math.floor(1000 + Math.random() * 9000)}`, rating: 1200, games: 0, wins: 0, losses: 0, draws: 0,
    ...(stored && typeof stored.nick === 'string' ? stored : {}),
    id: makeId(),
  }
  await update($, profileAtom, () => p)
  await storeProfile($, p)
  return p
}

async function storeProfile($: $, p: Profile) {
  const { id: _id, ...shared } = p
  await $.store.set('profile', shared)
}

async function saveProfile($: $, change: (p: Profile) => Profile) {
  // Stats written by another session meanwhile count too.
  const stored = (await $.store.get('profile')) as Partial<Profile> | undefined
  const base = { ...(await loadProfile($)), ...(stored && typeof stored.rating === 'number' ? stored : {}) }
  const p = change({ ...base, id: (await loadProfile($)).id })
  await update($, profileAtom, () => p)
  await storeProfile($, p)
}

// ---------- the account ----------

async function setNick($: $, raw: string) {
  const problem = nickProblem(raw)
  if (problem) {
    await setUi($, { error: problem })
    return
  }
  const nick = raw.trim()
  await saveProfile($, p => ({ ...p, nick }))
  await setUi($, { error: '' })
  $.ui.toast(L(`♟ Takma adın artık ${nick}.`, `♟ Your nick is now ${nick}.`))
}

async function accountCode($: $): Promise<string> {
  const p = await loadProfile($)
  const a = await auth($)
  return makeAccountCode({ uid: a.uid, secret: a.secret, nick: p.nick, rating: p.rating, games: p.games, wins: p.wins, losses: p.losses, draws: p.draws })
}

/** A code was pasted: shown for a yes before anything changes. */
async function askAccount($: $, raw: string) {
  const a = readAccountCode(raw)
  if (!a) {
    await setUi($, { pendingCode: '', error: L('Bu bir hesap kodu değil ya da eksik kopyalanmış. Kodu "SC1-" ile başlayan tek satır olarak yapıştır.', 'This is not an account code, or part of it is missing. Paste it as one line starting with "SC1-".') })
    return
  }
  if (a.uid === (await auth($)).uid) {
    await setUi($, { pendingCode: '', error: L('Bu zaten şu anki hesabın.', 'This is already your account.') })
    return
  }
  await setUi($, { pendingCode: raw.replace(/\s+/g, ''), error: '' })
}

/** Becomes the pasted account; the one it replaces is kept to go back to. */
async function useAccount($: $, code: string) {
  const a = readAccountCode(code)
  if (!a) return
  const before = await loadProfile($)
  const { id: _id, ...profile } = before
  await $.store.set('accountBackup', { auth: await auth($), profile })
  await $.store.set('auth', { uid: a.uid, secret: a.secret })
  await saveProfile($, p => ({ ...p, nick: a.nick, rating: a.rating, games: a.games, wins: a.wins, losses: a.losses, draws: a.draws }))
  await setUi($, { pendingCode: '', error: '', hasBackup: true, leaderMe: null, leaders: [], leadersState: 'idle' })
  $.ui.toast(L(`♟ ${a.nick} hesabına geçildi.`, `♟ Switched to ${a.nick}'s account.`))
}

async function restoreAccount($: $) {
  const b = (await $.store.get('accountBackup')) as { auth?: { uid?: unknown; secret?: unknown }; profile?: Partial<Profile> } | undefined
  if (!b?.auth || typeof b.auth.uid !== 'string' || typeof b.auth.secret !== 'string' || !b.profile || typeof b.profile.nick !== 'string') return
  const prof = b.profile
  await $.store.set('auth', { uid: b.auth.uid, secret: b.auth.secret })
  await saveProfile($, p => ({ ...p, ...prof, id: p.id }))
  await $.store.set('accountBackup', null)
  await setUi($, { hasBackup: false, error: '', leaderMe: null, leaders: [], leadersState: 'idle' })
  $.ui.toast(L(`♟ Önceki hesaba (${prof.nick}) dönüldü.`, `♟ Back to your previous account (${prof.nick}).`))
}

// ---------- settings and sound ----------

const nextOf = <T,>(all: T[], now: T): T => all[(all.indexOf(now) + 1) % all.length] ?? now

async function saveSettings($: $, change: Partial<Settings>) {
  const next = await update($, settingsAtom, s => cleanSettings({ ...s, ...change }))
  setLang(cleanSettings(next).lang)
  await $.store.set('settings', next)
}

/** A pack chosen in the settings: kept, and heard at once. */
async function choosePack($: $, pack: Settings['pack']) {
  await saveSettings($, { pack })
  await sfx($, 'move', pack)
}

// On Windows the engine plays no clip in the app, so a small PowerShell
// player started once plays them: it reads the queue file and plays the newest.
let player: { queue: string } | 'none' | null = null
let soundSeq = 0

async function startPlayer($: $) {
  if (player) return
  player = 'none'
  try {
    const info = await $.session.info()
    if (info.platform !== 'windows') return
    const env = await $.process.hookEnv()
    const root = env.CLAUDE_PLUGIN_ROOT
    if (!root) return
    const queue = `${env.CLAUDE_PLUGIN_DATA || root}/sound-queue.txt`
    await $.fs.write(queue, '0 none')
    const me = { queue }
    player = me
    void (async () => {
      try {
        const child = $.process.spawn({
          argv: ['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', `${root}/sounds/player.ps1`, queue],
        })
        for await (const piece of child) void piece
      } catch {
        // no player: no sound
      }
      if (player === me) player = null
    })()
  } catch {
    player = null
  }
}

async function sfx($: $, name: Sound, only?: Settings['pack']) {
  const settings = cleanSettings(await read($, settingsAtom))
  if (!settings.sound) return
  // Only the default pack has a sound for a wrong drop.
  const pack = name === 'illegal' ? 'A' : (only ?? settings.pack)
  if (!player) await startPlayer($)
  if (player && player !== 'none') {
    // The Windows player has every pack loaded; the line names pack and sound.
    soundSeq++
    await $.fs.write(player.queue, `${soundSeq} ${pack}/${name}`).catch(() => undefined)
    return
  }
  // Where nothing can play a clip, there is simply no sound.
  void $.audio.play({ asset: soundAsset(pack, name) }).catch(() => undefined)
}

// What the last sound was for, so each move, start and result sounds once.
// When a move or a result was first drawn, so its animation plays once
// rather than on every redraw.

let heard: { code: string; game: number; plies: number; over: boolean; seated: boolean } | null = null

async function soundFor($: $, room: Room | null) {
  if (!room) {
    heard = null
    return
  }
  const gs = gameState(room)
  const now = { code: room.code, game: room.game, plies: room.moves.length, over: gs.over, seated: opponent(room) !== null }
  const was = heard
  heard = now
  if (!was || was.code !== now.code) {
    if (now.seated && now.plies === 0) await sfx($, 'start')
    return
  }
  if (!was.seated && now.seated) return sfx($, 'start')
  if (was.game !== now.game) return sfx($, 'start')
  if (!was.over && now.over) {
    const side = mySide(room)
    return sfx($, gs.winner === null ? 'draw' : gs.winner === side ? 'win' : 'lose')
  }
  if (now.plies > was.plies) {
    return sfx($, soundOfSan(gs.sans[gs.sans.length - 1] ?? ''))
  }
}

// ---------- leaderboard ----------

/** This install's lasting id and the secret that proves it to the server. */
async function auth($: $): Promise<{ uid: string; secret: string }> {
  const have = (await $.store.get('auth')) as { uid?: unknown; secret?: unknown } | undefined
  if (have && typeof have.uid === 'string' && typeof have.secret === 'string') return { uid: have.uid, secret: have.secret }
  const made = { uid: makeId() + makeId(), secret: makeId() + makeId() + makeId() }
  await $.store.set('auth', made)
  return made
}

const isLeader = (x: unknown): x is Leader => {
  const o = x as Partial<Leader> | null
  return !!o && typeof o.nick === 'string' && typeof o.r === 'number' && typeof o.rank === 'number' && typeof o.g === 'number'
}

async function loadLeaders($: $) {
  await setUi($, { view: 'leaders', leadersState: 'loading', error: '' })
  try {
    const { uid } = await auth($)
    const res = await $.http.fetch(`${LEADERS}/v1/top?n=25&uid=${encodeURIComponent(uid)}`, { timeoutMs: 8000 })
    if (!res.ok) throw new Error(String(res.status))
    const data = JSON.parse(res.text) as { top?: unknown; me?: unknown }
    const top = Array.isArray(data.top) ? data.top.filter(isLeader).slice(0, 25) : []
    await setUi($, { leaders: top, leaderMe: isLeader(data.me) ? data.me : null, leadersState: 'done' })
  } catch {
    await setUi($, { leadersState: 'error' })
  }
}

/** Tells the server how an online game ended; it counts once both sides agree. */
async function reportResult($: $, room: Room, result: 'win' | 'loss' | 'draw') {
  if (room.mode !== 'online' || !room.host || !room.guest) return
  const { uid, secret } = await auth($)
  const profile = await loadProfile($)
  const key = `${room.code}:${room.game}:${[room.host.id, room.guest.id].sort().join(':')}`
  for (let i = 0; i < 3; i++) {
    try {
      const res = await $.http.fetch(`${LEADERS}/v1/result`, {
        method: 'POST',
        body: JSON.stringify({ key, uid, secret, nick: profile.nick, result }),
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 8000,
      })
      if (res.status < 500) return
    } catch {
      // try again
    }
    await $.clock.sleep(2000 * (i + 1))
  }
}

// ---------- room state ----------

// Saves go out one after another, behind the drawing: the board and the
// move's sound never wait for the disk.
let saving: Promise<unknown> = Promise.resolve()

async function setRoom($: $, room: Room | null) {
  const now = await $.clock.now()
  // A new turn starts the clock from now. A game brought back from storage
  // keeps its own start, so the time it was away is charged.
  const next = await update($, roomAtom, prev => {
    if (!room) return room
    const turned = prev ? prev.moves.length !== room.moves.length || prev.game !== room.game || prev.code !== room.code : !room.turnAt
    return turned ? { ...room, turnAt: now } : room
  })
  saving = saving.then(() => $.store.set('room', next ? { room: next, savedAt: now } : null)).catch(() => undefined)
}

/** Changes the view state; a change that changes nothing writes nothing, so
 * nothing is drawn again for it. */
async function setUi($: $, change: Partial<Ui>) {
  const now = await read($, uiAtom)
  if ((Object.keys(change) as (keyof Ui)[]).every(k => sameValue(now[k], change[k]))) return now
  return update($, uiAtom, u => ({ ...u, ...change }))
}

const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || (a == null && b == null) || (a != null && b != null && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

// ---------- network ----------

async function publish($: $, topic: string, body: object, tries = 3): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await $.http.fetch(`${NTFY}/${topic}`, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'text/plain' },
        timeoutMs: 10_000,
      })
      if (res.ok) return true
    } catch {
      // try again
    }
    if (i < tries - 1) await $.clock.sleep(800 * (i + 1))
  }
  return false
}

async function poll($: $, topic: string, since: string) {
  const res = await $.http.fetch(`${NTFY}/${topic}/json?poll=1&since=${encodeURIComponent(since)}`, { timeoutMs: 12_000 })
  if (!res.ok) return { status: res.status, lines: [] as { id: string; body: string; time: number }[] }
  const lines = res.text.split('\n').map(parseNtfyLine).filter(x => x !== null)
  return { status: res.status, lines }
}

// ---------- the loop ----------

function startLoop($: $, delay = 0) {
  loopToken++
  schedule($, loopToken, delay)
}

function stopLoop() {
  loopToken++
  streamToken++
  streamCode = ''
  streamLive = false
}

function runTick($: $, given?: NtfyLine[]): Promise<number> {
  const run = tickChain.then(() => tick($, given))
  tickChain = run.catch(() => 0)
  return run
}

type NtfyLine = { id: string; body: string; time: number }

/** Keeps a connection open to the room's topic: ntfy sends each message the
 * moment it is posted, so a move shows at once rather than at the next poll,
 * and one open request costs nothing of ntfy's request allowance. The poll
 * stays as the safety net. */
function ensureStream($: $, code: string) {
  if (streamCode === code) return
  streamCode = code
  const token = ++streamToken
  void streamRoom($, token, code).catch(() => {
    if (token === streamToken) streamLive = false
  })
}

async function streamRoom($: $, token: number, code: string) {
  let quick = 0
  while (token === streamToken && quick < 3) {
    const room = await read($, roomAtom)
    if (!room || room.mode !== 'online' || room.code !== code) break
    const opened = await $.clock.now()
    try {
      const feed = $.http.stream(`${NTFY}/${topicOf(code)}/json?since=${encodeURIComponent(room.cursor)}`, { timeoutMs: 110_000 })
      let buf = ''
      for await (const piece of feed) {
        if (token !== streamToken) break
        streamLive = true
        streamHeard = await $.clock.now()
        buf += piece.text ?? ''
        const parts = buf.split('\n')
        buf = parts.pop() ?? ''
        const lines = parts.map(parseNtfyLine).filter((x): x is NtfyLine => x !== null)
        if (lines.length) await runTick($, lines).catch(() => 0)
      }
    } catch {
      // ended by its timeout or the network: open it again
    }
    streamLive = false
    if (token !== streamToken) return
    // One that ends at once is no stream (an error, or a host that answers
    // in one piece): after three, the poll alone carries the room.
    quick = (await $.clock.now()) - opened < 5000 ? quick + 1 : 0
    await $.clock.sleep(quick ? 1500 * quick : 300)
  }
}

function schedule($: $, token: number, ms: number) {
  $.clock.after(ms, () => {
    if (token !== loopToken) return
    void runTick($)
      .catch(() => 8000)
      .then(next => {
        if (token === loopToken && next > 0) schedule($, token, next)
      })
  })
}

/** One round of network work, on what the poll brings or the lines the
 * stream gave; answers the ms until the next poll, 0 to stop. */
async function tick($: $, given?: NtfyLine[]): Promise<number> {
  const room = await read($, roomAtom)
  if (!room || room.mode !== 'online') return 0
  const me = room.me
  if (room.code) ensureStream($, room.code)
  const { status, lines: all } = given ? { status: 200, lines: given } : await poll($, topicOf(room.code), room.cursor)
  const lines = all.filter(l => !seenIds.has(l.id))
  for (const l of lines) seenIds.add(l.id)
  if (seenIds.size > 600) for (const id of [...seenIds].slice(0, 300)) seenIds.delete(id)
  const now = await $.clock.now()
  if (status === 429) {
    await setUi($, { error: BUSY() })
    return 30_000
  }
  if (status === 200) {
    const ui = await read($, uiAtom)
    if (ui.error === BUSY()) await setUi($, { error: '' })
  }
  // Applied to the value as it stands now, so a move made during the poll stays.
  let start: Msg | null = null
  const next = await update($, roomAtom, r => {
    if (!r || r.code !== room.code || r.mode !== 'online') return r
    let x = r
    const joins: Msg[] = []
    for (const line of lines) {
      const msg = parseMsg(line.body)
      if (msg) {
        if (msg.t === 'join') joins.push(msg)
        x = applyMsg(x, msg)
      }
    }
    const last = all[all.length - 1]
    if (last && x.cursor !== last.id) x = { ...x, cursor: last.id }
    // A move came: the turn, and its clock, start now.
    if (x.moves.length !== r.moves.length || x.game !== r.game) x = { ...x, turnAt: now }
    // The host lets in the first one who knocks.
    start = null
    const knock = joins.find(j => j.p !== me)
    if (x.host?.id === me && !x.guest && knock && knock.t === 'join') {
      start = { v: 1, t: 'start', p: me, guest: { id: knock.p, nick: knock.nick, r: knock.r } }
      x = applyMsg(x, start)
    }
    return x
  })
  if (!next || next.code !== room.code || next.mode !== 'online') return 0
  await $.store.set('room', { room: next, savedAt: await $.clock.now() })
  if (start) {
    await publish($, topicOf(next.code), start)
    if (next.isPublic) await publish($, LOBBY_TOPIC, { v: 1, t: 'gone', room: next.code })
  }

  // Matched?
  if (!room.guest && next.guest) {
    if (next.guest.id === me || next.host?.id === me) {
      const opp = opponent(next)
      await setUi($, { busy: '', error: '' })
      $.ui.toast(L(`♟ Rakip bulundu: ${opp?.nick} (${opp?.r})`, `♟ Opponent found: ${opp?.nick} (${opp?.r})`))
      await sfx($, 'found')
    } else {
      // Someone else got the seat: look again.
      await quickMatch($, true)
      return 0
    }
  }
  // Nobody came.
  if (!next.guest && next.seekUntil && (await $.clock.now()) > next.seekUntil) {
    if (next.host?.id === me && next.isPublic) {
      await publish($, LOBBY_TOPIC, { v: 1, t: 'gone', room: next.code })
      await startBotGame($, next)
      return 0
    }
    if (next.host?.id !== me && next.isPublic) {
      await quickMatch($, true)
      return 0
    }
    if (next.host?.id !== me) {
      await setRoom($, null)
      await setUi($, { busy: '', error: L('Oda yanıt vermedi. Kodu kontrol et.', 'The room did not answer. Check the code.') })
      return 0
    }
  }
  // The opponent moved, resigned or left.
  const before = gameState(room)
  const gs = gameState(next)
  const side = mySide(next)
  if (next.game === room.game && next.moves.length > room.moves.length && side && gs.pos.turn === side && !gs.over) {
    $.ui.toast(L(`♟ ${opponent(next)?.nick}: ${gs.sans[gs.sans.length - 1]} — sıra sende`, `♟ ${opponent(next)?.nick}: ${gs.sans[gs.sans.length - 1]} — your move`))
  }
  if (!before.over && gs.over && (gs.reason === 'resign' || gs.reason === 'left') && gs.winner === side) {
    $.ui.toast(`♟ ${opponent(next)?.nick} ${gs.reason === 'left' ? L('oyundan ayrıldı', 'left the game') : L('teslim oldu', 'resigned')}.`)
  }
  if (!before.over && gs.over && gs.reason === 'time') {
    $.ui.toast(next.flagged === side ? L('♟ Süren bitti.', '♟ You ran out of time.') : L(`♟ ${opponent(next)?.nick} süresi bitti.`, `♟ ${opponent(next)?.nick} ran out of time.`))
  }
  // Messages that failed to go out earlier go now.
  const queued = (await read($, roomAtom))?.outbox ?? []
  if (queued.length) {
    const left: string[] = []
    for (const body of queued) {
      const parsed: unknown = JSON.parse(body)
      if (!(await publish($, topicOf(next.code), parsed as object, 1))) left.push(body)
    }
    await update($, roomAtom, r => (r && r.code === next.code ? { ...r, outbox: left } : r))
    await setUi($, { error: left.length ? L('Hamle gönderilemedi, tekrar deneniyor…', 'The move did not go through, trying again…') : '' })
  }
  await afterChange($)
  // ntfy.sh refills one request per 5 s per IP (60 in the bucket): stay under it.
  if (!next.guest) {
    return next.isPublic ? 1500 : 6000
  }
  if (gs.over) return next.left ? 0 : 20_000
  // With the stream open the poll is only the safety net.
  if (streamLive && now - streamHeard < 60_000) return 20_000
  return gs.pos.turn === side ? 15_000 : 5000
}

// ---------- after any change: rating, bot, status line ----------

async function afterChange($: $) {
  const room = await read($, roomAtom)
  await soundFor($, room)
  if (!room) {
    $.ui.status(undefined)
    return
  }
  const gs = gameState(room)
  const side = mySide(room)
  const opp = opponent(room)
  let claimed = false
  if (gs.over && !room.rated && opp && side) {
    const score = gs.winner === null ? 0.5 : gs.winner === side ? 1 : 0
    const before = await loadProfile($)
    const delta = elo(before.rating, opp.r, score, before.games) - before.rating
    await update($, roomAtom, r => {
      claimed = false
      if (!r || r.rated || r.game !== room.game || r.code !== room.code) return r
      claimed = true
      return { ...r, rated: true, delta }
    })
  }
  if (claimed && opp && side) {
    const score = gs.winner === null ? 0.5 : gs.winner === side ? 1 : 0
    void reportResult($, room, score === 1 ? 'win' : score === 0 ? 'loss' : 'draw')
    await saveProfile($, p => ({
      ...p,
      rating: elo(p.rating, opp.r, score, p.games),
      games: p.games + 1,
      wins: p.wins + (score === 1 ? 1 : 0),
      losses: p.losses + (score === 0 ? 1 : 0),
      draws: p.draws + (score === 0.5 ? 1 : 0),
    }))
  }
  if (!opp) $.ui.status(L('♟ rakip aranıyor…', '♟ looking for an opponent…'))
  else if (gs.over) $.ui.status(undefined)
  else $.ui.status(gs.pos.turn === side ? L('♟ sıra sende', '♟ your move') : L(`♟ ${opp.nick} düşünüyor`, `♟ ${opp.nick} is thinking`))
  if (room.mode === 'bot') scheduleBot($)
  await armFlag($)
}

// ---------- the clock ----------

/** How long past a clock's end its flag is waited for: the opponent's own
 * client says it first; mine says it for them after a moment of network. */
// Longer than the slowest delivery (a client with no stream polls every 5 s),
// so nobody loses a move that was on its way.
const graceOf = (room: Room, s: Side) => (room.mode === 'online' && s !== mySide(room) ? 8000 : 0)

/** Sets the timer that ends the game when the running clock runs out. */
async function armFlag($: $) {
  const token = ++flagToken
  const room = await read($, roomAtom)
  if (!room || !room.tc) return
  const cs = clockState(room)
  const s = cs.running
  if (!s) return
  const due = cs.since + cs[s] + graceOf(room, s) - (await $.clock.now())
  $.clock.after(Math.max(0, due) + 20, () => {
    if (token === flagToken) void checkFlag($).catch(() => undefined)
  })
}

/** The running clock is out: says so. Online the flag goes over the relay
 * and counts when it comes back, so both sides end the game alike. */
async function checkFlag($: $) {
  const room = await read($, roomAtom)
  if (!room || !room.tc) return
  const cs = clockState(room)
  const s = cs.running
  if (!s) return
  if ((await $.clock.now()) < cs.since + cs[s] + graceOf(room, s)) {
    await armFlag($)
    return
  }
  const msg: Msg = { v: 1, t: 'flag', p: room.me, g: room.game, n: room.moves.length, s }
  if (room.mode === 'online') {
    await publish($, topicOf(room.code), msg)
    startLoop($, 300)
  } else {
    await localMsg($, msg)
  }
}

/** What `s` has left right now. */
async function timeLeft($: $, room: Room, s: Side): Promise<number> {
  const cs = clockState(room)
  return cs.running === s ? cs[s] - ((await $.clock.now()) - cs.since) : cs[s]
}

// ---------- the bot ----------

function scheduleBot($: $) {
  void (async () => {
    const room = await read($, roomAtom)
    if (!room || room.mode !== 'bot' || !room.bot || botPending) return
    const gs = gameState(room)
    const side = mySide(room)
    if (gs.over) {
      // A rematch the person asked for: the bot answers.
      if (room.votes.includes(room.me) && !room.votes.includes('bot')) {
        botPending = true
        const token = ++botToken
        $.clock.after(1500 + Math.random() * 2500, () => {
          botPending = false
          if (token !== botToken) return
          void localMsg($, { v: 1, t: 'rematch', p: 'bot', g: room.game })
        })
      }
      return
    }
    if (!side || gs.pos.turn === side) return
    botPending = true
    const token = ++botToken
    // A human's pace, quicker the shorter the game, and never past its clock.
    const legal = legalMoves(gs.pos)
    // Taking back what was just taken, or the only move there is, goes fast.
    const last = gs.last
    const quick = legal.length === 1 || (!!last && !!room.moves.length && gs.sans[gs.sans.length - 1]?.includes('x') === true && legal.some(m => m.to === last.to && !!m.captured))
    let wait = thinkTime(room.moves.length, legal.length, Math.random, room.tc || 5, quick)
    if (room.tc) wait = Math.min(wait, Math.max(150, (await timeLeft($, room, gs.pos.turn)) / 25))
    // A moment first, so the move just made is drawn and heard; then the
    // search, held to its budget; then the rest of the thinking time.
    $.clock.after(60, () => {
      void (async () => {
        const fresh = async () => {
          const now = await read($, roomAtom)
          return token === botToken && now && now.mode === 'bot' && now.bot && now.game === room.game && now.moves.length === room.moves.length ? now : null
        }
        const now = await fresh()
        if (!now?.bot) {
          botPending = false
          return
        }
        const pos = gameState(now).pos
        const began = Date.now()
        const choice = chooseMove(pos, now.bot, Math.random, searchBudget(now.tc || 5))
        await $.clock.sleep(Math.max(0, wait - 60 - (Date.now() - began)))
        botPending = false
        if (!choice || !(await fresh())) return
        if (shouldResign(choice.eval, now.moves.length)) {
          $.ui.toast(L(`♟ ${now.bot.nick} teslim oldu.`, `♟ ${now.bot.nick} resigned.`))
          await localMsg($, { v: 1, t: 'resign', p: 'bot', g: now.game })
          return
        }
        const mv: Extract<Msg, { t: 'move' }> = { v: 1, t: 'move', p: 'bot', g: now.game, n: now.moves.length, m: choice.uci }
        if (now.tc) mv.c = Math.max(0, Math.round(await timeLeft($, now, pos.turn)))
        await localMsg($, mv)
      })().catch(() => {
        // Unloaded while thinking: the move is simply not made.
        botPending = false
      })
    })
  })().catch(() => undefined)
}

async function localMsg($: $, msg: Msg) {
  const room = await read($, roomAtom)
  if (!room) return
  await setRoom($, applyMsg(room, msg))
  await afterChange($)
}

async function startBotGame($: $, from: Room) {
  const profile = await loadProfile($)
  const bot = makeBotProfile(profile.rating)
  const room = newRoom({
    mode: 'bot',
    me: profile.id,
    host: { id: profile.id, nick: profile.nick, r: profile.rating },
    guest: { id: 'bot', nick: bot.nick, r: bot.rating },
    bot,
    flip: Math.random() < 0.5 ? 0 : 1,
    isPublic: true,
    cursor: from.cursor,
    tc: from.tc || cleanSettings(await read($, settingsAtom)).tc,
  })
  botToken++
  botPending = false
  stopLoop()
  await setRoom($, room)
  await setUi($, { busy: '', error: '', selected: -1, promo: null })
  $.ui.toast(L(`♟ Rakip bulundu: ${bot.nick} (${bot.rating})`, `♟ Opponent found: ${bot.nick} (${bot.rating})`))
  await sfx($, 'found')
  await afterChange($)
}

// ---------- actions ----------

async function quickMatch($: $, again = false) {
  const profile = await loadProfile($)
  const tc = cleanSettings(await read($, settingsAtom)).tc
  await setUi($, { busy: L('Rakip aranıyor…', 'Looking for an opponent…'), error: '', selected: -1, promo: null })
  let seeks: ReturnType<typeof openSeeks> = []
  try {
    // ntfy keeps only the last 40 s for us: older seeks are long gone.
    const { lines } = await poll($, LOBBY_TOPIC, '40s')
    seeks = openSeeks(lines, profile.id)
  } catch {
    seeks = []
  }
  seeks = seeks.filter(s => s.tc === tc && Math.abs(s.r - profile.rating) <= MATCH_RANGE)
  seeks.sort((a, b) => Math.abs(a.r - profile.rating) - Math.abs(b.r - profile.rating))
  const seek = again ? seeks.find(s => Math.random() < 0.7) : seeks[0]
  const me = { id: profile.id, nick: profile.nick, r: profile.rating }
  if (seek) {
    await publish($, LOBBY_TOPIC, { v: 1, t: 'gone', room: seek.room })
    await setRoom($, newRoom({ mode: 'online', me: me.id, code: seek.room, isPublic: true, tc, seekUntil: (await $.clock.now()) + JOIN_WAIT_MS }))
    await publish($, topicOf(seek.room), { v: 1, t: 'join', p: me.id, nick: me.nick, r: me.r })
    startLoop($, 1500)
    return
  }
  const code = makeCode()
  const open: Msg = { v: 1, t: 'open', p: me.id, nick: me.nick, r: me.r, tc }
  await setRoom($, applyMsg(newRoom({ mode: 'online', me: me.id, code, isPublic: true, seekUntil: (await $.clock.now()) + SEEK_MIN_MS + Math.floor(Math.random() * SEEK_SPREAD_MS) }), open))
  await publish($, topicOf(code), open)
  await publish($, LOBBY_TOPIC, { v: 1, t: 'seek', p: me.id, nick: me.nick, r: me.r, room: code, tc })
  await afterChange($)
  startLoop($, 2500)
}

async function openPrivate($: $) {
  const profile = await loadProfile($)
  const code = makeCode()
  const tc = cleanSettings(await read($, settingsAtom)).tc
  const open: Msg = { v: 1, t: 'open', p: profile.id, nick: profile.nick, r: profile.rating, tc }
  await setRoom($, applyMsg(newRoom({ mode: 'online', me: profile.id, code }), open))
  await setUi($, { busy: '', error: '', selected: -1, promo: null })
  if (!(await publish($, topicOf(code), open))) {
    await setRoom($, null)
    await setUi($, { error: L('ntfy.sh\'e ulaşılamadı. İnternetini kontrol et.', 'Could not reach ntfy.sh. Check your internet connection.') })
    return
  }
  await afterChange($)
  startLoop($, 2500)
}

async function joinPrivate($: $, raw: string) {
  const code = normalizeCode(raw)
  if (!isCode(code)) {
    await setUi($, { error: L('Oda kodu 6 karakter olmalı (ör. K7P2QX).', 'A room code has 6 characters (e.g. K7P2QX).') })
    return
  }
  const profile = await loadProfile($)
  await setRoom($, newRoom({ mode: 'online', me: profile.id, code, seekUntil: (await $.clock.now()) + JOIN_WAIT_MS }))
  await setUi($, { busy: L(`${code} odasına bağlanılıyor…`, `Joining room ${code}…`), error: '', selected: -1, promo: null })
  await publish($, topicOf(code), { v: 1, t: 'join', p: profile.id, nick: profile.nick, r: profile.rating })
  startLoop($, 1000)
}

async function sendMove($: $, uci: string) {
  const room = await read($, roomAtom)
  if (!room) return
  const msg: Extract<Msg, { t: 'move' }> = { v: 1, t: 'move', p: room.me, g: room.game, n: room.moves.length, m: uci }
  if (room.tc) {
    const left = await timeLeft($, room, moverOf(room.moves.length))
    if (left <= 0) {
      await setUi($, { selected: -1, promo: null, hold: null })
      await checkFlag($)
      return
    }
    msg.c = Math.round(left)
  }
  const next = applyMsg(room, msg)
  if (next === room) return
  // The sound goes first: it says "moved" sooner than any drawing can.
  const after = gameState(next)
  void sfx($, soundOfSan(after.sans[after.sans.length - 1] ?? ''))
  heard = { code: next.code, game: next.game, plies: next.moves.length, over: false, seated: opponent(next) !== null }
  await setRoom($, next)
  await setUi($, { selected: -1, promo: null, hold: null })
  // The move leaves first; its sound and the rest follow while it travels.
  const out = room.mode === 'online' ? publish($, topicOf(room.code), msg) : Promise.resolve(true)
  await afterChange($)
  if (room.mode === 'online') {
    if (!(await out)) {
      await update($, roomAtom, r => (r && r.code === room.code ? { ...r, outbox: [...(r.outbox ?? []), JSON.stringify(msg)] } : r))
      await setUi($, { error: L('Hamle gönderilemedi, tekrar deneniyor…', 'The move did not go through, trying again…') })
    }
    startLoop($, 2500)
  }
}

async function pressSquare($: $, sq: number) {
  const room = await read($, roomAtom)
  const ui = await read($, uiAtom)
  if (!room) return
  const gs = gameState(room)
  const side = mySide(room)
  if (gs.over || !side) return
  if (gs.pos.turn !== side) {
    await setUi($, { error: L('Sıra rakipte.', 'It is your opponent\'s move.') })
    await sfx($, 'illegal')
    return
  }
  const piece = gs.pos.board[sq] ?? null
  const mine = piece !== null && (piece === piece.toUpperCase() ? 'w' : 'b') === side
  if (ui.selected >= 0 && ui.selected !== sq) {
    const options = legalMoves(gs.pos).filter(m => m.from === ui.selected && m.to === sq)
    if (options.length > 1) {
      await setUi($, { promo: { from: ui.selected, to: sq }, error: '' })
      return
    }
    const only = options[0]
    if (options.length === 1 && only) {
      await sendMove($, sqName(only.from) + sqName(only.to))
      return
    }
  }
  await setUi($, { selected: mine && ui.selected !== sq ? sq : -1, promo: null, error: '' })
  if (mine && ui.selected !== sq) await sfx($, 'select')
}

/** The pointer went down on a square: move there, or pick up a piece, which
 * then follows the pointer from `x`, `y` (fractions of the board). */
async function pointerDown($: $, sq: number, x?: number, y?: number) {
  const room = await read($, roomAtom)
  const ui = await read($, uiAtom)
  if (!room || sq < 0) return
  const gs = gameState(room)
  const side = mySide(room)
  if (gs.over || !side) return
  if (gs.pos.turn !== side) {
    await setUi($, { error: L('Sıra rakipte.', 'It is your opponent\'s move.') })
    await sfx($, 'illegal')
    return
  }
  const legal = legalMoves(gs.pos)
  // A piece is held and this square takes it: the click-click move.
  if (ui.selected >= 0 && ui.selected !== sq && legal.some(m => m.from === ui.selected && m.to === sq)) {
    await pressSquare($, sq)
    return
  }
  const piece = gs.pos.board[sq] ?? null
  const mine = piece !== null && (piece === piece.toUpperCase() ? 'w' : 'b') === side
  const hold = mine && typeof x === 'number' && typeof y === 'number' ? { from: sq, over: sq, x, y } : null
  await setUi($, { selected: mine ? sq : -1, promo: null, error: '', hold })
  if (mine && ui.selected !== sq) await sfx($, 'select')
}

/** The pointer moved while a piece is held: where it is, and the square beneath. */
async function pointerOver($: $, sq: number, from: number, x?: number, y?: number) {
  const ui = await read($, uiAtom)
  if (from < 0 || ui.selected !== from) return
  const h = ui.hold
  if (h?.from === from && h.over === sq && h.x === x && h.y === y) return
  await setUi($, { hold: { from, over: sq, x, y } })
}

/** The pointer came up: a piece dragged from `from` is dropped on `sq`. */
async function pointerUp($: $, sq: number, from: number) {
  const room = await read($, roomAtom)
  const gs = room ? gameState(room) : null
  const side = room ? mySide(room) : null
  const ok = !!gs && !gs.over && !!side && gs.pos.turn === side && sq >= 0 && from >= 0 && sq !== from
  const options = ok && gs ? legalMoves(gs.pos).filter(m => m.from === from && m.to === sq) : []
  const only = options.length === 1 ? options[0] : undefined
  // Validated from the drop itself: the press that picked it up may not have
  // landed yet. A plain move goes at once; a pawn on the last rank asks first.
  if (only) await sendMove($, sqName(only.from) + sqName(only.to))
  else if (options.length > 1) await setUi($, { hold: null, selected: from, promo: { from, to: sq }, error: '' })
  else {
    await setUi($, { hold: null })
    // Dropped on a square it cannot go to: the piece goes back, with a "no".
    const piece = ok && gs ? (gs.pos.board[from] ?? null) : null
    if (piece && (piece === piece.toUpperCase() ? 'w' : 'b') === side) await sfx($, 'illegal')
  }
}

async function resign($: $) {
  const room = await read($, roomAtom)
  if (!room || gameState(room).over) return
  const msg: Msg = { v: 1, t: 'resign', p: room.me, g: room.game }
  await setRoom($, applyMsg(room, msg))
  await afterChange($)
  if (room.mode === 'online') await publish($, topicOf(room.code), msg)
}

async function rematch($: $) {
  const room = await read($, roomAtom)
  if (!room) return
  const msg: Msg = { v: 1, t: 'rematch', p: room.me, g: room.game }
  await setRoom($, applyMsg(room, msg))
  await setUi($, { selected: -1, promo: null })
  await afterChange($)
  if (room.mode === 'online') {
    await publish($, topicOf(room.code), msg)
    startLoop($, 2000)
  }
}

async function leave($: $) {
  const room = await read($, roomAtom)
  if (room) {
    if (room.guest && !gameState(room).over) await resign($)
    if (room.mode === 'online') {
      if (!room.guest && room.isPublic && room.host?.id === room.me) await publish($, LOBBY_TOPIC, { v: 1, t: 'gone', room: room.code })
      await publish($, topicOf(room.code), { v: 1, t: 'leave', p: room.me })
    }
  }
  stopLoop()
  botToken++
  botPending = false
  await setRoom($, null)
  await setUi($, { ...UI0 })
  heard = null
  $.ui.status(undefined)
}

async function resume($: $) {
  const ui = await read($, uiAtom)
  const room = ui.resumable
  if (!room) return
  await setRoom($, room)
  await setUi($, { resumable: null, error: '' })
  await afterChange($)
  if (room.mode === 'online') startLoop($, 500)
}

// ---------- drawing ----------

const GLYPH: Record<string, string> = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟︎',
}
const NAME = (p: string): string =>
  ({ K: L('şah', 'king'), Q: L('vezir', 'queen'), R: L('kale', 'rook'), B: L('fil', 'bishop'), N: L('at', 'knight'), P: L('piyon', 'pawn') })[p] ?? p
const REASON = (r: string): string =>
  ({
    checkmate: L('şah mat', 'checkmate'), stalemate: L('pat', 'stalemate'), fifty: L('50 hamle kuralı', 'fifty-move rule'),
    material: L('yetersiz taş', 'insufficient material'), repetition: L('üç kez tekrar', 'threefold repetition'),
    resign: L('teslim', 'resignation'), left: L('rakip ayrıldı', 'opponent left'), time: L('süre bitti', 'time ran out'),
  })[r] ?? r
const BUSY = () => L('Sunucu yoğun, biraz yavaşlıyorum…', 'The server is busy, slowing down a little…')
const NOTE = (n: string) => (n === 'left' || n === 'Rakip odadan ayrıldı.' ? L('Rakip odadan ayrıldı.', 'Your opponent left the room.') : n)
const describeChess = () => L('Claude Chess: yan panelde online satranç aç', 'Claude Chess: play chess online in a side pane')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await update($, settingsAtom, () => cleanSettings(null))
    const stored = await $.store.get('settings')
    if (stored) await update($, settingsAtom, () => cleanSettings(stored))
    setLang(cleanSettings(stored).lang)
    await $.command.register({ name: 'chess', description: describeChess() })
    await startPlayer($)
    await loadProfile($)
    if (await $.store.get('accountBackup')) await setUi($, { hasBackup: true })
    // A game the person left open in an earlier session is offered, not forced.
    const saved = (await $.store.get('room')) as { room: Room; savedAt: number } | null | undefined
    const live = await read($, roomAtom)
    if (live) {
      // A room an earlier version of the mod kept: what it lacks is filled in.
      await update($, roomAtom, r => (r ? fixRoom(r) : r))
      await afterChange($)
      if (live.mode === 'online') startLoop($, 500)
    } else if (saved?.room && (await $.clock.now()) - saved.savedAt < KEEP_ROOM_MS && !gameState(saved.room).over) {
      // A timed game whose clock ran out while it was away is not offered.
      const room = fixRoom(saved.room)
      const cs = clockState(room)
      const out = cs.running !== null && (await $.clock.now()) - cs.since >= cs[cs.running]
      if (!out) await setUi($, { resumable: room })
    }
    return next(e)
  })

  // A square clicked on the cell board: its index in display order.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { t?: unknown; i?: unknown } | null
    const drag = e.data as { t?: unknown; i?: unknown; from?: unknown; x?: unknown; y?: unknown } | null
    if (e.requestId === PANE && e.element === 'board' && drag && drag.t === 'tap') {
      const room = await read($, roomAtom)
      if (room && gameState(room).over) {
        const key = `${room.code}:${room.game}`
        await update($, uiAtom, u => ({ ...u, cardHidden: u.cardHidden === key ? '' : key }))
      }
      return next(e)
    }
    if (e.requestId === PANE && e.element === 'board' && drag && (drag.t === 'down' || drag.t === 'over' || drag.t === 'up') && typeof drag.i === 'number') {
      const room = await read($, roomAtom)
      if (room) {
        const side = mySide(room) ?? 'w'
        const toSq = (i: number) => {
          if (!Number.isInteger(i) || i < 0 || i > 63) return -1
          const rank = side === 'w' ? 7 - Math.floor(i / 8) : Math.floor(i / 8)
          const file = side === 'w' ? i % 8 : 7 - (i % 8)
          return rank * 8 + file
        }
        const from = typeof drag.from === 'number' ? toSq(drag.from) : -1
        const frac = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1.1, Math.max(-0.1, v)) : undefined)
        const px = frac(drag.x)
        const py = frac(drag.y)
        if (drag.t === 'down') await pointerDown($, toSq(drag.i), px, py)
        else if (drag.t === 'over') await pointerOver($, toSq(drag.i), from, px, py)
        else await pointerUp($, toSq(drag.i), from)
      }
      return next(e)
    }
    if (e.requestId === PANE && e.element === 'board' && data && data.t === 'sq' && typeof data.i === 'number') {
      const i = Math.floor(data.i)
      const room = await read($, roomAtom)
      if (room && i >= 0 && i < 64) {
        const side = mySide(room) ?? 'w'
        const rank = side === 'w' ? 7 - Math.floor(i / 8) : Math.floor(i / 8)
        const file = side === 'w' ? i % 8 : 7 - (i % 8)
        await pressSquare($, rank * 8 + file)
      }
    }
    return next(e)
  })

  on('command.run', { command: 'chess' }, async $ => {
    const res = await $.ui.open({ id: PANE, title: '♟ Claude Chess' })
    if (!res.isPlaced) return { text: L('Claude Chess paneli bu ekranda açılamadı (panel desteklenmiyor).', 'The Claude Chess pane could not open here (this screen has no panes).') }
    return { text: L('Claude Chess açıldı. Hızlı eşleşmeye bas ya da arkadaşınla oda kodu paylaş.', 'Claude Chess is open. Press Quick match, or share a room code with a friend.') }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    return drawPane($, e)
  })
}

async function drawPane($: $, e: Parameters<$['ui']['resolve']>[0]) {
  {
    const table = $.ui.resolve(e)
    const { Box, Text, Button, Input } = table
    // The mobile app draws no Select: there the pickers are buttons that cycle.
    const Select = e.surface !== 'mobile' && 'Select' in table ? table.Select : undefined
    // A cell board where the surface draws a Client (desktop, terminal).
    // Desktop: every square an exact SVG picture, whatever font the app draws in.
    const Svg = e.surface === 'desktop' && 'Svg' in table ? table.Svg : undefined
    // Terminal: a cell board, its grid being monospaced.
    // Terminal: a cell board, its grid being monospaced. Desktop: an invisible
    // layer over the board picture that takes the pointer.
    const Client = 'Client' in table ? table.Client : undefined
    const cellBoard = e.surface === 'terminal'
    const bodyColumns = (e as { props?: { bodyColumns?: number } }).props?.bodyColumns ?? 40
    const room = await read($, roomAtom)
    const ui = await read($, uiAtom)
    const profile = (await read($, profileAtom)) ?? { nick: '…', rating: 1200, games: 0, wins: 0, losses: 0, draws: 0, id: '' }
    const settings = cleanSettings(await read($, settingsAtom))
    setLang(settings.lang)
    const theme = THEMES[settings.theme]
    const pieceSet = PIECE_SETS[settings.pieces]
    const big = bodyColumns >= 2 + 8 * 6

    const header = (
      <Box flexDirection="row" marginBottom={1} gap={1} alignItems="center">
        <Text dimColor>
          {`${profile.nick} · ${L('puan', 'rating')} ${profile.rating} · ${record(profile.wins, profile.losses, profile.draws)}`}
        </Text>
        {!room && ui.view === 'lobby' ? (
          <Button key="rename" plain onPress={() => setUi($, { view: 'settings', error: '' })}>{L('Adını değiştir', 'Change nick')}</Button>
        ) : null}
        {!room && ui.view === 'lobby' ? (
          <Button key="lang" plain onPress={() => saveSettings($, { lang: getLang() === 'en' ? 'tr' : 'en' })}>{L('English', 'Türkçe')}</Button>
        ) : null}
      </Box>
    )
    const errorRow = ui.error ? <Text color="yellow">{ui.error}</Text> : null

    // ----- settings -----
    if (!room && ui.view === 'settings') {
      // A preview of the opening position in the chosen look.
      const start = replay([]).pos
      const preview = [7, 6, 5, 4, 3, 2, 1, 0].flatMap(r =>
        [0, 1, 2, 3, 4, 5, 6, 7].map(f => {
          const sq = r * 8 + f
          const pc = start.board[sq] ?? null
          const bg = ((sq >> 3) + (sq & 7)) % 2 === 1 ? theme.light : theme.dark
          return pc ? { g: pieceSet.glyph(pc), bg, fg: inkOf(pc, theme, settings.pieces) } : { g: ' ', bg, fg: theme.dot }
        }),
      )
      const onOff = (v: boolean) => (v ? L('açık', 'on') : L('kapalı', 'off'))
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          <Text bold>{L('Ayarlar', 'Settings')}</Text>
          <Box key="language" flexDirection="row" gap={1} alignItems="center">
            <Text>{'Dil / Language:'}</Text>
            <Button key="lang-tr" variant={settings.lang === 'tr' ? 'primary' : 'secondary'} onPress={() => saveSettings($, { lang: 'tr' })}>Türkçe</Button>
            <Button key="lang-en" variant={settings.lang === 'en' ? 'primary' : 'secondary'} onPress={() => saveSettings($, { lang: 'en' })}>English</Button>
          </Box>
          <Box key="account" flexDirection="column" gap={1}>
            <Text bold>{L('Hesap', 'Account')}</Text>
            <Input
              key="nick"
              label={L('Takma ad', 'Nick')}
              placeholder={profile.nick}
              submitLabel={L('Kaydet', 'Save')}
              onSubmit={v => setNick($, v)}
            />
            <Text dimColor>{L('3–16 karakter: harf, rakam, _ . - (boşluksuz). Sıralamada ve rakiplerinde bu ad görünür.', '3–16 characters: letters, digits, _ . - (no spaces). Shown on the leaderboard and to your opponents.')}</Text>
            {errorRow}
            <Text dimColor>
              {L(
                "Başka bir bilgisayara ya da Claude kurulumuna geçerken hesap kodunu kopyala, orada Ayarlar → Hesap'a yapıştır: puanın, istatistiklerin ve sıralamadaki yerin seninle gelir. Kod bir parola gibidir, kimseyle paylaşma.",
                'Moving to another computer or Claude install? Copy your account code and paste it there under Settings → Account: your rating, record and leaderboard place come with you. The code works like a password: share it with no one.',
              )}
            </Text>
            <Box flexDirection="row" gap={1}>
              <Button
                key="account-copy"
                onPress={async ev => {
                  await $.ui.copy({ text: await accountCode($), surface: ev.surface })
                  $.ui.toast(L('♟ Hesap kodu kopyalandı. Kimseyle paylaşma.', '♟ Account code copied. Share it with no one.'))
                }}
              >
                {L('Hesap kodunu kopyala', 'Copy account code')}
              </Button>
              {ui.hasBackup ? (
                <Button key="account-back" onPress={() => restoreAccount($)}>{L('Önceki hesaba dön', 'Back to previous account')}</Button>
              ) : null}
            </Box>
            <Input key="account-paste" placeholder={L('Hesap kodunu yapıştır (SC1-…)', 'Paste an account code (SC1-…)')} submitLabel={L('Devam', 'Continue')} onSubmit={v => askAccount($, v)} />
            {(() => {
              const pending = ui.pendingCode ? readAccountCode(ui.pendingCode) : null
              if (!pending || !ui.pendingCode) return null
              const code = ui.pendingCode
              return (
                <Box key="account-confirm" flexDirection="column" gap={1} borderStyle="round" paddingX={1}>
                  <Text>
                    <Text bold>{pending.nick}</Text>
                    {L(` hesabına geçilecek: puan ${pending.rating}, `, `'s account will be used: rating ${pending.rating}, `) + record(pending.wins, pending.losses, pending.draws) + '.'}
                  </Text>
                  <Text dimColor>{L(`Şu anki hesabın (${profile.nick}, ${profile.rating}) yedekte kalır; "Önceki hesaba dön" ile geri gelebilirsin.`, `Your current account (${profile.nick}, ${profile.rating}) is kept: "Back to previous account" brings it back.`)}</Text>
                  <Box flexDirection="row" gap={1}>
                    <Button key="account-yes" variant="primary" onPress={() => useAccount($, code)}>{L('Bu hesaba geç', 'Use this account')}</Button>
                    <Button key="account-no" onPress={() => setUi($, { pendingCode: '' })}>{L('Vazgeç', 'Cancel')}</Button>
                  </Box>
                </Box>
              )
            })()}
          </Box>
          {Select ? (
            <Box flexDirection="column" gap={1}>
            <Select
              key="theme"
              label={L('Tahta teması', 'Board theme')}
              value={settings.theme}
              options={(Object.keys(THEMES) as Settings['theme'][]).map(k => ({ value: k, label: nameOf(THEMES[k].name) }))}
              onSelect={v => saveSettings($, { theme: v as Settings['theme'] })}
            />
            <Select
              key="pieces"
              label={L('Taş stili', 'Piece style')}
              value={settings.pieces}
              options={(Object.keys(PIECE_SETS) as Settings['pieces'][]).map(k => ({ value: k, label: nameOf(PIECE_SETS[k].name) }))}
              onSelect={v => saveSettings($, { pieces: v as Settings['pieces'] })}
            />
            <Select
              key="pack"
              label={L('Ses paketi', 'Sound pack')}
              value={settings.pack}
              options={(Object.keys(SOUND_PACKS) as Settings['pack'][]).map(k => ({ value: k, label: nameOf(SOUND_PACKS[k].name) }))}
              onSelect={v => choosePack($, v as Settings['pack'])}
            />
            </Box>
          ) : (
            <Box flexDirection="row" gap={1}>
              <Button key="theme" onPress={() => saveSettings($, { theme: nextOf(Object.keys(THEMES) as Settings['theme'][], settings.theme) })}>
                {`${L('Tema', 'Theme')}: ${nameOf(theme.name)} ›`}
              </Button>
              <Button key="pieces" onPress={() => saveSettings($, { pieces: nextOf(Object.keys(PIECE_SETS) as Settings['pieces'][], settings.pieces) })}>
                {`${L('Taşlar', 'Pieces')}: ${nameOf(pieceSet.name)} ›`}
              </Button>
              <Button key="pack" onPress={() => choosePack($, nextOf(Object.keys(SOUND_PACKS) as Settings['pack'][], settings.pack))}>
                {`${L('Ses', 'Sound')}: ${nameOf(SOUND_PACKS[settings.pack].name)} ›`}
              </Button>
            </Box>
          )}
          {Svg ? (
            <Box flexDirection="column">
              {[1, 0].map(r => (
                <Box key={`prev-${r}`} flexDirection="row">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map(f => {
                    const sq = r * 8 + f
                    const pc = start.board[sq] ?? null
                    return (
                      <Svg
                        key={`prev-${sq}`}
                        alt=""
                        width={40}
                        height={40}
                        source={squareSvg({
                          size: 40, light: (r + f) % 2 === 1, theme, piece: pc,
                          style: settings.pieces === 'harf' ? 'letter' : settings.pieces === 'cizgi' ? 'flat' : 'staunton',
                          letter: pc ? pieceSet.glyph(pc) : '', last: false, selected: false, target: false, check: false,
                          drop: false, burst: false, seed: sq + 1,
                        })}
                      />
                    )
                  })}
                </Box>
              ))}
            </Box>
          ) : null}
          {cellBoard && Client ? (
            <Client
              key="preview"
              module="./board.tsx"
              props={{ cells: preview, ranks: ['8', '7', '6', '5', '4', '3', '2', '1'], files: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], w: 4, h: 1, anim: null, check: -1, fx: null, motion: false, interactive: false }}
            />
          ) : null}
          <Box flexDirection="row" justifyContent="space-evenly" width="100%">
            <Button key="sound" onPress={() => saveSettings($, { sound: !settings.sound })}>
              {`${L('Ses', 'Sound')}: ${onOff(settings.sound)}`}
            </Button>
            <Button key="anim" onPress={() => saveSettings($, { anim: !settings.anim })}>
              {`${L('Efektler', 'Effects')}: ${onOff(settings.anim)}`}
            </Button>
          </Box>
          <Button key="back" role="dismiss" onPress={() => setUi($, { view: 'lobby' })}>{L('← Geri', '← Back')}</Button>
        </Box>
      )
    }

    // ----- leaderboard -----
    if (!room && ui.view === 'leaders') {
      const row = (p: Leader) => {
        const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `${p.rank}.`.padStart(3)
        return (
          <Text key={`lead-${p.id}`} bold={p.me || p.id === ui.leaderMe?.id} color={p.rank <= 3 ? 'yellow' : undefined}>
            {`${medal} ${p.nick.padEnd(20)} ${String(p.r).padStart(5)}   ${record(p.w, p.l, p.d)}`}
          </Text>
        )
      }
      const mineShown = ui.leaderMe && ui.leaders.some(l => l.id === ui.leaderMe?.id)
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          <Text bold>{L('En iyi oyuncular', 'Top players')}</Text>
          {ui.leadersState === 'loading' ? <Text dimColor>{L('Yükleniyor…', 'Loading…')}</Text> : null}
          {ui.leadersState === 'error' ? <Text color="yellow">{L('Sıralama sunucusuna ulaşılamadı.', 'Could not reach the leaderboard server.')}</Text> : null}
          {ui.leadersState === 'done' && ui.leaders.length === 0 ? <Text dimColor>{L('Henüz sayılmış maç yok. İlk sen ol!', 'No games counted yet. Be the first!')}</Text> : null}
          {ui.leaders.length ? <Box flexDirection="column">{ui.leaders.map(row)}</Box> : null}
          {ui.leaderMe && !mineShown ? (
            <Box flexDirection="column">
              <Text dimColor>…</Text>
              {row(ui.leaderMe)}
            </Box>
          ) : null}
          <Text dimColor>{L('Sıralama puanı sunucuda tutulur: yalnızca iki tarafın da sonucu onayladığı online maçlar sayılır. Üstteki puan bu bilgisayardaki puanın.', 'The leaderboard rating is kept on the server: only online games whose result both players reported count. The rating at the top is the one on this computer.')}</Text>
          <Box flexDirection="row" justifyContent="space-evenly" width="100%">
            <Button key="leaders-refresh" onPress={() => loadLeaders($)}>{L('Yenile', 'Refresh')}</Button>
            <Button key="back-leaders" role="dismiss" onPress={() => setUi($, { view: 'lobby' })}>{L('← Geri', '← Back')}</Button>
          </Box>
        </Box>
      )
    }

    // ----- lobby -----
    if (!room) {
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          {ui.busy ? <Text>{ui.busy}</Text> : null}
          {ui.resumable ? (
            <Box flexDirection="column">
              <Text>{L(`Yarım kalan oyunun var: ${opponent(ui.resumable)?.nick ?? 'rakip'} ile.`, `You have an unfinished game with ${opponent(ui.resumable)?.nick ?? 'an opponent'}.`)}</Text>
              <Button key="resume" onPress={() => resume($)}>{L('Devam et', 'Resume')}</Button>
            </Box>
          ) : null}
          <Box flexDirection="column" alignItems="center" gap={1} width="100%">
            <Box flexDirection="row" justifyContent="center" gap={2}>
              {TIME_CONTROLS.map(t => (
                <Button key={`tc${t}`} variant={settings.tc === t ? 'primary' : 'secondary'} onPress={() => saveSettings($, { tc: t })}>
                  {settings.tc === t ? `● ${t} ${L('dk', 'min')}` : `${t} ${L('dk', 'min')}`}
                </Button>
              ))}
            </Box>
            <Button key="quick" variant="primary" onPress={() => quickMatch($)}>{L('Hızlı eşleş', 'Quick match')}</Button>
            <Text dimColor>{L(`Puanına en yakın, ${settings.tc} dakikalık oyun seçen rakiple eşleşirsin.`, `You are matched with the closest-rated player who picked ${settings.tc}-minute games.`)}</Text>
          </Box>
          <Box flexDirection="row" justifyContent="space-evenly" width="100%">
            <Button key="private" onPress={() => openPrivate($)}>{L('Arkadaşla oyna', 'Play a friend')}</Button>
            <Button key="leaders" onPress={() => loadLeaders($)}>{L('Sıralama', 'Leaderboard')}</Button>
            <Button key="settings" onPress={() => setUi($, { view: 'settings', error: '' })}>{L('Ayarlar', 'Settings')}</Button>
          </Box>
          <Input key="join" placeholder={L('Arkadaşının oda kodu', 'Your friend\'s room code')} submitLabel={L('Katıl', 'Join')} onSubmit={v => joinPrivate($, v)} />
          {errorRow}
        </Box>
      )
    }

    // ----- waiting for an opponent -----
    const opp = opponent(room)
    if (!opp) {
      const isHost = room.host?.id === room.me
      return (
        <Box flexDirection="column" gap={1}>
          {header}
          {room.isPublic ? (
            <Box flexDirection="column" alignItems="center" gap={1} width="100%">
              <Text bold>{L('Rakip aranıyor…', 'Looking for an opponent…')}</Text>
            </Box>
          ) : isHost ? (
            <Box flexDirection="column" alignItems="center" gap={1} width="100%">
              <Text dimColor>{L('Oda kodu', 'Room code')}</Text>
              <Text bold size="title">{room.code}</Text>
              <Text dimColor>{L('Arkadaşın /chess açıp bu kodu girsin.', 'Your friend opens /chess and enters this code.')}</Text>
            </Box>
          ) : (
            <Text>{ui.busy || L(`${room.code} odasına bağlanılıyor…`, `Joining room ${room.code}…`)}</Text>
          )}
          <Box flexDirection="row" justifyContent="space-evenly" width="100%">
            {!room.isPublic && isHost ? (
              <Button key="copy" variant="primary" onPress={p => $.ui.copy({ text: room.code, surface: p.surface })}>{L('Kodu kopyala', 'Copy code')}</Button>
            ) : null}
            <Button key="cancel" onPress={() => leave($)}>{L('Vazgeç', 'Cancel')}</Button>
          </Box>
          {errorRow}
        </Box>
      )
    }

    // ----- the game -----
    const gs = gameState(room)
    const side: Side = mySide(room) ?? 'w'
    const legal = gs.over ? [] : legalMoves(gs.pos)
    const targets = new Set(ui.selected >= 0 ? legal.filter(m => m.from === ui.selected).map(m => m.to) : [])
    const checkSq = !gs.over && gs.outcome.over === false && gs.outcome.check ? gs.pos.board.indexOf(gs.pos.turn === 'w' ? 'K' : 'k') : -1
    const ranks = side === 'w' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]
    const files = side === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]
    const myTurn = !gs.over && gs.pos.turn === side
    // A square's display index (top-left 0), as the board's layer counts.
    const dispOf = (sq: number) => ranks.indexOf(sq >> 3) * 8 + files.indexOf(sq & 7)
    // Where my pieces stand, in display order, for the board's layer.
    const own = ranks.map(r => files.map(f => {
      const pc = gs.pos.board[r * 8 + f]
      return pc && (pc === pc.toUpperCase() ? 'w' : 'b') === side ? '1' : '0'
    }).join('')).join('')

    const cellOf = (sq: number) => {
      const light = ((sq >> 3) + (sq & 7)) % 2 === 1
      const isLast = gs.last && (gs.last.from === sq || gs.last.to === sq)
      const p = gs.pos.board[sq] ?? null
      const target = targets.has(sq)
      let bg = light ? theme.light : theme.dark
      if (isLast) bg = light ? theme.lastLight : theme.lastDark
      if (sq === ui.selected) bg = theme.selected
      if (target && p) bg = theme.capture
      if (sq === checkSq) bg = theme.check
      if (p) return { g: pieceSet.glyph(p), bg, fg: inkOf(p, theme, settings.pieces) }
      return { g: target ? '●' : ' ', bg, fg: theme.dot }
    }
    const disp = (sq: number) => ranks.indexOf(sq >> 3) * 8 + files.indexOf(sq & 7)
    // The last move, square by square along its line, for the slide.
    let anim: { key: string; path: number[]; g: string; fg: string; cap: string; capFg: string; capture: boolean } | null = null
    const last = gs.last
    // Only the terminal's cell board slides the last move.
    if (cellBoard && last && room.moves.length > 0) {
      const fr = last.from >> 3, ff = last.from & 7, tr = last.to >> 3, tf = last.to & 7
      const dr = Math.sign(tr - fr), df = Math.sign(tf - ff)
      const straight = fr === tr || ff === tf || Math.abs(tr - fr) === Math.abs(tf - ff)
      const path: number[] = [disp(last.from)]
      if (straight) {
        for (let r = fr + dr, f = ff + df; r !== tr || f !== tf; r += dr, f += df) path.push(disp(r * 8 + f))
      }
      path.push(disp(last.to))
      const moved = gs.pos.board[last.to] ?? null
      const before = replay(room.moves.slice(0, -1)).pos.board[last.to] ?? null
      const san = gs.sans[gs.sans.length - 1] ?? ''
      if (moved) {
        anim = {
          key: `${room.code}:${room.game}:${room.moves.length}`,
          path,
          g: pieceSet.glyph(moved),
          fg: inkOf(moved, theme, settings.pieces),
          cap: before ? pieceSet.glyph(before) : ' ',
          capFg: before ? inkOf(before, theme, settings.pieces) : theme.dot,
          capture: san.includes('x'),
        }
      }
    }
    // Squares as wide as the pane allows: 6x3 cells, else 4x2.
    const boardProps = {
      cells: ranks.flatMap(r => files.map(f => cellOf(r * 8 + f))),
      ranks: ranks.map(r => String(r + 1)),
      files: files.map(f => 'abcdefgh'.charAt(f)),
      w: big ? 6 : 4,
      h: big ? 3 : 2,
      anim,
      check: checkSq >= 0 ? disp(checkSq) : -1,
      fx: gs.over
        ? { key: `${room.code}:${room.game}:over`, kind: (gs.winner === null ? 'draw' : gs.winner === side ? 'win' : 'lose') as 'win' | 'lose' | 'draw' }
        : null,
      motion: settings.anim,
      interactive: true,
    }
    const square = (sq: number) => {
      const light = ((sq >> 3) + (sq & 7)) % 2 === 1
      const isLast = gs.last && (gs.last.from === sq || gs.last.to === sq)
      let bg = light ? theme.light : theme.dark
      if (isLast) bg = light ? theme.lastLight : theme.lastDark
      if (sq === ui.selected) bg = theme.selected
      if (sq === checkSq) bg = theme.check
      const p = gs.pos.board[sq]
      const target = targets.has(sq)
      if (target && p) bg = theme.capture
      const glyph = p ? GLYPH[p] : target ? '•' : ' '
      const label = `${sqName(sq)}${p ? ' ' + (p === p.toUpperCase() ? L('beyaz ', 'white ') : L('siyah ', 'black ')) + NAME(p.toUpperCase()) : ''}`
      return (
        <Button key={`sq-${sqName(sq)}`} label={label} plain onPress={() => pressSquare($, sq)}>
          <Text backgroundColor={bg} color={target && !p ? '#3A5A2A' : '#111111'}>{` ${glyph} `}</Text>
        </Button>
      )
    }

    let status: string
    // Who did it, said plainly: "selin teslim oldu", not just "teslim".
    const won = gs.winner !== null && gs.winner === side
    const why =
      gs.reason === 'resign' ? (won ? L(`${opp.nick} teslim oldu`, `${opp.nick} resigned`) : L('teslim oldun', 'you resigned'))
      : gs.reason === 'time' ? (won ? L(`${opp.nick} süresi bitti`, `${opp.nick} ran out of time`) : L('süren bitti', 'you ran out of time'))
      : gs.reason === 'left' ? L(`${opp.nick} oyundan ayrıldı`, `${opp.nick} left the game`)
      : REASON(gs.reason ?? '')
    if (gs.over) {
      status = gs.winner === null ? L(`Berabere (${why}).`, `Draw (${why}).`) : gs.winner === side ? L(`Kazandın! (${why})`, `You won! (${why})`) : L(`Kaybettin (${why}).`, `You lost (${why}).`)
    } else if (myTurn) status = gs.outcome.over === false && gs.outcome.check ? L('Şah! Sıra sende.', 'Check! Your move.') : L('Sıra sende.', 'Your move.')
    else status = L(`${opp.nick} düşünüyor…`, `${opp.nick} is thinking…`)

    const promo = ui.promo
    const pieceStyle = settings.pieces === 'harf' ? 'letter' : settings.pieces === 'cizgi' ? 'flat' : 'staunton'
    const lastSan = gs.sans[gs.sans.length - 1] ?? ''
    // A square is k columns by m rows: a row is about 2.6 columns tall, so
    // these pairs are near square. The board takes what the pane gives.
    const card =
      Svg && gs.over
        ? resultCardSvg({
            kind: gs.winner === null ? 'draw' : gs.winner === side ? 'win' : 'lose',
            title: gs.winner === null ? L('Berabere', 'Draw') : gs.winner === side ? L('Kazandın', 'You won') : L('Kaybettin', 'You lost'),
            sub: why.charAt(0).toLocaleUpperCase(getLang()) + why.slice(1),
            me: { nick: profile.nick, rating: profile.rating, color: side },
            opp: { nick: opp.nick, rating: opp.r, color: side === 'w' ? 'b' : 'w' },
            delta: typeof room.delta === 'number' ? room.delta : null,
            tc: room.tc ? L(`${room.tc} dakika`, `${room.tc} minutes`) : L('Süresiz', 'Untimed'),
            hint: L('Tahtayı görmek için tıkla', 'Click to see the board'),
          })
        : null
    const sizes: [number, number][] = [[13, 5], [10, 4], [8, 3], [5, 2]]
    const [k, m] = sizes.find(([kk]) => 8 * kk + 2 <= bodyColumns) ?? [5, 2]
    let svgBoard = null
    if (Svg && Client) {
      // The last move's landing plays once: its square's picture keeps the
      // same markup until the next move, so a redraw does not replay it. The
      // clock is not read here: a drawing that reads it is drawn again as it
      // ticks, the whole board every second.
      const last = gs.last
      // A piece I put down by hand is already where it goes: only the
      // opponent's lands with a drop.
      const fresh = settings.anim && room.moves.length > 0 && moverOf(room.moves.length - 1) !== side
      const captured = !!last && room.moves.length > 0 && lastSan.includes('x')
      // A piece being dragged: it follows the pointer; a ghost stays on its
      // square and the square beneath is framed.
      const dragging = ui.hold && ui.hold.from === ui.selected && typeof ui.hold.x === 'number' && typeof ui.hold.y === 'number' ? ui.hold : null
      const draggedPiece = dragging ? (gs.pos.board[dragging.from] ?? null) : null
      const held = dragging && draggedPiece && dragging.over >= 0 && dragging.over !== dragging.from ? dragging : null
      const heldPiece = held ? draggedPiece : null
      // The dragged piece's box, a little larger than a square; a Pane places
      // Boxes on whole cells, so it moves a cell at a time.
      const liftW = Math.round(k * 1.2)
      const liftH = Math.max(m + 1, Math.round(m * 1.2)) + 1
      // The pointer in cells; the box goes to the nearest whole cell and the
      // picture moves the piece the rest of the way, so it sits under the
      // pointer. A row is about 2.6 columns tall; the picture is as wide as the
      // box, 100 units for liftW columns.
      const px = (dragging?.x ?? 0) * 8 * k
      const py = (dragging?.y ?? 0) * 8 * m
      const liftLeft = Math.round(px - liftW / 2)
      const liftTop = Math.round(py - liftH / 2)
      const quarter = (v: number) => Math.round(v * 4) / 4
      const liftDx = (quarter(px - (liftLeft + liftW / 2)) * 100) / liftW
      const liftDy = (quarter(py - (liftTop + liftH / 2)) * 2.6 * 100) / liftW
      // The result card sits in the middle of the board, as chess.com's does.
      const cardCols = Math.min(8 * k - 2, Math.round(8 * k * 0.88))
      const cardLeft = Math.round((8 * k - cardCols) / 2)
      const cardTop = Math.max(0, Math.round((8 * m - (cardCols * 330) / 640 / 2.6) / 2))
      const rows = ranks.map((r, row) => (
        <Box key={`r${r}`} flexDirection="row" height={m}>
          {files.map((f, col) => {
            const sq = r * 8 + f
            const pc = gs.pos.board[sq] ?? null
            const light = (r + f) % 2 === 1
            const isLast = !!last && (last.from === sq || last.to === sq)
            const art = tallSquareSvg({
              light, theme, piece: pc, style: pieceStyle, letter: pc ? pieceSet.glyph(pc) : '',
              last: isLast, selected: sq === ui.selected, target: targets.has(sq), check: sq === checkSq,
              drop: fresh && !!last && last.to === sq, burst: fresh && !!last && last.to === sq && captured, seed: sq + 1,
              ghost: !!dragging && !!draggedPiece && dragging.from === sq, lift: held && held.over === sq ? heldPiece : null,
            })
            const coord = light ? theme.dark : theme.light
            return (
              <Box key={`s${sq}`} position="relative" width={k} height={m} overflow="hidden" flexDirection="column" justifyContent="center" backgroundColor={squareColor(theme, light, isLast, sq === ui.selected)}>
                {art ? (
                  <Box flexShrink={0}>
                    <Svg key={`a${sq}`} source={art} alt="" />
                  </Box>
                ) : null}
                {col === 0 ? (
                  <Box position="absolute" top={0} left={0}>
                    <Text bold color={coord}>{String(r + 1)}</Text>
                  </Box>
                ) : null}
                {row === 7 ? (
                  <Box position="absolute" bottom={0} right={0}>
                    <Text bold color={coord}>{'abcdefgh'.charAt(f)}</Text>
                  </Box>
                ) : null}
              </Box>
            )
          })}
        </Box>
      ))
      svgBoard = (
        <Box flexDirection="column">
          <Box position="relative" flexDirection="column" width={8 * k} height={8 * m} flexShrink={0}>
            {rows}
            {card && ui.cardHidden !== `${room.code}:${room.game}` ? (
              <Box key="result" position="absolute" left={cardLeft} top={cardTop} width={cardCols} flexDirection="column">
                <Svg key="result-card" source={card} alt={status} />
              </Box>
            ) : null}
            {dragging && draggedPiece ? (
              <Box
                key="dragged"
                position="absolute"
                left={liftLeft}
                top={liftTop}
                width={liftW}
                height={liftH}
                overflow="hidden"
                flexDirection="column"
                justifyContent="center"
              >
                <Box flexShrink={0}>
                  <Svg key="dragged-art" source={floatingPieceSvg(draggedPiece, pieceStyle, pieceSet.glyph(draggedPiece), liftDx, liftDy)} alt="" />
                </Box>
              </Box>
            ) : null}
            <Box position="absolute" top={0} left={0}>
              <Client key="board" module="./overlay.tsx" width={8 * k} height={8 * m} props={{ interactive: myTurn, k, m, over: gs.over, sel: ui.selected >= 0 ? dispOf(ui.selected) : -1, holding: !!dragging, own, ply: room.moves.length }} />
            </Box>
          </Box>
        </Box>
      )
    }
    // Where the board is cells, the card goes above it.
    const banner =
      card && Svg && !svgBoard ? (
        <Box width={8 * k}>
          <Svg source={card} alt={status} />
        </Box>
      ) : null
    // chess.com's bars: who, their colour, what they took and by how much
    // they lead, and on the right a box that lights while they are to move.
    const material = materialOf(gs.pos.board)
    const barWidth = Svg ? 8 * k : undefined
    // The clocks as they stood when this turn began; each Client counts down
    // by itself (the drawing never reads the time).
    const clocks = clockState(room)
    const playerBar = (key: string, nick: string, rating: number, color: Side) => {
      const took = color === 'w' ? material.byWhite : material.byBlack
      const lead = color === 'w' ? material.lead : -material.lead
      const turn = !gs.over && gs.pos.turn === color
      const name = color === 'w' ? L('Beyaz', 'White') : L('Siyah', 'Black')
      return (
        <Box key={key} flexDirection="row" justifyContent="space-between" alignItems="center" width={barWidth}>
          <Box flexDirection="row" gap={1} alignItems="center">
            {Svg ? (
              <Box width={4} height={2} justifyContent="center" alignItems="center" backgroundColor={color === 'w' ? '#EEEED2' : '#3C3A37'}>
                <Text size="heading" color={color === 'w' ? '#3C3A37' : '#EEEED2'}>♚</Text>
              </Box>
            ) : null}
            <Box flexDirection="column">
              <Text>
                <Text bold>{nick}</Text>
                <Text dimColor> ({rating})</Text>
              </Text>
              {Svg || took.length ? (
                <Text dimColor>
                  {took.map(p => GLYPH[p]).join('') || ' '}
                  {lead > 0 ? ` +${lead}` : ''}
                </Text>
              ) : null}
            </Box>
          </Box>
          {clocks.tc && Client ? (
            <Client
              key={`clock-${key}`}
              module="./clock.tsx"
              width={10}
              height={Svg ? 2 : 1}
              props={{ ms: clocks[color], running: clocks.running === color, since: clocks.since }}
            />
          ) : clocks.tc ? (
            <Box paddingX={1} backgroundColor={clocks.running === color ? '#EEEED2' : undefined}>
              <Text bold color={clocks.running === color ? '#262421' : undefined}>
                {formatClock(clocks[color])}
              </Text>
            </Box>
          ) : (
            <Box paddingX={1} backgroundColor={turn ? '#EEEED2' : undefined}>
              <Text bold={turn} color={turn ? '#262421' : undefined} dimColor={!turn}>
                {turn ? `● ${name}` : name}
              </Text>
            </Box>
          )}
        </Box>
      )
    }
    const listWidth = Svg ? 8 * k : bodyColumns - 2
    const lines = moveLines(gs.sans, Math.floor((listWidth + 2) / (pairWidth(gs.sans.length) + 2)), Svg ? 4 : 3)
    const moveList = lines.length ? (
      <Box key="moves" flexDirection="column" width={barWidth}>
        {lines.map((segs, i) => (
          <Text key={`ml${i}`} mono dimColor={i < lines.length - 1}>
            {segs.map((s, j) => (s.last ? <Text key={`l${j}`} bold inverse>{s.t}</Text> : s.t))}
          </Text>
        ))}
      </Box>
    ) : null
    const buttons = gs.over ? (
      <Box key="actions" flexDirection="row" gap={1}>
        {room.left ? null : (
          <Button key="rematch" variant="primary" onPress={() => rematch($)}>
            {room.votes.includes(room.me) ? L('Rövanş bekleniyor…', 'Rematch offered…') : room.votes.length ? L('Rövanşı kabul et', 'Accept rematch') : L('Rövanş', 'Rematch')}
          </Button>
        )}
        <Button key="quick-again" onPress={() => leave($).then(() => quickMatch($))}>{L('Yeni rakip', 'New opponent')}</Button>
        <Button key="lobby" onPress={() => leave($)}>{L('Lobi', 'Lobby')}</Button>
      </Box>
    ) : (
      <Box key="actions" flexDirection="row" gap={1}>
        <Button key="resign" onPress={() => resign($)}>{L('Teslim ol', 'Resign')}</Button>
        <Button key="leave" onPress={() => leave($)}>{L('Çık', 'Leave')}</Button>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        {banner}
        <Box flexDirection="column" gap="xs">
        {playerBar('bar-top', opp.nick, opp.r, side === 'w' ? 'b' : 'w')}
        {svgBoard ?? (cellBoard && Client ? (
          <Box marginY={1}>
            <Client key="board" module="./board.tsx" props={boardProps} />
          </Box>
        ) : (
        <Box flexDirection="column" marginY={1}>
          {ranks.map(r => (
            <Box key={`rank-${r}`} flexDirection="row">
              <Box width={2}>
                <Text dimColor>{r + 1}</Text>
              </Box>
              {files.map(f => square(r * 8 + f))}
            </Box>
          ))}
          <Box flexDirection="row">
            <Box width={2}>
              <Text> </Text>
            </Box>
            {files.map(f => (
              <Box key={`file-${f}`} width={3} justifyContent="center">
                <Text dimColor>{'abcdefgh'[f]}</Text>
              </Box>
            ))}
          </Box>
        </Box>
        ))}
        {playerBar('bar-bottom', profile.nick, profile.rating, side)}
        </Box>
        <Text bold={myTurn || gs.over}>{status}</Text>
        {promo ? (
          <Box flexDirection="row" gap={1}>
            <Text>{L('Terfi:', 'Promote:')}</Text>
            {(['q', 'r', 'b', 'n'] as const).map(k => (
              <Button key={`promo-${k}`} onPress={() => sendMove($, sqName(promo.from) + sqName(promo.to) + k)}>
                {GLYPH[side === 'w' ? k.toUpperCase() : k]}
              </Button>
            ))}
          </Box>
        ) : null}
        {buttons}
        {moveList}
        {room.note ? <Text dimColor>{NOTE(room.note)}</Text> : null}
        {errorRow}
      </Box>
    )
  }
}
