import { blank } from './pictures'

// Screenshots of one long page, taken one after another while scrolling, joined into one: where each goes on from the last is
// found by what they both show, and a bar that stays at the top or the foot of the screen is kept once (as Tailor and
// Stitch & Share do it).
const COLUMNS = 96
function rowsOf(canvas: HTMLCanvasElement): Float32Array {
  // Each row as a few numbers: its shade in 96 places. The scroll bar at the right edge moves by itself, so it is left out.
  const { width, height } = canvas, ctx = canvas.getContext('2d', { willReadFrequently: true })!, out = new Float32Array(COLUMNS * height), wide = width * 0.97 / COLUMNS
  for (let top = 0; top < height; top += 256) {
    const rows = Math.min(256, height - top), { data } = ctx.getImageData(0, top, width, rows)
    for (let r = 0; r < rows; r++) for (let c = 0; c < COLUMNS; c++) {
      const from = Math.floor(c * wide), to = Math.max(from + 1, Math.floor((c + 1) * wide))
      let sum = 0
      for (let x = from; x < to; x++) { const i = (r * width + x) * 4; sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114 }
      out[(top + r) * COLUMNS + c] = sum / (to - from)
    }
  }
  return out
}
const apart = (a: Float32Array, ra: number, b: Float32Array, rb: number) => { let sum = 0; for (let c = 0; c < COLUMNS; c++) sum += Math.abs(a[ra * COLUMNS + c] - b[rb * COLUMNS + c]); return sum / COLUMNS }
// How much is on each row: its shades' distance from their middle. A blank row matches any other, and says nothing of where
// the pictures meet; on a full one, the same small difference counts for less.
const fullness = (a: Float32Array) => Float32Array.from({ length: a.length / COLUMNS }, (_, r) => { let sum = 0, off = 0; for (let c = 0; c < COLUMNS; c++) sum += a[r * COLUMNS + c]; const mean = sum / COLUMNS; for (let c = 0; c < COLUMNS; c++) off += Math.abs(a[r * COLUMNS + c] - mean); return off / COLUMNS })

export type Join = { cut: number; from: number; foot: number; sure: boolean }
export function findJoin(upper: HTMLCanvasElement, lower: HTMLCanvasElement): Join {
  const a = rowsOf(upper), b = rowsOf(lower), ha = upper.height, hb = lower.height, near = Math.min(ha, hb)
  let head = 0, foot = 0
  while (head < near * 0.35 && apart(a, head, b, head) < 2.5) head++
  while (foot < near * 0.3 && apart(a, ha - 1 - foot, b, hb - 1 - foot) < 2.5) foot++
  const end = ha - foot, most = Math.min(end - head, hb - foot - head)
  const fullA = fullness(a), fullB = fullness(b)
  let best = { at: end, score: Infinity }
  for (let overlap = Math.max(24, Math.round(near * 0.02)); overlap <= most; overlap++) {
    const at = end - overlap, step = Math.max(1, Math.floor(overlap / 80))
    let differ = 0, held = 0, told = 0, n = 0
    for (let r = 0; r < overlap; r += step) {
      const full = (fullA[at + r] + fullB[head + r]) / 2
      n++; differ += apart(a, at + r, b, head + r); held += full
      if (full > 2) told++
      if (n > 16 && differ > (held + n * 1.5) * 0.5) break
    }
    if (told < 4) continue
    // Of places that fit as well, the one where more is seen in both.
    const score = differ / (held + n * 1.5) - 0.02 * overlap / near
    if (score < best.score) best = { at, score }
  }
  return best.score < 0.16 ? { cut: best.at, from: head, foot, sure: true } : { cut: end, from: head, foot, sure: false }
}
export function joinLong(pictures: HTMLCanvasElement[]): { canvas: HTMLCanvasElement; unsure: number[] } {
  const width = pictures[0].width
  const same = pictures.map(p => { if (p.width === width) return p; const c = blank(width, p.height * width / p.width); c.getContext('2d')!.drawImage(p, 0, 0, c.width, c.height); return c })
  const joins = same.slice(1).map((p, i) => findJoin(same[i], p))
  const parts = same.map((p, i) => ({ p, from: i ? joins[i - 1].from : 0, to: i < joins.length ? joins[i].cut : p.height }))
  const height = parts.reduce((n, part) => n + Math.max(0, part.to - part.from), 0)
  if (height > 32000) throw new Error('Together these are too long for one picture. Join fewer at a time.')
  const canvas = blank(width, height), ctx = canvas.getContext('2d')!
  let y = 0
  for (const { p, from, to } of parts) if (to > from) { ctx.drawImage(p, 0, from, width, to - from, 0, y, width, to - from); y += to - from }
  return { canvas, unsure: joins.flatMap((join, i) => join.sure ? [] : [i + 2]) }
}
