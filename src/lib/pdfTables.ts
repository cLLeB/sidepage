import { addon } from './addons'
import { baseName, saveFileAs } from './platform'
import { pdfTableRows } from './pdfWord'

// The tables of a PDF put into a workbook, a sheet for each, as Tabula and Acrobat's Export to Excel do it: found by the
// columns their words stand in, with or without lines around them, and one that runs over several pages kept whole.
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
export type PdfTable = { page: number; rows: string[][] }

// A number as it is written in English (1,234.50) or in French (1 234,50) made a number to count with. What only looks like
// one is left as it is: a telephone number, a code that starts with a nought, a date.
export function numberIn(text: string): number | null {
  const plain = text.trim().replace(/^([-−–(]?)\s*[$€£₦₵]\s*/, '$1').replace(/\s*(?:[€$£]|CFA|FCFA|F)\s*$/, '')
  const m = /^([-−–(]?)(\d{1,3}(?:([,. \u00a0\u202f'’])\d{3})(?:\3\d{3})*|\d+)(?:([.,])(\d+))?(\)?)(\s*%)?$/.exec(plain)
  if (!m || (m[1] === '(') !== (m[6] === ')')) return null
  const [, sign, whole, group, point, part, , share] = m
  // The same mark cannot part the thousands and the pence, and 1.234 alone is a small number.
  if (group && group === point) return null
  let digits = whole.replace(/\D/g, ''), rest = part ?? ''
  if (group === '.' && !point && whole.split('.').length === 2) { [digits, rest] = whole.split('.') }
  if (digits.length > 15 || (digits.length > 1 && digits[0] === '0')) return null
  const value = Number(`${digits}.${rest || 0}`) * (sign ? -1 : 1)
  return share ? Number((value / 100).toPrecision(12)) : value
}

// A table at the foot of one page and another at the top of the next, with as many columns, are one: its heading, when it is
// said again, is said once.
export function wholeTables(pages: { page: number; tables: { rows: string[][]; first: boolean; last: boolean }[] }[]): PdfTable[] {
  const out: PdfTable[] = []
  let open: PdfTable | null = null, before = 0
  for (const { page, tables } of pages) {
    for (const { rows, first, last } of tables) {
      if (open && first && page === before + 1 && open.rows[0].length === rows[0].length) {
        const again = rows[0].join('\n') === open.rows[0].join('\n')
        open.rows.push(...rows.slice(again ? 1 : 0))
      } else { open = { page, rows: [...rows] }; out.push(open) }
      if (last) before = page; else open = null
    }
  }
  return out
}

export async function savePdfTables(file: File, onStep: (step: string) => void): Promise<number> {
  const tables = wholeTables(await pdfTableRows(file, onStep))
  if (!tables.length) return 0
  onStep('Writing the spreadsheet…')
  const XLSX = await addon<Any>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const book = XLSX.utils.book_new()
  for (const [i, { page, rows }] of tables.entries()) {
    const sheet = XLSX.utils.aoa_to_sheet(rows.map(row => row.map(cell => {
      const number = numberIn(cell)
      return number === null ? cell.trim() : { t: 'n', v: number, ...(/%\s*$/.test(cell) ? { z: '0.##%' } : {}) }
    })))
    sheet['!cols'] = rows[0].map((_, n) => ({ wch: Math.min(48, Math.max(8, ...rows.map(row => row[n].length + 1))) }))
    XLSX.utils.book_append_sheet(book, sheet, `${i + 1} (p. ${page})`)
  }
  await saveFileAs(`${baseName(file.name)} tables.xlsx`, new Uint8Array(XLSX.write(book, { bookType: 'xlsx', type: 'array' })))
  return tables.length
}
