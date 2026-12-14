import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, Download, Play, Search, StickyNote } from 'lucide-react'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { baseName, saveFileAs, sendQuote } from '../lib/platform'

// Questions in SQL over a table of data (CSV, a spreadsheet's sheet, Parquet, JSON lines), answered on this
// device by DuckDB (duckdb/duckdb-wasm, MIT), fetched the first time. The file is read where it lies, a part at a
// time, so a file of millions of rows is asked about as quickly as a small one.

type Duck = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const DUCKDB = '@duckdb/duckdb-wasm@1.32.0'
let engine: Promise<Duck> | null = null
function duckdb(): Promise<Duck> {
  engine ??= (async () => {
    const duck = await addon<Duck>(fromNpm(DUCKDB))
    const bundle = await duck.selectBundle(duck.getJsDelivrBundles())
    const workerUrl = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }))
    const db = new duck.AsyncDuckDB(new duck.VoidLogger(), new Worker(workerUrl))
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
    URL.revokeObjectURL(workerUrl)
    return { duck, db }
  })()
  engine.catch(() => { engine = null })
  return engine
}

export type Source = { name: string; file?: File; text?: string }

// How DuckDB reads each kind of file.
const reader = (name: string) => {
  const ext = name.split('.').pop()?.toLowerCase()
  const at = `'${name.replace(/'/g, "''")}'`
  if (ext === 'parquet') return `read_parquet(${at})`
  if (ext === 'json' || ext === 'jsonl' || ext === 'ndjson') return `read_json_auto(${at})`
  return `read_csv_auto(${at}, sample_size = -1)`
}

export type Result = { columns: string[]; rows: unknown[][]; ms: number; total?: number }

// A connection with the file named "data".
export async function openData(source: Source) {
  const { duck, db } = await duckdb()
  const name = `${crypto.randomUUID()}-${source.name}`.replace(/[^\w.-]/g, '_')
  if (source.file) await db.registerFileHandle(name, source.file, duck.DuckDBDataProtocol.BROWSER_FILEREADER, true)
  else await db.registerFileText(name, source.text ?? '')
  const conn = await db.connect()
  await conn.query(`CREATE OR REPLACE VIEW data AS SELECT * FROM ${reader(name)}`)
  return {
    async run(sql: string): Promise<Result> {
      const started = performance.now()
      const table = await conn.query(sql)
      const columns: string[] = table.schema.fields.map((field: { name: string }) => field.name)
      const rows: unknown[][] = []
      const shown = Math.min(table.numRows, 1000)
      for (let i = 0; i < shown; i++) { const row = table.get(i); rows.push(columns.map(column => row?.[column])) }
      return { columns, rows, ms: performance.now() - started, total: table.numRows }
    },
    close: async () => { await conn.close(); await db.dropFile(name).catch(() => {}) },
  }
}

const shown = (value: unknown): string =>
  value === null || value === undefined ? '' : typeof value === 'bigint' ? value.toString()
    : value instanceof Date ? value.toISOString().replace('T00:00:00.000Z', '')
      : typeof value === 'object' ? JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v) : String(value)

const STARTS = [
  { name: 'First rows', sql: 'SELECT * FROM data LIMIT 100' },
  { name: 'Each column summed up', sql: 'SUMMARIZE data' },
  { name: 'How many rows', sql: 'SELECT count(*) AS rows FROM data' },
  { name: 'Columns', sql: 'DESCRIBE data' },
]

