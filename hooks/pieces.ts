// sidechess: the chess men, drawn for this mod as SVG in a 100x100 box.
// Staunton shapes with a soft gradient, a dark outline and a shadow under
// the board's light. Pure strings.

type Shape = { body: string; detail?: string; dots?: [number, number, number][] }

const BASE = 'M21,90 H79 A5,5 0 0 0 84,85 V83 A5,5 0 0 0 79,78 H21 A5,5 0 0 0 16,83 V85 A5,5 0 0 0 21,90 Z'
const PLINTH = 'M27,78 H73 A4,4 0 0 0 73,70 H27 A4,4 0 0 0 27,78 Z'

const SHAPES: Record<string, Shape> = {
  p: {
    body:
      BASE + PLINTH +
      'M31,70 C35,60 41,55 42,47 H58 C59,55 65,60 69,70 Z' +
      'M36,48 H64 A3.5,3.5 0 0 0 64,41 H36 A3.5,3.5 0 0 0 36,48 Z' +
      'M50,15 A13.5,13.5 0 1 1 49.99,15 Z',
  },
  r: {
    body:
      BASE + PLINTH +
      'M31,70 L34,44 H66 L69,70 Z' +
      'M28,45 H72 V37 H28 Z' +
      'M28,37 V17 H37 V24 H45 V17 H55 V24 H63 V17 H72 V37 Z',
    detail: 'M34,44 H66 M31,62 H69',
  },
  b: {
    body:
      BASE + PLINTH +
      'M32,70 C36,61 42,57 43,52 H57 C58,57 64,61 68,70 Z' +
      'M36,53 H64 A3.5,3.5 0 0 0 64,46 H36 A3.5,3.5 0 0 0 36,53 Z' +
      'M50,15 C39,25 33,33 35,40 C36,45 42,47 50,47 C58,47 64,45 65,40 C67,33 61,25 50,15 Z' +
      'M50,4 A5,5 0 1 1 49.99,4 Z',
    detail: 'M57,25 L47,37',
  },
  n: {
    body:
      BASE + PLINTH +
      'M31,70 C31,61 35,55 41,51 C36,51 30,54 25,52 C19,50 18,43 23,39 L38,26 C39,20 42,15 47,11 L51,18 C64,18 74,29 74,45 C74,56 70,63 70,70 Z',
    detail: 'M51,18 C58,26 61,36 60,48 M30,46 L34,44',
    dots: [[44, 28, 2.6]],
  },
  q: {
    body:
      BASE + PLINTH +
      'M31,70 C35,60 40,55 41,50 H59 C60,55 65,60 69,70 Z' +
      'M35,51 H65 A3.5,3.5 0 0 0 65,44 H35 A3.5,3.5 0 0 0 35,51 Z' +
      'M31,44 L25,21 L38,33 L44,15 L50,31 L56,15 L62,33 L75,21 L69,44 Z',
    dots: [[25, 18, 4.5], [44, 12, 4.5], [56, 12, 4.5], [75, 18, 4.5], [50, 28, 3]],
  },
  k: {
    body:
      BASE + PLINTH +
      'M31,70 C35,60 40,55 41,50 H59 C60,55 65,60 69,70 Z' +
      'M35,51 H65 A3.5,3.5 0 0 0 65,44 H35 A3.5,3.5 0 0 0 35,51 Z' +
      'M33,44 C28,35 31,26 40,26 C44,26 47,29 50,33 C53,29 56,26 60,26 C69,26 72,35 67,44 Z' +
      'M46.5,4 H53.5 V10 H59.5 V16.5 H53.5 V27 H46.5 V16.5 H40.5 V10 H46.5 Z',
    detail: 'M38,38 H62',
  },
}

/** The inner markup of one piece; `id` keeps gradient names apart. */
export function pieceMarkup(piece: string, id: string, flat = false): string {
  const shape = SHAPES[piece.toLowerCase()]
  if (!shape) return ''
  const white = piece === piece.toUpperCase()
  const top = white ? '#FFFFFF' : '#5A5A5A'
  const bottom = white ? '#D8D2C6' : '#151515'
  const line = white ? '#1E1E1E' : '#0A0A0A'
  const detail = white ? '#3A3A3A' : '#8A8A8A'
  const fill = flat ? (white ? '#F4F1EA' : '#2A2A2A') : `url(#pg${id})`
  const grad = flat
    ? ''
    : `<linearGradient id="pg${id}" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
  // A soft shadow under the base, drawn, not filtered: filters are slow to paint.
  const shadow = `<ellipse cx="50" cy="${shape === SHAPES.p ? 87 : 89}" rx="30" ry="5.5" fill="#000" opacity="0.28"/>`
  const dots = (shape.dots ?? [])
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${white && shape === SHAPES.n ? line : fill}" stroke="${line}" stroke-width="2.4"/>`)
    .join('')
  const eye = shape === SHAPES.n
  return (
    (grad ? `<defs>${grad}</defs>` : '') +
    shadow +
    `<g>` +
    `<path d="${shape.body}" fill="${fill}" stroke="${line}" stroke-width="2.6" stroke-linejoin="round" fill-rule="nonzero"/>` +
    (shape.detail ? `<path d="${shape.detail}" fill="none" stroke="${detail}" stroke-width="2.2" stroke-linecap="round"/>` : '') +
    (eye ? (shape.dots ?? []).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${line}"/>`).join('') : dots) +
    `</g>`
  )
}
