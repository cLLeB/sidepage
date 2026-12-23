import { useState } from 'react'
import type { Lighter } from '../lib/pdfPictures'

// The card for a PDF made smaller (lib/qpdf.ts, lib/pdfPictures.ts).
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
