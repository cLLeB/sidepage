import { t, uiLocale } from './language'
import { highOf, INK, savePages, sizeOf, write, type Draw, type Paper } from './print'

// An invoice, a receipt or a quotation as a PDF, as Invoice Generator and Zoho's free one make it.
export type Item = { what: string; many: string; price: string }
export type Invoice = { kind: 'Invoice' | 'Receipt' | 'Quotation'; from: string; to: string; number: string; date: string; due: string; currency: string; items: Item[]; off: string; tax: string; taxName: string; note: string; logo: string }
// Numbers as people type them: 1,250.50 or 1 250,50.
export const amount = (text: string) => { const s = text.replace(/[\s\u00a0\u202f']/g, ''), cut = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), decimal = cut >= 0 && (s.length - cut - 1 !== 3 || (s.match(/[.,]/g)!.length === 1 && s[cut] === '.')); return Number(decimal ? s.slice(0, cut).replace(/[.,]/g, '') + '.' + s.slice(cut + 1) : s.replace(/[.,]/g, '')) || 0 }
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export function totals(invoice: Invoice) {
  const lines = invoice.items.map(item => cents((item.many.trim() ? amount(item.many) : 1) * amount(item.price))), sum = cents(lines.reduce((a, b) => a + b, 0)), off = cents(sum * Math.min(100, amount(invoice.off)) / 100), tax = cents((sum - off) * amount(invoice.tax) / 100)
  return { lines, sum, off, tax, whole: cents(sum - off + tax) }
}
export const money = (n: number, currency: string) => { try { return n.toLocaleString(uiLocale(), { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }) } catch { return `${currency} ${n.toLocaleString(uiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim() } }
export const dayOf = (iso: string) => iso ? new Date(`${iso}T12:00`).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''
// The number after this one: INV-009 is followed by INV-010.
export const nextNumber = (number: string) => number.replace(/\d+(?!.*\d)/, n => String(Number(n) + 1).padStart(n.length, '0'))

// Laid out once to know where the pages end, then drawn.
export function invoicePages(paper: Paper, invoice: Invoice, logo: HTMLImageElement | null): { size: [number, number]; count: number; draw: Draw } {
  const size = sizeOf(paper), [W, H] = size, left = 160, right = W - 160, wide = right - left, sums = totals(invoice), cash = (n: number) => money(n, invoice.currency), probe = document.createElement('canvas').getContext('2d')!
  const items = invoice.items.map((item, i) => ({ item, total: sums.lines[i] })).filter(({ item }) => item.what.trim() || amount(item.price)), cols = { what: wide * 0.46, many: wide * 0.12, price: wide * 0.2, total: wide * 0.22 }
  const headHigh = Math.max(highOf(probe, invoice.from, wide * 0.5, { size: 38 }), 200), toHigh = Math.max(highOf(probe, invoice.to, wide * 0.5, { size: 38 }) + 60, 200), start = 160 + headHigh + 100 + toHigh + 80
  const high = items.map(({ item }) => highOf(probe, item.what || ' ', cols.what - 20, { size: 38 }) + 34), footHigh = 430 + (invoice.note.trim() ? highOf(probe, invoice.note, wide, { size: 36 }) + 60 : 0)
  // The lines of each page; the sum never stands alone without room for it.
  const pages: number[][] = [[]]
  let y = start + 70
  items.forEach((_, i) => { if (y + high[i] > H - 200) { pages.push([]); y = 260 } pages.at(-1)!.push(i); y += high[i] })
  if (y + footHigh > H - 120) pages.push([])
  const draw: Draw = (ctx, page) => {
    const rule = (at: number, colour = '#d5d9e0', thick = 3) => { ctx.strokeStyle = colour; ctx.lineWidth = thick; ctx.beginPath(); ctx.moveTo(left, at); ctx.lineTo(right, at); ctx.stroke() }
    let at = 160
    if (!page) {
      let own = 160
      if (logo) { const scale = Math.min(500 / logo.width, 170 / logo.height); ctx.drawImage(logo, left, 130, logo.width * scale, logo.height * scale) }
      const first = invoice.from.split('\n')[0] ?? '', x = logo ? left + 540 : left
      own = write(ctx, first, x, own, wide * 0.5, { size: 46, weight: 700 })
      write(ctx, invoice.from.split('\n').slice(1).join('\n'), x, own, wide * 0.5, { size: 36, colour: '#4b5160' })
      write(ctx, t(invoice.kind), left, 150, wide, { size: 84, weight: 750, align: 'right' })
      if (invoice.number.trim()) write(ctx, invoice.number.trim(), left, 265, wide, { size: 40, align: 'right', colour: '#4b5160' })
      at = 160 + headHigh + 100
      rule(at - 40)
      write(ctx, t(invoice.kind === 'Receipt' ? 'Received from' : 'To'), left, at, wide / 2, { size: 32, colour: '#7b8290' }); write(ctx, invoice.to, left, at + 48, wide * 0.5, { size: 38 })
      const facts = [[t('Date'), dayOf(invoice.date)], [t(invoice.kind === 'Quotation' ? 'Good until' : 'To be paid by'), invoice.kind === 'Receipt' ? '' : dayOf(invoice.due)]].filter(f => f[1])
      facts.forEach(([name, value], i) => { write(ctx, name, left + wide * 0.5, at + i * 58, wide * 0.22, { size: 34, colour: '#7b8290' }); write(ctx, value, left, at + i * 58, wide, { size: 36, align: 'right' }) })
      at = start
    }
    const row = (y: number, cells: string[], style: Parameters<typeof write>[5]) => { let x = left; const ws = Object.values(cols); return Math.max(...cells.map((cell, i) => { const end = write(ctx, cell, x, y, ws[i] - 20 * Number(!i), { ...style, align: i ? 'right' : 'left' }); x += ws[i]; return end })) }
    if (pages[page].length) { row(at, [t('What'), t('How many'), t('Price'), t('Amount')], { size: 32, weight: 600, colour: '#5d6472' }); rule(at + 56, INK, 4); at += 72 }
    for (const i of pages[page]) { const { item, total } = items[i]; row(at, [item.what, item.many.trim() || '1', cash(amount(item.price)), cash(total)], { size: 38 }); at += high[i]; rule(at - 14) }
    if (page === pages.length - 1) {
      at += 20
      const sum = (name: string, value: string, big = false) => { write(ctx, name, left + wide * 0.45, at, wide * 0.3, { size: big ? 48 : 38, weight: big ? 700 : 400, colour: big ? INK : '#4b5160' }); write(ctx, value, left, at, wide, { size: big ? 48 : 38, weight: big ? 700 : 400, align: 'right' }); at += big ? 80 : 58 }
      if (sums.off || sums.tax) sum(t('Before tax and discount'), cash(sums.sum))
      if (sums.off) sum(`${t('Discount')} ${invoice.off.replace('%', '').trim()} %`, `−${cash(sums.off)}`)
      if (sums.tax) sum(`${invoice.taxName.trim() || t('Tax')} ${invoice.tax.replace('%', '').trim()} %`, cash(sums.tax))
      sum(t(invoice.kind === 'Receipt' ? 'Paid' : 'Total'), cash(sums.whole), true)
      if (invoice.note.trim()) write(ctx, invoice.note, left, at + 40, wide, { size: 36, colour: '#4b5160' })
    }
    if (pages.length > 1) write(ctx, `${page + 1} / ${pages.length}`, left, H - 110, wide, { size: 30, align: 'right', colour: '#7b8290' })
  }
  return { size, count: pages.length, draw }
}
export async function saveInvoice(paper: Paper, invoice: Invoice, logo: HTMLImageElement | null) { const { size, count, draw } = invoicePages(paper, invoice, logo); await savePages(`${t(invoice.kind)} ${invoice.number}`.trim(), size, count, draw) }
