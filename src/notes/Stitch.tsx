import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, BookOpenText, NotebookPen, Plus, Search, X } from 'lucide-react'
import { finishSaving, saveFileAs, shelf } from '../lib/platform'
import { allNotes, say } from '../lib/notebooks'
import { packPieces, type Piece } from '../lib/bundle'
import { many } from '../lib/counts'
import '../notes.css'

// Several files and notes stitched into one .sidepage file: choose them, put them in order, name the whole. Whoever opens
// it gets every file and note back, and a page of contents that links to each.
type Entry = Piece & { label: string; icon?: string; size: number }
const megabytes = (size: number) => (size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`)
export default function Stitch({ start, onClose }: { start: string[]; onClose(): void }) {
  const [all, setAll] = useState<Entry[] | null>(null)
  const [chosen, setChosen] = useState<string[]>(start)
  const [wanted, setWanted] = useState('')
  const [title, setTitle] = useState('')
  const [about, setAbout] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void Promise.all([shelf(), allNotes()]).then(([books, notes]) => setAll([
      ...books.map(book => ({ name: book.name, book: true, label: book.name, size: book.size })),
      ...notes.filter(note => !note.book).map(note => ({ name: note.notebook, book: false, label: note.title, icon: note.meta.icon, size: note.text.length })),
    ]))
  }, [])
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && busy === null) onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose, busy])
  const by = useMemo(() => new Map((all ?? []).map(entry => [entry.name, entry])), [all])
  const picked = chosen.map(name => by.get(name)).filter((entry): entry is Entry => !!entry)
  const rest = (all ?? []).filter(entry => !chosen.includes(entry.name) && entry.label.toLowerCase().includes(wanted.trim().toLowerCase()))
  const move = (at: number, by: number) => setChosen(() => { const names = picked.map(entry => entry.name); const [one] = names.splice(at, 1); names.splice(at + by, 0, one); return names })
  const stitch = async () => {
    setProblem(''); setBusy(0)
    try {
      await finishSaving()
      const name = title.trim() || picked[0].label.replace(/\.[^.]+$/, '')
      const { data, missing } = await packPieces(name, about, picked, setBusy)
      await saveFileAs(`${name.replace(/[<>:"/\\|?*]/g, ' ').trim()}.sidepage`, data)
      say(missing.length ? `Stitched, but left out as it is no longer here: ${missing.join(', ')}` : `${many(picked.length, 'piece')} stitched into one file.`)
      onClose()
    } catch (error) { console.warn('Stitching failed', error); setProblem('The file could not be made. It may be too large for this device.'); setBusy(null) }
  }
  return createPortal(
    <div className="palette-shade" onClick={() => { if (busy === null) onClose() }}>
      <div className="palette stitch" role="dialog" aria-label="Stitch into one file" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Stitch into one file</b><button className="menu-x" aria-label="Close" disabled={busy !== null} onClick={onClose}><X size={16} aria-hidden /></button></div>
        <p className="menu-note">Files and notes of any kind, together in one .sidepage file. Each file brings its own notes, drawings and highlights.</p>
        <input className="stitch-title" value={title} placeholder={picked[0] ? picked[0].label.replace(/\.[^.]+$/, '') : 'A name for the whole'} aria-label="A name for the whole" onChange={e => setTitle(e.target.value)} />
        <textarea className="stitch-about" rows={2} value={about} placeholder="A few words for whoever opens it (if you like)" aria-label="A few words for whoever opens it" onChange={e => setAbout(e.target.value)} />
        <div className="stitch-scroll" ref={list}>
          {picked.length > 0 && <ol className="stitch-order">{picked.map((entry, i) => (
            <li key={entry.name}><span className="stitch-n" aria-hidden>{i + 1}</span>{entry.icon ? <i aria-hidden>{entry.icon}</i> : entry.book ? <BookOpenText size={16} aria-hidden /> : <NotebookPen size={16} aria-hidden />}<span className="note-name">{entry.label}</span>
              <button className="tool" disabled={!i} title="Earlier" aria-label="Earlier" onClick={() => move(i, -1)}><ArrowUp size={15} aria-hidden /></button>
              <button className="tool" disabled={i === picked.length - 1} title="Later" aria-label="Later" onClick={() => move(i, 1)}><ArrowDown size={15} aria-hidden /></button>
              <button className="tool" title="Take it out" aria-label="Take it out" onClick={() => setChosen(chosen.filter(name => name !== entry.name))}><X size={15} aria-hidden /></button></li>))}</ol>}
          <label className="files-search"><Search size={15} aria-hidden /><input type="search" value={wanted} placeholder="Add a file or a note" onChange={e => setWanted(e.target.value)} /></label>
          {rest.slice(0, 60).map(entry => <button key={entry.name} className="menu-item stitch-add" onClick={() => setChosen([...picked.map(one => one.name), entry.name])}>{entry.icon ? <i aria-hidden>{entry.icon}</i> : entry.book ? <BookOpenText size={16} aria-hidden /> : <NotebookPen size={16} aria-hidden />}<span className="note-name">{entry.label}</span><Plus size={15} aria-hidden /></button>)}
          {all && !rest.length && <p className="menu-note">{wanted ? 'Nothing here matches.' : 'Everything you have is in.'}</p>}
        </div>
        {problem && <p className="bring-said" role="status">{problem}</p>}
        <div className="lookup-actions">
          <span className="menu-note">{picked.length > 0 && megabytes(picked.reduce((sum, entry) => sum + entry.size, 0))}</span>
          <button className="primary" disabled={!picked.length || busy !== null} onClick={() => void stitch()}>{busy === null ? 'Save the file' : `Stitching ${busy + 1} of ${picked.length}…`}</button>
        </div>
      </div>
    </div>, document.body)
}
