import { useState } from 'react'
import { SHEETS, type Sheets } from '../lib/pdfSheets'

// The card for several pages on a sheet, or a booklet (lib/pdfSheets.ts sheetsPdf), over the pages as the watermark
// card is. What was chosen last time is offered again.
const KEY = 'sidepage:pdf-sheets'
const remembered = (): Sheets => { try { return { ...SHEETS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Sheets> } } catch { return SHEETS } }

export function PdfSheetsCard({ onCancel, onSave }: { onCancel(): void; onSave(sheets: Sheets): void }) {
  const [sheets, setSheets] = useState<Sheets>(remembered)
  const booklet = sheets.how === 'booklet'
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); try { localStorage.setItem(KEY, JSON.stringify(sheets)) } catch { /* not kept */ } onSave(sheets) }}>
      <b>Booklet, or several pages on a sheet</b>
      <p>{booklet ? 'Print the copy on both sides, turned on the short edge, then fold the pile down the middle: the pages come in order.' : 'A copy with the pages side by side, to print on less paper.'}</p>
      <label>Lay out as
        <select value={sheets.how} onChange={e => setSheets({ ...sheets, how: e.target.value === 'booklet' ? 'booklet' : Number(e.target.value) as Sheets['how'] })}>
          <option value="booklet">A booklet to fold</option>
          <option value={2}>2 pages on a sheet</option>
          <option value={4}>4 pages on a sheet</option>
          <option value={6}>6 pages on a sheet</option>
          <option value={9}>9 pages on a sheet</option>
        </select>
      </label>
      <label>Paper
        <select value={sheets.paper} onChange={e => setSheets({ ...sheets, paper: e.target.value as Sheets['paper'] })}>
          <option value="a4">A4</option>
          <option value="a3">A3</option>
          <option value="letter">US Letter</option>
        </select>
      </label>
      <label className="pdf-stamp-check"><input type="checkbox" checked={sheets.border} onChange={e => setSheets({ ...sheets, border: e.target.checked })} /> A thin line around each page</label>
      <span><button type="button" onClick={onCancel}>Cancel</button><button className="primary">Save a copy</button></span>
    </form>
  )
}
