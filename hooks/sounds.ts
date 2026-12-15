// sidechess: which sound an event plays, and where its file is. Pure.

import type { Settings } from '../types'

export const SOUNDS = ['move', 'capture', 'check', 'castle', 'promote', 'select', 'start', 'found', 'win', 'lose', 'draw', 'illegal'] as const
export type Sound = (typeof SOUNDS)[number]

/** The sound of a move, read from its SAN: check first (as on chess.com),
 * then castling, promotion, a capture, a plain move. */
export function soundOfSan(san: string): Sound {
  if (/[+#]$/.test(san)) return 'check'
  if (san.startsWith('O-O')) return 'castle'
  if (san.includes('=')) return 'promote'
  if (san.includes('x')) return 'capture'
  return 'move'
}

/** The clip's path inside the mod: one folder per pack. */
export const soundAsset = (pack: Settings['pack'], name: Sound) => `sounds/packs/${pack}/${name}.wav`
