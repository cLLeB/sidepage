import { folderSource, markOf } from './duplicates'
import { filesIn, listFolder, type Entry, type Folder } from './folders'

// Two folders held side by side, file by file, as Beyond Compare, WinMerge and FreeFileSync show them: what is only in one,
// what is in both but not the same, and what is alike, known by what is in the files and not by their dates.
export type Pair = { path: string; left?: Entry; right?: Entry; how: 'left' | 'right' | 'different' | 'same' }
export async function compareFolders(left: Folder, right: Folder, onStep: (done: number, total: number) => void, stopped: () => boolean): Promise<Pair[]> {
  const listed = async (folder: Folder) => new Map(filesIn(await listFolder(folder)).map(entry => [entry.id.replace(/\\/g, '/'), entry]))
  const a = await listed(left), b = await listed(right)
  const paths = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }))
  const pairs: Pair[] = []
  for (const [i, path] of paths.entries()) {
    if (stopped()) throw new DOMException('Stopped', 'AbortError')
    onStep(i + 1, paths.length)
    const l = a.get(path), r = b.get(path)
    if (!l || !r) { pairs.push({ path, left: l, right: r, how: l ? 'left' : 'right' }); continue }
    const [one, two] = [await folderSource(left, l), await folderSource(right, r)]
    pairs.push({ path, left: l, right: r, how: one.size === two.size && await markOf(one, stopped) === await markOf(two, stopped) ? 'same' : 'different' })
  }
  return pairs
}
