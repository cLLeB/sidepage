import { useEffect, useMemo, useState } from 'react'
import { compareSheets, type SheetDiff as Diff } from '../lib/sheetCompare'
import { addonProblem } from '../lib/addons'

const letter = (n: number): string => (n >= 26 ? letter(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26)
const MOST = 1500

// Two versions of a spreadsheet (lib/sheetCompare.ts): the rows that changed, with what each cell held before crossed out
// beside what it holds now, rows put in green and rows taken out red.
export function SheetDiff({ older, newer }: { older: File; newer: File }) {
  const [sheets, setSheets] = useState<Diff[] | null>(null)
  const [said, setSaid] = useState('Comparing them…')
  const [shown, setShown] = useState(0)
  const [all, setAll] = useState(false)
  useEffect(() => {
    let gone = false
    void compareSheets(older, newer).then(found => { if (!gone) { setSheets(found); setShown(Math.max(0, found.findIndex(s => s.changed || s.gone || s.added))); setSaid('') } }, error => { if (!gone) setSaid(addonProblem(error)) })
    return () => { gone = true }
  }, [older, newer])
  const sheet = sheets?.[shown]
  const rows = useMemo(() => sheet ? all ? sheet.rows : sheet.rows.filter((row, i) => row.how !== 'same' || i === 0) : [], [sheet, all])
  const wide = sheet?.rows[0]?.cells.length ?? 0
  const alike = sheets?.every(s => s.how === 'both' && !s.changed && !s.gone && !s.added)
  return (
    <div className="sheet-diff">
      <div className="sheet-diff-head">
        <span className="gone" translate="no">{older.name}</span><span aria-hidden>→</span><span className="new" translate="no">{newer.name}</span>
        {sheet && <small>{`${sheet.changed} changed, ${sheet.added} new, ${sheet.gone} gone`}</small>}
        {sheet && <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Every row</label>}
      </div>
      {(said || alike) && <p className="menu-note" role="status">{said || 'The two hold the very same cells.'}</p>}
      {sheet && !alike && <div className="sheet-diff-body"><table translate="no">
        <thead><tr><th /><th />{Array.from({ length: wide }, (_, c) => <th key={c}>{letter(c)}</th>)}</tr></thead>
        <tbody>{rows.slice(0, MOST).map((row, i) => <tr key={i} className={row.how}><th>{row.left ?? ''}</th><th>{row.right ?? ''}</th>
          {row.cells.map((cell, c) => <td key={c} className={row.how === 'changed' && cell.was !== cell.now ? 'on' : ''}>{row.how === 'changed' && cell.was !== cell.now ? <>{cell.was && <del>{cell.was}</del>}{cell.was && cell.now && ' '}{cell.now && <ins>{cell.now}</ins>}</> : row.how === 'gone' ? cell.was : cell.now}</td>)}</tr>)}</tbody>
      </table>{rows.length > MOST && <p className="menu-note">Only the first rows are shown.</p>}</div>}
      {sheets && sheets.length > 1 && <div className="sheet-tabs" role="tablist" translate="no">{sheets.map((s, i) => <button key={s.name} role="tab" aria-selected={i === shown} className={i === shown ? 'on' : ''} onClick={() => setShown(i)}>{s.name}{s.changed || s.gone || s.added ? ' •' : ''}</button>)}</div>}
    </div>
  )
}
