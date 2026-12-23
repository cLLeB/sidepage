import { filesIn, listFolder, type Entry, type Folder } from './folders'
import { folderSource } from './duplicates'
import { ADDON_EXTENSIONS, KINDS } from './kinds'
import { extensionOf, PICTURE_EXTENSIONS } from './platform'

// How much room each file and folder takes, laid out as tiles as large as what they stand for, as WinDirStat, WizTree and
// DaisyDisk show a disk.
export type Sized = Omit<Entry, 'children'> & { children?: Sized[]; kind: Kind }
export type Kind = 'Videos' | 'Sound' | 'Pictures' | 'Documents' | 'Archives' | 'Code and data' | 'Everything else' | 'Folder'
const has = (list: readonly string[], ext: string) => list.includes(ext)
export function kindOf(name: string): Kind {
  const ext = extensionOf(name)
  if (has(KINDS.video, ext)) return 'Videos'
  if (has(KINDS.audio, ext) || has(KINDS.midi, ext)) return 'Sound'
  if (has(PICTURE_EXTENSIONS, ext) || has(KINDS.picture, ext)) return 'Pictures'
  if (['pdf', 'epub', 'mobi', 'azw3', 'djvu', 'txt', 'md', 'html', 'cbz', 'cbr'].includes(ext) || [KINDS.document, KINDS.slides, KINDS.sheet, KINDS.iwork, KINDS.odp].some(list => has(list, ext))) return 'Documents'
  if (has(KINDS.archive, ext)) return 'Archives'
  if (has(KINDS.code, ext) || has(KINDS.sqlite, ext) || has(KINDS.data, ext)) return 'Code and data'
  return has(ADDON_EXTENSIONS, ext) ? 'Documents' : 'Everything else'
}
export async function measure(folder: Folder, onStep: (done: number, total: number) => void, stopped: () => boolean): Promise<Sized> {
  const tree = await listFolder(folder), all = filesIn(tree)
  let done = 0
  const size = async (entry: Entry): Promise<Sized> => {
    if (entry.children) { const children: Sized[] = []; for (const child of entry.children) children.push(await size(child)); children.sort((a, b) => b.size - a.size); return { ...entry, children, kind: 'Folder', size: children.reduce((sum, c) => sum + c.size, 0) } }
    if (stopped()) throw new DOMException('Stopped', 'AbortError')
    onStep(++done, all.length)
    // A browser's folder does not say how large its files are: each is asked.
    return { ...entry, children: undefined, kind: kindOf(entry.name), size: entry.size || await folderSource(folder, entry).then(s => s.size, () => 0) }
  }
  return size({ id: '', name: folder.name, size: 0, children: tree })
}

// Tiles that fill a box, each as near to a square as can be (Bruls, Huizing and van Wijk's squarified treemap).
export type Tile<T> = { item: T; x: number; y: number; w: number; h: number }
export function tiles<T extends { size: number }>(items: T[], width: number, height: number): Tile<T>[] {
  const out: Tile<T>[] = []
  const total = items.reduce((sum, i) => sum + i.size, 0)
  if (!total) return out
  const scale = width * height / total
  let x = 0, y = 0, w = width, h = height, rest = items.filter(i => i.size > 0)
  const worst = (row: number[], side: number) => { const sum = row.reduce((a, b) => a + b, 0); return Math.max(side * side * Math.max(...row) / (sum * sum), sum * sum / (side * side * Math.min(...row))) }
  while (rest.length) {
    const side = Math.min(w, h), row: number[] = []
    while (row.length < rest.length && (!row.length || worst([...row, rest[row.length].size * scale], side) <= worst(row, side))) row.push(rest[row.length].size * scale)
    const thick = row.reduce((a, b) => a + b, 0) / side
    let at = 0
    row.forEach((area, i) => { const long = area / thick; out.push(w >= h ? { item: rest[i], x, y: y + at, w: thick, h: long } : { item: rest[i], x: x + at, y, w: long, h: thick }); at += long })
    if (w >= h) { x += thick; w -= thick } else { y += thick; h -= thick }
    rest = rest.slice(row.length)
  }
  return out
}
