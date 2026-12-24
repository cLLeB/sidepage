import { filesIn, listFolder, openEntry, type Folder } from './folders'
import { folderSource } from './duplicates'
import { kindOf } from './folderSizes'
import { extensionOf, saveFileAs } from './platform'
import { sheetJs } from './tables'

// Every file of a folder written down in a spreadsheet, as Directory List & Print does it: where it is, its name, what it
// is, how large, and when it was last changed.
export async function saveFolderList(folder: Folder, onStep: (done: number, total: number) => void, stopped: () => boolean): Promise<{ count: number; whole: boolean }> {
  const files = filesIn(await listFolder(folder)), rows: (string | number | Date)[][] = []
  if (!files.length) throw new Error('There are no files in this folder.')
  for (const [i, file] of files.entries()) {
    if (stopped()) throw new DOMException('Stopped', 'AbortError')
    if (i % 50 === 0) onStep(i, files.length)
    let { size, changed } = file
    // Only a folder on a computer says these by itself; elsewhere each file is asked.
    if (!size || !changed) try { if (folder.kind === 'path') size ||= (await folderSource(folder, file)).size; else if (folder.kind !== 'tree') { const own = await openEntry(folder, file.id); size = own.size; changed = own.lastModified } } catch { /* gone, or not to be read: its name is still listed */ }
    rows.push([file.id.split('/').slice(0, -1).join(' / '), file.name, kindOf(file.name), extensionOf(file.name).toUpperCase(), Math.round(size / 102.4) / 10, changed ? new Date(changed) : ''])
  }
  const XLSX = await sheetJs()
  const sheet = XLSX.utils.aoa_to_sheet([['Folder', 'Name', 'Kind', 'Ending', 'Size (KB)', 'Last changed'], ...rows], { cellDates: true, dateNF: 'yyyy-mm-dd hh:mm' })
  sheet['!cols'] = [{ wch: 34 }, { wch: 46 }, { wch: 14 }, { wch: 8 }, { wch: 11 }, { wch: 17 }]
  sheet['!autofilter'] = { ref: sheet['!ref'] }
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Files')
  await saveFileAs(`${folder.name} (list).xlsx`, new Uint8Array(XLSX.write(book, { bookType: 'xlsx', type: 'array' })))
  // Folders are read up to 5,000 files (lib/folders.ts).
  return { count: files.length, whole: files.length < 5000 }
}
