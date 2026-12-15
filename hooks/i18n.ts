// sidechess: the language the mod speaks, Turkish or English.
//
// Every sentence is written where it is used, in both languages:
// L('Sıra sende.', 'Your move.'). The language is the person's setting, the
// same in every session; the hooks set it here as they load or change it.

export type Lang = 'tr' | 'en'

let lang: Lang = 'en'

export const setLang = (next: Lang) => {
  lang = next
}
export const getLang = (): Lang => lang

/** The Turkish or the English, as the person chose. */
export const L = (tr: string, en: string): string => (lang === 'en' ? en : tr)

// The names of the looks and sound packs, kept in Turkish in their tables.
const NAMES_EN: Record<string, string> = {
  'Ahşap': 'Wood',
  'Turnuva': 'Tournament',
  'Okyanus': 'Ocean',
  'Neon': 'Neon',
  'Gece': 'Night',
  'Mermer': 'Marble',
  'Staunton': 'Staunton',
  'Düz': 'Flat',
  'Harf': 'Letters',
  'A · Turnuva': 'A · Tournament',
  'B · Kulüp': 'B · Club',
  'C · Derin': 'C · Deep',
  'D · Seçki': 'D · Select',
  'Eski': 'Classic',
}

export const nameOf = (tr: string): string => L(tr, NAMES_EN[tr] ?? tr)

/** Wins, losses and draws: 3G 1M 0B in Turkish, 3W 1L 0D in English. */
export const record = (w: number, l: number, d: number): string => L(`${w}G ${l}M ${d}B`, `${w}W ${l}L ${d}D`)
