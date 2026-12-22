import type JSZipType from 'jszip'
import { baseName, fromShelf, loadNote, loadNoteFile, noteLink, picturesIn, safe, saveNote, saveNoteFile, shelve } from './platform'
import { bookmarksFile } from './reading'
import { holdNews, metaNow, noteList, setMeta, titleOf, type Meta } from './notebooks'

// A .sidepage file is a zip. The first shape holds one book and everything written beside it:
//   sidepage.json     what is inside
//   book/<file>       the book, document or deck, untouched
//   notes/<file>      notes.md, canvas pages, mindmap.json, highlights.json
// The second stitches several together, files and notes of every kind, in an order, with a page of contents that links to
// each. Its first file is also laid out as above, so a Sidepage from before opens at least that one:
//   items/<n>/book/<file>, items/<n>/notes/<file>
export const BUNDLE_EXTENSION = 'sidepage'
const NOTE_FILES = ['notes.md', 'mindmap.json', 'highlights.json', 'canvas.excalidraw', 'picture-cards.json', 'notes-history.json', 'anchors.json', 'ai-chats.json', 'page-marks.json', 'vocabulary.json', 'study-cards.json', 'lecture-marks.json']
// The names of what is inside come from whoever made the file: only a plain file name is written to disk.
export const plainFile = (name: unknown): name is string => typeof name === 'string' && /^[^\\/:*?"<>|.][^\\/:*?"<>|]*$/.test(name)

type Packed = { notes: string[]; pictures: string[]; place?: string | null }
type Item = Packed & { notebook: string; book?: string; meta?: Partial<Meta> }

async function packNotes(zip: JSZipType, at: string, notebook: string, book?: File): Promise<Packed> {
  const notes: string[] = [], pictures: string[] = []
  const add = async (file: string) => {
    const text = await loadNote(notebook, file)
    if (text === null) return false
    zip.file(`${at}notes/${file}`, text)
    notes.push(file)
    return true
  }
  for (const file of [...NOTE_FILES, ...(book ? [bookmarksFile(book.name)] : [])]) await add(file)
  for (let page = 2; await add(`canvas-${page}.excalidraw`); page++);
  for (const name of picturesIn(((await loadNote(notebook, 'notes.md')) ?? '') + ((await loadNote(notebook, 'picture-cards.json')) ?? '') + ((await loadNote(notebook, 'highlights.json')) ?? ''))) {
    const picture = await loadNoteFile(notebook, name)
    if (!picture) continue
    zip.file(`${at}notes/${name}`, await picture.arrayBuffer())
    pictures.push(name)
  }
  if (!book) return { notes, pictures }
  const drawings = Number(localStorage.getItem(`sidepage:drawings:${book.name}`)) === book.size ? await loadNoteFile(notebook, 'drawings.pdf') : null
  if (drawings) zip.file(`${at}notes/drawings.pdf`, await drawings.arrayBuffer())
  zip.file(`${at}book/${book.name}`, await book.arrayBuffer())
  return { notes, pictures, place: localStorage.getItem(`sidepage:place:${book.name}`) }
}

export async function packBundle(book: File): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const packed = await packNotes(zip, '', baseName(book.name), book)
  zip.file('sidepage.json', JSON.stringify({ format: 1, book: book.name, ...packed, saved: new Date().toISOString() }, null, 2))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

// What to stitch, in order: a file of the shelf by its name, or a note of its own by its notebook.
export type Piece = { name: string; book: boolean }
export async function packPieces(title: string, about: string, pieces: Piece[], onAt?: (done: number) => void): Promise<{ data: Uint8Array; missing: string[] }> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip(), items: Item[] = [], missing: string[] = [], lines: string[] = []
  await noteList()
  let first: ({ book: string } & Packed) | null = null
  for (const [i, piece] of pieces.entries()) {
    onAt?.(i)
    const file = piece.book ? await fromShelf(piece.name) : null
    if (piece.book && !file) { missing.push(piece.name); continue }
    const notebook = piece.book ? baseName(piece.name) : piece.name
    if (file && !first) first = { book: file.name, ...await packNotes(zip, '', notebook, file) }
    // The first file is in the zip once, in the old place; the list says so by its number being missing there.
    const own = file && first?.book === file.name
    const packed = own ? { notes: first!.notes, pictures: first!.pictures, place: first!.place } : await packNotes(zip, `items/${items.length}/`, notebook, file ?? undefined)
    const { pin: _pin, trashed: _trashed, archived: _archived, opened: _opened, place: _place, stage: _stage, ...meta } = metaNow(notebook)
    items.push({ ...packed, notebook, ...(file ? { book: file.name } : {}), meta })
    const called = (file ? file.name : titleOf(notebook)).replace(/[[\]]/g, '')
    lines.push(`${items.length}. ${meta.icon ? `${meta.icon} ` : ''}[${called}](${noteLink(file ? file.name : notebook)})`)
  }
  const cover = `${about.trim() ? `${about.trim()}\n\n` : ''}${lines.join('\n')}\n`
  zip.file('sidepage.json', JSON.stringify({ format: 2, title, cover, items, ...first, saved: new Date().toISOString() }, null, 2))
  return { data: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), missing }
}

