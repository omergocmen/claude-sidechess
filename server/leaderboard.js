// sidechess leaderboard: a tiny HTTP service with no dependencies.
//
//   POST /v1/result  { key, uid, secret, nick, result: 'win'|'loss'|'draw' }
//   GET  /v1/top?n=25
//   GET  /v1/me?uid=...
//
// A game counts only when both players report it under the same key with
// results that agree, from two different addresses. The server keeps every
// rating itself; what a client says its rating is never counts. A player's
// first report fixes a hash of their secret, so nobody else can report as them.
//
// Run: PORT=8787 DATA=/var/lib/sidechess node leaderboard.js

'use strict'
const http = require('http')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const PORT = Number(process.env.PORT || 8787)
const DATA = process.env.DATA || path.join(__dirname, 'data')
const FILE = path.join(DATA, 'players.json')
const PENDING_MS = 60 * 60 * 1000
const START = 1200
// Only for a local test: two reports from one address may count.
const SAME_IP = process.env.ALLOW_SAME_IP === '1'

fs.mkdirSync(DATA, { recursive: true })

/** uid -> { nick, r, g, w, l, d, h (secret hash), t (last game) } */
let players = {}
try {
  players = JSON.parse(fs.readFileSync(FILE, 'utf8'))
} catch {
  players = {}
}
let dirty = false
setInterval(() => {
  if (!dirty) return
  dirty = false
  const tmp = FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(players))
  fs.renameSync(tmp, FILE)
}, 2000).unref()

/** key -> { uid, ip, result, nick, at } : the first report of a game */
const pending = new Map()
/** keys already counted, so a game counts once */
const counted = new Map()

// A small budget per address: 30 requests a minute.
const budget = new Map()
function allowed(ip) {
  const now = Date.now()
  const b = budget.get(ip) || { n: 0, since: now }
  if (now - b.since > 60000) {
    b.n = 0
    b.since = now
  }
  b.n++
  budget.set(ip, b)
  return b.n <= 30
}

setInterval(() => {
  const now = Date.now()
  for (const [k, v] of pending) if (now - v.at > PENDING_MS) pending.delete(k)
  for (const [k, at] of counted) if (now - at > 24 * PENDING_MS) counted.delete(k)
  for (const [ip, b] of budget) if (now - b.since > 120000) budget.delete(ip)
}, 60000).unref()

const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex')
const cleanNick = s => String(s || '').replace(/[^\p{L}\p{N}_.\-]/gu, '').slice(0, 20) || 'oyuncu'
const isId = s => typeof s === 'string' && /^[a-z0-9]{8,40}$/.test(s)

function expected(a, b) {
  return 1 / (1 + Math.pow(10, (b - a) / 400))
}
function kOf(p) {
  return p.g < 20 ? 40 : 24
}

// A record is made only when a game of theirs counts.
function player(uid, nick, h) {
  if (!players[uid]) players[uid] = { nick, r: START, g: 0, w: 0, l: 0, d: 0, h, t: 0 }
  return players[uid]
}

function settle(a, b) {
  // a and b: { uid, nick, result }, results already known to agree.
  const pa = player(a.uid, a.nick, a.h)
  const pb = player(b.uid, b.nick, b.h)
  const sa = a.result === 'win' ? 1 : a.result === 'loss' ? 0 : 0.5
  const ea = expected(pa.r, pb.r)
  const ra = Math.round(pa.r + kOf(pa) * (sa - ea))
  const rb = Math.round(pb.r + kOf(pb) * (1 - sa - (1 - ea)))
  for (const [p, r, s, nick] of [[pa, ra, sa, a.nick], [pb, rb, 1 - sa, b.nick]]) {
    p.r = Math.max(100, r)
    p.g++
    if (s === 1) p.w++
    else if (s === 0) p.l++
    else p.d++
    p.nick = nick
    p.t = Date.now()
  }
  dirty = true
}

function agree(x, y) {
  return (x === 'win' && y === 'loss') || (x === 'loss' && y === 'win') || (x === 'draw' && y === 'draw')
}

function send(res, code, body) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function publicView(uid, p, rank) {
  return { rank, nick: p.nick, r: p.r, g: p.g, w: p.w, l: p.l, d: p.d, me: false, id: hash(uid).slice(0, 8) }
}

function top(n) {
  return Object.entries(players)
    .filter(([, p]) => p.g > 0)
    .sort((a, b) => b[1].r - a[1].r || b[1].g - a[1].g)
    .slice(0, n)
    .map(([uid, p], i) => publicView(uid, p, i + 1))
}

function rankOf(uid) {
  const p = players[uid]
  if (!p || !p.g) return null
  let rank = 1
  for (const q of Object.values(players)) if (q.g > 0 && q.r > p.r) rank++
  return { ...publicView(uid, p, rank), me: true }
}

function body(req) {
  return new Promise((resolve, reject) => {
    let s = ''
    req.setEncoding('utf8')
    req.on('data', c => {
      s += c
      if (s.length > 4096) {
        reject(new Error('too big'))
        req.destroy()
      }
    })
    req.on('end', () => resolve(s))
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  // No proxy stands in front: the socket's address is the only one to trust.
  const ip = String(req.socket.remoteAddress || '')
  if (!allowed(ip)) return send(res, 429, { error: 'slow down' })
  const url = new URL(req.url || '/', 'http://x')
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' })
      return res.end()
    }
    if (req.method === 'GET' && url.pathname === '/v1/top') {
      const n = Math.max(1, Math.min(100, Number(url.searchParams.get('n')) || 25))
      const uid = url.searchParams.get('uid')
      return send(res, 200, { top: top(n), me: isId(uid) ? rankOf(uid) : null, players: Object.keys(players).length })
    }
    if (req.method === 'GET' && url.pathname === '/v1/health') return send(res, 200, { ok: true })
    if (req.method === 'POST' && url.pathname === '/v1/result') {
      const m = JSON.parse(await body(req))
      const key = typeof m.key === 'string' && m.key.length <= 80 ? m.key : null
      if (!key || !isId(m.uid) || typeof m.secret !== 'string' || m.secret.length < 16 || !['win', 'loss', 'draw'].includes(m.result)) {
        return send(res, 400, { error: 'bad report' })
      }
      // The secret binds the uid on first sight.
      const p = players[m.uid]
      const h = hash(m.secret)
      if (p && p.h && p.h !== h) return send(res, 403, { error: 'not yours' })
      const nick = cleanNick(m.nick)
      if (counted.has(key)) return send(res, 200, { status: 'counted', me: rankOf(m.uid) })
      const first = pending.get(key)
      if (!first) {
        pending.set(key, { uid: m.uid, ip, result: m.result, nick, h, at: Date.now() })
        return send(res, 202, { status: 'waiting' })
      }
      if (first.uid === m.uid) {
        if (first.h !== h) return send(res, 403, { error: 'not yours' })
        first.result = m.result
        return send(res, 202, { status: 'waiting' })
      }
      if ((first.ip === ip && !SAME_IP) || !agree(first.result, m.result)) {
        pending.delete(key)
        counted.set(key, Date.now())
        return send(res, 409, { error: 'reports disagree' })
      }
      pending.delete(key)
      counted.set(key, Date.now())
      settle(first, { uid: m.uid, nick, result: m.result, h })
      return send(res, 200, { status: 'counted', me: rankOf(m.uid) })
    }
    send(res, 404, { error: 'not found' })
  } catch {
    send(res, 400, { error: 'bad request' })
  }
})

server.listen(PORT, () => console.log(`sidechess leaderboard on :${PORT}, data in ${DATA}`))
