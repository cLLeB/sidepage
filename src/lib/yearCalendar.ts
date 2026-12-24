import { INK, letters, sizeFor, write, type Draw } from './print'
import { uiLocale } from './language'

// A calendar to print and hang up, as Vertex42's and timeanddate's: a month on each page, or the year on one, with your own
// days written in.
export type Year = { year: number; way: 'months' | 'year'; first: 0 | 1; weeks: boolean; days: string }
// "25 December Christmas", "2027-03-14 Exam", "14/3 Exam": a day and what is on it. A day without a year is every year's.
export type Day = { y?: number; m: number; d: number; what: string }
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\p{M}.]/gu, '')
const names = () => ['en', uiLocale()].flatMap(where => ['long', 'short'].map(month => Array.from({ length: 12 }, (_, i) => plain(new Date(2024, i, 1).toLocaleDateString(where, { month: month as 'long' })))))
export function readDays(text: string): { days: Day[]; wrong: string[] } {
  const days: Day[] = [], wrong: string[] = [], months = names(), monthOf = (word: string) => { for (const list of months) { const i = list.indexOf(plain(word)); if (i >= 0) return i + 1 } return 0 }
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})[\s:,–-]*(.*)$/.exec(line), day: Day | null = null
    if (m) day = { y: +m[1], m: +m[2], d: +m[3], what: m[4] }
    else if ((m = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?[\s:,–-]+(.*)$/.exec(line))) day = { d: +m[1], m: +m[2], ...(m[3] ? { y: +m[3] } : {}), what: m[4] }
    else if ((m = /^(\d{1,2})(?:st|nd|rd|th|er)?\s+(\p{L}+\.?)(?:\s+(\d{4}))?[\s:,–-]+(.*)$/u.exec(line))) day = { d: +m[1], m: monthOf(m[2]), ...(m[3] ? { y: +m[3] } : {}), what: m[4] }
    else if ((m = /^(\p{L}+\.?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?[\s:,–-]+(.*)$/u.exec(line))) day = { m: monthOf(m[1]), d: +m[2], ...(m[3] ? { y: +m[3] } : {}), what: m[4] }
    if (day && day.m >= 1 && day.m <= 12 && day.d >= 1 && day.d <= 31 && day.what.trim()) days.push({ ...day, what: day.what.trim() }); else wrong.push(line)
  }
  return { days, wrong }
}
// The events of a calendar file, as lines like those typed. One that comes back each year is kept without its year.
export function linesOfIcs(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VEVENT/i).slice(1).flatMap(event => {
    const at = /^DTSTART[^:\r\n]*:(\d{4})(\d\d)(\d\d)(T\d{6}Z)?/mi.exec(event), what = /^SUMMARY[^:\r\n]*:(.*)$/mi.exec(event)?.[1].trim().replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')
    if (!at || !what) return []
    let [, y, m, d] = at
    if (at[4]) { const t = new Date(Date.UTC(+y, +m - 1, +d, +at[4].slice(1, 3), +at[4].slice(3, 5))); [y, m, d] = [String(t.getFullYear()), String(t.getMonth() + 1), String(t.getDate())] }
    return [/^RRULE.*FREQ=YEARLY/mi.test(event) ? `${+d}/${+m} ${what}` : `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')} ${what}`]
  })
}
export const weekOf = (date: Date) => { const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); return Math.ceil(((+d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7) }
const monthName = (i: number) => { const said = new Date(2024, i, 1).toLocaleDateString(uiLocale(), { month: 'long' }); return said[0].toLocaleUpperCase() + said.slice(1) }
// 2 January 2000 was a Sunday.
const weekday = (i: number, long: 'long' | 'short' | 'narrow') => new Date(2000, 0, 2 + i).toLocaleDateString(uiLocale(), { weekday: long })

export function yearDraw([W, H]: [number, number], { year, way, first, weeks }: Year, days: Day[]): Draw {
  const on = (m: number, d: number) => days.filter(day => day.m === m + 1 && day.d === d && (!day.y || day.y === year)), length = (m: number) => new Date(year, m + 1, 0).getDate(), lead = (m: number) => (new Date(year, m, 1).getDay() - first + 7) % 7
  if (way === 'year') return ctx => {
    write(ctx, String(year), 0, 70, W, { size: 110, weight: 750, align: 'center' })
    const across = W > H ? 4 : 3, down = 12 / across, side = 90, noted = days.filter(day => !day.y || day.y === year).sort((a, b) => a.m - b.m || a.d - b.d), foot = noted.length ? Math.min(W > H ? 330 : 520, 70 + Math.ceil(noted.length / 3) * 40) : 60, w = (W - 2 * side) / across, h = (H - 240 - foot) / down
    for (let m = 0; m < 12; m++) {
      const x = side + m % across * w + 25, y = 240 + Math.floor(m / across) * h, cell = (w - 50) / 7, row = Math.min((h - 120) / 6.4, 62)
      write(ctx, monthName(m), x, y, w - 50, { size: 46, weight: 700 })
      for (let i = 0; i < 7; i++) write(ctx, weekday((i + first) % 7, 'narrow'), x + i * cell, y + 68, cell, { size: 28, align: 'center', colour: '#7b8290' })
      for (let d = 1; d <= length(m); d++) {
        const at = lead(m) + d - 1, cx = x + at % 7 * cell, cy = y + 112 + Math.floor(at / 7) * row, mine = on(m, d).length > 0
        if (mine) { ctx.fillStyle = '#f2cf8d'; ctx.beginPath(); ctx.arc(cx + cell / 2, cy + 24, 24, 0, 7); ctx.fill() }
        write(ctx, String(d), cx, cy, cell, { size: 34, weight: mine ? 700 : 400, align: 'center', colour: [0, 6].includes((at + first) % 7) ? '#8a5a5a' : INK })
      }
    }
    const each = Math.max(1, Math.floor((foot - 60) / 40)), col = (W - 2 * side) / 3
    noted.slice(0, each * 3).forEach((day, i) => { const text = `${new Date(year, day.m - 1, day.d).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' })} · ${day.what}`; write(ctx, text, side + 25 + Math.floor(i / each) * col, H - foot + i % each * 40, 9999, { size: sizeFor(ctx, text, col - 50, 28) }) })
  }
  return (ctx, m) => {
    const side = 90, name = `${monthName(m)} ${year}`, before = weeks ? 80 : 0, w = (W - 2 * side - before) / 7, rows = Math.ceil((lead(m) + length(m)) / 7), top = 330, h = (H - top - 90) / rows
    write(ctx, name, side, 80, W - 2 * side, { size: 110, weight: 750 })
    for (let i = 0; i < 7; i++) write(ctx, weekday((i + first) % 7, 'long'), side + before + i * w, top - 65, w, { size: sizeFor(ctx, weekday((i + first) % 7, 'long'), w - 10, 38, 600), weight: 600, align: 'center', colour: '#5d6472' })
    ctx.strokeStyle = '#c3c9d3'; ctx.lineWidth = 3
    for (let r = 0; r < rows; r++) {
      if (weeks) write(ctx, String(weekOf(new Date(year, m, 1 - lead(m) + r * 7 + (first ? 0 : 1)))), side, top + r * h + 14, before - 14, { size: 30, align: 'center', colour: '#9aa1ad' })
      for (let i = 0; i < 7; i++) {
        const d = r * 7 + i - lead(m) + 1, x = side + before + i * w, y = top + r * h
        if (d < 1 || d > length(m)) { ctx.fillStyle = '#f4f5f7'; ctx.fillRect(x, y, w, h) }
        ctx.strokeRect(x, y, w, h)
        if (d < 1 || d > length(m)) continue
        write(ctx, String(d), x + 18, y + 12, w, { size: 52, weight: 600, colour: [0, 6].includes((i + first) % 7) ? '#a05252' : INK })
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
        let at = y + 88
        for (const day of on(m, d)) { ctx.font = letters(30); at = write(ctx, day.what, x + 18, at, w - 30, { size: 30, lead: 1.2 }) + 6 }
        ctx.restore()
      }
    }
  }
}