type Manifest = Packed & { format: number; book?: string; title?: string; cover?: string; items?: Item[] }
export type Unpacked = { book?: File; cover?: string }
// Puts what is inside in place. Notes already on this device are kept, never overwritten: a note of its own that is
// different here under the same name comes in beside it, under another.
export async function unpackBundle(bundle: File): Promise<Unpacked> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await bundle.arrayBuffer())
  const manifest = JSON.parse(await zip.file('sidepage.json')!.async('string')) as Manifest
  // Links between the pieces follow the ones that had to take another name.
  const renamed = new Map<string, string>()
  const relink = (text: string) => { for (const [from, to] of renamed) text = text.replaceAll(noteLink(from), noteLink(to)); return text }
  const put = async (item: Packed, at: string, notebook: string) => {
    for (const file of item.notes.filter(plainFile)) {
      const text = await zip.file(`${at}notes/${file}`)?.async('string')
      if (text !== undefined && (await loadNote(notebook, file)) === null) await saveNote(notebook, file, file === 'notes.md' ? relink(text) : text)
    }
    for (const name of (item.pictures ?? []).filter(plainFile)) {
      const data = await zip.file(`${at}notes/${name}`)?.async('blob')
      if (data && !(await loadNoteFile(notebook, name))) await saveNoteFile(notebook, name, data)
    }
  }
  const putBook = async (item: Packed, at: string, name: string): Promise<File | undefined> => {
    const data = await zip.file(`${at}book/${name}`)?.async('blob')
    if (!data) return
    await put(item, at, baseName(name))
    const placeKey = `sidepage:place:${name}`
    if (item.place && !localStorage.getItem(placeKey)) localStorage.setItem(placeKey, item.place)
    const book = new File([data], name), drawings = zip.file(`${at}notes/drawings.pdf`)
    if (drawings && !(await loadNoteFile(baseName(name), 'drawings.pdf'))) {
      await saveNoteFile(baseName(name), 'drawings.pdf', await drawings.async('blob'))
      localStorage.setItem(`sidepage:drawings:${name}`, String(book.size))
    }
    return book
  }
  if (!manifest.items) return { book: await putBook(manifest, '', manifest.book!) }

  holdNews(true)
  try {
    const known = await noteList()
    const freeName = async (wanted: string, text: string): Promise<{ name: string; here: boolean }> => {
      for (let n = 1; ; n++) {
        const name = n === 1 ? wanted : `${wanted} (${n})`, mine = (await loadNote(name, 'notes.md').catch(() => null)) ?? ''
        if (!mine.trim() && !known[name]) return { name, here: false }
        if (mine.trim() === text.trim() && !known[name]?.trashed) return { name, here: true }
      }
    }
    const items = manifest.items.map((item, i) => ({ ...item, at: item.book && item.book === manifest.book ? '' : `items/${i}/` }))
    const here = new Set<string>()
    for (const item of items) if (!item.book) {
      const found = await freeName(safe(item.notebook).replace(/^_+/, '') || 'Note', (await zip.file(`${item.at}notes/notes.md`)?.async('string')) ?? '')
      if (found.name !== item.notebook) renamed.set(item.notebook, found.name)
      if (found.here) here.add(found.name)
      // Taken at once, so two of the same name inside one file stay two.
      else known[found.name] = { free: true }
      item.notebook = found.name
    }
    let book: File | undefined
    for (const item of [...items].reverse()) {
      if (item.book) {
        const file = await putBook(item, item.at, item.book)
        if (file) { book = file; await shelve(file) }
      } else if (!here.has(item.notebook)) {
        await put(item, item.at, item.notebook)
        const { day, ...meta } = item.meta ?? {}
        // Someone else's day is not a day of this journal: it keeps its date as its title.
        await setMeta(item.notebook, { edited: Date.now(), ...meta, free: true, trashed: undefined, ...(day ? { title: meta.title ?? day } : {}) })
      }
    }
    const title = String(manifest.title ?? '').slice(0, 120) || baseName(bundle.name), text = relink(String(manifest.cover ?? ''))
    const cover = await freeName(`Contents of ${safe(title)}`, text)
    if (!cover.here) { await saveNote(cover.name, 'notes.md', text); await setMeta(cover.name, { free: true, title, icon: '📚', made: Date.now() }) }
    return { book, cover: cover.name }
  } finally { holdNews(false) }
}
