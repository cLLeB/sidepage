import { addon } from './addons'
import { decodeText } from './encoding'
import { extensionOf } from './platform'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
export const sheetJs = () => addon<Any>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
// Any spreadsheet opened to work on its cells (SheetJS). In one written as text, only what is plainly a number is one: a
// telephone number keeps its first nought, and a date stays as it was typed.
export async function openTable(file: File): Promise<{ XLSX: Any; book: Any; text: boolean }> {
  const XLSX = await sheetJs()
  const ext = extensionOf(file.name), bytes = new Uint8Array(await file.arrayBuffer())
  if (ext !== 'csv' && ext !== 'tsv') return { XLSX, book: XLSX.read(bytes, { cellDates: true }), text: false }
  const book = XLSX.read(decodeText(bytes).text, { type: 'string', raw: true, FS: ext === 'tsv' ? '\t' : undefined })
  for (const name of book.SheetNames) for (const [at, cell] of Object.entries(book.Sheets[name]) as [string, Any][]) {
    if (at[0] !== '!' && cell?.t === 's' && /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(cell.v)) { cell.w = cell.v; cell.v = Number(cell.v); cell.t = 'n' }
  }
  return { XLSX, book, text: true }
}
