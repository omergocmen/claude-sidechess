import { L } from './i18n.ts'

// sidechess: the account, carried to another computer as one line of text.
//
// Everything that makes the player who they are lives in this computer's
// Claude data: the nick, the rating and record, and the leaderboard's id and
// secret. The account code holds all of it, so pasting it into another
// install's settings makes that install the same player, on the leaderboard
// too. The secret is in it: the code is a password and stays private.

export type Account = {
  uid: string
  secret: string
  nick: string
  rating: number
  games: number
  wins: number
  losses: number
  draws: number
}

const PREFIX = 'SC1-'
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** The nick rule, the leaderboard server's own: 3 to 16 letters, digits, _ . - */
export function nickProblem(raw: string): string | null {
  const nick = raw.trim()
  if (nick.length < 3) return L('Takma ad en az 3 karakter olmalı.', 'A nick needs at least 3 characters.')
  if (nick.length > 16) return L('Takma ad en fazla 16 karakter olabilir.', 'A nick can have at most 16 characters.')
  if (!/^[\p{L}\p{N}_.\-]+$/u.test(nick)) return L('Takma adda yalnız harf, rakam ve _ . - olabilir (boşluk olmaz).', 'A nick may hold only letters, digits and _ . - (no spaces).')
  return null
}

/** A nick from before the rule (1 to 20 characters, spaces allowed) made to fit it. */
export function fitNick(raw: string): string {
  const nick = raw.replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_.\-]/gu, '').slice(0, 16)
  return nickProblem(nick) ? `oyuncu_${nick}`.slice(0, 16).padEnd(3, '_') : nick
}

// UTF-8 by way of encodeURIComponent, which every JavaScript has.
function utf8(text: string): number[] {
  const out: number[] = []
  const esc = encodeURIComponent(text)
  for (let i = 0; i < esc.length; i++) {
    if (esc[i] === '%') {
      out.push(parseInt(esc.slice(i + 1, i + 3), 16))
      i += 2
    } else out.push(esc.charCodeAt(i))
  }
  return out
}

// Base64url, written out: the hooks' environment has no btoa.
function toBase64(text: string): string {
  const bytes = utf8(text)
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b, c] = [bytes[i]!, bytes[i + 1], bytes[i + 2]]
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0)
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]!
    if (b !== undefined) out += ALPHABET[(n >> 6) & 63]!
    if (c !== undefined) out += ALPHABET[n & 63]!
  }
  return out
}

function fromBase64(code: string): string | null {
  const bytes: number[] = []
  let n = 0
  let bits = 0
  for (const ch of code) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) return null
    n = (n << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((n >> bits) & 255)
      n &= (1 << bits) - 1
    }
  }
  try {
    return decodeURIComponent(bytes.map(b => '%' + b.toString(16).padStart(2, '0')).join(''))
  } catch {
    return null
  }
}

/** Four characters that change when any of the rest does, to catch a code cut short. */
function check(body: string): string {
  let h = 2166136261
  for (let i = 0; i < body.length; i++) h = Math.imul(h ^ body.charCodeAt(i), 16777619) >>> 0
  return toBase64(String.fromCharCode(h & 127, (h >> 8) & 127, (h >> 16) & 127, (h >> 24) & 127)).slice(0, 4)
}

export function makeAccountCode(a: Account): string {
  const body = toBase64(JSON.stringify([a.uid, a.secret, a.nick, a.rating, a.games, a.wins, a.losses, a.draws]))
  return PREFIX + body + '.' + check(body)
}

const count = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 1_000_000 ? x : null)

/** The account in a pasted code, or null for anything that is not one. */
export function readAccountCode(raw: string): Account | null {
  const text = raw.replace(/\s+/g, '')
  if (!text.startsWith(PREFIX)) return null
  const [body, sum] = text.slice(PREFIX.length).split('.')
  if (!body || !sum || check(body) !== sum) return null
  const json = fromBase64(body)
  if (!json) return null
  let v: unknown
  try {
    v = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(v) || v.length !== 8) return null
  const [uid, secret, nick, rating, games, wins, losses, draws] = v as unknown[]
  const id = (x: unknown) => typeof x === 'string' && /^[a-z0-9]{8,40}$/.test(x)
  if (!id(uid) || !id(secret) || typeof nick !== 'string') return null
  const r = typeof rating === 'number' && rating >= 100 && rating <= 3000 ? Math.round(rating) : null
  const [g, w, l, d] = [count(games), count(wins), count(losses), count(draws)]
  if (r === null || g === null || w === null || l === null || d === null) return null
  return { uid: uid as string, secret: secret as string, nick: fitNick(nick), rating: r, games: g, wins: w, losses: l, draws: d }
}
