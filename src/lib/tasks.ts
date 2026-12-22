import { dayFrom, dayKey, plainLine, rewriteNote, type Note } from './notebooks'
import { uiLanguage, uiLocale } from './language'

// Things to do, wherever they were written. A task is a checklist line in any note, with its date, its importance and how
// often it comes back written the way the Obsidian Tasks plugin writes them (github.com/obsidian-tasks-group/obsidian-tasks,
// MIT): "- [ ] Hand in the essay 🔁 every week 📅 2026-12-24 ⏫". A note stays plain Markdown and its tasks work in both.
export type Task = {
  note: string
  noteTitle: string
  // Which line of the note it is on, and that line, to find it again if the note has changed meanwhile.
  line: number
  raw: string
  text: string
  done: boolean
  due?: string
  start?: string
  finished?: string
  every?: string
  // 1 the most pressing … 5 the least; 3 where nothing is said.
  weight: number
  tags: string[]
}
export const WEIGHTS: Record<number, [string, string]> = { 1: ['🔺', 'Urgent'], 2: ['⏫', 'High'], 3: ['', 'Normal'], 4: ['🔽', 'Low'], 5: ['⏬', 'Someday'] }
const WEIGHT_OF: Record<string, number> = { '🔺': 1, '⏫': 2, '🔼': 2, '🔽': 4, '⏬': 5 }
const BOX = /^(\s*(?:>\s*)*[-*+]\s+)\[([ xX])\]\s+(.*)$/
const DATE = '(\\d{4}-\\d{2}-\\d{2})'
const dated = (sign: string) => new RegExp(`\\s*${sign}\\uFE0F?\\s*${DATE}`, 'u')
const DUE = dated('(?:📅|📆|🗓)'), START = dated('(?:🛫|⏳)'), DONE = dated('✅'), MADE = dated('➕')
const EVERY = /\s*🔁\uFE0F?\s*(every [\w ]+?)(?=\s*(?:📅|📆|🗓|🛫|⏳|✅|➕|🔺|⏫|🔼|🔽|⏬|#|$))/u
const WEIGHT = /\s*(🔺|⏫|🔼|🔽|⏬)\uFE0F?/u

export function readTask(raw: string): Omit<Task, 'note' | 'noteTitle' | 'line'> | null {
  const box = raw.match(BOX)
  if (!box) return null
  let rest = box[3]
  const take = (pattern: RegExp) => { const found = rest.match(pattern); if (found) rest = rest.replace(pattern, ' '); return found?.[1] }
  const due = take(DUE), start = take(START), finished = take(DONE)
  take(MADE)
  const every = take(EVERY), weight = WEIGHT_OF[take(WEIGHT) ?? ''] ?? 3
  const tags = [...rest.matchAll(/(^|\s)\\?#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu)].map(tag => tag[2])
  return { raw, text: plainLine(rest).replace(/\s+/g, ' ').trim(), done: box[2] !== ' ', due, start, finished, every, weight, tags }
}
export function tasksOf(note: Pick<Note, 'notebook' | 'title' | 'text'>): Task[] {
  let code = false
  return note.text.split('\n').flatMap((raw, line) => {
    if (/^\s*(```|~~~)/.test(raw)) { code = !code; return [] }
    const task = code ? null : readTask(raw)
    return task && task.text ? [{ ...task, note: note.notebook, noteTitle: note.title, line }] : []
  })
}

// The next time a task that comes back is due.
export function nextTime(every: string, from: string): string | null {
  const found = every.toLowerCase().match(/^every (?:(\d+) )?(day|weekday|week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?/)
  if (!found) return null
  const count = Number(found[1] ?? 1), unit = found[2], date = dayFrom(from)
  if (unit === 'day') date.setDate(date.getDate() + count)
  else if (unit === 'weekday') do date.setDate(date.getDate() + 1); while (date.getDay() === 0 || date.getDay() === 6)
  else if (unit === 'week') date.setDate(date.getDate() + 7 * count)
  else if (unit === 'month' || unit === 'year') {
    // The 31st of a month without one is that month's last day.
    const day = date.getDate()
    date.setDate(1)
    date.setMonth(date.getMonth() + count * (unit === 'year' ? 12 : 1))
    date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
  } else {
    const wanted = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(unit)
    do date.setDate(date.getDate() + 1); while (date.getDay() !== wanted)
  }
  return dayKey(date)
}

const without = (raw: string, pattern: RegExp) => raw.replace(pattern, '')
// Every change is made to the task's own line, found by what it says if the note has moved on since.
async function changeLine(task: Task, change: (raw: string) => string | string[] | null) {
  await rewriteNote(task.note, text => {
    const lines = text.split('\n')
    const at = lines[task.line] === task.raw ? task.line : lines.indexOf(task.raw)
    if (at < 0) return text
    const made = change(lines[at])
    lines.splice(at, 1, ...(made === null ? [] : [made].flat()))
    return lines.join('\n')
  })
}
export const tick = (task: Task) => changeLine(task, raw => {
  if (task.done) return without(raw.replace(/\[[xX]\]/, '[ ]'), DONE)
  const closed = `${raw.replace(/\[ \]/, '[x]').trimEnd()} ✅ ${dayKey()}`
  if (!task.every) return closed
  const next = nextTime(task.every, task.due ?? dayKey())
  if (!next) return closed
  // One that comes back leaves a fresh one for next time above the one just done.
  return [task.due ? raw.replace(DUE, ` 📅 ${next}`) : `${raw.trimEnd()} 📅 ${next}`, closed]
})
export const setDue = (task: Task, due: string | null) => changeLine(task, raw => `${without(raw, DUE).trimEnd()}${due ? ` 📅 ${due}` : ''}`)
export const setWeight = (task: Task, weight: number) => changeLine(task, raw => `${without(raw, WEIGHT).trimEnd()}${WEIGHTS[weight][0] ? ` ${WEIGHTS[weight][0]}` : ''}`)
export const setEvery = (task: Task, every: string | null) => changeLine(task, raw => {
  const bare = without(raw, EVERY).trimEnd()
  if (!every) return bare
  return DUE.test(bare) ? bare.replace(DUE, found => ` 🔁 ${every}${found}`) : `${bare} 🔁 ${every} 📅 ${dayKey()}`
})
export const dropTask = (task: Task) => changeLine(task, () => null)
export const taskLine = (text: string, due?: string | null) => `- [ ] ${text.trim()}${due ? ` 📅 ${due}` : ''}`

// A date as people say it: Today, Tomorrow, Friday, 4 Jan.
export function sayDay(key: string): string {
  const fr = uiLanguage() === 'fr'
  const away = Math.round((dayFrom(key).getTime() - dayFrom(dayKey()).getTime()) / 86_400_000)
  if (away === 0) return fr ? 'Aujourd’hui' : 'Today'
  if (away === 1) return fr ? 'Demain' : 'Tomorrow'
  if (away === -1) return fr ? 'Hier' : 'Yesterday'
  const date = dayFrom(key)
  if (away > 1 && away < 7) { const day = date.toLocaleDateString(uiLocale(), { weekday: 'long' }); return day[0].toUpperCase() + day.slice(1) }
  return date.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

// ── Dates said in words ──

const WORDS: Record<string, number> = { today: 0, tonight: 0, tomorrow: 1, yesterday: -1, 'aujourd’hui': 0, "aujourd'hui": 0, demain: 1, 'après-demain': 2, hier: -1 }
const names = (style: 'long' | 'short', locale?: string) => Array.from({ length: 7 }, (_, n) => new Date(2023, 0, 1 + n).toLocaleDateString(locale, { weekday: style }).toLowerCase().replace('.', ''))
// The everyday ones, worked out here at once.
function plainDate(said: string): string | null {
  const text = said.trim().toLowerCase(), date = new Date()
  if (!text) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const word = Object.keys(WORDS).find(key => key === text) ?? (text.length > 2 ? Object.keys(WORDS).find(key => key.startsWith(text)) : undefined)
  if (word) { date.setDate(date.getDate() + WORDS[word]); return dayKey(date) }
  const after = text.match(/^(?:in|dans)\s+(\d+)\s*(d|day|days|j|jours?|w|weeks?|semaines?|months?|mois)$/)
  if (after) {
    const n = Number(after[1])
    if (/^(w|sem)/.test(after[2])) date.setDate(date.getDate() + 7 * n)
    else if (/^mo/.test(after[2])) date.setMonth(date.getMonth() + n)
    else date.setDate(date.getDate() + n)
    return dayKey(date)
  }
  const day = text.replace(/^(next|this|on)\s+|\s+prochain$/g, '')
  if (day.length > 2) for (const list of [names('long', 'en'), names('long', 'fr')]) {
    const wanted = list.findIndex(name => name.startsWith(day))
    if (wanted >= 0) { do date.setDate(date.getDate() + 1); while (date.getDay() !== wanted); return dayKey(date) }
  }
  return null
}
type Chrono = { parseDate(text: string, from?: Date, options?: { forwardDate?: boolean }): Date | null }
// Anything else ("the 4th of January", "in a fortnight", "le 4 janvier") is read by chrono (github.com/wanasit/chrono, MIT),
// fetched the first time it is needed.
export async function dateFrom(said: string): Promise<string | null> {
  const plain = plainDate(said)
  if (plain) return plain
  if (said.trim().length < 3 || !/\d|\p{L}{3}/u.test(said)) return null
  try {
    const { addon, fromNpm } = await import('./addons')
    const chrono = await addon<Chrono & { fr?: Chrono }>(fromNpm('chrono-node@2.10.3'))
    const found = (uiLanguage() === 'fr' && chrono.fr?.parseDate(said, new Date(), { forwardDate: true })) || chrono.parseDate(said, new Date(), { forwardDate: true })
    return found ? dayKey(found) : null
  } catch { return null }
}

// ── The tasks of the days ahead, as a calendar file ──
export function tasksAsCalendar(tasks: Task[]): string {
  const clean = (text: string) => text.replace(/([\\;,])/g, '\\$1').replace(/\n/g, ' ')
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const rule = (every?: string) => {
    const found = every?.match(/^every (?:(\d+) )?(day|week|month|year)s?/)
    return found ? [`RRULE:FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[found[2] as 'day']};INTERVAL=${found[1] ?? 1}`] : []
  }
  const next = (key: string) => { const date = dayFrom(key); date.setDate(date.getDate() + 1); return dayKey(date).replace(/-/g, '') }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sidepage//Notes//EN', ...tasks.filter(task => task.due && !task.done).flatMap((task, i) => [
    'BEGIN:VEVENT', `UID:${stamp}-${i}@sidepage`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${task.due!.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next(task.due!)}`, ...rule(task.every),
    `SUMMARY:${clean(task.text)}`, `DESCRIPTION:${clean(task.noteTitle)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(task.text)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT',
  ]), 'END:VCALENDAR'].join('\r\n')
}
