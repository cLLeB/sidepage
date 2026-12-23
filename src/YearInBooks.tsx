import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookCheck, ChevronLeft, ChevronRight, ImageDown, X } from 'lucide-react'
import { asTime, yearInBooks } from './lib/reading'
import { baseName, saveFileAs } from './lib/platform'
import { addon, fromNpm } from './lib/addons'
import { uiLocale } from './lib/language'

// A year of reading told back on one card, as Goodreads' Year in Books does: the books finished with their covers, the
// time spent, the days read and the longest run of them, the busiest month and the longest day; kept as a picture to
// share. Any year with reading in it can be stepped back to.
export default function YearInBooks({ covers, onClose, onOpen }: { covers: Record<string, string>; onClose(): void; onOpen(name: string): void }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const card = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose])
  const told = yearInBooks(year)
  const month = (m: number) => new Date(year, m, 1).toLocaleDateString(uiLocale(), { month: 'long' })
  const most = Math.max(1, ...told.months)
  const keep = async () => {
    if (!card.current) return
    setBusy(true)
    try {
      const { toBlob } = await addon<{ toBlob(node: HTMLElement, options: Record<string, unknown>): Promise<Blob | null> }>(fromNpm('html-to-image@1.11.13'))
      const blob = await toBlob(card.current, { pixelRatio: 2, backgroundColor: getComputedStyle(card.current).backgroundColor, filter: (node: HTMLElement) => !node.classList?.contains('year-skip') })
      if (blob) await saveFileAs(`My ${year} in books.png`, new Uint8Array(await blob.arrayBuffer()))
    } finally { setBusy(false) }
  }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette year-books" role="dialog" aria-label={`Your ${year} in books`} onClick={e => e.stopPropagation()}>
        <div className="year-card" ref={card}>
          <div className="year-head">
            <button className="tool year-skip" aria-label="The year before" onClick={() => setYear(year - 1)}><ChevronLeft size={18} aria-hidden /></button>
            <h2>Your {year} in books</h2>
            <button className="tool year-skip" aria-label="The year after" disabled={year >= new Date().getFullYear()} onClick={() => setYear(year + 1)}><ChevronRight size={18} aria-hidden /></button>
            <button className="menu-x year-skip" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
          </div>
          <div className="year-figures">
            <div><b>{told.books.length}</b><span>{told.books.length === 1 ? 'book read' : 'books read'}</span></div>
            <div><b>{told.minutes >= 60 ? Math.round(told.minutes / 60) : told.minutes}</b><span>{told.minutes >= 60 ? 'hours reading' : 'minutes reading'}</span></div>
            <div><b>{told.daysRead}</b><span>{told.daysRead === 1 ? 'day with reading' : 'days with reading'}</span></div>
            <div><b>{told.longest}</b><span>{told.longest === 1 ? 'day in a row, at most' : 'days in a row, at most'}</span></div>
          </div>
          {told.books.length > 0 ? <ol className="year-covers">
            {told.books.map(book => <li key={book.name}><button onClick={() => onOpen(book.name)} title={`${baseName(book.name)}, finished ${new Date(book.date).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long' })}`}>
              {covers[book.name] ? <img src={covers[book.name]} alt="" /> : <span className="year-blank">{baseName(book.name)}</span>}
            </button></li>)}
          </ol> : <p className="menu-note year-none"><BookCheck size={16} aria-hidden /> No book finished in {year} yet. A book counts once you reach its end, or mark it read from its cover.</p>}
          {told.minutes > 0 && <>
            <div className="year-months" aria-label="Time spent reading each month">
              {told.months.map((minutes, m) => <span key={m} title={`${month(m)}: ${minutes ? asTime(minutes) : 'nothing read'}`}><i style={{ height: `${Math.round((minutes / most) * 100)}%` }} className={m === told.busiest ? 'top' : ''} /><small>{month(m).slice(0, 1)}</small></span>)}
            </div>
            <p className="year-lines">
              {told.busiest >= 0 && <span>Most read in <b>{month(told.busiest)}</b>, {asTime(told.months[told.busiest])}.</span>}
              {told.top && <span> The longest day was <b>{told.top.date.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long' })}</b>, with {asTime(Math.round(told.top.minutes))}.</span>}
            </p>
          </>}
          <p className="year-mark">Sidepage</p>
        </div>
        <div className="shrink-go"><button className="primary" disabled={busy} onClick={() => void keep()}><ImageDown size={16} aria-hidden /> {busy ? 'Making the picture…' : 'Save as a picture'}</button></div>
      </div>
    </div>, document.body)
}
