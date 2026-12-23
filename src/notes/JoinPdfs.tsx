import { useState } from 'react'
import { ArrowDown, ArrowUp, Combine, Plus, X } from 'lucide-react'
import { joinPdfs } from '../lib/pdfParts'
import { pickFiles } from '../lib/pdfTools'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// PDFs put together (lib/pdfParts.ts joinPdfs): picked, put in order, joined; or a pile scanned one side at a time, its
// fronts in one PDF and its backs in another, put back in order.
export default function JoinPdfs({ onClose }: { onClose(): void }) {
  const [files, setFiles] = useState<File[]>([])
  const [way, setWay] = useState({ shuffle: false, backwards: true })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    try { const picked = await pickFiles(['pdf'], 'PDF'); setSaid(''); setFiles([...files, ...picked.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))]) } catch (error) { setSaid(addonProblem(error)) }
  }
  const move = (i: number, by: number) => { const next = [...files]; [next[i], next[i + by]] = [next[i + by], next[i]]; setFiles(next) }
  const join = async () => {
    setBusy(true); setSaid('Joining them…')
    try { setSaid(`Joined ${files.length} PDFs: ${await joinPdfs(files, way)} pages in all.`) } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet name="Join PDFs into one" note="One after another, in this order." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={files.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {files.length ? 'Add more' : 'Choose PDFs'}</button>
      {files.length > 0 && <button className="primary" disabled={files.length < 2 || busy} onClick={() => void join()}><Combine size={16} aria-hidden /> Join</button>}
    </>}>
      {files.length > 0 && <ol className="join-list">
        {files.map((file, i) => <li key={`${file.name}-${i}`}>
          <span translate="no">{file.name}</span>
          <button aria-label="Earlier" disabled={!i || busy} onClick={() => move(i, -1)}><ArrowUp size={15} aria-hidden /></button>
          <button aria-label="Later" disabled={i === files.length - 1 || busy} onClick={() => move(i, 1)}><ArrowDown size={15} aria-hidden /></button>
          <button aria-label="Take out" disabled={busy} onClick={() => setFiles(files.filter((_, n) => n !== i))}><X size={15} aria-hidden /></button>
        </li>)}
      </ol>}
      {files.length > 1 && <div className="tool-checks">
        <label><input type="checkbox" checked={way.shuffle} onChange={e => setWay({ ...way, shuffle: e.target.checked })} /> Fronts and backs scanned apart: a page from each in turn</label>
        {way.shuffle && <label><input type="checkbox" checked={way.backwards} onChange={e => setWay({ ...way, backwards: e.target.checked })} /> The backs were scanned from the last page to the first</label>}
      </div>}
    </ToolSheet>
  )
}
