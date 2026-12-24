import { chance } from './chance'
import { sizeOf, sizeFor, write, type Draw, type Paper } from './print'
import { t, uiLocale } from './language'

// A word search, as Discovery's Puzzlemaker makes them: the words hidden in a square of letters, with where they are on a second page.
export type Hard = 'easy' | 'slanted' | 'backwards'
export type Hidden = { word: string; cells: [number, number][] }
export type Search = { side: number; grid: string[][]; hidden: Hidden[]; left: string[] }
const WAYS: Record<Hard, [number, number][]> = { easy: [[1, 0], [0, 1]], slanted: [[1, 0], [0, 1], [1, 1], [1, -1]], backwards: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] }
// The letters of a word as people count them (an accent stays on its letter), without spaces and hyphens.
export const lettersOf = (word: string) => { const plain = word.normalize('NFC').toLocaleUpperCase(uiLocale()).replace(/[^\p{L}\p{M}\p{N}]/gu, ''); return typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(plain)].map(s => s.segment) : [...plain] }
export function makeSearch(words: string[], hard: Hard, side = 0): Search {
  const list = [...new Map(words.map(word => ({ word, letters: lettersOf(word) })).filter(w => w.letters.length > 1).map(w => [w.letters.join(''), w])).values()].sort((a, b) => b.letters.length - a.letters.length)
  const longest = list[0]?.letters.length ?? 0, all = list.reduce((n, w) => n + w.letters.length, 0), least = side || Math.max(10, longest, Math.ceil(Math.sqrt(all * 1.9)))
  let best: Search | null = null
  // Tried several times over; a larger square only when some words found no room.
  for (let size = least; size <= (side || Math.max(least, 30)); size += 2) {
    for (let go = 0; go < 12; go++) {
      const grid = Array.from({ length: size }, () => Array<string>(size).fill('')), hidden: Hidden[] = [], left: string[] = []
      for (const { word, letters } of list) {
        const n = letters.length, spots: [number, number, number, number, number][] = []
        for (const [dx, dy] of WAYS[hard]) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const ex = x + dx * (n - 1), ey = y + dy * (n - 1)
          if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue
          let shared = 0, fits = true
          for (let i = 0; i < n && fits; i++) { const there = grid[y + dy * i][x + dx * i]; if (there) { if (there === letters[i]) shared++; else fits = false } }
          if (fits && shared < n) spots.push([x, y, dx, dy, shared])
        }
        if (!spots.length) { left.push(word); continue }
        // Crossing another word is nicer, now and then.
        const crossing = spots.filter(s => s[4]), pool = crossing.length && chance(3) ? crossing : spots, [x, y, dx, dy] = pool[chance(pool.length)]
        hidden.push({ word, cells: letters.map((l, i) => { grid[y + dy * i][x + dx * i] = l; return [x + dx * i, y + dy * i] }) })
      }
      if (!best || left.length < best.left.length) best = { side: size, grid, hidden, left }
      if (!left.length) break
    }
    if (!best!.left.length) break
  }
  // The rest from the alphabet of the words themselves.
  const latin = list.every(w => w.letters.every(l => /^[A-Z]$/.test(l.normalize('NFD')[0]))), pool = latin ? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'AEIOURSTLN', ...list.flatMap(w => w.letters.filter(l => !/^[A-Z]$/.test(l))).flatMap(l => [l, l])] : list.flatMap(w => w.letters)
  for (const row of best!.grid) row.forEach((l, i) => { if (!l) row[i] = pool[chance(pool.length)] ?? '' })
  return best!
}
export function searchDraw(paper: Paper, search: Search, title: string): Draw {
  const [W, H] = sizeOf(paper)
  return (ctx, page) => {
    const side = 170, wide = W - 2 * side, cell = Math.min(wide / search.side, (H - 900) / search.side, 130), x0 = (W - cell * search.side) / 2, name = title.trim() || t('Word search')
    let y = write(ctx, page ? `${name} · ${t('Answers')}` : name, side, 120, wide, { size: sizeFor(ctx, name, wide * 0.8, 76, 720), weight: 720, align: 'center' }) + 40
    if (page) { ctx.strokeStyle = '#e8b04a'; ctx.lineCap = 'round'; ctx.lineWidth = cell * 0.62; ctx.globalAlpha = 0.55; for (const { cells } of search.hidden) { const [a, b] = [cells[0], cells.at(-1)!]; ctx.beginPath(); ctx.moveTo(x0 + (a[0] + 0.5) * cell, y + (a[1] + 0.5) * cell); ctx.lineTo(x0 + (b[0] + 0.5) * cell, y + (b[1] + 0.5) * cell); ctx.stroke() } ctx.globalAlpha = 1 }
    ctx.strokeStyle = '#17191c'; ctx.lineWidth = 5; ctx.strokeRect(x0 - 14, y - 14, cell * search.side + 28, cell * search.side + 28)
    ctx.font = `500 ${cell * 0.62}px system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`; ctx.fillStyle = '#17191c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr'
    search.grid.forEach((row, r) => row.forEach((letter, c) => ctx.fillText(letter, x0 + (c + 0.5) * cell, y + (r + 0.54) * cell)))
    y += cell * search.side + 70
    if (page) return
    const words = search.hidden.map(h => h.word).sort((a, b) => a.localeCompare(b)), cols = Math.max(3, Math.min(5, Math.ceil(words.length / 12))), rows = Math.ceil(words.length / cols), step = Math.min(62, (H - y - 90) / rows), w = wide / cols
    words.forEach((word, i) => write(ctx, word, side + Math.floor(i / rows) * w, y + i % rows * step, w * 2, { size: sizeFor(ctx, word, w - 30, step * 0.66) }))
  }
}
