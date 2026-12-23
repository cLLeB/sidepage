import { useState } from 'react'
import type { Lighter } from '../lib/pdfPictures'
import type { Parts } from '../lib/pdfParts'

// The cards for a PDF made smaller (lib/qpdf.ts, lib/pdfPictures.ts) and for one cut into several (lib/pdfParts.ts).
const WAYS: { id: 'nothing' | Lighter; name: string; does: string }[] = [
  { id: 'nothing', name: 'Nothing taken out', does: 'Only packed tighter' },
  { id: 'print', name: 'Good for print', does: 'Pictures at 220 dots an inch' },
  { id: 'screen', name: 'Good on a screen', does: 'Pictures at 150 dots an inch' },
  { id: 'least', name: 'As small as it reads', does: 'Pictures at 96 dots an inch' },
]
export function PdfLighterCard({ onCancel, onSave }: { onCancel(): void; onSave(how: 'nothing' | Lighter): void }) {
  const [how, setHow] = useState<'nothing' | Lighter>('screen')
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); onSave(how) }}>
      <b>Make a PDF smaller</b>
      <p>For a scan or a report full of photos, most of the size is its pictures. The words stay as sharp as they are.</p>
      <div className="pdf-ways" role="radiogroup" aria-label="Make a PDF smaller">
        {WAYS.map(way => <label key={way.id} className={how === way.id ? 'on' : ''}><input type="radio" name="lighter" checked={how === way.id} onChange={() => setHow(way.id)} /><b>{way.name}</b><small>{way.does}</small></label>)}
      </div>
      <span><button type="button" onClick={onCancel}>Cancel</button><button className="primary">Save a copy</button></span>
    </form>
  )
}

export function PdfPartsCard({ onCancel, onSave }: { onCancel(): void; onSave(parts: Parts): void }) {
  const [parts, setParts] = useState<Parts>({ how: 'chapters', every: 10, ranges: '' })
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); onSave(parts) }}>
      <b>Split into several PDFs</b>
      <label>Cut it
        <select value={parts.how} onChange={e => setParts({ ...parts, how: e.target.value as Parts['how'] })}>
          <option value="chapters">At its chapters</option>
          <option value="every">Every few pages</option>
          <option value="ranges">At the pages I name</option>
          <option value="pages">Into single pages</option>
        </select>
      </label>
      {parts.how === 'every' && <label>Pages in each<input type="number" min={1} value={parts.every} onChange={e => setParts({ ...parts, every: Number(e.target.value) })} /></label>}
      {parts.how === 'ranges' && <label>Pages of each part<input autoFocus value={parts.ranges} placeholder="1-3, 4-10, 11-" onChange={e => setParts({ ...parts, ranges: e.target.value })} /></label>}
      <p>{parts.how === 'chapters' ? 'As the PDF’s own contents list them. Each part is named after its chapter.' : 'The parts are saved together in a zip. The PDF itself is not changed.'}</p>
      <span><button type="button" onClick={onCancel}>Cancel</button><button className="primary" disabled={parts.how === 'ranges' && !parts.ranges.trim()}>Split</button></span>
    </form>
  )
}
