import { useEffect, useState } from 'react'
import { SHEETS, type PdfDetails, type Sheets } from '../lib/pdfSheets'
import type { Halves } from '../lib/pdfHalves'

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

// A PDF's title, author, subject and keywords (lib/pdfSheets.ts), read from the file and written into a copy.
export function PdfDetailsCard({ file, onCancel, onSave, onProblem }: { file: File; onCancel(): void; onSave(details: PdfDetails): void; onProblem(error: unknown): void }) {
  const [details, setDetails] = useState<PdfDetails | null>(null)
  useEffect(() => {
    let gone = false
    void import('../lib/pdfSheets').then(({ readPdfDetails }) => readPdfDetails(file)).then(found => { if (!gone) setDetails(found) }, error => { if (!gone) onProblem(error) })
    return () => { gone = true }
    // Read once for the file: what the parent hands over anew each time it draws does not start it again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [file])
  if (!details) return null
  const row = (key: keyof PdfDetails, name: string, hint: string) => <label>{name}<input value={details[key]} onChange={e => setDetails({ ...details, [key]: e.target.value })} placeholder={hint} /></label>
  const nothing = !Object.values(details).some(value => value.trim())
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); onSave(details) }}>
      <b>Title, author and keywords</b>
      <p>What the PDF says about itself: library apps, search and the window's title show it. Written into a copy.</p>
      {row('title', 'Title', 'The name of the work')}
      {row('author', 'Author', 'Who wrote it')}
      {row('subject', 'Subject', 'What it is about')}
      {row('keywords', 'Keywords', 'Words to find it by, with commas')}
      <span><button type="button" disabled={nothing} onClick={() => setDetails({ title: '', author: '', subject: '', keywords: '' })}>Empty all</button><button type="button" onClick={onCancel}>Cancel</button><button className="primary">Save a copy</button></span>
    </form>
  )
}

// Openings of a book cut into single pages (lib/pdfHalves.ts).
export function PdfHalvesCard({ onCancel, onSave }: { onCancel(): void; onSave(halves: Halves): void }) {
  const [halves, setHalves] = useState<Halves>({ rightFirst: false, keepFirst: false })
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); onSave(halves) }}>
      <b>Cut double pages in two</b>
      <p>For a book scanned open: every page wider than it is tall is cut down the middle, in a copy. Upright pages stay as they are.</p>
      <label>Comes first
        <select value={halves.rightFirst ? 'right' : 'left'} onChange={e => setHalves({ ...halves, rightFirst: e.target.value === 'right' })}>
          <option value="left">The left page</option>
          <option value="right">The right page (Arabic, Hebrew, manga)</option>
        </select>
      </label>
      <label className="pdf-stamp-check"><input type="checkbox" checked={halves.keepFirst} onChange={e => setHalves({ ...halves, keepFirst: e.target.checked })} /> Leave the first page whole, as a cover</label>
      <span><button type="button" onClick={onCancel}>Cancel</button><button className="primary">Save a copy</button></span>
    </form>
  )
}