export function ResultTable({ result }: { result: Result }) {
  return (
    <div className="sql-table-wrap">
      <table className="sql-table">
        <thead><tr>{result.columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{result.rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j} className={typeof value === 'number' || typeof value === 'bigint' ? 'num' : ''}>{shown(value)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

// A table whose columns sort with a click and whose rows filter as you type.
export function SortableTable({ result }: { result: Result }) {
  const [by, setBy] = useState<{ column: number; down: boolean } | null>(null)
  const [filter, setFilter] = useState('')
  const rows = useMemo(() => {
    let out = result.rows
    if (filter.trim()) { const wanted = filter.toLowerCase(); out = out.filter(row => row.some(v => String(v ?? '').toLowerCase().includes(wanted))) }
    if (by) out = [...out].sort((a, b) => { const x = a[by.column], y = b[by.column]; const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true }); return by.down ? -c : c })
    return out
  }, [result, by, filter])
  return <>
    <label className="table-filter"><Search size={14} /><input placeholder="Filter rows" value={filter} onChange={e => setFilter(e.target.value)} />{filter && <small>{rows.length.toLocaleString()} found</small>}</label>
    <div className="sql-table-wrap">
      <table className="sql-table">
        <thead><tr>{result.columns.map((column, i) => <th key={column + i} className="sortable" onClick={() => setBy(by?.column === i ? (by.down ? null : { column: i, down: true }) : { column: i, down: false })}>
          {column}{by?.column === i ? (by.down ? ' ↓' : ' ↑') : <ArrowDownUp size={11} className="sort-hint" />}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{v instanceof Uint8Array ? `‹${v.length} bytes›` : shown(v)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </>
}

// The question box and its answer, used in the data viewer and beside a spreadsheet.
export function SqlPane({ source, compact, onResult }: { source: Source; compact?: boolean; onResult?(result: Result | null): void }) {
  const [sql, setSql] = useState(STARTS[0].sql)
  const [state, setState] = useState('Fetching the query engine (DuckDB), once…')
  const [result, setResult] = useState<Result | null>(null)
  const data = useRef<Awaited<ReturnType<typeof openData>> | null>(null)
  useEffect(() => {
    let gone = false
    void openData(source).then(async opened => {
      if (gone) return void opened.close()
      data.current = opened
      setState('')
      await ask(STARTS[0].sql)
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true; void data.current?.close(); data.current = null }
  }, [source.name, source.file, source.text]) // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async (question = sql) => {
    if (!data.current) return
    setSql(question)
    setState('Working it out…')
    try {
      const found = await data.current.run(question)
      setResult(found); onResult?.(found); setState('')
    } catch (error) { setState(String((error as Error).message ?? error).replace(/^.*Error: /, '')); setResult(null); onResult?.(null) }
  }
  const toNotes = () => {
    if (!result) return
    const cell = (value: unknown) => shown(value).replace(/\|/g, '\\|').replace(/\n/g, ' ')
    const text = [`| ${result.columns.join(' | ')} |`, `| ${result.columns.map(() => '---').join(' | ')} |`, ...result.rows.slice(0, 200).map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n')
    sendQuote({ text: `${text}\n\n\`${sql.replace(/\s+/g, ' ')}\``, source: baseName(source.name), table: true })
  }
  const toCsv = () => {
    if (!result) return
    const quote = (value: unknown) => { const s = shown(value); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const csv = [result.columns.map(quote).join(','), ...result.rows.map(row => row.map(quote).join(','))].join('\n')
    void saveFileAs(`${baseName(source.name)} query.csv`, new TextEncoder().encode(csv + '\n'))
  }
  return (
    <div className={compact ? 'sql-pane compact' : 'sql-pane'}>
      <div className="sql-starts">{STARTS.map(start => <button key={start.name} onClick={() => void ask(start.sql)}>{start.name}</button>)}</div>
      <div className="sql-ask">
        <textarea value={sql} spellCheck={false} rows={compact ? 3 : 2} aria-label="SQL" onChange={e => setSql(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void ask() } }} />
        <button className="sql-run" title="Run (Ctrl+Enter)" aria-label="Run" onClick={() => void ask()}><Play size={16} /></button>
      </div>
      <div className="sql-facts">
        {result && !state && <span>{(result.total ?? result.rows.length).toLocaleString()} row{result.total === 1 ? '' : 's'}{(result.total ?? 0) > result.rows.length ? `, first ${result.rows.length.toLocaleString()} shown` : ''} · {Math.max(1, Math.round(result.ms))} ms</span>}
        {state && <span>{state}</span>}
        <span className="grow" />
        {result && <button onClick={toNotes} title="Put this table into your notes"><StickyNote size={14} /> Notes</button>}
        {result && <button onClick={toCsv} title="Save this answer as a CSV file"><Download size={14} /> CSV</button>}
      </div>
      {result && <SortableTable result={result} />}
    </div>
  )
}
