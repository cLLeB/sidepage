import { filesIn, listFolder, openEntry, type Entry, type Folder } from './folders'
import { onComputer } from './disk'

// Files kept more than once in a folder, found by what is in them whatever they are called, as dupeGuru and CCleaner
// find them. Nothing is ever deleted here: the reader is shown what there is, and decides.
export type Copies = { size: number; files: Entry[] }
const PIECE = 8 * 1024 * 1024

// A file read a stretch at a time, so a film is never held whole. On a computer it is read straight from the disk
// (opening it as a book would remember every file looked at as one of the reader's).
export type Source = { size: number; read(from: number, length: number): Promise<ArrayBuffer> }
export async function folderSource(folder: Folder, entry: Entry): Promise<Source> {
  if (folder.kind === 'path' && onComputer) {
    const { invoke } = await import('@tauri-apps/api/core')
    const separator = folder.path!.includes('\\') ? '\\' : '/'
    const path = `${folder.path}${separator}${entry.id.split('/').join(separator)}`
    return { size: await invoke<number>('file_size', { path }), read: (offset, length) => invoke<ArrayBuffer>('read_range', { path, offset, length }) }
  }
  const file = await openEntry(folder, entry.id)
  return { size: file.size, read: (from, length) => file.slice(from, from + length).arrayBuffer() }
}
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
const digest = async (bytes: ArrayBuffer) => hex(await crypto.subtle.digest('SHA-256', bytes))
// The whole of a file as one mark: each stretch's SHA-256, one after another.
export async function markOf(source: Source, stopped: () => boolean): Promise<string> {
  let marks = ''
  for (let at = 0; at < source.size; at += PIECE) {
    if (stopped()) throw new DOMException('Stopped', 'AbortError')
    marks += await digest(await source.read(at, PIECE))
  }
  return marks
}

async function sortedBy<T>(items: T[], mark: (item: T) => Promise<string>): Promise<T[][]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    try { const key = await mark(item); groups.set(key, [...groups.get(key) ?? [], item]) } catch (error) { if ((error as Error).name === 'AbortError') throw error /* one that cannot be read has no known twin */ }
  }
  return [...groups.values()].filter(group => group.length > 1)
}

export async function findCopies(folder: Folder, onStep: (done: number, total: number) => void, stopped: () => boolean): Promise<{ copies: Copies[]; looked: number }> {
  const entries = filesIn(await listFolder(folder))
  const halt = () => { if (stopped()) throw new DOMException('Stopped', 'AbortError') }
  // Only files of the same size can be the same, so most are never read. A browser's folder does not say sizes.
  const sources = new Map<Entry, Source>()
  let done = 0
  const sizes = await sortedBy(entries, async entry => {
    halt(); onStep(++done, entries.length)
    if (folder.kind !== 'handle' && entry.size) return String(entry.size)
    const source = await folderSource(folder, entry)
    sources.set(entry, source)
    return String(source.size)
  })
  const copies: Copies[] = []
  const suspects = sizes.reduce((n, group) => n + group.length, 0)
  done = 0
  for (const group of sizes) {
    const source = async (entry: Entry) => { const known = sources.get(entry) ?? await folderSource(folder, entry); sources.set(entry, known); return known }
    // The first stretch tells most of them apart; only those alike so far are read to the end.
    const starts = await sortedBy(group, async entry => { halt(); onStep(++done, suspects); const s = await source(entry); if (!s.size) throw new Error('empty'); return digest(await s.read(0, 65536)) })
    for (const alike of starts) for (const same of await sortedBy(alike, async entry => markOf(await source(entry), stopped))) copies.push({ size: (await source(same[0])).size, files: same })
    for (const entry of group) sources.delete(entry)
  }
  copies.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
  return { copies, looked: entries.length }
}
export const wasted = (copies: Copies[]) => copies.reduce((sum, one) => sum + one.size * (one.files.length - 1), 0)
