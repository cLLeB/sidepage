import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Link2 } from 'lucide-react'
import { openBookByName, parseNoteLink } from '../lib/platform'
import { connections, linkMention, metaNow, peekAt, titleOf, useNotesVersion, type Connection, type Note } from '../lib/notebooks'

const open = (note: Note) => openBookByName(note.book ?? note.notebook)
const said = (note: Note) => `${note.meta.icon ? `${note.meta.icon} ` : ''}${note.title}`

// How many notes link to this one or say its name, for the foot of the page.
export function useConnectionCount(notebook: string) {
  const version = useNotesVersion()
  const [count, setCount] = useState(0)
  useEffect(() => {
    // Not at every letter: a moment after the notes have settled.
    let gone = false
    const timer = setTimeout(() => void connections(notebook).then(now => { if (!gone) setCount(now.linked.length + now.named.length) }, () => {}), 900)
    return () => { gone = true; clearTimeout(timer) }
  }, [notebook, version])
  return count
}
export function Connections({ notebook, onDone }: { notebook: string; onDone(): void }) {
  const version = useNotesVersion()
  const [found, setFound] = useState<Awaited<ReturnType<typeof connections>> | null>(null)
  // Which notes are alike is only worked out when it is looked at.
  useEffect(() => { let gone = false; void connections(notebook, true).then(now => { if (!gone) setFound(now) }, () => {}); return () => { gone = true } }, [notebook, version])
  const row = ({ note, line }: Connection, link = false) => (
    <div key={note.notebook} className="tie">
      <button className="tie-open" onClick={() => { onDone(); open(note) }}><b className="note-name">{said(note)}</b>{line && line !== note.title && <span className="note-name">{line}</span>}</button>
      {link && <button className="tool" title="Make it a link" aria-label="Make it a link" onClick={() => void peekAt(notebook).then(me => linkMention(note.notebook, me ?? { notebook, title: titleOf(notebook) }))}><Link2 size={16} aria-hidden /></button>}
    </div>
  )
  if (!found) return null
  return (
    <div className="foot-panel ties" role="dialog" aria-label="Connections">
      {found.linked.length > 0 && <><p className="menu-head">Linked from</p>{found.linked.map(one => row(one))}</>}
      {found.named.length > 0 && <><p className="menu-head">Says its name</p>{found.named.map(one => row(one, true))}</>}
      {found.near.length > 0 && <><p className="menu-head">About the same things</p>{found.near.map(note => row({ note, line: note.preview.split('\n')[0] }))}</>}
      {!found.linked.length && !found.named.length && !found.near.length && <p className="menu-note">{metaNow(notebook).title ? 'Nothing is connected to this note yet. Type [[ in a note to link it to another.' : 'Give this note a title, and notes that say it are found here.'}</p>}
    </div>
  )
}

// Resting the mouse on a link to a note shows a little of that note.
export function LinkPeek({ within }: { within: RefObject<HTMLElement | null> }) {
  const [peek, setPeek] = useState<{ note: Note; x: number; y: number; up: boolean } | null>(null)
  const timer = useRef(0)
  useEffect(() => {
    const host = within.current
    if (!host || !matchMedia('(hover: hover)').matches) return
    let gone = false
    const over = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.('a'), name = link && parseNoteLink(link.getAttribute('href') ?? '')
      if (!link || !name) return
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void peekAt(name).then(note => {
        if (gone || !note || !link.isConnected) return
        const box = link.getBoundingClientRect(), up = box.bottom + 220 > innerHeight
        setPeek({ note, x: Math.max(8, Math.min(box.left, innerWidth - 312)), y: up ? innerHeight - box.top + 6 : box.bottom + 6, up })
      }), 380)
    }
    const away = () => { clearTimeout(timer.current); setPeek(null) }
    const out = (e: MouseEvent) => { if ((e.target as HTMLElement).closest?.('a')) away() }
    host.addEventListener('mouseover', over)
    host.addEventListener('mouseout', out)
    host.addEventListener('keydown', away)
    addEventListener('scroll', away, true)
    addEventListener('pointerdown', away, true)
    return () => { gone = true; clearTimeout(timer.current); host.removeEventListener('mouseover', over); host.removeEventListener('mouseout', out); host.removeEventListener('keydown', away); removeEventListener('scroll', away, true); removeEventListener('pointerdown', away, true) }
  }, [within])
  if (!peek) return null
  return createPortal(
    <div className="link-peek" data-colour={peek.note.meta.colour} role="tooltip" style={{ left: peek.x, ...(peek.up ? { bottom: peek.y } : { top: peek.y }) }}>
      <b className="note-name">{said(peek.note)}</b>
      {peek.note.preview && <p className="note-name">{peek.note.preview}</p>}
      {peek.note.tags.length > 0 && <small className="note-name">{peek.note.tags.slice(0, 5).map(tag => `#${tag}`).join(' ')}</small>}
    </div>, document.body)
}
