import { addon } from './addons'
import { baseName, saveFileAs } from './platform'
import { openTable } from './tables'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
export type JoinWay = { how: 'rows' | 'sheets'; from: boolean }
// Several tables made one, as Excel's Power Query puts a folder of files together: their rows one under another, each column
// found by its name wherever it stands in each file; or each table a sheet of its own in one workbook.
export async function joinTables(files: File[], { how, from }: JoinWay): Promise<{ rows: number; columns: number; sheets: number }> {
  const XLSX = await addon<Any>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const out = XLSX.utils.book_new(), used = new Set<string>()
  const heads = new Map<string, string>(), all: Record<string, unknown>[] = []
  const column = '\u0000from'
  if (from && how === 'rows') heads.set(column, 'From')
  for (const file of files) {
    const { book } = await openTable(file)
    for (const name of book.SheetNames as string[]) {
      const called = book.SheetNames.length > 1 ? `${baseName(file.name)} ${name}` : baseName(file.name)
      if (how === 'sheets') {
        // Excel lets a sheet's name have thirty-one letters, and none of these.
        const base = called.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Sheet'
        let sheet = base, n = 2
        while (used.has(sheet.toLowerCase())) { const end = ` (${n++})`; sheet = base.slice(0, 31 - end.length) + end }
        used.add(sheet.toLowerCase())
        XLSX.utils.book_append_sheet(out, book.Sheets[name], sheet)
        continue
      }
      const lines = XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }) as unknown[][]
      const names = (lines[0] ?? []).map((head, i) => String(head ?? '').trim() || `Column ${i + 1}`)
      const seen = new Map<string, number>()
      const keys = names.map(head => { const key = head.toLowerCase(), n = (seen.get(key) ?? 0) + 1; seen.set(key, n); const own = n > 1 ? `${key} ${n}` : key; if (!heads.has(own)) heads.set(own, n > 1 ? `${head} ${n}` : head); return own })
      for (const line of lines.slice(1)) if (line.some(cell => cell !== null && cell !== '')) all.push({ ...(from ? { [column]: called } : {}), ...Object.fromEntries(keys.map((key, i) => [key, line[i]])) })
    }
  }
  if (how === 'rows') {
    if (!all.length) throw new Error('There are no rows in these tables.')
    XLSX.utils.book_append_sheet(out, XLSX.utils.aoa_to_sheet([[...heads.values()], ...all.map(row => [...heads.keys()].map(key => row[key] ?? null))], { cellDates: true }), 'All')
  }
  await saveFileAs(how === 'rows' ? 'All rows.xlsx' : 'Together.xlsx', new Uint8Array(XLSX.write(out, { bookType: 'xlsx', type: 'array' })))
  return { rows: all.length, columns: heads.size, sheets: out.SheetNames.length }
}
