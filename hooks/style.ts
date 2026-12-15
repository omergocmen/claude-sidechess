// sidechess: board themes and piece sets the player picks from. Pure.

import type { Settings } from '../types'

export type Theme = {
  name: string
  /** Real wood grain on the desktop board. */
  wood?: boolean
  light: string
  dark: string
  lastLight: string
  lastDark: string
  selected: string
  capture: string
  check: string
  white: string
  black: string
  dot: string
}

export const THEMES: Record<Settings['theme'], Theme> = {
  ahsap: {
    name: 'Ahşap', wood: true, light: '#E3C99A', dark: '#A97A50', lastLight: '#D9CF6A', lastDark: '#B5A43C',
    selected: '#8DBF5A', capture: '#D9714E', check: '#D64545', white: '#FFFFFF', black: '#161616', dot: '#2E4A22',
  },
  yesil: {
    name: 'Turnuva', light: '#C3D3A0', dark: '#6F9650', lastLight: '#E2DB71', lastDark: '#B3B23E',
    selected: '#F2E25C', capture: '#E07A5F', check: '#E04848', white: '#FFFFFF', black: '#141414', dot: '#24401A',
  },
  okyanus: {
    name: 'Okyanus', light: '#A9C6DE', dark: '#4E7AA3', lastLight: '#8FD3C9', lastDark: '#3E9C93',
    selected: '#F4D35E', capture: '#EE6C4D', check: '#E5383B', white: '#FFFFFF', black: '#0B132B', dot: '#0B2545',
  },
  neon: {
    name: 'Neon', light: '#2E2A4F', dark: '#17142E', lastLight: '#3D2F6E', lastDark: '#2A1F55',
    selected: '#00F5D4', capture: '#FF006E', check: '#FF2E63', white: '#7DF9FF', black: '#FF4FD8', dot: '#00F5D4',
  },
  gece: {
    name: 'Gece', light: '#5A6478', dark: '#343B4A', lastLight: '#7A6E45', lastDark: '#5C5232',
    selected: '#5FA8D3', capture: '#C8553D', check: '#D7263D', white: '#F5F5F5', black: '#F4A259', dot: '#A3D9FF',
  },
  mermer: {
    name: 'Mermer', wood: true, light: '#D6D6D6', dark: '#8C8C8C', lastLight: '#C9C27A', lastDark: '#8F8A4E',
    selected: '#7FB3D5', capture: '#D98880', check: '#CB4335', white: '#FFFFFF', black: '#101010', dot: '#1B2631',
  },
}

export const PIECE_SETS: Record<Settings['pieces'], { name: string; glyph: (p: string) => string; ink?: string }> = {
  dolu: {
    name: 'Staunton',
    glyph: p => ({ k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟︎' })[p.toLowerCase()] ?? '?',
  },
  cizgi: {
    name: 'Düz',
    glyph: p => ({ K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟︎' })[p] ?? '?',
    ink: '#111111',
  },
  harf: {
    name: 'Harf',
    glyph: p => ({ k: 'Ş', q: 'V', r: 'K', b: 'F', n: 'A', p: 'p' })[p.toLowerCase()] ?? '?',
  },
}

/** The sound packs: sounds/packs/<key>/<event>.wav. See sounds/packs/LICENSES.md. */
export const SOUND_PACKS: Record<Settings['pack'], { name: string }> = {
  A: { name: 'A · Turnuva' },
  B: { name: 'B · Kulüp' },
  C: { name: 'C · Derin' },
  D: { name: 'D · Seçki' },
  eski: { name: 'Eski' },
}

export const SETTINGS0: Settings = { theme: 'ahsap', pieces: 'dolu', sound: true, pack: 'A', anim: true, tc: 5, lang: 'tr' }

// Own keys only: 'toString' is "in" every object.
const known = <T extends object>(table: T, key: unknown): key is keyof T => typeof key === 'string' && Object.hasOwn(table, key)

/** Reads stored settings, keeping only values this version knows. */
export function cleanSettings(raw: unknown): Settings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>
  return {
    theme: known(THEMES, o.theme) ? o.theme : SETTINGS0.theme,
    pieces: known(PIECE_SETS, o.pieces) ? o.pieces : SETTINGS0.pieces,
    sound: typeof o.sound === 'boolean' ? o.sound : SETTINGS0.sound,
    pack: known(SOUND_PACKS, o.pack) ? o.pack : SETTINGS0.pack,
    anim: typeof o.anim === 'boolean' ? o.anim : SETTINGS0.anim,
    tc: o.tc === 1 || o.tc === 5 || o.tc === 10 ? o.tc : SETTINGS0.tc,
    lang: o.lang === 'en' || o.lang === 'tr' ? o.lang : SETTINGS0.lang,
  }
}

/** The ink a piece is drawn in under a theme and piece set. */
export function inkOf(p: string, theme: Theme, set: Settings['pieces']): string {
  const fixed = PIECE_SETS[set].ink
  // Outline glyphs need dark ink, which only reads on a light enough board.
  if (fixed && luminance(theme.dark) > 0.25) return fixed
  return p === p.toUpperCase() ? theme.white : theme.black
}

export function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16)
  if (!Number.isFinite(n)) return 0
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
}

/** Mixes two #rrggbb colours, t from 0 (a) to 1 (b). */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.replace('#', ''), 16)
  const pb = parseInt(b.replace('#', ''), 16)
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return a
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t)
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('')
}
