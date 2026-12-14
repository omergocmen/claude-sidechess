// The move list as chess.com lays it: numbered pairs in columns of one
// width, the last move marked. Lines of plain strings, so a pane draws each
// line as one Text (a few elements, not one per move).

export type Segment = { t: string; last?: true }

/** `sans` in pairs, `perLine` pairs to a line, the newest `maxLines` lines. */
export function moveLines(sans: readonly string[], perLine: number, maxLines: number): Segment[][] {
  const pairs = Math.ceil(sans.length / 2)
  const numW = String(Math.max(1, pairs)).length + 2
  const per = Math.max(1, perLine)
  const lines: Segment[][] = []
  const firstLine = Math.max(0, Math.ceil(pairs / per) - Math.max(1, maxLines))
  for (let line = firstLine; line * per < pairs; line++) {
    const segs: Segment[] = []
    let plain = ''
    const flush = () => {
      if (plain) segs.push({ t: plain })
      plain = ''
    }
    for (let p = line * per; p < Math.min(pairs, (line + 1) * per); p++) {
      plain += `${p + 1}.`.padEnd(numW)
      for (const i of [2 * p, 2 * p + 1]) {
        const san = sans[i]
        if (san === undefined) continue
        if (i === sans.length - 1) {
          flush()
          segs.push({ t: san, last: true })
          plain += ' '.repeat(Math.max(1, 8 - san.length))
        } else plain += san.padEnd(8)
      }
    }
    plain = plain.trimEnd()
    flush()
    lines.push(segs)
  }
  return lines
}

/** Width in cells of one pair, as `moveLines` lays it. */
export const pairWidth = (plies: number) => String(Math.max(1, Math.ceil(plies / 2))).length + 2 + 16
