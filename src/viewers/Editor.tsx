import { many } from '../lib/counts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Eye, Save, Search } from 'lucide-react'
import { useSurface } from './Aside'
import { saveFileAs } from '../lib/platform'

// Plain text, Markdown, HTML and code edited in place, as a text editor does: the words as they are, Tab to indent,
// find and replace, the count of words and lines, and Ctrl+S to save (a copy, under the file's own name).
// A Markdown file shows itself as it will look, beside the text on a computer or a tablet, in its place on a phone.
// unsaved: the text given differs from the file already (laid out again, say), so it says so until saved.
export function Editor({ name, text, onDone, mono = true, preview, unsaved }: { name: string; text: string; onDone(text: string): void; mono?: boolean; preview?: (text: string) => ReactNode; unsaved?: boolean }) {
  const phone = useSurface() === 'sheet'
  const [showing, setShowing] = useState(false)
  const [value, setValue] = useState(text)
  const [saved, setSaved] = useState(!unsaved)
  const [finding, setFinding] = useState(false)
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { area.current?.focus() }, [])
  // Saved back into the file it was opened from, on a computer; elsewhere (or for a file from an archive) as a copy.
  const save = async () => {
    const bytes = new TextEncoder().encode(value)
    const { saveBack } = await import('../lib/disk')
    if (!(await saveBack(name, bytes).catch(() => false))) await saveFileAs(name, bytes)
    setSaved(true)
  }
  const findNext = () => {
    const el = area.current
    if (!el || !find) return
    const from = el.selectionEnd
    let at = value.toLowerCase().indexOf(find.toLowerCase(), from)
    if (at < 0) at = value.toLowerCase().indexOf(find.toLowerCase())
    if (at >= 0) { el.focus(); el.setSelectionRange(at, at + find.length) }
  }
  const replaceAll = () => { if (!find) return; const next = value.split(find).join(replace); setValue(next); setSaved(false) }
  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save() }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) { e.preventDefault(); setFinding(true) }
    else if (e.key === 'Tab') {
      e.preventDefault()
      const { selectionStart: a, selectionEnd: z } = el
      const next = value.slice(0, a) + '\t' + value.slice(z)
      setValue(next); setSaved(false)
      requestAnimationFrame(() => el.setSelectionRange(a + 1, a + 1))
    }
  }
  const words = value.trim() ? value.trim().split(/\s+/).length : 0
  return (
    <div className="editor">
      <div className="editor-bar">
        <span className="editor-count">{`${many(words, 'word')} · ${many(value.split('\n').length, 'line')} · ${many(value.length, 'character')}${saved ? '' : ' · not saved'}`}</span>
        <span className="grow" />
        {preview && phone && <button className={showing ? 'on' : ''} onClick={() => setShowing(!showing)} title="See it as it will look"><Eye size={15} /> Preview</button>}
        <button onClick={() => setFinding(!finding)} title="Find and replace (Ctrl+F)"><Search size={15} /> Find</button>
        <button onClick={() => void save()} title="Save (Ctrl+S)"><Save size={15} /> Save</button>
        <button className="primary" onClick={() => onDone(value)}><Check size={15} /> Done</button>
      </div>
      {finding && <div className="editor-find">
        <input autoFocus placeholder="Find" value={find} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') findNext(); if (e.key === 'Escape') setFinding(false) }} />
        <input placeholder="Replace with" value={replace} onChange={e => setReplace(e.target.value)} />
        <button onClick={findNext}>Next</button><button onClick={replaceAll}>Replace all</button>
        <small>{find ? `${value.toLowerCase().split(find.toLowerCase()).length - 1} found` : ''}</small>
      </div>}
      <div className={preview && !phone ? 'editor-split' : 'editor-one'}>
        {!(preview && phone && showing) && <textarea ref={area} className={mono ? 'editor-area mono' : 'editor-area'} value={value} spellCheck={!mono} onKeyDown={keys}
          onChange={e => { setValue(e.target.value); setSaved(false) }} aria-label={`Edit ${name}`} />}
        {preview && (!phone || showing) && <div className="editor-preview" aria-label="Preview">{preview(value)}</div>}
      </div>
    </div>
  )
}
