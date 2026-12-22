import { useSyncExternalStore } from 'react'
import { baseName, loadNote, noteLink, onNoteSaved, onNotesFolderChange, picturesIn, removeNotebook, safe, onSaveNow, saveNote, shelf, writtenNotebooks } from './platform'
import { uiLanguage, uiLocale } from './language'

// Every note there is: those beside a book, and those of their own (an idea, a day of the journal, a list). A note of its
// own is a notebook like any other (its words in notes.md, its drawings, its mind map), so everything that works beside
// a book works in it too. What is not in the words themselves (a title, a colour, a pin) is kept in one small list, and
// a note missing from that list is still found: the list adds to the notes, it does not decide which exist.
export type Meta = {
  // Made as a note of its own, not beside a book.
  free?: boolean
  title?: string
  icon?: string
  colour?: string
  paper?: string
  made?: number
  edited?: number
  opened?: number
  pin?: boolean
  // The group it is kept in ("University"), and its column on the board.
  group?: string
  stage?: string
  place?: number
  // A day of the journal (2026-12-22), and how it felt.
  day?: string
  mood?: number
  feelings?: string[]
  trashed?: number
  archived?: boolean
  // How many words the writer is aiming for.
  goal?: number
}
export type Note = {
  notebook: string
  // The book it is beside, by file name, if it has one.
  book?: string
  title: string
  preview: string
  tags: string[]
  tasks: { done: number; all: number }
  words: number
  picture?: string
  text: string
  meta: Meta
}

const HOME = '_notes', LIST = 'index.json'
let list: Record<string, Meta> | null = null
let reading: Promise<Record<string, Meta>> | null = null
const facts = new Map<string, Omit<Note, 'notebook' | 'book' | 'meta'>>()
const listeners = new Set<() => void>()
let version = 0
// While many notes come in at once, the pages that list them are told once, at the end.
let held = false
export const holdNews = (on: boolean) => { held = on; if (!on) tell() }
const tell = () => { if (held) return; version++; for (const listener of listeners) listener() }
export const onNotesChanged = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useNotesVersion = () => useSyncExternalStore(onNotesChanged, () => version)

export async function noteList(): Promise<Record<string, Meta>> {
  if (list) return list
  reading ??= (async () => {
    const saved = await loadNote(HOME, LIST)
    try { list = saved ? JSON.parse(saved) as Record<string, Meta> : {} } catch {
      // A list that cannot be read is put aside rather than written over.
      if (saved) await saveNote(HOME, 'index-unreadable.json', saved)
      list = {}
    }
    reading = null
    return list!
  })()
  return reading
}
export const noteListNow = () => list ?? {}
// What is known of a note now, without waiting (after the list has been read once).
export const metaNow = (notebook: string): Meta => list?.[notebook] ?? {}

let writing: ReturnType<typeof setTimeout> | undefined
// Closing the app does not wait for the pause.
onSaveNow(() => { if (writing && list) { clearTimeout(writing); writing = undefined; void saveNote(HOME, LIST, JSON.stringify(list)) } })
const keepList = () => {
  clearTimeout(writing)
  writing = setTimeout(() => { writing = undefined; if (list) void saveNote(HOME, LIST, JSON.stringify(list)) }, 250)
}
export async function setMeta(notebook: string, change: Partial<Meta>) {
  const all = await noteList()
  const next = { ...all[notebook], ...change }
  for (const key of Object.keys(next) as (keyof Meta)[]) if (next[key] === undefined || next[key] === '') delete next[key]
  all[notebook] = next
  keepList()
  tell()
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (list) void saveNote(HOME, LIST, JSON.stringify(list)) })
}

onNotesFolderChange(() => { list = null; reading = null; facts.clear(); tell() })
onNoteSaved((notebook, file, text) => {
  if (notebook.startsWith('_') || !/^(notes\.md|canvas.*\.excalidraw|mindmap\.json)$/.test(file)) return
  if (file === 'notes.md') {
    const before = facts.get(notebook)?.words
    const now = readFacts(text)
    facts.set(notebook, now)
    if (before !== undefined && now.words > before) void wroteWords(now.words - before)
  }
  void setMeta(notebook, { edited: Date.now() })
})

// ── What the words of a note say ──

