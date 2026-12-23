import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ImageUp, Save, X } from 'lucide-react'
import { openEpubMeta, type EpubMeta } from '../lib/epubMeta'
import { pickFile, saveFileAs } from '../lib/platform'
import { plainProblem } from '../lib/problems'

// An e-book's details to change, as Calibre's Edit metadata changes them: title, authors, series and its number,
// tags, publisher, date, language, ISBN, description and the cover; saved back into the book on a computer, or as a
// copy elsewhere.
export default function EpubDetails({ file, onClose, onSaved }: { file: File; onClose(): void; onSaved?(file: File): void }) {
  const [opened, setOpened] = useState<Awaited<ReturnType<typeof openEpubMeta>> | null>(null)
  const [meta, setMeta] = useState<EpubMeta | null>(null)
  const [cover, setCover] = useState<{ blob: Blob; url: string; changed: boolean } | null>(null)
  const [state, setState] = useState('Reading the details…')
  useEffect(() => {
    let gone = false
    openEpubMeta(file).then(found => {
      if (gone) return
      setOpened(found); setMeta(found.meta); setState('')
      if (found.cover) setCover({ blob: found.cover, url: URL.createObjectURL(found.cover), changed: false })
    }, error => setState(plainProblem(error)))
    return () => { gone = true }
  }, [file])
  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover.url) }, [cover])
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose])
  const set = <K extends keyof EpubMeta>(key: K, value: EpubMeta[K]) => setMeta(m => (m ? { ...m, [key]: value } : m))
  const newCover = async () => {
    const picked = await pickFile({ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] })
    if (picked) setCover({ blob: picked, url: URL.createObjectURL(picked), changed: true })
  }
  const save = async () => {
    if (!opened || !meta) return
    setState('Saving…')
    try {
      const bytes = await opened.save(meta, cover?.changed ? cover.blob : null)
      const { saveBack } = await import('../lib/disk')
      if (!(await saveBack(file.name, bytes).catch(() => false))) await saveFileAs(file.name, bytes)
      onSaved?.(new File([bytes as BlobPart], file.name, { type: 'application/epub+zip', lastModified: Date.now() }))
      onClose()
    } catch (error) { setState(plainProblem(error)) }
  }
  const list = (value: string) => value.split(/[;&]|,(?![^(]*\))/).map(v => v.trim()).filter(Boolean)
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <form className="palette epub-details" role="dialog" aria-label="Book details" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); void save() }}>
        <div className="study-sheet-head"><b>Book details</b><button type="button" className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        {!meta ? <p className="menu-note">{state}</p> : <div className="epub-grid">
          <div className="epub-cover">
            {cover ? <img src={cover.url} alt="Cover" /> : <span>No cover</span>}
            <button type="button" className="soft" onClick={() => void newCover()}><ImageUp size={15} aria-hidden /> {cover ? 'Another cover' : 'Add a cover'}</button>
          </div>
          <div className="epub-fields">
            <label>Title<input value={meta.title} onChange={e => set('title', e.target.value)} /></label>
            <label>Authors<input value={meta.authors.join(' & ')} placeholder="One & another" onChange={e => set('authors', list(e.target.value))} /></label>
            <div className="epub-row">
              <label>Series<input value={meta.series} onChange={e => set('series', e.target.value)} /></label>
              <label className="small">Number<input value={meta.seriesIndex} inputMode="decimal" onChange={e => set('seriesIndex', e.target.value)} /></label>
            </div>
            <label>Tags<input value={meta.tags.join(', ')} placeholder="Fiction, History" onChange={e => set('tags', e.target.value.split(',').map(t => t.trim()).filter(Boolean))} /></label>
            <div className="epub-row">
              <label>Publisher<input value={meta.publisher} onChange={e => set('publisher', e.target.value)} /></label>
              <label className="small">Published<input type="date" value={/^\d{4}-\d{2}-\d{2}$/.test(meta.date) ? meta.date : ''} onChange={e => set('date', e.target.value)} /></label>
            </div>
            <div className="epub-row">
              <label>ISBN<input value={meta.isbn} onChange={e => set('isbn', e.target.value)} /></label>
              <label className="small">Language<input value={meta.language} placeholder="en" onChange={e => set('language', e.target.value)} /></label>
            </div>
            <label>Description<textarea rows={4} value={meta.description} onChange={e => set('description', e.target.value)} /></label>
          </div>
        </div>}
        {meta && <div className="shrink-go">{state && <span className="menu-note">{state}</span>}<button type="button" className="soft" onClick={onClose}>Cancel</button><button className="primary"><Save size={15} aria-hidden /> Save</button></div>}
      </form>
    </div>, document.body)
}
