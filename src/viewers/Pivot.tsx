import { useMemo, useState } from 'react'
import { pivot, numberIn, type Way } from '../lib/pivot'
import { saveFileAs, sendQuote } from '../lib/platform'

const WAYS: [Way, string][] = [['sum', 'Sum'], ['count', 'How many'], ['average', 'Average'], ['least', 'Lowest'], ['most', 'Highest']]
const SHOWN_ROWS = 500, SHOWN_COLUMNS = 60

// A sheet summed up by its own words (lib/pivot.ts), shown above it: what makes the rows, what makes the columns, what
// is added up. The first line of the sheet names its columns.
export function PivotCard({ words, values, name }: { words: string[][]; values: unknown[][]; name: string }) {
  const { heads, body, held, first } = useMemo(() => {
    const top = Math.max(0, words.findIndex(line => line.some(cell => String(cell ?? '').trim())))
    const width = words.reduce((most, line) => Math.max(most, line.length), 0)
    const heads = Array.from({ length: width }, (_, i) => String(words[top]?.[i] ?? '').trim() || `Column ${i + 1}`)
    const body = words.slice(top + 1), held = values.slice(top + 1)
    // To begin with: rows by the first column of words that repeat, the sum of the last column of numbers.
    const numbers = heads.map((_, i) => { const filled = held.slice(0, 200).filter(line => String(line[i] ?? '').trim()); return filled.length > 0 && filled.filter(line => numberIn(line[i]) !== null).length > filled.length / 2 })
    const repeats = heads.findIndex((_, i) => !numbers[i] && new Set(body.slice(0, 200).map(line => line[i])).size < Math.min(200, body.length))
    const value = numbers.lastIndexOf(true)
    return { heads, body, held, first: { row: Math.max(0, repeats), column: -1, value: Math.max(0, value), way: (value < 0 ? 'count' : 'sum') as Way } }
  }, [words, values])
  const [by, setBy] = useState(first)
  const made = useMemo(() => pivot(body, held, by), [body, held, by])
  const figure = (n: number | null) => n === null ? '' : n.toLocaleString(undefined, { maximumFractionDigits: 2 })
  const wide = by.column >= 0
  const title = `${WAYS.find(([way]) => way === by.way)![1]}${by.way === 'count' ? '' : ` of ${heads[by.value]}`}`
  const table = (): (string | number)[][] => [
    [heads[by.row], ...(wide ? made.columns.map(c => c || '(empty)') : []), wide ? 'All' : title],
    ...made.rows.map((row, i) => [row || '(empty)', ...(wide ? made.cells[i].map(n => n ?? '') : []), made.across[i] ?? '']),
    ['All', ...(wide ? made.down.map(n => n ?? '') : []), made.all ?? ''],
  ]
  const save = () => {
    const cell = (value: string | number) => /[",\r\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value)
    void saveFileAs(`${name} (pivot).csv`, new TextEncoder().encode(`\uFEFF${table().map(line => line.map(cell).join(',')).join('\r\n')}\r\n`))
  }
  const intoNotes = () => {
    const [head, ...rest] = table().map(line => `| ${line.map(value => String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`)
    sendQuote({ text: [head, `| ${table()[0].map(() => '---').join(' | ')} |`, ...rest.slice(0, 200)].join('\n'), source: name, table: true })
  }
  const columns = made.columns.slice(0, SHOWN_COLUMNS)
  const choose = (label: string, value: number, set: (n: number) => void, none?: string) => <label>{label} <select value={value} onChange={e => set(+e.target.value)}>
    {none && <option value={-1}>{none}</option>}{heads.map((head, i) => <option key={i} value={i} translate="no">{head}</option>)}</select></label>
  return (
    <div className="sheet-pivot" role="group" aria-label="Pivot table">
      <div className="pivot-by">
        {choose('A row for each', by.row, row => setBy({ ...by, row }))}
        {choose('a column for each', by.column, column => setBy({ ...by, column }), 'nothing')}
        <label>showing <select value={by.way} onChange={e => setBy({ ...by, way: e.target.value as Way })}>{WAYS.map(([way, said]) => <option key={way} value={way}>{said}</option>)}</select></label>
        {by.way !== 'count' && choose('of', by.value, value => setBy({ ...by, value }))}
      </div>
      <div className="pivot-table"><table>
        <thead><tr><th translate="no">{heads[by.row]}</th>{wide && columns.map(c => <th key={c} translate={c ? 'no' : undefined}>{c || '(empty)'}</th>)}<th>{wide ? 'All' : title}</th></tr></thead>
        <tbody>{made.rows.slice(0, SHOWN_ROWS).map((row, i) => <tr key={row}><th translate={row ? 'no' : undefined}>{row || '(empty)'}</th>{wide && columns.map((c, n) => <td key={c}>{figure(made.cells[i][n])}</td>)}<td>{figure(made.across[i])}</td></tr>)}</tbody>
        <tfoot><tr><th>All</th>{wide && columns.map((c, n) => <td key={c}>{figure(made.down[n])}</td>)}<td>{figure(made.all)}</td></tr></tfoot>
      </table></div>
      <div className="pivot-by">
        <button className="soft" onClick={intoNotes}>Into notes</button><button className="soft" onClick={save}>Save as CSV</button>
        <small>{[made.rows.length > SHOWN_ROWS || made.columns.length > SHOWN_COLUMNS ? 'Too big to show whole: the CSV has all of it' : '', made.skipped ? `${made.skipped} ${made.skipped === 1 ? 'cell is' : 'cells are'} not a number and left out` : ''].filter(Boolean).join(' · ')}</small>
      </div>
    </div>
  )
}
