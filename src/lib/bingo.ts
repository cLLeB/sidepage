import { shuffled } from './chance'
import { sizeFor, letters, lines, sizeOf, write, type Draw, type Paper } from './print'
import { t } from './language'

// Bingo cards for a class or a party, as Flippity's and myfreebingocards': from words, or the numbers 1 to 75; no two cards
// alike, and the list for whoever calls, in the order to call them.
export type Bingo = { title: string; what: 'words' | 'numbers'; side: 3 | 4 | 5; free: boolean; cards: number }
export const needed = (b: Bingo) => b.side * b.side - (b.free && b.side % 2 ? 1 : 0)
export function dealt(words: string[], b: Bingo): string[][] {
  const seen = new Set<string>(), out: string[][] = [], middle = b.free && b.side % 2 ? (b.side * b.side - 1) / 2 : -1
  for (let go = 0; out.length < b.cards && go < b.cards * 40; go++) {
    // With numbers each column has its own fifteen, as in the hall.
    const cells = b.what === 'numbers' ? (() => { const span = 15, cols = Array.from({ length: b.side }, (_, c) => shuffled(Array.from({ length: span }, (_, n) => String(c * span + n + 1))).slice(0, b.side)); return Array.from({ length: b.side ** 2 }, (_, i) => cols[i % b.side][Math.floor(i / b.side)]) })()
      : (() => { const some = shuffled(words).slice(0, needed(b)); if (middle >= 0) some.splice(middle, 0, ''); return some })()
    if (middle >= 0) cells[middle] = ''
    // Alike only if they hold the same things: where they stand makes no difference to who wins first… except in rows.
    const key = cells.join('\u0000')
    if (!seen.has(key)) { seen.add(key); out.push(cells) }
  }
  return out
}
export const callList = (words: string[], b: Bingo) => shuffled(b.what === 'numbers' ? Array.from({ length: b.side * 15 }, (_, i) => b.side === 5 ? `${'BINGO'[Math.floor(i / 15)]} ${i + 1}` : String(i + 1)) : words)
export const EACH = 2
export function bingoDraw(paper: Paper, b: Bingo, cards: string[][], calls: string[]): Draw {
  const [W, H] = sizeOf(paper), sheets = Math.ceil(cards.length / EACH)
  return (ctx, page) => {
    if (page >= sheets) {
      write(ctx, t('To call, in this order'), 170, 120, W - 340, { size: 60, weight: 720 })
      const cols = b.what === 'numbers' ? 5 : 3, rows = Math.ceil(calls.length / cols), step = Math.min(70, (H - 400) / rows), w = (W - 340) / cols
      calls.forEach((call, i) => { const text = `${i + 1}. ${call}`; write(ctx, text, 170 + Math.floor(i / rows) * w, 270 + i % rows * step, w * 2, { size: sizeFor(ctx, text, w - 30, step * 0.6) }) })
      return
    }
    cards.slice(page * EACH, (page + 1) * EACH).forEach((cells, n) => {
      const high = H / EACH, top = n * high, name = b.title.trim() || 'BINGO', heads = b.what === 'numbers' && b.side === 5, side = Math.min(high - 330 - (heads ? 90 : 0), W - 400), cell = side / b.side, x0 = (W - side) / 2
      if (n) { ctx.setLineDash([16, 16]); ctx.strokeStyle = '#b9bfca'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke(); ctx.setLineDash([]) }
      let y = write(ctx, name, 100, top + 90, W - 200, { size: sizeFor(ctx, name, W - 300, 84, 780), weight: 780, align: 'center' }) + 20
      if (heads) { [...'BINGO'].forEach((l, i) => write(ctx, l, x0 + i * cell, y, cell, { size: 66, weight: 750, align: 'center' })); y += 95 }
      cells.forEach((text, i) => {
        const x = x0 + i % b.side * cell, cy = y + Math.floor(i / b.side) * cell, middle = b.free && b.side % 2 === 1 && i === (b.side ** 2 - 1) / 2
        ctx.strokeStyle = '#17191c'; ctx.lineWidth = 4; if (middle) { ctx.fillStyle = '#f0f1f4'; ctx.fillRect(x, cy, cell, cell) } ctx.strokeRect(x, cy, cell, cell)
        const say = middle ? '★' : text, room = cell - 24
        let size = b.what === 'numbers' || middle ? cell * 0.42 : Math.min(52, cell * 0.3)
        for (; size > 12; size *= 0.92) { ctx.font = letters(size, 550); const broken = lines(ctx, say, room); if (broken.length * size * 1.15 <= room && say.split(/\s+/).every(w => ctx.measureText(w).width <= room)) break }
        ctx.font = letters(size, 550); const count = lines(ctx, say, room).length
        write(ctx, say, x + 12, cy + (cell - count * size * 1.15) / 2, room, { size, weight: 550, lead: 1.15, align: 'center' })
      })
    })
  }
}
