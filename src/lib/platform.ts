// Thin layer over the two places Sidepage runs: the Tauri desktop shell and a plain browser tab.

export const isTauri = '__TAURI_INTERNALS__' in window

// A web address opened in the device's own browser (the installed app has no tabs of its own).
export async function openOutside(url: string) {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    return openUrl(url)
  }
  window.open(url, '_blank', 'noopener')
}
export const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
// Desktop apps keep notes as files in the Documents folder. A phone or tablet gives an app no such folder to
// write in freely, so there notes are kept in the app's own private storage.
const usesComputerFiles = isTauri && !isMobile
import { ADDON_EXTENSIONS } from './kinds'
export const PICTURE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif', 'jfif', 'jpe', 'pjpeg', 'pjp', 'apng', 'svgz']

export const BOOK_EXTENSIONS = [
  'pdf', 'epub', 'mobi', 'azw', 'azw3', 'kf8', 'fb2', 'fbz', 'cbz', 'cbr', 'cb7', 'cbt', 'djvu', 'djv',
  'docx', 'doc', 'rtf', 'odt', 'pptx', 'ppt', 'pps', 'sidepage', 'zip', 'txt', 'md', 'markdown', 'html', 'htm', 'web',
  ...PICTURE_EXTENSIONS, ...ADDON_EXTENSIONS,
]

export const extensionOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''
// The name a book is known by: no folders before it (a Windows path is parted by backslashes), no ending after.
export const baseName = (name: string) => name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')

// The name of a file the device's own picker gave. On Android its "path" is an internal reference with no name in it:
// the app's Android side knows the real one (see src-tauri/android/MainActivity.kt).
export function pickedName(path: string, otherwise = 'book'): string {
  const android = (window as unknown as { SidepageAndroid?: { nameOf(reference: string): string } }).SidepageAndroid
  return android?.nameOf(path) || path.split(/[\\/]/).pop() || otherwise
}

// Only some kinds of file can be asked for (an Anki deck, say); otherwise every kind Sidepage opens.
export async function pickFile(only?: { name: string; extensions: string[] }): Promise<File | null> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    // A phone's picker sorts by kind of file, not by ending, and would grey books out: there every file is offered.
    const path = await open({ multiple: false, filters: isMobile ? undefined : only ? [only] : [{ name: 'Every kind of file', extensions: ['*'] }, { name: 'Books and documents', extensions: BOOK_EXTENSIONS }] })
    if (!path) return null
    // Where even Android knows no name, openFile recognises the file by its contents.
    const name = pickedName(path)
    // On a computer the file is read where it lies (a very large one a stretch at a time), and can be saved back.
    if (!isMobile) { const { fileAt } = await import('./disk'); return fileAt(path, name) }
    const { readFile } = await import('@tauri-apps/plugin-fs')
    return new File([await readFile(path)], name)
  }
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    // Phones filter by kind of file, not by ending, and would grey books out; there every file is offered.
    // Any file at all opens (one Sidepage has no viewer for shows what is in it), so only a narrow ask is filtered.
    if (!isMobile && only) input.accept = only.extensions.map(e => `.${e}`).join(',')
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

// Books opened with Sidepage from outside: a double-click, "Open with", a file dropped on the Dock icon, or
// shared from another app on Android. They wait in a queue (src-tauri/src/lib.rs, or MainActivity.kt on Android)
// until taken here: at start, and each time the app is told there are more.
type AndroidFiles = { takeOpened?(): string }
const android = () => (window as unknown as { SidepageAndroid?: AndroidFiles }).SidepageAndroid

async function takeOpened(): Promise<File[]> {
  if (!isTauri) return []
  const { invoke } = await import('@tauri-apps/api/core')
  // Android copies each shared file into the app's own space first, as it may not be read where it is.
  const paths: string[] = android()?.takeOpened ? JSON.parse(android()!.takeOpened!() || '[]') : await invoke<string[]>('take_opened')
  const files: File[] = []
  for (const path of paths) {
    try { files.push(android() ? new File([await invoke<ArrayBuffer>('read_path', { path })], path.replace(/^.*[\\/]/, '')) : await (await import('./disk')).fileAt(path)) } catch { /* gone since */ }
  }
  return files
}

export async function onOpenedFiles(handler: (file: File) => void): Promise<() => void> {
  if (!isTauri) return () => {}
  const take = () => void takeOpened().then(files => files.forEach(handler))
  const { listen } = await import('@tauri-apps/api/event')
  const stop = await listen('open-pending', take)
  window.addEventListener('sidepage:android-open', take)
  take()
  return () => { stop(); window.removeEventListener('sidepage:android-open', take) }
}

