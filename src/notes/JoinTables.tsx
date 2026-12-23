import { useState } from 'react'
import { Plus, Table2, X } from 'lucide-react'
import { joinTables, type JoinWay } from '../lib/joinTables'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Several spreadsheets made one (lib/joinTables.ts).
export default function JoinTables({ onClose }: { onClose(): void }) {
  const [files, setFiles] = useState<File[]>([])
  const [way, setWay] = useState<JoinWay>({ how: 'rows', from: true })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => { try { const picked = await pickFiles([...KINDS.sheet], 'Table'); setSaid(''); setFiles([...files, ...picked].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) } catch (error) { setSaid(addonProblem(error)) } }
  const join = async () => {
    setBusy(true); setSaid('Joining them…')
    try { const made = await joinTables(files, way); setSaid(way.how === 'rows' ? `Saved ${made.rows} rows in ${made.columns} columns.` : `Saved one workbook of ${made.sheets} sheets.`) } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet name="Join spreadsheets" note="Excel, OpenDocument or CSV files made into one workbook." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={files.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {files.length ? 'Add more' : 'Choose files'}</button>
      {files.length > 0 && <button className="primary" disabled={files.length < 2 || busy} onClick={() => void join()}><Table2 size={16} aria-hidden /> Join</button>}
    </>}>
      {files.length > 0 && <ol className="join-list">{files.map((file, i) => <li key={`${file.name}-${i}`}><span translate="no">{file.name}</span><button aria-label="Take out" disabled={busy} onClick={() => setFiles(files.filter((_, n) => n !== i))}><X size={15} aria-hidden /></button></li>)}</ol>}
      {files.length > 1 && <div className="tool-checks">
        <label><input type="radio" name="join-how" checked={way.how === 'rows'} onChange={() => setWay({ ...way, how: 'rows' })} /> Their rows one under another, columns matched by name</label>
        <label><input type="radio" name="join-how" checked={way.how === 'sheets'} onChange={() => setWay({ ...way, how: 'sheets' })} /> A sheet for each</label>
        {way.how === 'rows' && <label><input type="checkbox" checked={way.from} onChange={e => setWay({ ...way, from: e.target.checked })} /> A first column saying which file each row came from</label>}
      </div>}
    </ToolSheet>
  )
}
