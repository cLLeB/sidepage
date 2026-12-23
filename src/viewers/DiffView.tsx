import { useEffect, useMemo, useState } from 'react'
import { Columns2, Rows2, UnfoldVertical } from 'lucide-react'
import { Tool } from '../ui'
import { many } from '../lib/counts'

// Two texts compared line by line, as WinMerge and VS Code show it (jsdiff): lines taken out in red, lines put in in
// green, the words changed inside a line marked darker, each side's line numbers, and long stretches that are the same
// folded away. One column, or the two side by side where there is room.
type Row = { kind: 'same' | 'gone' | 'new' | 'fold'; left?: number; right?: number; text: string; words?: { text: string; changed: boolean }[]; hidden?: number; at?: number }
type Pair = { left?: Row; right?: Row }
const CONTEXT = 3

export function DiffView({ older, newer, olderName, newerName, ignoreSpace }: { older: string; newer: string; olderName: string; newerName: string; ignoreSpace?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [beside, setBeside] = useState(() => localStorage.getItem('sidepage:diff-beside') !== '0' && innerWidth >= 900)
  useEffect(() => {
    let gone = false
    void import('diff').then(({ diffLines, diffWordsWithSpace }) => {
      const parts = diffLines(older.replace(/\r\n/g, '\n'), newer.replace(/\r\n/g, '\n'), { ignoreWhitespace: !!ignoreSpace })
      const out: Row[] = []
      let l = 1, r = 1
      const lines = (value: string) => value.replace(/\n$/, '').split('\n')
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]
        if (!part.added && !part.removed) { for (const text of lines(part.value)) out.push({ kind: 'same', left: l++, right: r++, text }); continue }
        // A stretch taken out and one put in right after it: their lines paired, and the words changed inside marked.
        const next = parts[i + 1]
        if (part.removed && next?.added) {
          const was = lines(part.value), now = lines(next.value)
          const goneRows: Row[] = [], newRows: Row[] = []
          for (let k = 0; k < Math.max(was.length, now.length); k++) {
            if (k < was.length && k < now.length) {
              const words = diffWordsWithSpace(was[k], now[k])
              goneRows.push({ kind: 'gone', left: l++, text: was[k], words: words.filter(w => !w.added).map(w => ({ text: w.value, changed: !!w.removed })) })
              newRows.push({ kind: 'new', right: r++, text: now[k], words: words.filter(w => !w.removed).map(w => ({ text: w.value, changed: !!w.added })) })
            } else if (k < was.length) goneRows.push({ kind: 'gone', left: l++, text: was[k] })
            else newRows.push({ kind: 'new', right: r++, text: now[k] })
          }
          out.push(...goneRows, ...newRows)
          i++
          continue
        }
        for (const text of lines(part.value)) out.push(part.removed ? { kind: 'gone', left: l++, text } : { kind: 'new', right: r++, text })
      }
      if (!gone) { setRows(out); setOpen(new Set()) }
    })
    return () => { gone = true }
  }, [older, newer, ignoreSpace])

  // The same lines far from any change folded into one row that opens with a click.
  const shown = useMemo(() => {
    if (!rows) return []
    const near = rows.map(() => false)
    rows.forEach((row, i) => { if (row.kind !== 'same') for (let k = Math.max(0, i - CONTEXT); k <= Math.min(rows.length - 1, i + CONTEXT); k++) near[k] = true })
    const out: Row[] = []
    for (let i = 0; i < rows.length;) {
      if (near[i] || open.has(i)) { out.push(rows[i]); i++; continue }
      let j = i
      while (j < rows.length && !near[j]) j++
      if (j - i <= 2) { out.push(...rows.slice(i, j)); i = j; continue }
      out.push({ kind: 'fold', text: '', hidden: j - i, at: i })
      i = j
    }
    return out
  }, [rows, open])
  const unfold = (at: number, count: number) => setOpen(new Set([...open, ...Array.from({ length: count }, (_, k) => at + k)]))

  if (!rows) return <div className="viewer-message">Comparing…</div>
  const added = rows.filter(row => row.kind === 'new').length, removed = rows.filter(row => row.kind === 'gone').length
  const text = (row: Row) => row.words ? row.words.map((w, i) => w.changed ? <mark key={i}>{w.text}</mark> : <span key={i}>{w.text}</span>) : row.text || ' '
  // Side by side: a change's lines facing each other, the same lines on both sides.
  const pairs: (Pair | Row)[] = []
  if (beside) {
    for (let i = 0; i < shown.length;) {
      const row = shown[i]
      if (row.kind === 'fold' || row.kind === 'same') { pairs.push(row.kind === 'fold' ? row : { left: row, right: row }); i++; continue }
      const goneRun: Row[] = [], newRun: Row[] = []
      while (i < shown.length && shown[i].kind === 'gone') goneRun.push(shown[i++])
      while (i < shown.length && shown[i].kind === 'new') newRun.push(shown[i++])
      for (let k = 0; k < Math.max(goneRun.length, newRun.length); k++) pairs.push({ left: goneRun[k], right: newRun[k] })
    }
  }
  const fold = (row: Row) => <button key={`f${row.at}`} className="diff-fold" onClick={() => unfold(row.at!, row.hidden!)}><UnfoldVertical size={14} aria-hidden /> {many(row.hidden!, 'line')} the same</button>
  return (
    <div className="diff">
      <div className="diff-head">
        <span className="diff-names"><b className="gone">{olderName}</b><span aria-hidden>→</span><b className="new">{newerName}</b></span>
        <span className="diff-count">{added || removed ? <><span className="new">+{added}</span> <span className="gone">−{removed}</span></> : 'The same, line for line'}</span>
        <span className="spacer" />
        <Tool quiet icon={beside ? Rows2 : Columns2} label={beside ? 'One column' : 'Side by side'} onClick={() => { localStorage.setItem('sidepage:diff-beside', beside ? '0' : '1'); setBeside(!beside) }} />
      </div>
      <div className={beside ? 'diff-body beside' : 'diff-body'}>
        {beside ? pairs.map((pair, i) => 'kind' in pair ? fold(pair) : (
          <div key={i} className="diff-pair">
            <div className={`diff-line ${pair.left ? pair.left.kind : 'empty'}`}><span className="diff-no">{pair.left?.left ?? ''}</span><code>{pair.left ? text(pair.left) : ''}</code></div>
            <div className={`diff-line ${pair.right ? (pair.right.kind === 'same' ? 'same' : 'new') : 'empty'}`}><span className="diff-no">{pair.right?.right ?? ''}</span><code>{pair.right ? text(pair.right) : ''}</code></div>
          </div>
        )) : shown.map((row, i) => row.kind === 'fold' ? fold(row) : (
          <div key={i} className={`diff-line ${row.kind}`}>
            <span className="diff-no">{row.left ?? ''}</span><span className="diff-no">{row.right ?? ''}</span>
            <span className="diff-sign" aria-hidden>{row.kind === 'gone' ? '−' : row.kind === 'new' ? '+' : ''}</span>
            <code>{text(row)}</code>
          </div>
        ))}
      </div>
    </div>
  )
}
