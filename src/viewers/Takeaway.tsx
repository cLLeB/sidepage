import { useRef } from 'react'
import { Copy, FileDown, StickyNote } from 'lucide-react'
import { Tool } from '../ui'
import { baseName, saveFileAs, sendQuote } from '../lib/platform'

// What anyone wants of a file that is a sheet of facts (a program, a shortcut, a certificate) or a table of values: to
// take it along. The same two buttons wherever one is shown.
const factsIn = (here: Element | null) => [...(here?.closest('.viewer')?.querySelectorAll('.small-facts > div') ?? [])]
  .map(row => `${row.querySelector('dt')?.textContent?.trim()}: ${row.querySelector('dd')?.textContent?.trim()}`).join('\n')
export function FactTools({ file }: { file: File }) {
  const here = useRef<HTMLSpanElement>(null)
  const all = () => `${file.name}\n${factsIn(here.current)}`
  return <>
    <span ref={here} hidden />
    <Tool quiet icon={Copy} label="Copy all" hint="Copy everything shown here as text" onClick={() => void navigator.clipboard?.writeText(all())} />
    <Tool quiet icon={StickyNote} label="Into notes" onClick={() => sendQuote({ text: all(), source: baseName(file.name), book: file.name })} />
  </>
}

const csv = (text: string) => /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
export function GridTools({ file, name, heads, rows, cell, saved = false }: { file: File; name?: string; heads: string[]; rows: number; cell: (row: number, column: number) => string; saved?: boolean }) {
  const line = (r: number, join: string, plain: (t: string) => string) => heads.map((_, c) => plain(cell(r, c))).join(join)
  const called = `${baseName(file.name)}${name ? ` ${name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}` : ''}`
  const save = () => { const out = [heads.map(csv).join(',')]; for (let r = 0; r < rows; r++) out.push(line(r, ',', csv)); void saveFileAs(`${called}.csv`, new TextEncoder().encode(out.join('\r\n'))) }
  const note = () => { const out = [heads.join(' | ')]; for (let r = 0; r < Math.min(rows, 40); r++) out.push(line(r, ' | ', t => t)); if (rows > 40) out.push(`… ${rows - 40} more`); sendQuote({ text: out.join('\n'), source: called, book: file.name }) }
  return <>
    <Tool quiet icon={StickyNote} label="Into notes" hint="The first rows, into your notes" onClick={note} />
    {!saved && <Tool quiet icon={FileDown} label="Save as CSV" hint="Save this table as a CSV file, for any spreadsheet" onClick={save} />}
  </>
}