// Hand the reader a file to keep, e.g. a PDF with their highlights.
export async function saveFileAs(name: string, bytes: Uint8Array) {
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const path = await save({ defaultPath: name })
    if (!path) return
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    return writeFile(path, bytes)
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Notes are plain files. On desktop they live in Documents/Sidepage/<notebook>/. In a browser the reader can
// pick a folder for them (File System Access API); until then they stay in the browser's own storage.
const ROOT = 'Sidepage'
export const safe = (part: string) => part.replace(/[<>:"/\\|?*]/g, '_').trim() || 'untitled'
// The folder of a book's notes on a computer (Documents/Sidepage/<book>), or null where notes are not plain files.
export async function notebookFolder(notebook: string): Promise<string | null> {
  if (!usesComputerFiles) return null
  const { documentDir, join } = await import('@tauri-apps/api/path')
  return join(await documentDir(), ROOT, safe(notebook))
}
export const canRunTools = usesComputerFiles
const localKey = (notebook: string, file: string) => `sidepage:${notebook}/${file}`

type Permission = 'granted' | 'denied' | 'prompt'
type Folder = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: 'readwrite' }): Promise<Permission>
  requestPermission(options: { mode: 'readwrite' }): Promise<Permission>
}

let folder: Folder | null = null
let folderLocked: Folder | null = null
const folderListeners = new Set<() => void>()

export const canPickNotesFolder = !isTauri && 'showDirectoryPicker' in window
export const notesFolder = () => ({ name: (folder ?? folderLocked)?.name ?? null, locked: !folder && !!folderLocked })
export const onNotesFolderChange = (listener: () => void) => {
  folderListeners.add(listener)
  return () => { folderListeners.delete(listener) }
}

async function takeFolder(handle: Folder) {
  folder = handle
  folderLocked = null
  // Carry over anything written before a folder was chosen, without overwriting files already there.
  const { entries } = await import('idb-keyval')
  for (const [key, text] of await entries<string, string>()) {
    const match = typeof key === 'string' && key.match(/^sidepage:(.+)\/([^/]+)$/)
    if (!match) continue
    if ((text as unknown) instanceof Blob) {
      if (!(await loadNoteFile(match[1], match[2]))) await saveNoteFile(match[1], match[2], text as unknown as Blob)
    } else if ((await loadNote(match[1], match[2])) === null) await saveNote(match[1], match[2], text)
  }
  folderListeners.forEach(listener => listener())
}

// Called once at start: reuse the folder from last time if the browser still allows it.
export async function restoreNotesFolder() {
  if (!canPickNotesFolder) return
  const { get } = await import('idb-keyval')
  const saved = await get<Folder>('notes-folder')
  if (!saved) return
  if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') return takeFolder(saved)
  folderLocked = saved
  folderListeners.forEach(listener => listener())
}

// Needs a click: either re-allow the remembered folder or pick a new one.
export async function chooseNotesFolder() {
  if (folderLocked && (await folderLocked.requestPermission({ mode: 'readwrite' })) === 'granted') return takeFolder(folderLocked)
  const picked = await (window as unknown as { showDirectoryPicker(options: object): Promise<Folder> })
    .showDirectoryPicker({ id: 'sidepage-notes', mode: 'readwrite' })
    .catch(() => null)
  if (!picked) return
  const { set } = await import('idb-keyval')
  await set('notes-folder', picked)
  await takeFolder(picked)
}

