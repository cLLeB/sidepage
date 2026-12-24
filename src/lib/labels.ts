import { saveFileAs } from './platform'
import { blank, pictureBytes } from './pictures'

// Sticky labels filled in from a list, as Word's Labels and Avery's own site do it: the sizes sold in every stationer's, one
// label's words written once with the columns' names in {braces}. Drawn at 300 dots an inch, so any writing can be used.
export type Sheet = { id: string; name: string; page: 'a4' | 'letter'; across: number; down: number; w: number; h: number; left: number; top: number; gapX: number; gapY: number }
const a4 = (id: string, across: number, down: number, w: number, h: number, gapX = 2.5): Sheet => ({ id, name: `Avery ${id} · ${w} × ${h} mm`, page: 'a4', across, down, w, h, left: (210 - across * w - (across - 1) * gapX) / 2, top: (297 - down * h) / 2, gapX, gapY: 0 })
export const SHEETS: Sheet[] = [
  a4('L7160', 3, 7, 63.5, 38.1), a4('L7159', 3, 8, 63.5, 33.9), a4('L7163', 2, 7, 99.1, 38.1), a4('L7162', 2, 8, 99.1, 33.9), a4('L7165', 2, 4, 99.1, 67.7), a4('L7651', 5, 13, 38.1, 21.2),
  { id: '5160', name: 'Avery 5160 · 1 × 2⅝ in', page: 'letter', across: 3, down: 10, w: 66.675, h: 25.4, left: 4.7625, top: 12.7, gapX: 3.175, gapY: 0 },
  { id: '5163', name: 'Avery 5163 · 2 × 4 in', page: 'letter', across: 2, down: 5, w: 101.6, h: 50.8, left: 3.97, top: 12.7, gapX: 4.7625, gapY: 0 },
  { ...a4('cards', 2, 5, 85, 54, 0), name: 'Cards to cut out · 85 × 54 mm' },
]
export const ownSheet = (across: number, down: number, w: number, h: number): Sheet => ({ ...a4('own', across, down, w, h, 0), name: '' })
export const fits = (s: Sheet) => { const [W, H] = PAGE[s.page]; return s.across > 0 && s.down > 0 && s.w > 4 && s.h > 4 && s.left >= -0.1 && s.top >= -0.1 && s.left + s.across * s.w + (s.across - 1) * s.gapX <= W + 0.2 && s.top + s.down * s.h <= H + 0.2 }
const PAGE = { a4: [210, 297], letter: [215.9, 279.4] } as const
const DPI = 300, px = (mm: number) => mm / 25.4 * DPI

export type Look = { size: number; bold: boolean; middle: boolean; lines: boolean }
// The words of one label. A line of which every column is empty is left out, as an address without a second line should be.
export function fill(words: string, row: Record<string, string>): string {
  return words.split('\n').flatMap(line => { let had = 0, full = 0; const said = line.replace(/\{([^{}]+)\}/g, (_, name: string) => { had++; const value = row[name.trim()] ?? ''; if (value) full++; return value }); return had && !full && !line.replace(/\{[^{}]+\}/g, '').replace(/[\s,;:.-]/g, '') ? [] : [said.trimEnd()] }).join('\n').trim()
}

function drawLabel(ctx: CanvasRenderingContext2D, words: string, x: number, y: number, w: number, h: number, look: Look) {
  const pad = Math.min(px(3), w * 0.07, h * 0.12), room = w - 2 * pad, font = (size: number, first: boolean) => `${look.bold && first ? 700 : 400} ${size}px system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`
  // Made smaller only when it would not fit; a line too wide is broken between words first.
  for (let size = look.size / 72 * DPI; ; size *= 0.94) {
    const lines: { text: string; first: boolean }[] = []
    let wide = false
    words.split('\n').forEach((line, i) => {
      ctx.font = font(size, i === 0)
      let now = ''
      for (const word of line.split(' ')) { const next = now ? `${now} ${word}` : word; if (now && ctx.measureText(next).width > room) { lines.push({ text: now, first: i === 0 }); now = word } else now = next; if (ctx.measureText(now).width > room) wide = true }
      lines.push({ text: now, first: i === 0 })
    })
    const step = size * 1.24
    if ((wide || lines.length * step > h - 2 * pad) && size > px(1.2)) continue
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    ctx.fillStyle = '#000000'; ctx.textBaseline = 'middle'
    const top = y + (h - lines.length * step) / 2
    lines.forEach((line, i) => {
      // Arabic and Hebrew begin at the right.
      const right = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line.text)
      ctx.font = font(size, line.first); ctx.direction = right ? 'rtl' : 'ltr'; ctx.textAlign = look.middle ? 'center' : right ? 'right' : 'left'
      ctx.fillText(line.text, look.middle ? x + w / 2 : right ? x + w - pad : x + pad, top + (i + 0.5) * step)
    })
    ctx.restore()
    return
  }
}

export function drawSheet(labels: string[], sheet: Sheet, look: Look, scale = 1, guides = false): HTMLCanvasElement {
  const [W, H] = PAGE[sheet.page], canvas = blank(px(W) * scale, px(H) * scale, '#ffffff'), ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  for (let i = 0; i < sheet.across * sheet.down; i++) {
    const x = px(sheet.left + i % sheet.across * (sheet.w + sheet.gapX)), y = px(sheet.top + Math.floor(i / sheet.across) * (sheet.h + sheet.gapY)), w = px(sheet.w), h = px(sheet.h)
    if (look.lines || guides) { ctx.strokeStyle = look.lines ? '#9a9a9a' : '#c9d6ea'; ctx.lineWidth = look.lines ? 2 : 3 / Math.max(scale, 0.3); ctx.strokeRect(x, y, w, h) }
    if (labels[i]) drawLabel(ctx, labels[i], x, y, w, h, look)
  }
  return canvas
}

// skip: labels already used on the first sheet.
export const onSheets = (labels: string[], sheet: Sheet, skip: number) => { const each = sheet.across * sheet.down, all = [...Array<string>(Math.min(skip, each - 1)).fill(''), ...labels]; return Array.from({ length: Math.ceil(all.length / each) }, (_, i) => all.slice(i * each, (i + 1) * each)) }

export async function saveLabels(labels: string[], sheet: Sheet, look: Look, skip: number, onStep: (done: number, total: number) => void): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create(), pages = onSheets(labels, sheet, skip), [W, H] = PAGE[sheet.page].map(mm => mm / 25.4 * 72)
  for (const [i, page] of pages.entries()) {
    onStep(i + 1, pages.length)
    const canvas = drawSheet(page, sheet, look), image = await doc.embedPng(await pictureBytes(canvas, 'png'))
    canvas.width = 0
    doc.addPage([W, H]).drawImage(image, { x: 0, y: 0, width: W, height: H })
  }
  await saveFileAs('Labels.pdf', await doc.save())
  return pages.length
}
