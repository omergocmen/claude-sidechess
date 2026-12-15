// sidechess: the desktop board, one SVG picture per square, and the result
// banner. Pure string building: the hooks module puts each square in a card
// Button, so the size of every square is exact whatever font the app uses.

import type { Theme } from './style.ts'
import { pieceMarkup } from './pieces.ts'

export type SquareArt = {
  /** Picture size in CSS pixels. */
  size: number
  light: boolean
  theme: Theme
  /** The piece letter (KQRBNP white, kqrbnp black), or null. */
  piece: string | null
  /** 'staunton' drawn pieces, 'flat' drawn without shading, 'letter' a letter. */
  style: 'staunton' | 'flat' | 'letter'
  /** The letter for the 'letter' style. */
  letter: string
  last: boolean
  selected: boolean
  /** A square the selected piece may move to. */
  target: boolean
  check: boolean
  /** The piece just landed here: it drops in. */
  drop: boolean
  /** A piece was just taken here: a burst. */
  burst: boolean
  /** Varies the wood from square to square. */
  seed: number
  /** Coordinates written in the corner, as on a real board. */
  fileLabel?: string
  rankLabel?: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Wood grain drawn as a few soft wavy lines, varied by the seed: no filter,
// so 64 squares paint at once without a stall.
function wood(light: boolean, seed: number): string {
  let x = (seed * 9301 + 49297) % 233280
  const rnd = () => {
    x = (x * 9301 + 49297) % 233280
    return x / 233280
  }
  const dark = light ? '#8A5A2B' : '#3B2010'
  const pale = light ? '#FFF3DC' : '#B07A4A'
  const lines: string[] = []
  for (let i = 0; i < 9; i++) {
    const y = 4 + i * 11 + rnd() * 6
    const a = (rnd() - 0.5) * 6
    const b = (rnd() - 0.5) * 6
    const w = 0.6 + rnd() * 1.8
    const color = rnd() < 0.62 ? dark : pale
    const op = (0.1 + rnd() * 0.16).toFixed(2)
    lines.push(`<path d="M-5 ${y.toFixed(1)} C30 ${(y + a).toFixed(1)} 70 ${(y + b).toFixed(1)} 105 ${(y + a / 2).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${w.toFixed(1)}" opacity="${op}"/>`)
  }
  const rot = seed % 3 === 0 ? ' transform="rotate(90 50 50)"' : ''
  return `<g${rot}>${lines.join('')}</g>`
}

export function squareSvg(a: SquareArt): string {
  const t = a.theme
  const base = a.light ? t.light : t.dark
  const out: string[] = [`<rect width="100" height="100" fill="${base}"/>`]
  if (t.wood) out.push(wood(a.light, a.seed))
  // Highlights lie over the wood, so its grain still shows through.
  if (a.last) out.push(`<rect width="100" height="100" fill="${a.light ? t.lastLight : t.lastDark}" opacity="0.62"/>`)
  if (a.selected) out.push(`<rect width="100" height="100" fill="${t.selected}" opacity="0.7"/>`)
  if (a.check) {
    out.push(
      `<radialGradient id="k${a.seed}"><stop offset="0" stop-color="${t.check}"/><stop offset=".6" stop-color="${t.check}" stop-opacity=".7"/><stop offset="1" stop-color="${t.check}" stop-opacity="0"/></radialGradient>` +
        `<circle cx="50" cy="50" r="62" fill="url(#k${a.seed})"><animate attributeName="opacity" values="1;.45;1" dur="1.1s" repeatCount="indefinite"/></circle>`,
    )
  }
  const coord = a.light ? t.dark : t.light
  if (a.rankLabel) out.push(`<text x="6" y="19" font-family="Segoe UI,Arial,sans-serif" font-size="16" font-weight="700" fill="${coord}">${esc(a.rankLabel)}</text>`)
  if (a.fileLabel) out.push(`<text x="94" y="95" text-anchor="end" font-family="Segoe UI,Arial,sans-serif" font-size="16" font-weight="700" fill="${coord}">${esc(a.fileLabel)}</text>`)
  if (a.burst) {
    out.push(
      `<circle cx="50" cy="50" r="12" fill="none" stroke="#FFD166" stroke-width="9" opacity="0">` +
        `<animate attributeName="r" from="12" to="62" dur=".5s" fill="freeze"/>` +
        `<animate attributeName="opacity" values="1;0" dur=".5s" fill="freeze"/></circle>`,
    )
  }
  if (a.piece) {
    let art: string
    if (a.style === 'letter') {
      const white = a.piece === a.piece.toUpperCase()
      art = `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI,Arial,sans-serif" font-size="58" font-weight="800" fill="${white ? '#FFFFFF' : '#151515'}" stroke="${white ? '#151515' : '#E8E8E8'}" stroke-width="2.5" paint-order="stroke">${esc(a.letter)}</text>`
    } else {
      art = pieceMarkup(a.piece, `q${a.seed}`, a.style === 'flat')
    }
    const drop = a.drop
      ? `<animateTransform attributeName="transform" type="translate" values="0 -16;0 3;0 0" keyTimes="0;.7;1" dur=".28s" fill="freeze"/>`
      : ''
    out.push(`<g>${drop}<g transform="translate(50 54) scale(1.1) translate(-50 -54)">${art}</g></g>`)
  }
  if (a.target) {
    out.push(
      a.piece
        ? `<circle cx="50" cy="50" r="45" fill="none" stroke="rgba(0,0,0,0.3)" stroke-width="7"/>`
        : `<circle cx="50" cy="50" r="14" fill="rgba(0,0,0,0.26)"/>`,
    )
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a.size}" height="${a.size}" viewBox="0 0 100 100">${out.join('')}</svg>`
}


export type CardPlayer = { nick: string; rating: number; color: 'w' | 'b' }

/** The card laid over the board when a game ends, as chess.com shows it:
 * the result and how it came, both players with the winner ringed, the
 * score between them, the time control and my rating change. One accent
 * colour by result; no confetti. 640 wide, drawn at the slot's width. */
export function resultCardSvg(o: {
  kind: 'win' | 'lose' | 'draw'
  title: string
  sub: string
  me: CardPlayer
  opp: CardPlayer
  /** My rating change, when the game moved it. */
  delta: number | null
  /** The time control's label, e.g. "5 dakika". */
  tc: string
  hint: string
}): string {
  const W = 640
  const H = 330
  const WON = '#81B64C'
  const accent = o.kind === 'win' ? WON : o.kind === 'lose' ? '#D45545' : '#A9A6A0'
  const font = `font-family="'Segoe UI Variable Display','Segoe UI',system-ui,-apple-system,sans-serif"`
  const winner = o.kind === 'win' ? 'me' : o.kind === 'lose' ? 'opp' : null
  const score = o.kind === 'win' ? ['1', '0'] : o.kind === 'lose' ? ['0', '1'] : ['½', '½']
  const player = (who: 'me' | 'opp', cx: number) => {
    const pl = o[who]
    const won = winner === who
    const S = 72
    const x = cx - S / 2
    const y = 150
    // Each king on the tile it reads best on.
    const bg = pl.color === 'w' ? '#45423E' : '#E6E3DA'
    const king = pl.color === 'w' ? 'K' : 'k'
    const parts = [
      won ? `<rect x="${x - 5}" y="${y - 5}" width="${S + 10}" height="${S + 10}" rx="17" fill="none" stroke="${WON}" stroke-width="3"/>` : '',
      `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="13" fill="${bg}"/>`,
      `<g transform="translate(${x + 6} ${y + 4}) scale(${(S - 12) / 100})">${pieceMarkup(king, `rc${o.kind}${who}${pl.color}`, false)}</g>`,
      won
        ? `<g transform="translate(${x + S - 4} ${y - 2})"><circle r="13" fill="${WON}" stroke="#262522" stroke-width="3"/>` +
          `<path d="M-6.5 3.5 L-6.5 -3 L-3.2 0 L0 -5 L3.2 0 L6.5 -3 L6.5 3.5 Z" fill="#fff"/></g>`
        : '',
      `<text x="${cx}" y="${y + S + 30}" text-anchor="middle" ${font} font-size="17" font-weight="600" fill="#EDEBE8">${esc(pl.nick)}</text>`,
    ]
    // The rating, and beside mine what this game did to it.
    const ry = y + S + 54
    if (who === 'me' && o.delta !== null) {
      const d = o.delta
      const label = d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0'
      const tone = d > 0 ? '#81B64C' : d < 0 ? '#D45545' : '#A9A6A0'
      const pw = 14 + label.length * 8.5
      parts.push(
        `<text x="${cx - 4}" y="${ry}" text-anchor="end" ${font} font-size="15" fill="#9C9994">${pl.rating}</text>`,
        `<rect x="${cx + 4}" y="${ry - 15}" width="${pw}" height="21" rx="10.5" fill="${tone}" fill-opacity=".16"/>`,
        `<text x="${cx + 4 + pw / 2}" y="${ry}" text-anchor="middle" ${font} font-size="13.5" font-weight="700" fill="${tone}">${label}</text>`,
      )
    } else {
      parts.push(`<text x="${cx}" y="${ry}" text-anchor="middle" ${font} font-size="15" fill="#9C9994">${pl.rating}</text>`)
    }
    return parts.join('')
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>` +
    `<filter id="cs" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000" flood-opacity=".5"/></filter>` +
    `<clipPath id="cc"><rect x="10" y="6" width="${W - 20}" height="${H - 22}" rx="18"/></clipPath>` +
    `<radialGradient id="cg" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="${accent}" stop-opacity=".16"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    // In: a short rise and fade.
    // With no animation at all the card simply shows.
    `<g><animate attributeName="opacity" values="0;1" dur=".22s" fill="freeze"/>` +
    `<animateTransform attributeName="transform" type="translate" values="0 14;0 0" dur=".26s" calcMode="spline" keySplines=".2 .8 .2 1" fill="freeze"/>` +
    `<rect x="10" y="6" width="${W - 20}" height="${H - 22}" rx="18" fill="#262522" filter="url(#cs)"/>` +
    `<g clip-path="url(#cc)">` +
    `<rect x="10" y="6" width="${W - 20}" height="150" fill="url(#cg)"/>` +
    `<rect x="10" y="6" width="${W - 20}" height="5" fill="${accent}"/>` +
    `</g>` +
    `<rect x="10.5" y="6.5" width="${W - 21}" height="${H - 23}" rx="17.5" fill="none" stroke="#FFFFFF" stroke-opacity=".07"/>` +
    `<text x="${W / 2}" y="68" text-anchor="middle" ${font} font-size="36" font-weight="700" letter-spacing="-.5" fill="#F7F6F4">${esc(o.title)}</text>` +
    `<text x="${W / 2}" y="100" text-anchor="middle" ${font} font-size="17" fill="#A9A6A0">${esc(o.sub)}</text>` +
    `<line x1="48" y1="126" x2="${W - 48}" y2="126" stroke="#FFFFFF" stroke-opacity=".07"/>` +
    player('me', 170) +
    player('opp', W - 170) +
    `<text x="${W / 2}" y="198" text-anchor="middle" ${font} font-size="34" font-weight="700" fill="#EDEBE8">` +
    `<tspan fill="${winner === 'me' ? '#F7F6F4' : '#8C8984'}">${score[0]}</tspan><tspan fill="#5E5B57" dx="10">–</tspan><tspan fill="${winner === 'opp' ? '#F7F6F4' : '#8C8984'}" dx="10">${score[1]}</tspan></text>` +
    `<text x="${W / 2}" y="224" text-anchor="middle" ${font} font-size="13.5" fill="#8C8984">${esc(o.tc)}</text>` +
    `<text x="${W / 2}" y="${H - 30}" text-anchor="middle" ${font} font-size="13" fill="#6F6C67">${esc(o.hint)}</text>` +
    `</g></svg>`
  )
}

export type BoardArt = {
  /** One square's size in CSS pixels. */
  px: number
  theme: Theme
  style: SquareArt['style']
  /** 64 squares in display order, top-left first: piece letter or null. */
  pieces: (string | null)[]
  letters: string[]
  ranks: string[]
  files: string[]
  last: number[]
  selected: number
  targets: number[]
  check: number
  /** Display index of each square (a1 = 0 on the board) for wood seeds. */
  seeds: number[]
  /** The last move, to animate: display indices; null for no animation. */
  slide: { from: number; to: number; captured: string | null } | null
  fx: 'win' | 'lose' | 'draw' | null
  /** A piece held under the pointer: display indices; null when none. */
  held?: { from: number; over: number } | null
}

const CONF = ['#FF4D6D', '#FFD166', '#06D6A0', '#4CC9F0', '#B794F4', '#FF9F1C']

/** The whole board as one picture: squares, then pieces, then marks and effects. */
export function boardSvg(b: BoardArt): string {
  const W = b.px * 8
  const at = (i: number) => ({ x: (i % 8) * b.px, y: Math.floor(i / 8) * b.px })
  const nest = (i: number, inner: string, extra = '') => {
    const { x, y } = at(i)
    return `<svg x="${x}" y="${y}" width="${b.px}" height="${b.px}" viewBox="0 0 100 100"${extra}>${inner}</svg>`
  }
  const strip = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')
  const out: string[] = []
  // Squares: wood, highlights, coordinates, the king's glow.
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 8)
    const col = i % 8
    out.push(
      nest(
        i,
        strip(
          squareSvg({
            size: b.px, light: (row + col) % 2 === 0, theme: b.theme, piece: null, style: b.style, letter: '',
            last: b.last.includes(i), selected: i === b.selected, target: false, check: i === b.check,
            drop: false, burst: false, seed: b.seeds[i] ?? i + 1,
            fileLabel: row === 7 ? b.files[col] : undefined, rankLabel: col === 0 ? b.ranks[row] : undefined,
          }),
        ),
      ),
    )
  }
  // Pieces; the one that moved last slides in on top, over what it took.
  const piece = (i: number, p: string, id: string, anim = '') => {
    const art =
      b.style === 'letter'
        ? `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI,Arial,sans-serif" font-size="58" font-weight="800" fill="${p === p.toUpperCase() ? '#FFFFFF' : '#151515'}" stroke="${p === p.toUpperCase() ? '#151515' : '#E8E8E8'}" stroke-width="2.5" paint-order="stroke">${esc(b.letters[i] ?? p)}</text>`
        : pieceMarkup(p, id, b.style === 'flat')
    return nest(i, `<g>${anim}<g transform="translate(50 54) scale(1.1) translate(-50 -54)">${art}</g></g>`, ' overflow="visible"')
  }
  const held = b.held && b.held.over >= 0 && b.held.over !== b.held.from && b.pieces[b.held.from] ? b.held : null
  for (let i = 0; i < 64; i++) {
    const p = b.pieces[i]
    if (!p || (b.slide && b.slide.to === i)) continue
    // A held piece leaves a ghost on its square.
    out.push(held && held.from === i ? nest(i, `<g opacity=".3"><g transform="translate(50 54) scale(1.1) translate(-50 -54)">${b.style === 'letter' ? '' : pieceMarkup(p, `g${i}`, b.style === 'flat')}</g></g>`) : piece(i, p, `p${i}`))
  }
  if (b.slide) {
    const { from, to, captured } = b.slide
    const p = b.pieces[to]
    if (captured) {
      out.push(
        piece(to, captured, 'cap', `<animate attributeName="opacity" values="1;1;0" keyTimes="0;.6;1" dur=".32s" fill="freeze"/>`),
      )
    }
    if (p) {
      const dx = ((from % 8) - (to % 8)) * 100
      const dy = (Math.floor(from / 8) - Math.floor(to / 8)) * 100
      out.push(
        piece(
          to,
          p,
          'mv',
          `<animateTransform attributeName="transform" type="translate" values="${dx} ${dy};0 0" keySplines=".25 .1 .25 1" calcMode="spline" dur=".3s" fill="freeze"/>`,
        ),
      )
    }
    if (captured) {
      const { x, y } = at(to)
      const cx = x + b.px / 2
      const cy = y + b.px / 2
      out.push(
        `<circle cx="${cx}" cy="${cy}" r="0" fill="none" stroke="#FFD166" stroke-width="${b.px * 0.09}" opacity="0">` +
          `<animate attributeName="r" values="${b.px * 0.1};${b.px * 0.75}" begin=".26s" dur=".45s" fill="freeze"/>` +
          `<animate attributeName="opacity" values="1;0" begin=".26s" dur=".45s" fill="freeze"/></circle>`,
      )
      for (let k = 0; k < 8; k++) {
        const ang = (Math.PI * 2 * k) / 8
        out.push(
          `<circle cx="${cx}" cy="${cy}" r="${b.px * 0.05}" fill="${CONF[k % CONF.length]}" opacity="0">` +
            `<animate attributeName="cx" values="${cx};${(cx + Math.cos(ang) * b.px * 0.9).toFixed(1)}" begin=".26s" dur=".5s" fill="freeze"/>` +
            `<animate attributeName="cy" values="${cy};${(cy + Math.sin(ang) * b.px * 0.9).toFixed(1)}" begin=".26s" dur=".5s" fill="freeze"/>` +
            `<animate attributeName="opacity" values="1;0" begin=".26s" dur=".5s" fill="freeze"/></circle>`,
        )
      }
    }
  }
  // Where the selected piece may go.
  for (const i of b.targets) {
    const { x, y } = at(i)
    out.push(
      b.pieces[i]
        ? `<circle cx="${x + b.px / 2}" cy="${y + b.px / 2}" r="${b.px * 0.45}" fill="none" stroke="rgba(0,0,0,0.32)" stroke-width="${b.px * 0.07}"/>`
        : `<circle cx="${x + b.px / 2}" cy="${y + b.px / 2}" r="${b.px * 0.14}" fill="rgba(0,0,0,0.26)"/>`,
    )
  }
  // The held piece, over the square beneath the pointer, framed and lifted.
  if (held) {
    const { x, y } = at(held.over)
    const t = Math.max(3, b.px * 0.06)
    out.push(`<rect x="${x + t / 2}" y="${y + t / 2}" width="${b.px - t}" height="${b.px - t}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="${t}"/>`)
    const p = b.pieces[held.from] as string
    out.push(nest(held.over, `<g transform="translate(50 54) scale(1.28) translate(-50 -54)">${b.style === 'letter' ? `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI,Arial,sans-serif" font-size="58" font-weight="800" fill="${p === p.toUpperCase() ? '#FFFFFF' : '#151515'}" stroke="${p === p.toUpperCase() ? '#151515' : '#E8E8E8'}" stroke-width="2.5" paint-order="stroke">${esc(b.letters[held.from] ?? p)}</text>` : pieceMarkup(p, 'held', b.style === 'flat')}</g>`, ' overflow="visible"'))
  }
  // The end of the game.
  if (b.fx === 'win') {
    for (let k = 0; k < 40; k++) {
      const x = ((k * 53) % 100) / 100 * W
      const delay = ((k * 7) % 10) / 8
      out.push(
        `<rect x="${x.toFixed(1)}" y="-12" width="${b.px * 0.12}" height="${b.px * 0.2}" rx="2" fill="${CONF[k % CONF.length]}" transform="rotate(${(k * 37) % 360} ${x.toFixed(1)} 0)">` +
          `<animate attributeName="y" values="-14;${W + 14}" begin="${delay}s" dur="2.2s" repeatCount="2" fill="freeze"/></rect>`,
      )
    }
  } else if (b.fx === 'lose') {
    out.push(`<rect width="${W}" height="${W}" fill="#000" opacity="0"><animate attributeName="opacity" values="0;.38" dur="1.2s" fill="freeze"/></rect>`)
  } else if (b.fx === 'draw') {
    out.push(`<rect width="${W}" height="${W}" fill="#9FC5E8" opacity="0"><animate attributeName="opacity" values="0;.25;0" dur="1.6s" fill="freeze"/></rect>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">${out.join('')}</svg>`
}

/** One square for the cell grid: as wide as its cell box, taller than it
 * needs, the piece in the middle. The box shows the middle and cuts the rest,
 * so the square is covered whatever the cell's height is to its width. */
export type TallSquareArt = Omit<SquareArt, 'size' | 'fileLabel' | 'rankLabel'> & {
  /** The piece is held elsewhere: a faint ghost stays. */
  ghost?: boolean
  /** The held piece is over this square: the square is framed (the piece
   * itself follows the pointer, drawn by `floatingPieceSvg`). */
  lift?: string | null
}

// Square pictures already drawn, per theme: a redraw asks for the same 64
// again, most of them unchanged, and gets the very same strings back.
const drawnSquares = new WeakMap<Theme, Map<string, string>>()

/** A square's own colour on the cell board: its shade, tinted for the last
 * move and for the piece picked up. The cell box paints it, so the picture on
 * top carries no background and an empty square needs none at all. */
export function squareColor(t: Theme, light: boolean, last: boolean, selected: boolean): string {
  let c = light ? t.light : t.dark
  if (last) c = mix(c, light ? t.lastLight : t.lastDark, 0.62)
  if (selected) c = mix(c, t.selected, 0.7)
  return c
}

function mix(a: string, b: string, w: number): string {
  const rgb = (h: string) => {
    const s = h.replace('#', '')
    const f = s.length === 3 ? s.split('').map(ch => ch + ch).join('') : s
    return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16) || 0)
  }
  const x = rgb(a)
  const y = rgb(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * w).toString(16).padStart(2, '0')).join('')
}

/** What a square of the cell board draws over its colour: its piece, the
 * target mark, the check glow, the capture burst, the frame under a dragged
 * piece; '' when nothing (the box's colour is the whole square). */
export function tallSquareSvg(a: TallSquareArt): string {
  if (!a.piece && !a.target && !a.check && !a.burst && !a.lift) return ''
  const sig = `${+a.light}${+a.last}${+a.selected}${+a.target}${+a.check}${+a.drop}${+a.burst}${+!!a.ghost}|${a.piece ?? ''}|${a.lift ?? ''}|${a.style}|${a.letter}|${a.seed}`
  let seen = drawnSquares.get(a.theme)
  if (!seen) drawnSquares.set(a.theme, (seen = new Map()))
  const have = seen.get(sig)
  if (have !== undefined) return have
  const made = drawTallSquare(a)
  if (seen.size > 4096) seen.clear()
  seen.set(sig, made)
  return made
}

function drawTallSquare(a: TallSquareArt): string {
  const t = a.theme
  const H = 160
  const cy = H / 2
  const out: string[] = []
  if (a.check) {
    out.push(
      `<radialGradient id="k${a.seed}"><stop offset="0" stop-color="${t.check}"/><stop offset=".6" stop-color="${t.check}" stop-opacity=".7"/><stop offset="1" stop-color="${t.check}" stop-opacity="0"/></radialGradient>` +
        `<circle cx="50" cy="${cy}" r="62" fill="url(#k${a.seed})"><animate attributeName="opacity" values="1;.45;1" dur="1.1s" repeatCount="indefinite"/></circle>`,
    )
  }
  if (a.burst) {
    out.push(
      `<circle cx="50" cy="${cy}" r="12" fill="none" stroke="#FFD166" stroke-width="9" opacity="0">` +
        `<animate attributeName="r" from="12" to="62" dur=".5s" fill="freeze"/>` +
        `<animate attributeName="opacity" values="1;0" dur=".5s" fill="freeze"/></circle>`,
    )
  }
  const art = (p: string, id: string) => {
    if (a.style === 'letter') {
      const white = p === p.toUpperCase()
      return `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI,Arial,sans-serif" font-size="58" font-weight="800" fill="${white ? '#FFFFFF' : '#151515'}" stroke="${white ? '#151515' : '#E8E8E8'}" stroke-width="2.5" paint-order="stroke">${esc(a.letter || p)}</text>`
    }
    return pieceMarkup(p, id, a.style === 'flat')
  }
  // The piece box (0..100) sits in the middle of the tall square.
  const dy = cy - 50
  if (a.piece) {
    const drop = a.drop
      ? `<animateTransform attributeName="transform" type="translate" values="0 -10;0 2;0 0" keyTimes="0;.7;1" dur=".2s" fill="freeze"/>`
      : ''
    out.push(
      `<g transform="translate(0 ${dy})"${a.ghost ? ' opacity=".3"' : ''}><g>${drop}<g transform="translate(50 52) scale(0.94) translate(-50 -54)">${art(a.piece, `q${a.seed}`)}</g></g></g>`,
    )
  }
  if (a.target) {
    out.push(
      a.piece
        ? `<circle cx="50" cy="${cy}" r="45" fill="none" stroke="rgba(0,0,0,0.3)" stroke-width="7"/>`
        : `<circle cx="50" cy="${cy}" r="14" fill="rgba(0,0,0,0.26)"/>`,
    )
  }
  if (a.lift) {
    out.push(`<rect x="3" y="${dy + 3}" width="94" height="94" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="6"/>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${H * 10}" viewBox="0 0 100 ${H}">${out.join('')}</svg>`
}

const floating = new Map<string, string>()

/** The piece under the pointer while it is dragged, as chess.com draws it:
 * a little larger, on nothing, with a deeper shadow. As tall as a square
 * picture (100 by 160), the piece in the middle, so it centres the same way. */
export function floatingPieceSvg(piece: string, style: TallSquareArt['style'], letter: string, dx = 0, dy = 0): string {
  // dx, dy: how far the piece sits off the picture's middle, in its units (a
  // square is 100 wide): what the cell grid cannot place, the picture does.
  const ox = Math.round(dx)
  const oy = Math.round(dy)
  const key = `${piece}|${style}|${letter}|${ox}|${oy}`
  const have = floating.get(key)
  if (have !== undefined) return have
  const art =
    style === 'letter'
      ? `<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI,Arial,sans-serif" font-size="58" font-weight="800" fill="${piece === piece.toUpperCase() ? '#FFFFFF' : '#151515'}" stroke="${piece === piece.toUpperCase() ? '#151515' : '#E8E8E8'}" stroke-width="2.5" paint-order="stroke">${esc(letter || piece)}</text>`
      : pieceMarkup(piece, 'float', style === 'flat')
  const made =
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1600" viewBox="0 0 100 160">` +
    `<g transform="translate(${ox} ${oy})"><ellipse cx="50" cy="${80 + 42}" rx="30" ry="7" fill="#000" opacity="0.22"/>` +
    `<g transform="translate(0 30)"><g transform="translate(50 52) scale(1.02) translate(-50 -54)">${art}</g></g></g></svg>`
  if (floating.size > 2000) floating.clear()
  floating.set(key, made)
  return made
}