export async function loadNote(notebook: string, file: string): Promise<string | null> {
  if (usesComputerFiles) {
    const { readTextFile, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs')
    const path = `${ROOT}/${safe(notebook)}/${file}`
    if (!(await exists(path, { baseDir: BaseDirectory.Document }))) return null
    return readTextFile(path, { baseDir: BaseDirectory.Document })
  }
  if (!folder) {
    // The browser's own database: works on phones and tablets too, and holds far more than localStorage.
    const { get } = await import('idb-keyval')
    return (await get<string>(localKey(notebook, file))) ?? localStorage.getItem(localKey(notebook, file))
  }
  try {
    const dir = await folder.getDirectoryHandle(safe(notebook))
    return await (await (await dir.getFileHandle(file)).getFile()).text()
  } catch {
    return null
  }
}

export function saveNote(notebook: string, file: string, text: string): Promise<void> {
  return track(writeNote(notebook, file, text).then(() => { for (const told of noteSavers) told(notebook, file, text) }))
}
// Whoever keeps a list of the notes (lib/notebooks.ts) hears of each one saved.
const noteSavers = new Set<(notebook: string, file: string, text: string) => void>()
export const onNoteSaved = (told: (notebook: string, file: string, text: string) => void) => { noteSavers.add(told); return () => { noteSavers.delete(told) } }

// The names of every notebook with written notes in it, wherever notes are kept: also those of no book, of a book taken
// off the shelf, and those brought in from another app.
export async function writtenNotebooks(): Promise<string[]> {
  const names = new Set<string>()
  if (usesComputerFiles) {
    const { readDir, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs')
    if (!(await exists(ROOT, { baseDir: BaseDirectory.Document }))) return []
    const found = (await readDir(ROOT, { baseDir: BaseDirectory.Document })).filter(entry => entry.isDirectory)
    await Promise.all(found.map(async entry => { if (await exists(`${ROOT}/${entry.name}/notes.md`, { baseDir: BaseDirectory.Document })) names.add(entry.name) }))
  } else if (folder) {
    for await (const entry of (folder as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
      if (entry.kind !== 'directory') continue
      try { await (entry as FileSystemDirectoryHandle).getFileHandle('notes.md'); names.add(entry.name) } catch { /* no written notes in it */ }
    }
  } else {
    const { keys } = await import('idb-keyval')
    for (const key of [...await keys(), ...Object.keys(localStorage)]) {
      const name = typeof key === 'string' && key.match(/^sidepage:(.+)\/notes\.md$/)?.[1]
      if (name) names.add(name)
    }
  }
  return [...names].filter(name => !name.startsWith('_'))
}
// Whether two names stand for the same notebook on disk, where some characters are not allowed.
export const sameNotebook = (a: string, b: string) => a === b || safe(a) === safe(b)

// A notebook gone for good, with everything in it. Only ever asked for from the trash, after the reader has said yes.
export async function removeNotebook(notebook: string) {
  if (!notebook.trim() || notebook.startsWith('_')) return
  if (usesComputerFiles) {
    const { remove, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs')
    const path = `${ROOT}/${safe(notebook)}`
    if (await exists(path, { baseDir: BaseDirectory.Document })) await remove(path, { baseDir: BaseDirectory.Document, recursive: true })
    return
  }
  if (folder) return void await folder.removeEntry(safe(notebook), { recursive: true }).catch(() => {})
  const { keys, delMany } = await import('idb-keyval')
  const start = `sidepage:${notebook}/`
  const mine = (key: unknown): key is string => typeof key === 'string' && key.startsWith(start) && !key.slice(start.length).includes('/')
  await delMany((await keys()).filter(mine))
  for (const key of Object.keys(localStorage).filter(mine)) localStorage.removeItem(key)
}
async function writeNote(notebook: string, file: string, text: string): Promise<void> {
  if (usesComputerFiles) {
    const { writeTextFile, mkdir, BaseDirectory } = await import('@tauri-apps/plugin-fs')
    await mkdir(`${ROOT}/${safe(notebook)}`, { baseDir: BaseDirectory.Document, recursive: true })
    return writeTextFile(`${ROOT}/${safe(notebook)}/${file}`, text, { baseDir: BaseDirectory.Document })
  }
  if (!folder) {
    const { set } = await import('idb-keyval')
    return set(localKey(notebook, file), text)
  }
  const dir = await folder.getDirectoryHandle(safe(notebook), { create: true })
  const writable = await (await dir.getFileHandle(file, { create: true })).createWritable()
  await writable.write(text)
  await writable.close()
}

// A picture kept in a notebook, beside its notes.
export function saveNoteFile(notebook: string, file: string, data: Blob): Promise<void> {
  return track(writeNoteFile(notebook, file, data))
}
async function writeNoteFile(notebook: string, file: string, data: Blob): Promise<void> {
  if (usesComputerFiles) {
    const { writeFile, mkdir, BaseDirectory } = await import('@tauri-apps/plugin-fs')
    await mkdir(`${ROOT}/${safe(notebook)}`, { baseDir: BaseDirectory.Document, recursive: true })
    return writeFile(`${ROOT}/${safe(notebook)}/${file}`, new Uint8Array(await data.arrayBuffer()), { baseDir: BaseDirectory.Document })
  }
  if (!folder) {
    const { set } = await import('idb-keyval')
    return set(localKey(notebook, file), data)
  }
  const dir = await folder.getDirectoryHandle(safe(notebook), { create: true })
  const writable = await (await dir.getFileHandle(file, { create: true })).createWritable()
  await writable.write(data)
  await writable.close()
}

export async function loadNoteFile(notebook: string, file: string): Promise<Blob | null> {
  try {
    if (usesComputerFiles) {
      const { readFile, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs')
      const path = `${ROOT}/${safe(notebook)}/${file}`
      if (!(await exists(path, { baseDir: BaseDirectory.Document }))) return null
      return new Blob([await readFile(path, { baseDir: BaseDirectory.Document })])
    }
    if (!folder) {
      const { get } = await import('idb-keyval')
      return (await get<Blob>(localKey(notebook, file))) ?? null
    }
    const dir = await folder.getDirectoryHandle(safe(notebook))
    return await (await dir.getFileHandle(file)).getFile()
  } catch {
    return null
  }
}

// The pictures a note refers to that live in its notebook (not ones on the web).
export const picturesIn = (markdown: string) => [...new Set([
  ...[...markdown.matchAll(/!\[[^\]]*\]\(((?:clip|picture)-[\w.-]+)(?:\s+"[^"]*")?\)/g)].map(match => match[1]),
  // …and the sound recordings its moments point into.
  ...[...markdown.matchAll(/#sidepage-sound\?file=(sound-[\w.-]+)/g)].map(match => match[1]),
  // …and the files put into it, of any kind.
  ...[...markdown.matchAll(/#sidepage-file\?file=(file-[\w.-]+)/g)].map(match => match[1]),
  // …and the pictures of its picture cards (picture-cards.json, read along with the note).
  ...[...markdown.matchAll(/"file":"(card-[\w.-]+)"/g)].map(match => match[1]),
  // …and the voice notes on highlights (highlights.json, read along with the note).
  ...[...markdown.matchAll(/"voice":\s*"(voice-[\w.-]+)"/g)].map(match => match[1]),
])]

// Notes are saved a moment after the last keystroke. What is still waiting for that moment is listed here, so it
// can be saved at once when the app is closed or put in the background.
const waiting = new Set<() => void>()
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let run: (() => void) | undefined
  return (...args: A) => {
    clearTimeout(timer)
    if (run) waiting.delete(run)
    const now = () => { clearTimeout(timer); waiting.delete(now); run = undefined; fn(...args) }
    run = now
    waiting.add(now)
    timer = setTimeout(now, ms)
  }
}
const writing = new Set<Promise<unknown>>()
const track = <T,>(work: Promise<T>) => {
  writing.add(work)
  void work.finally(() => writing.delete(work)).catch(() => {})
  return work
}
// An open note can also be asked to save what is on its page right now (the editor itself reports changes only
// after a short pause of its own).
const savers = new Set<() => void>()
export const onSaveNow = (save: () => void) => { savers.add(save); return () => { savers.delete(save) } }
// Save everything still waiting, now. (Returns at once; the writes carry on.)
export const saveWaiting = () => { for (const run of [...waiting]) run(); for (const save of savers) save() }
// Save everything still waiting and wait until every write has reached storage.
export async function finishSaving() {
  saveWaiting()
  await Promise.allSettled([...writing])
}

// Whether books open as pages to turn (Flip) or as a scroll; the last choice is kept.
export const prefersFlip = () => localStorage.getItem('sidepage:flip') === '1'
export const rememberFlip = (on: boolean) => localStorage.setItem('sidepage:flip', on ? '1' : '0')

// Messages between the reading side and the writing side, so they behave as one workspace.
function channel<T>(name: string) {
  const send = (detail: T) => { window.dispatchEvent(new CustomEvent<T>(name, { detail })) }
  const listen = (handler: (detail: T) => void) => {
    const listener = (e: Event) => handler((e as CustomEvent<T>).detail)
    window.addEventListener(name, listener)
    return () => window.removeEventListener(name, listener)
  }
  return [send, listen] as const
}

// A passage sent from a reader to the written note. `place` is where it sits in the book
// ("page=12" or an EPUB CFI), which makes the note's source line a link back to that spot.
export type Quote = {
  // A table (Markdown) goes in as it is, not as a quotation.
  table?: boolean
  text: string; source: string; book?: string; place?: string; again?: boolean
}
export const [sendQuote, onQuote] = channel<Quote>('sidepage:quote')

// Whether an element is really on screen: laid out, and not in a tab that is behind another.
export const isShown = (el: Element | null | undefined) =>
  !!el && (el as HTMLElement).offsetParent !== null && getComputedStyle(el).visibility !== 'hidden'

// A piece of a page (a figure, a formula) cut out as a picture, for the notes. It goes to the Canvas when the
// Canvas is the note in front, and to the written notes otherwise. (`again` marks one sent a second time,
// after the notes had to be opened to receive it.)
export type Clip = { image: string; source: string; book: string; place: string; again?: boolean }
export const [sendClip, onClip] = channel<Clip>('sidepage:clip')

// Note → book: open this place. Book → note: show the note that quotes this passage.
export type Place = { book: string; place: string }
export const [goToPlace, onGoToPlace] = channel<Place>('sidepage:goto')
export const [findInNotes, onFindInNotes] = channel<{ text: string }>('sidepage:find')

// Where the book in front is open just now (a page of a PDF, a part of a book), told by the readers as pages
// turn, for whatever follows along: the study guide, notes that keep pace with the book.
// A book of flowing text also says exactly where in the part it is (a CFI), since its parts can be long.
export type Here = Place & { cfi?: string }
const [sayPlace, onPlaceSaid] = channel<Here>('sidepage:here')
let latestPlace: Here | null = null
export const tellPlace = (place: Here) => {
  if (latestPlace?.book === place.book && latestPlace.place === place.place && latestPlace.cfi === place.cfi) return
  latestPlace = place
  sayPlace(place)
}
export const placeNow = () => latestPlace
// The reader showing a book. Hidden tabs keep their size, so "the first reader on screen" is not the book in front.
export const viewerOf = (book: string) =>
  [...document.querySelectorAll<HTMLElement>('.viewer-of')].find(mark => mark.dataset.book === book)?.parentElement?.querySelector<HTMLElement>('.viewer') ?? null
export const onPlace = onPlaceSaid

// A hash link: editors and sanitisers leave it alone, and it is harmless if the note is opened elsewhere.
const LINK = '#sidepage-open'
// Brackets are escaped too, so the link survives inside Markdown's [text](url).
const escapeForLink = (text: string) => encodeURIComponent(text).replace(/[()!'*]/g, c => `%${c.charCodeAt(0).toString(16)}`)
export const placeLink = ({ book, place }: Place) => `${LINK}?book=${escapeForLink(book)}&at=${escapeForLink(place)}`
export const parsePlaceLink = (href: string): Place | null => {
  if (!href.startsWith(LINK)) return null
  const query = new URLSearchParams(href.slice(LINK.length + 1))
  const book = query.get('book')
  const place = query.get('at')
  return book && place ? { book, place } : null
}

// Note → note: a link in one book's notes that opens another book and its notes.
const NOTE_LINK = '#sidepage-note'
export const noteLink = (book: string) => `${NOTE_LINK}?book=${escapeForLink(book)}`
export const parseNoteLink = (href: string) =>
  href.startsWith(NOTE_LINK) ? new URLSearchParams(href.slice(NOTE_LINK.length + 1)).get('book') : null
// A file of any kind kept inside a note, by the name it is kept under and the name it came with.
const FILE_LINK = '#sidepage-file'
export const fileLink = (file: string, name: string) => `${FILE_LINK}?file=${file}&name=${escapeForLink(name)}`
export const parseFileLink = (href: string) => {
  if (!href.startsWith(FILE_LINK)) return null
  const query = new URLSearchParams(href.slice(FILE_LINK.length + 1)), file = query.get('file') ?? ''
  return /^file-[\w.-]+$/.test(file) ? { file, name: query.get('name') || file } : null
}
export const [openBookByName, onOpenBookByName] = channel<string>('sidepage:open')
// A file fetched from elsewhere (a free paper), to be opened like any book.
export const [openFileNow, onOpenFileNow] = channel<File>('sidepage:open-file')

// The books opened on this device, kept so they can be reopened from the home screen or from a link in a note.
export type Shelved = { name: string; opened: number; size: number }

export async function shelve(file: File) {
  const { get, set } = await import('idb-keyval')
  // A very large file (an offline Wikipedia, a disc image) is listed but not copied into the app's storage.
  const copy = file.size > 0 && file.size < 1.5 * 1024 ** 3
  const shelf = ((await get<Shelved[]>('shelf')) ?? []).filter(book => book.name !== file.name)
  shelf.unshift({ name: file.name, opened: Date.now(), size: file.size })
  try {
    if (copy) await set(`book:${file.name}`, file)
    await set('shelf', shelf)
  } catch {
    // Out of space: the book still opens, it just is not remembered.
  }
}

export async function shelf(): Promise<Shelved[]> {
  const { get } = await import('idb-keyval')
  return (await get<Shelved[]>('shelf')) ?? []
}

export async function fromShelf(name: string): Promise<File | null> {
  const { get } = await import('idb-keyval')
  const stored = await get<Blob>(`book:${name}`)
  // A file left on the disk (too large to copy, or streamed) is read again from where it is.
  const disk = await import('./disk')
  if (!stored?.size) { const found = await disk.fromDisk(name); if (found) return found }
  return stored ? disk.markFromDisk(new File([stored], name)) : null
}

export async function unshelve(name: string) {
  const { get, set, del } = await import('idb-keyval')
  await del(`book:${name}`)
  await set('shelf', ((await get<Shelved[]>('shelf')) ?? []).filter(book => book.name !== name))
}

// Earlier versions on Windows named a book's notebook after the book's whole path. When such a book is opened
// under its own name, what was kept in the old notebook is copied to the new one (if that is still empty).
export async function moveNotebook(from: string, to: string) {
  if (from === to || (await loadNote(to, 'notes.md'))) return
  const files = ['notes.md', 'canvas.excalidraw', 'mindmap.json', 'highlights.json', 'picture-cards.json', 'notes-history.json', 'anchors.json', 'bookmarks-pdf.json', 'bookmarks-epub.json', 'bookmarks-docx.json', 'bookmarks-pptx.json', 'bookmarks-djvu.json']
  for (let page = 2; page < 200; page++) files.push(`canvas-${page}.excalidraw`)
  for (const file of files) {
    const text = await loadNote(from, file).catch(() => null)
    if (text !== null) await saveNote(to, file, file === 'mindmap.json' ? text.replace(/"topic":"[^"]*[\\\\/][^"]*"/, `"topic":${JSON.stringify(to)}`) : text)
  }
  for (const name of picturesIn(((await loadNote(from, 'notes.md')) ?? '') + ((await loadNote(from, 'picture-cards.json')) ?? ''))) {
    const data = await loadNoteFile(from, name).catch(() => null)
    if (data) await saveNoteFile(to, name, data)
  }
}

// A question to put to Ask AI, from elsewhere (an open question on a passage): the panel opens with it typed in.
// It is also kept a moment, for the panel that is only now opening.
let askWaiting = ''
const [sendAsk, onAskSaid] = channel<string>('sidepage:ask-ai')
export const askAi = (question: string) => { askWaiting = question; sendAsk(question) }
// For opening the panel: hears the question without taking it.
export const onAskAiRequest = onAskSaid
export const onAskAi = (handler: (question: string) => void) => {
  if (askWaiting) { handler(askWaiting); askWaiting = '' }
  return onAskSaid(question => { askWaiting = ''; handler(question) })
}

// A book's contents (its chapters and headings, and the page of each where known), as its reader found them, for
// the study methods that work chapter by chapter.
export type ContentsItem = { label: string; depth: number; place?: string }
const contentsKept = new Map<string, ContentsItem[]>()
const [sendContents, onContentsSaid] = channel<string>('sidepage:contents')
export const tellContents = (book: string, items: ContentsItem[]) => { contentsKept.set(book, items); sendContents(book) }
export const contentsOf = (book: string) => contentsKept.get(book) ?? []
export const onContents = onContentsSaid

// A lecture recorded beside a book's notes follows its pages: each page or slide turned to while it records is
// noted with its moment (lecture-marks.json), so the lecture can be heard again from any slide.
export type LectureMark = { sound: string; place: string; t: number }
const [sendPlaySound, onPlaySoundSaid] = channel<{ notebook: string; sound: string; t: number }>('sidepage:play-sound')
export const playSound = sendPlaySound
export const onPlaySound = onPlaySoundSaid
const [sendMarksChanged, onMarksSaid] = channel<string>('sidepage:lecture-marks')
export const onLectureMarks = onMarksSaid
export async function lectureMarks(notebook: string): Promise<LectureMark[]> {
  try { return JSON.parse((await loadNote(notebook, 'lecture-marks.json')) ?? '[]') } catch { return [] }
}
export async function keepLectureMarks(notebook: string, marks: LectureMark[]) {
  await saveNote(notebook, 'lecture-marks.json', JSON.stringify(marks))
  sendMarksChanged(notebook)
}
