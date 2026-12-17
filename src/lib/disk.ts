// Files on the computer, read and written where they lie (the desktop app only). Each book is known by its name;
// the place it was opened from is kept beside the name, so that:
//   - very large files (an offline Wikipedia, a film) are read a stretch at a time, or streamed, never loaded whole;
//   - a file the reader changed (a text, a spreadsheet) can be saved back where it came from.
const isTauri = '__TAURI_INTERNALS__' in window
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
export const onComputer = isTauri && !isMobile

const KEY = (name: string) => `sidepage:path:${name}`
export const rememberPath = (name: string, path: string) => { try { localStorage.setItem(KEY(name), path) } catch { /* not remembered */ } }
export const pathOf = (name: string): string | null => (onComputer ? localStorage.getItem(KEY(name)) : null)
// A file lying beside one opened from the computer, with the same name and another ending (a shapefile's .dbf and
// .prj), when there is one.
export async function besideIt(name: string, ending: string): Promise<Uint8Array | null> {
  const path = pathOf(name)
  if (!path) return null
  for (const end of [ending.toLowerCase(), ending.toUpperCase()]) {
    try { return new Uint8Array(await invoke<ArrayBuffer>('read_path', { path: path.replace(/\.[^.\\/]+$/, `.${end}`) })) } catch { /* not there */ }
  }
  return null
}

// Kinds read a stretch at a time, or streamed, rather than loaded whole.
const STREAMED = ['zim', 'mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv', 'mp3', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'weba',
  'avi', 'wmv', 'flv', 'f4v', '3gp', '3g2', 'mpg', 'mpeg', 'm2v', 'm2ts', 'vob', 'asf', 'rm', 'rmvb', 'divx', 'ogm', 'dv', 'mxf',
  'wma', 'amr', 'ape', 'wv', 'aiff', 'aif', 'aifc', 'au', 'snd', 'mka', 'ac3', 'mp2', 'ra', 'tta', 'caf', 'spx', 'mpc']
const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

// Files left on the disk: an empty File stands for them in the app, with their real size kept here.
const sizes = new Map<string, number>()
export const onDisk = (file: File) => file.size === 0 && !!pathOf(file.name) && sizes.has(file.name)
export const sizeOnDisk = (file: File) => (onDisk(file) ? sizes.get(file.name)! : file.size)

async function invoke<T>(command: string, args?: unknown, options?: { headers: Record<string, string> }) {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args as never, options)
}

// Which files came from the disk just now: a file of the same name from anywhere else (an archive, an email, the
// web) must never be saved over the one on the disk.
const fresh = new WeakSet<File>()
export const cameFromDisk = (file: File) => fresh.has(file)
// A book coming back from the shelf with its place still known is the one from the disk.
export const markFromDisk = (file: File) => { if (pathOf(file.name)) fresh.add(file); return file }
export const forgetPath = (name: string) => { try { localStorage.removeItem(KEY(name)) } catch { /* nothing kept */ } }

// A file at a path, as the app takes it: whole, or (a kind that is streamed) left where it is.
export async function fileAt(path: string, name = path.split(/[\\/]/).pop() || 'file'): Promise<File> {
  const file = await readAt(path, name)
  if (onComputer) { rememberPath(name, path); fresh.add(file) }
  return file
}
async function readAt(path: string, name: string): Promise<File> {
  if (onComputer && STREAMED.includes(ext(name))) {
    const size = await invoke<number>('file_size', { path })
    sizes.set(name, size)
    return new File([], name)
  }
  return new File([await invoke<ArrayBuffer>('read_path', { path })], name)
}

// A book from the shelf that was left on the disk: found again where it was.
export async function fromDisk(name: string): Promise<File | null> {
  const path = pathOf(name)
  if (!path) return null
  try { return await fileAt(path, name) } catch { return null }
}

// The bytes from..to of a file, wherever it is.
export type Source = { size: number; read(at: number, length: number): Promise<Uint8Array> }
export function sourceOf(file: File): Source {
  if (onDisk(file)) {
    const path = pathOf(file.name)!
    return { size: sizes.get(file.name)!, read: async (at, length) => new Uint8Array(await invoke<ArrayBuffer>('read_range', { path, offset: at, length })) }
  }
  return { size: file.size, read: async (at, length) => new Uint8Array(await file.slice(at, at + length).arrayBuffer()) }
}

// An address the media player can stream a recording on the disk from (seeking included).
export async function streamOf(file: File): Promise<string | null> {
  if (!onDisk(file)) return null
  const path = pathOf(file.name)!
  await invoke('allow_stream', { path })
  const { convertFileSrc } = await import('@tauri-apps/api/core')
  return convertFileSrc(path)
}

// The file's new bytes put back where it was opened from. False when there is no such place (a phone, the web app,
// a file from an archive or an email): then a copy is saved instead.
export const canSaveBack = (name: string) => !!pathOf(name)
export async function saveBack(name: string, bytes: Uint8Array): Promise<boolean> {
  const path = pathOf(name)
  if (!path) return false
  await invoke('write_path', bytes, { headers: { path: encodeURIComponent(path) } })
  return true
}
