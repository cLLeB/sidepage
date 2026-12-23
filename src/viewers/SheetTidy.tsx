import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import type { Tidy } from '../lib/sheetTidy'

const JOBS: { id: Tidy; name: string; hint: string }[] = [
  { id: 'repeats', name: 'Remove repeated rows', hint: 'Keeps the first of every row that comes more than once' },
  { id: 'empty', name: 'Remove empty rows and columns', hint: 'Those with nothing in them at all' },
  { id: 'spaces', name: 'Trim spaces', hint: 'At the start and end of cells, and doubled ones between words' },
  { id: 'numbers', name: 'Words into numbers', hint: 'Numbers kept as words, which no formula adds up; one that starts with 0 stays as it is' },
  { id: 'turn', name: 'Turn rows into columns', hint: 'The first row becomes the first column' },
]
const ENDS = [[',', 'a comma'], [' ', 'a space'], [';', 'a semicolon'], ['-', 'a dash'], ['/', 'a slash'], ['|', 'a bar'], ['\n', 'a line break']] as const

// A sheet put in order (lib/sheetTidy.ts), shown above it as the pivot table is.
export function SheetTidyCard({ heads, said, canUndo, onDo, onUndo }: { heads: string[]; said: string; canUndo: boolean; onDo(how: Tidy, column: number, at: string): void; onUndo(): void }) {
  const [column, setColumn] = useState(0)
  const [at, setAt] = useState<string>(',')
  const which = Math.min(column, heads.length - 1)
  return (
    <div className="sheet-pivot" role="group" aria-label="Tidy up">
      <div className="pivot-by">{JOBS.map(job => <button key={job.id} className="soft" title={job.hint} onClick={() => onDo(job.id, which, at)}>{job.name}</button>)}</div>
      <div className="pivot-by">
        <label>Column <select value={which} onChange={e => setColumn(+e.target.value)}>{heads.map((head, i) => <option key={i} value={i} translate="no">{head}</option>)}</select></label>
        <button className="soft" title="Empty cells take the one above" onClick={() => onDo('fill', which, at)}>Fill the gaps from above</button>
        <button className="soft" onClick={() => onDo('split', which, at)}>Split it at</button>
        <select aria-label="Split it at" value={at} onChange={e => setAt(e.target.value)}>{ENDS.map(([sign, name]) => <option key={name} value={sign}>{name}</option>)}</select>
      </div>
      <div className="pivot-by">
        {canUndo && <button className="soft" onClick={onUndo}><Undo2 size={14} aria-hidden /> Put it back</button>}
        <small role="status">{said || 'Your file changes only when you save it.'}</small>
      </div>
    </div>
  )
}
