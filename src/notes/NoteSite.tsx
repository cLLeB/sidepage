import { useEffect, useMemo, useState } from 'react'
import { Globe } from 'lucide-react'
import { allNotes, type Note } from '../lib/notebooks'
import { saveNoteSite } from '../lib/noteSite'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Which notes go on the website (lib/noteSite.ts): a group, a tag or one by one. A day of the journal is never chosen unless
// it is ticked by hand: it is written for oneself.
export default function NoteSite({ onClose }: { onClose(): void }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [which, setWhich] = useState('')
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [title, setTitle] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { let gone = false; void allNotes().then(all => { if (!gone) setNotes(all.filter(note => note.text.trim()).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))) }, error => setSaid(addonProblem(error))); return () => { gone = true } }, [])
  const groups = useMemo(() => [...new Set((notes ?? []).flatMap(n => n.meta.group ? [n.meta.group] : []))].sort((a, b) => a.localeCompare(b)), [notes])
  const tags = useMemo(() => [...new Set((notes ?? []).flatMap(n => n.tags))].sort((a, b) => a.localeCompare(b)), [notes])
  const shown = useMemo(() => (notes ?? []).filter(n => !which || (which[0] === '#' ? n.tags.includes(which.slice(1)) : n.meta.group === which.slice(1))), [notes, which])
  const all = shown.length > 0 && shown.filter(n => !n.meta.day).every(n => chosen.has(n.notebook)) && shown.some(n => chosen.has(n.notebook))
  const tick = (names: string[], on: boolean) => setChosen(had => { const next = new Set(had); for (const name of names) if (on) next.add(name); else next.delete(name); return next })
  const save = async () => {
    setBusy(true)
    try { await saveNoteSite(title.trim() || (which ? which.slice(1) : 'Notes'), notes!.filter(n => chosen.has(n.notebook)), (done, total) => setSaid(`Writing ${done} of ${total}…`)); setSaid('Saved. Unzip it and open index.html, or put the folder on any web host.') } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet name="Notes as a website" note="A page for each note, linked as they are, with a search. Nothing is put online by itself: you get a zip." said={said || (notes ? '' : 'Reading your notes…')} busy={busy} onClose={onClose} actions={
      <button className="primary" disabled={busy || !chosen.size} onClick={() => void save()}><Globe size={16} aria-hidden /> {chosen.size ? `Save ${many(chosen.size, 'page')}` : 'Save'}</button>}>
      {notes && (notes.length ? <>
        <div className="tool-row">
          <label>Its name<input value={title} placeholder={which ? which.slice(1) : 'Notes'} onChange={e => setTitle(e.target.value)} /></label>
          {groups.length + tags.length > 0 && <label>Show<select value={which} onChange={e => setWhich(e.target.value)}><option value="">All notes</option>{groups.map(g => <option key={`g${g}`} value={`g${g}`} translate="no">{g}</option>)}{tags.map(t => <option key={`t${t}`} value={`#${t}`} translate="no">#{t}</option>)}</select></label>}
        </div>
        <div className="tool-checks site-notes">
          <label><input type="checkbox" checked={all} onChange={e => tick(shown.filter(n => !e.target.checked || !n.meta.day).map(n => n.notebook), e.target.checked)} /> <b>All of these</b></label>
          {shown.map(note => <label key={note.notebook}><input type="checkbox" checked={chosen.has(note.notebook)} onChange={e => tick([note.notebook], e.target.checked)} /> <span translate="no">{note.title}</span></label>)}
        </div>
      </> : <p className="menu-note">There are no notes yet.</p>)}
    </ToolSheet>
  )
}
