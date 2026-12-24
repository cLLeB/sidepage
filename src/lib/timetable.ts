import { blank } from './pictures'
import { uiLocale } from './language'

// The lessons of a week, as MyStudyLife and Google Sheets' schedule keep them: drawn as a week to print, or put into a calendar.
export type Lesson = { id: number; name: string; day: number; from: string; to: string; place: string; colour: string }
export const COLOURS = ['#a9c6f3', '#9fd3b4', '#f2cf8d', '#f0a8a0', '#cdb4ee', '#96d2d9', '#dcd8d0']
export const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + (m || 0) }
// The time as people here write it, on a clock of 12 or 24 hours.
export const clock = (at: number) => new Date(2024, 0, 1, 0, at).toLocaleTimeString(uiLocale(), { hour: 'numeric', minute: '2-digit' })
// Monday first: 0 to 6.
export const dayName = (day: number, long: 'long' | 'short' = 'long') => new Date(2024, 0, 1 + day).toLocaleDateString(uiLocale(), { weekday: long })
export const today = () => (new Date().getDay() + 6) % 7
export const right = (lesson: Lesson) => !!lesson.name.trim() && /^\d\d:\d\d$/.test(lesson.from) && /^\d\d:\d\d$/.test(lesson.to) && minutes(lesson.to) > minutes(lesson.from)
export const daysOf = (lessons: Lesson[]) => { const last = Math.max(4, ...lessons.map(l => l.day)); return Array.from({ length: last + 1 }, (_, i) => i) }
export const hoursOf = (lessons: Lesson[]): [number, number] => lessons.length ? [Math.floor(Math.min(...lessons.map(l => minutes(l.from))) / 60), Math.ceil(Math.max(...lessons.map(l => minutes(l.to))) / 60)] : [8, 16]
// Lessons at the same time stand side by side.
export function beside(lessons: Lesson[]): Map<number, { at: number; of: number }> {
  const out = new Map<number, { at: number; of: number }>()
  for (const day of new Set(lessons.map(l => l.day))) {
    let group: Lesson[] = [], until = -1
    const close = () => { const ends: number[] = []; const at = group.map(l => { let c = ends.findIndex(end => end <= minutes(l.from)); if (c < 0) c = ends.length; ends[c] = minutes(l.to); return c }); group.forEach((l, i) => out.set(l.id, { at: at[i], of: ends.length })); group = [] }
    for (const lesson of lessons.filter(l => l.day === day).sort((a, b) => minutes(a.from) - minutes(b.from))) { if (minutes(lesson.from) >= until) close(); group.push(lesson); until = Math.max(until, minutes(lesson.to)) }
    close()
  }
  return out
}
export function drawWeek(lessons: Lesson[], title: string): HTMLCanvasElement {
  // An A4 sheet on its side, at 200 dots an inch.
  const W = 2339, H = 1654, out = blank(W, H, '#ffffff'), ctx = out.getContext('2d')!, days = daysOf(lessons), [from, to] = hoursOf(lessons), left = 150, top = title.trim() ? 210 : 120, foot = 50, w = (W - left - 60) / days.length, h = (H - top - foot) / Math.max(1, to - from)
  const font = (size: number, weight = 400) => `${weight} ${size}px system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`
  ctx.fillStyle = '#17191c'; ctx.textBaseline = 'middle'
  if (title.trim()) { ctx.font = font(54, 700); ctx.fillText(title.trim(), left, 78, W - left - 60) }
  ctx.textAlign = 'center'; ctx.font = font(32, 600)
  days.forEach((day, i) => ctx.fillText(dayName(day), left + (i + 0.5) * w, top - 38, w - 10))
  ctx.strokeStyle = '#d9dce2'; ctx.lineWidth = 2; ctx.textAlign = 'right'; ctx.font = font(26); ctx.fillStyle = '#6b7280'
  for (let hour = from; hour <= to; hour++) { const y = top + (hour - from) * h; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(W - 60, y); ctx.stroke(); ctx.fillText(clock(hour * 60), left - 16, y) }
  days.forEach((_, i) => { ctx.beginPath(); ctx.moveTo(left + i * w, top); ctx.lineTo(left + i * w, H - foot); ctx.stroke() })
  const places = beside(lessons)
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  for (const lesson of lessons) {
    const { at, of } = places.get(lesson.id)!, bw = (w - 10) / of, x = left + lesson.day * w + 5 + at * bw, y = top + (minutes(lesson.from) / 60 - from) * h + 3, bh = (minutes(lesson.to) - minutes(lesson.from)) / 60 * h - 6
    ctx.fillStyle = lesson.colour; ctx.beginPath(); ctx.roundRect(x, y, bw - 4, bh, 12); ctx.fill()
    ctx.save(); ctx.clip(); ctx.fillStyle = '#17191c'
    const lines: string[] = []; let now = ''
    ctx.font = font(30, 650)
    for (const word of lesson.name.trim().split(/\s+/)) { const next = now ? `${now} ${word}` : word; if (now && ctx.measureText(next).width > bw - 32) { lines.push(now); now = word } else now = next }
    lines.push(now)
    lines.forEach((line, i) => ctx.fillText(line, x + 14, y + 12 + i * 36, bw - 30))
    ctx.font = font(24); ctx.fillText(`${clock(minutes(lesson.from))} – ${clock(minutes(lesson.to))}`, x + 14, y + 16 + lines.length * 36, bw - 30)
    if (lesson.place.trim()) ctx.fillText(lesson.place.trim(), x + 14, y + 46 + lines.length * 36, bw - 30)
    ctx.restore()
  }
  return out
}
// Every lesson again each week until the last day, with a reminder, for Google Calendar, Outlook or Apple's.
export async function weekCalendar(lessons: Lesson[], first: string, last: string): Promise<string> {
  const { createEvents } = await import('ics'), [y, m, d] = first.split('-').map(Number), begin = new Date(y, m - 1, d)
  const { error, value } = createEvents(lessons.map(lesson => {
    // The first such day of the week on or after the day it begins.
    const day = new Date(begin); day.setDate(day.getDate() + (lesson.day - (begin.getDay() + 6) % 7 + 7) % 7)
    const at = (time: string): [number, number, number, number, number] => [day.getFullYear(), day.getMonth() + 1, day.getDate(), Math.floor(minutes(time) / 60), minutes(time) % 60]
    return { uid: `sidepage-lesson-${lesson.id}-${first}@sidepage`, title: lesson.name.trim(), ...(lesson.place.trim() ? { location: lesson.place.trim() } : {}), start: at(lesson.from), end: at(lesson.to), startInputType: 'local' as const, startOutputType: 'local' as const, endInputType: 'local' as const, endOutputType: 'local' as const, recurrenceRule: `FREQ=WEEKLY;UNTIL=${last.replace(/-/g, '')}T235959`, alarms: [{ action: 'display' as const, description: lesson.name.trim(), trigger: { minutes: 10, before: true } }] }
  }), { productId: 'Sidepage', calName: 'Timetable' })
  if (error || !value) throw error ?? new Error('The calendar could not be written.')
  return value
}
