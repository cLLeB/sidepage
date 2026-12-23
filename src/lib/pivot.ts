// A table summed up by its own words, as a pivot table in Excel, Calc or Sheets: one row for each thing in one column,
// one column for each thing in another, and in every cell the sum (or count, average, least, most) of a third.
export type Way = 'sum' | 'count' | 'average' | 'least' | 'most'
type Tally = { n: number; rows: number; sum: number; least: number; most: number }
export type Pivot = { rows: string[]; columns: string[]; cells: (number | null)[][]; across: (number | null)[]; down: (number | null)[]; all: number | null; skipped: number }

// A number as a sheet holds it, or as text writes it plainly: 1200, -3.5, 1,200.50, 45%. Anything unsure is words.
export function numberIn(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim()
  const [, body, percent] = /^([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%?)$/.exec(text) ?? []
  return body ? Number(body.replace(/,/g, '')) / (percent ? 100 : 1) : null
}

const nothing = (): Tally => ({ n: 0, rows: 0, sum: 0, least: Infinity, most: -Infinity })
function answer(tally: Tally | undefined, way: Way): number | null {
  if (!tally) return null
  if (way === 'count') return tally.rows || null
  if (!tally.n) return null
  // Binary fractions tidied: 0.1 + 0.2 is 0.3.
  return Number((way === 'sum' ? tally.sum : way === 'average' ? tally.sum / tally.n : way === 'least' ? tally.least : tally.most).toPrecision(12))
}

// words: the cells as they are shown (a date as a date); values: the same cells as they are held.
export function pivot(words: string[][], values: unknown[][], by: { row: number; column: number; value: number; way: Way }): Pivot {
  const table = new Map<string, Map<string, Tally>>(), down = new Map<string, Tally>(), across = new Map<string, Tally>(), all = nothing()
  let skipped = 0
  words.forEach((line, i) => {
    if (!line.some(cell => String(cell ?? '').trim())) return
    const row = String(line[by.row] ?? '').trim(), column = by.column < 0 ? '' : String(line[by.column] ?? '').trim()
    const value = by.way === 'count' ? null : numberIn(values[i]?.[by.value])
    if (by.way !== 'count' && value === null && String(line[by.value] ?? '').trim()) skipped++
    if (!table.has(row)) { table.set(row, new Map()); across.set(row, nothing()) }
    const cells = table.get(row)!
    if (!cells.has(column)) cells.set(column, nothing())
    if (!down.has(column)) down.set(column, nothing())
    for (const tally of [cells.get(column)!, across.get(row)!, down.get(column)!, all]) {
      tally.rows++
      if (value !== null) { tally.n++; tally.sum += value; tally.least = Math.min(tally.least, value); tally.most = Math.max(tally.most, value) }
    }
  })
  // The empty one last, as in Excel.
  const order = new Intl.Collator(undefined, { numeric: true }).compare
  const sorted = (keys: Iterable<string>) => [...keys].sort((a, b) => !a || !b ? Number(!a) - Number(!b) : order(a, b))
  const rows = sorted(table.keys()), columns = sorted(down.keys())
  return {
    rows, columns, skipped,
    cells: rows.map(row => columns.map(column => answer(table.get(row)!.get(column), by.way))),
    across: rows.map(row => answer(across.get(row), by.way)),
    down: columns.map(column => answer(down.get(column), by.way)),
    all: answer(all, by.way),
  }
}
