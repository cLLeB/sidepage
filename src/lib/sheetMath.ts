import { addonScript, fromNpm } from './addons'

// The sums in a spreadsheet, worked out on the device (fast-formula-parser, MIT, fetched the first time a workbook
// needs it). A workbook saved by Excel or Sheets carries each formula's answer, and is shown as it came; one written by
// a program may not, and a cell changed here changes the answers that rest on it.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any
type Place = { sheet: string; row: number; col: number }
type Span = { sheet: string; from: { row: number; col: number }; to: { row: number; col: number } }
type Parser = { parse(formula: string, at: Place): unknown }

const CODES: Record<string, number> = { '#NULL!': 0, '#DIV/0!': 7, '#VALUE!': 15, '#REF!': 23, '#NAME?': 29, '#NUM!': 36, '#N/A': 42 }
const DAY = 86_400_000
const EPOCH = Date.UTC(1899, 11, 30)

// Formulas that came without an answer.
export const unanswered = (book: Any) => book.SheetNames.some((name: string) => Object.entries(book.Sheets[name]).some(([at, cell]: [string, Any]) => at[0] !== '!' && cell.f && (cell.t === 'z' || cell.v === undefined)))

export async function calculate(XLSX: Any, book: Any) {
  await addonScript(fromNpm('fast-formula-parser@1.0.19', 'build/parser.min.js'))
  const Engine = (window as unknown as { FormulaParser: new (hooks: Any) => Parser }).FormulaParser
  const done = new Set<string>()
  const doing = new Set<string>()
  // A formula that rests on another is worked out inside it, and the engine keeps only one formula in mind at a time:
  // one engine for each step down.
  const engines: Parser[] = []
  let depth = 0
  const plain = (cell: Any) => {
    if (!cell || cell.t === 'z' || cell.v === undefined) return null
    if (cell.v instanceof Date) return (cell.v.getTime() - cell.v.getTimezoneOffset() * 60_000 - EPOCH) / DAY
    return cell.v
  }
  const valueAt = (sheet: string, row: number, col: number): unknown => {
    const cells = book.Sheets[sheet]
    if (!cells) return null
    const address = XLSX.utils.encode_cell({ r: row - 1, c: col - 1 })
    const cell = cells[address]
    if (cell?.f) work(sheet, address, cell, row, col)
    return plain(cell)
  }
  const work = (sheet: string, address: string, cell: Any, row: number, col: number) => {
    const key = `${sheet}!${address}`
    // A ring of formulas resting on each other is left as it came.
    if (done.has(key) || doing.has(key) || depth > 200) return
    doing.add(key)
    const engine = engines[depth] ??= new Engine({
      onCell: (at: Place) => valueAt(at.sheet ?? sheet, at.row, at.col),
      onRange: (span: Span) => {
        const name = span.sheet ?? sheet
        const used = XLSX.utils.decode_range(book.Sheets[name]?.['!ref'] ?? 'A1')
        const rows: unknown[][] = []
        // "A:A" reaches down a million rows: only those in use are read.
        for (let r = span.from.row; r <= Math.min(span.to.row, used.e.r + 1); r++) {
          const line: unknown[] = []
          for (let c = span.from.col; c <= Math.min(span.to.col, used.e.c + 1); c++) line.push(valueAt(name, r, c))
          rows.push(line)
        }
        return rows.length ? rows : [[null]]
      },
    })
    depth++
    let answer: Any
    try { answer = engine.parse(cell.f, { sheet, row, col }) } catch (error) { answer = error }
    depth--
    doing.delete(key)
    done.add(key)
    if (Array.isArray(answer)) answer = Array.isArray(answer[0]) ? answer[0][0] : answer[0]
    const failed = answer && typeof answer === 'object' && !(answer instanceof Date)
    const name = failed ? String(answer.name ?? answer.message ?? '') : ''
    // Something this engine does not know: the answer the file came with stands.
    if (failed && cell.t !== 'z' && cell.v !== undefined && (name === '#NAME?' || !(name in CODES))) return
    delete cell.w
    if (failed) { cell.t = 'e'; cell.v = CODES[name] ?? 15; cell.w = name in CODES ? name : '#VALUE!'; return }
    if (answer instanceof Date) answer = (answer.getTime() - EPOCH) / DAY
    if (answer === null || answer === undefined) answer = 0
    cell.t = typeof answer === 'number' ? 'n' : typeof answer === 'boolean' ? 'b' : 's'
    cell.v = answer
    XLSX.utils.format_cell(cell)
  }
  for (const sheet of book.SheetNames as string[]) for (const address of Object.keys(book.Sheets[sheet])) {
    const cell = book.Sheets[sheet][address]
    if (address[0] === '!' || !cell.f) continue
    const { r, c } = XLSX.utils.decode_cell(address)
    work(sheet, address, cell, r + 1, c + 1)
  }
}

// What was typed into a cell, as a spreadsheet program takes it: a sum, a number, a share, yes or no, or words.
export function typeInto(XLSX: Any, sheet: Any, address: string, typed: string, asWritten: boolean) {
  const text = typed.replace(/\u00a0/g, ' ').trim()
  const old = sheet[address]
  if (!text) { delete sheet[address]; return }
  const cell: Any = old ? { ...old } : {}
  for (const part of ['f', 'F', 'w', 'h', 'r']) delete cell[part]
  const number = text.replace(/,(?=\d{3}(\D|$))/g, '')
  if (text[0] === '=' && text.length > 1) Object.assign(cell, { t: 'z', f: text.slice(1), v: undefined })
  else if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(number)) Object.assign(cell, { t: 'n', v: Number(number) })
  else if (/^[-+]?\d+(\.\d+)?%$/.test(number)) Object.assign(cell, { t: 'n', v: parseFloat(number) / 100, z: old?.z?.includes('%') ? old.z : '0.##%' })
  else if (/^(true|false)$/i.test(text)) Object.assign(cell, { t: 'b', v: /^true$/i.test(text) })
  else if (old?.t === 'd' && !Number.isNaN(Date.parse(text))) Object.assign(cell, { t: 'd', v: new Date(text) })
  else Object.assign(cell, { t: 's', v: text })
  // A CSV keeps what was typed, letter for letter (007 stays 007).
  if (asWritten) cell.w = text
  else if (cell.t !== 'z') XLSX.utils.format_cell(cell)
  sheet[address] = cell
  const range = XLSX.utils.decode_range(sheet['!ref'] ?? address), at = XLSX.utils.decode_cell(address)
  range.s.r = Math.min(range.s.r, at.r); range.s.c = Math.min(range.s.c, at.c); range.e.r = Math.max(range.e.r, at.r); range.e.c = Math.max(range.e.c, at.c)
  sheet['!ref'] = XLSX.utils.encode_range(range)
}