const withoutCode = (text: string) => text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
export const plainLine = (line: string) => line
  .replace(/<\/?[a-z][^>]*>/gi, '')
  .replace(/^\s*(?:>\s*)*(?:\\?\[!\w+\][+-]?\s*)?/, '')
  .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s*)?|\d+[.)]\s+)/, '')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\\([^\w\s])/g, '$1')
  .replace(/(\*\*|__|~~|`)/g, '')
  .replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\s|$|[.,;:!?])/g, '$1$2')
  .trim()
// A #tag in the words, as Obsidian and Memos write them: letters, digits, - _ and / for a tag inside a tag.
const TAG = /(^|[\s(])\\?#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu
export const tagsIn = (text: string) => [...new Set([...withoutCode(text).replace(/\]\([^)]*\)/g, ']').replace(/\\([_#])/g, '$1').matchAll(TAG)].map(found => found[2].replace(/\/+$/, '')).filter(tag => /\p{L}/u.test(tag)))]

export function readFacts(text: string): Omit<Note, 'notebook' | 'book' | 'meta'> {
  const written = withoutCode(text)
  const lines = written.split('\n').map(plainLine).filter(line => line && !/^[-|:\s]+$/.test(line))
  const boxes = [...written.matchAll(/^\s*(?:>\s*)*[-*+]\s+\[([ xX])\]/gm)]
  // The tags at the end of a line are shown as tags, not said twice.
  const bare = (line: string) => line.replace(/\s*(?:📅|📆|🗓|⏳|🛫|✅)\uFE0F?\s*\d{4}-\d{2}-\d{2}|\s*🔁\uFE0F?\s*every [\w ]*|\s*(?:🔺|⏫|🔼|🔽|⏬)\uFE0F?/gu, '').replace(/(?:^|\s+)(?:#[\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*\s*)+$/u, '').trim()
  const title = (bare(lines[0] ?? '') || (lines[0] ?? '')).slice(0, 90)
  return {
    title,
    preview: lines.slice(1, 9).map(bare).filter(Boolean).join('\n').slice(0, 360),
    tags: tagsIn(text),
    tasks: { done: boxes.filter(box => box[1] !== ' ').length, all: boxes.length },
    words: written.replace(/\]\([^)]*\)/g, ']').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0,
    picture: picturesIn(text).find(name => /^(clip|picture)-/.test(name)),
    text,
  }
}

// ── The notes, as a list ──

export type Source = { name: string; notebook: string; book: boolean }
// Everything that can hold notes: the books of the shelf, then every other notebook with something written in it.
// `name` is what openBookByName and links between notes use: the book's file name, or the notebook's own name.
export async function sources(): Promise<Source[]> {
  const [books, written, metas] = await Promise.all([shelf(), writtenNotebooks(), noteList()])
  const found: Source[] = books.map(book => ({ name: book.name, notebook: baseName(book.name), book: true }))
  const taken = new Set(found.map(source => safe(source.notebook)))
  for (const name of [...Object.keys(metas).filter(key => metas[key].free), ...written]) {
    if (taken.has(safe(name))) continue
    taken.add(safe(name))
    if (!metas[name]?.trashed) found.push({ name, notebook: name, book: false })
  }
  return found
}
// What a notebook is called on screen.
export const titleOf = (notebook: string) => {
  const meta = metaNow(notebook)
  if (meta.title) return meta.title
  if (meta.day) return dayTitle(meta.day)
  return (meta.free && facts.get(notebook)?.title) || (meta.free ? (uiLanguage() === 'fr' ? 'Nouvelle note' : 'New note') : notebook)
}
export const nameOnScreen = (source: { notebook: string }) => titleOf(source.notebook)

async function factsOf(notebook: string) {
  let known = facts.get(notebook)
  if (!known) { known = readFacts((await loadNote(notebook, 'notes.md').catch(() => null)) ?? ''); facts.set(notebook, known) }
  return known
}
// `trash` lists what has been thrown away instead.
export async function allNotes({ trash = false } = {}): Promise<Note[]> {
  const [books, written, metas] = await Promise.all([shelf(), writtenNotebooks(), noteList()])
  const bookOf = new Map(books.map(book => [baseName(book.name), book] as const))
  const names: string[] = [], taken = new Set<string>()
  for (const name of [...Object.keys(metas).filter(key => metas[key].free || metas[key].trashed), ...written, ...bookOf.keys()]) {
    if (!taken.has(safe(name))) { taken.add(safe(name)); names.push(name) }
  }
  const notes: Note[] = []
  // A few at a time, so a thousand notes do not all ask for storage at once.
  for (let i = 0; i < names.length; i += 40) {
    notes.push(...(await Promise.all(names.slice(i, i + 40).map(async notebook => {
      const meta = metas[notebook] ?? {}
      const known = await factsOf(notebook)
      const book = bookOf.get(notebook)
      // Called something else than its first line, a note still shows that line.
      const named = meta.title || meta.day || book, preview = named && known.title && known.title !== meta.title ? `${known.title}\n${known.preview}` : known.preview
      return { ...known, preview, notebook, book: book?.name, meta: { ...meta, edited: meta.edited ?? meta.made ?? book?.opened }, title: meta.title || (meta.day ? dayTitle(meta.day) : '') || (book ? notebook : known.title || notebook) }
    }))).filter(note => !!note.meta.trashed === trash && (note.text.trim() || note.meta.title || note.meta.mood !== undefined)))
  }
  return notes.sort((a, b) => (b.meta.edited ?? 0) - (a.meta.edited ?? 0))
}

// ── Making, moving and removing ──

export const dayKey = (date = new Date()) => date.toLocaleDateString('en-CA')
export const dayFrom = (key: string) => { const [year, month, day] = key.split('-').map(Number); return new Date(year, month - 1, day) }
export const dayTitle = (key: string) => { const said = dayFrom(key).toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', ...(key.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) }); return said[0].toUpperCase() + said.slice(1) }

// A new note of its own. Its name on disk is the moment it was made, with nothing in it a file name cannot hold; what is
// shown is its title or its first line.
export async function newNote(text = '', meta: Partial<Meta> = {}): Promise<string> {
  const all = await noteList()
  const now = new Date()
  const stem = `Note ${dayKey(now)} ${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`
  let name = stem
  for (let n = 2; all[name]; n++) name = `${stem} (${n})`
  // Taken before anything is waited for, so two notes made at once are two notes.
  all[name] = { free: true }
  await setMeta(name, { free: true, made: Date.now(), edited: Date.now(), ...meta })
  if (text.trim()) { facts.set(name, readFacts('')); await saveNote(name, 'notes.md', text) }
  return name
}
export const journalName = (day: string) => `Journal ${day}`
export async function journalDay(day = dayKey()): Promise<string> {
  const name = journalName(day)
  if (!(await noteList())[name]) await setMeta(name, { free: true, day, made: Date.now() })
  return name
}
// Words put at the end of a note, whether it is open or not. An open note takes them itself (see WrittenNote.tsx).
// One after another: two thoughts sent at the same moment are both kept.
let adding: Promise<unknown> = Promise.resolve()
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => { const done = adding.then(work, work); adding = done.catch(() => {}); return done }
export const addToNote = (notebook: string, markdown: string) => inTurn(async () => {
  const asked = new CustomEvent('sidepage:note-append', { detail: { notebook, markdown }, cancelable: true })
  if (!window.dispatchEvent(asked)) return
  const before = ((await loadNote(notebook, 'notes.md')) ?? '').trimEnd()
  await saveNote(notebook, 'notes.md', before ? `${before}\n\n${markdown.trim()}\n` : `${markdown.trim()}\n`)
})
// A change to the words of a note that may be open: the open one is told, so the two never disagree.
export const rewriteNote = (notebook: string, change: (text: string) => string) => inTurn(async () => {
  const before = (await loadNote(notebook, 'notes.md')) ?? ''
  const after = change(before)
  if (after === before) return
  await saveNote(notebook, 'notes.md', after)
  window.dispatchEvent(new CustomEvent('sidepage:note-changed', { detail: { notebook, text: after } }))
})
export async function copyOfNote(note: Note): Promise<string> {
  const { loadNoteFile, saveNoteFile } = await import('./platform')
  const { day: _day, pin: _pin, ...meta } = note.meta
  const name = await newNote('', { ...meta, title: `${note.title} (copy)`, free: true })
  for (const file of picturesIn(note.text)) { const data = await loadNoteFile(note.notebook, file); if (data) await saveNoteFile(name, file, data) }
  for (const file of ['canvas.excalidraw', 'mindmap.json']) { const data = await loadNote(note.notebook, file); if (data) await saveNote(name, file, data) }
  await saveNote(name, 'notes.md', note.text)
  return name
}
export const throwAway = (notebook: string) => setMeta(notebook, { trashed: Date.now(), pin: undefined })
export const bringBack = (notebook: string) => setMeta(notebook, { trashed: undefined })
export async function removeForGood(notebook: string) {
  await removeNotebook(notebook)
  const all = await noteList()
  delete all[notebook]
  facts.delete(notebook)
  keepList()
  tell()
}

// ── Links between notes ──

// Every link between notebooks, by the names openBookByName takes: what the graph draws and "Linked from" lists.
export async function noteLinks(): Promise<{ from: string; to: string }[]> {
  const links: { from: string; to: string }[] = []
  for (const { name, notebook } of await sources()) {
    for (const match of (await factsOf(notebook)).text.matchAll(/#sidepage-note\?book=([^)\s]+)/g)) links.push({ from: name, to: decodeURIComponent(match[1]) })
  }
  return links
}

// What a note has to do with the others: who links to it and in what words, who says its name without a link, and which
// notes are about the same things (the words they share, the rarer the more they count).
export type Connection = { note: Note; line: string }
const lineWith = (text: string, at: number) => {
  const from = text.lastIndexOf('\n', at - 1) + 1, to = text.indexOf('\n', at)
  return plainLine(text.slice(from, to < 0 ? undefined : to))
}
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The name as a word of its own, outside a link, code or a heading's own mark.
const namedIn = (text: string, title: string) => {
  if (title.length < 4 || !text.toLowerCase().includes(title.toLowerCase())) return -1
  const quiet = text.replace(/```[\s\S]*?```|`[^`\n]*`|!?\[[^\]\n]*\]\([^)\n]*\)/g, code => ' '.repeat(code.length))
  const found = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(title)}(?![\\p{L}\\p{N}])`, 'iu').exec(quiet)
  return found ? found.index : -1
}
const COMMON = new Set('the and for with that this from have has had not but are was were you your they their there which what when where will would can could should about into over than then them its also just more some one our out who how all any been being because very les des une pour avec que qui dans est sont pas par sur plus mais nous vous ils elle leur cette ces son ses aux ont été être fait comme tout'.split(' '))
// Kept with the facts of the note (whose list of tags is made anew only when its words change).
const counted = new WeakMap<string[], Map<string, number>>()
const wordsOf = (note: Note) => {
  const known = counted.get(note.tags)
  if (known) return known
  const count = new Map<string, number>()
  counted.set(note.tags, count)
  const add = (word: string, n: number) => { if (word.length > 2 && !COMMON.has(word)) count.set(word, (count.get(word) ?? 0) + n) }
  for (const found of note.text.replace(/\]\([^)]*\)/g, ']').toLowerCase().slice(0, 40_000).matchAll(/\p{L}[\p{L}\p{N}]+/gu)) add(found[0], 1)
  for (const found of note.title.toLowerCase().matchAll(/\p{L}[\p{L}\p{N}]+/gu)) add(found[0], 3)
  for (const tag of note.tags) add(`#${tag}`, 4)
  return count
}
export async function connections(notebook: string, alike = false): Promise<{ linked: Connection[]; named: Connection[]; near: Note[] }> {
  const notes = await allNotes(), me = notes.find(note => note.notebook === notebook)
  const others = notes.filter(note => note !== me && !note.meta.archived), title = me?.title ?? titleOf(notebook)
  const linked: Connection[] = [], named: Connection[] = []
  // A note without a title goes by its first line: only a short one is a name others would say.
  const nameless = !!me?.meta.free && !me.meta.title && title.split(/\s+/).length > 4
  for (const note of others) {
    const link = [...note.text.matchAll(/#sidepage-note\?book=([^)\s]+)/g)].find(found => { const to = decodeURIComponent(found[1]); return to === notebook || to === me?.book })
    if (link) { linked.push({ note, line: lineWith(note.text, link.index) }); continue }
    const at = nameless ? -1 : namedIn(note.text, title)
    if (at >= 0) named.push({ note, line: lineWith(note.text, at) })
  }
  if (!alike || !me || me.words < 4) return { linked, named, near: [] }
  const said = new Map(others.map(note => [note, wordsOf(note)] as const)), mine = wordsOf(me)
  const often = new Map<string, number>()
  for (const words of said.values()) for (const word of words.keys()) often.set(word, (often.get(word) ?? 0) + 1)
  const worth = (word: string) => Math.log((others.length + 1) / ((often.get(word) ?? 0) + 0.5))
  const length = (words: Map<string, number>) => Math.sqrt([...words].reduce((sum, [word, n]) => sum + ((1 + Math.log(n)) * worth(word)) ** 2, 0)) || 1
  const myLength = length(mine), told = new Set([...linked, ...named].map(found => found.note))
  const near = others.filter(note => !told.has(note)).map(note => {
    const words = said.get(note)!
    let sum = 0, shared = 0
    for (const [word, n] of mine) { const also = words.get(word); if (also) { shared++; sum += (1 + Math.log(n)) * (1 + Math.log(also)) * worth(word) ** 2 } }
    return { note, score: shared > 1 || [...mine.keys()].some(word => word[0] === '#' && words.has(word)) ? sum / (myLength * length(words)) : 0 }
  }).filter(found => found.score > 0.06).sort((a, b) => b.score - a.score).slice(0, 5).map(found => found.note)
  return { linked, named, near }
}
// The first time a note says another's name, made into a link.
export const linkMention = (from: string, to: Pick<Note, 'notebook' | 'book' | 'title'>) => rewriteNote(from, text => {
  const at = namedIn(text, to.title)
  return at < 0 ? text : `${text.slice(0, at)}[${text.slice(at, at + to.title.length)}](${noteLink(to.book ?? to.notebook)})${text.slice(at + to.title.length)}`
})
// A few words of a note, to show beside a link to it.
export async function peekAt(name: string): Promise<Note | null> {
  return (await allNotes()).find(note => note.book === name || note.notebook === name) ?? null
}

// ── The habit of writing ──

const DAYS = 'days.json'
let days: Record<string, number> | null = null
const loadDays = async () => (days ??= JSON.parse((await loadNote(HOME, DAYS)) ?? '{}') as Record<string, number>)
let dayTimer: ReturnType<typeof setTimeout> | undefined
async function wroteWords(more: number) {
  const all = await loadDays()
  // A long text pasted in at once is not a thousand words written.
  all[dayKey()] = (all[dayKey()] ?? 0) + Math.min(more, 400)
  clearTimeout(dayTimer)
  dayTimer = setTimeout(() => void saveNote(HOME, DAYS, JSON.stringify(all)), 800)
}
export async function writingHabit(): Promise<{ today: number; week: number; streak: number; days: Record<string, number> }> {
  const all = { ...await loadDays() }
  // A day with a page in the journal counts as a day written.
  for (const meta of Object.values(await noteList())) if (meta.day && !meta.trashed && (meta.edited || meta.mood)) all[meta.day] ??= 1
  const back = (n: number) => { const date = new Date(); date.setDate(date.getDate() - n); return dayKey(date) }
  let streak = 0
  for (let n = all[back(0)] ? 0 : 1; all[back(n)]; n++) streak++
  return { today: all[back(0)] ?? 0, week: Array.from({ length: 7 }, (_, n) => all[back(n)] ?? 0).reduce((a, b) => a + b, 0), streak, days: all }
}

// ── Opening ──

export type NoteKindName = 'written' | 'canvas' | 'mindmap'
export const openNoteNow = (notebook: string, kind: NoteKindName = 'written') => window.dispatchEvent(new CustomEvent('sidepage:open-note', { detail: { notebook, kind } }))
export const openDesk = (at?: { tab?: string; tag?: string }) => window.dispatchEvent(new CustomEvent('sidepage:notes-desk', { detail: at ?? {} }))
export const openCapture = () => window.dispatchEvent(new CustomEvent('sidepage:capture'))
export const say = (text: string) => window.dispatchEvent(new CustomEvent('sidepage:notice', { detail: text }))

// The words of a note as they stand, for counting what is added to them from here on.
export const knowNote = (notebook: string, text: string) => { if (!facts.has(notebook)) facts.set(notebook, readFacts(text)) }

// A backup's list and its days written, joined with the ones here: what is here stays as it is.
export async function joinNotes(file: string, text: string) {
  try {
    const theirs = JSON.parse(text) as Record<string, never>
    if (file === LIST) {
      const ours = await noteList(), saved = theirs as Record<string, Meta>
      // A note only just put back is known here by nothing but when: what the backup says of it is the fuller story.
      for (const [name, meta] of Object.entries(saved)) {
        const here = ours[name], bare = !here || Object.keys(here).every(key => key === 'edited' || key === 'opened')
        ours[name] = bare ? { ...here, ...meta } : { ...meta, ...here }
      }
      keepList(); tell()
    }
    else if (file === DAYS) { days = { ...theirs, ...await loadDays() }; await saveNote(HOME, DAYS, JSON.stringify(days)) }
  } catch { /* the notes themselves come back all the same */ }
}
