import { useEffect, useRef, useState } from 'react'
import Sortable from 'sortablejs'
import { Plus, X } from 'lucide-react'
import { newNote, openNoteNow, setMeta, type Note } from '../lib/notebooks'
import { usePref } from '../lib/prefs'

// Notes as cards on a board, carried from one column to the next with the mouse or a finger: SortableJS
// (github.com/SortableJS/Sortable, MIT). The columns are the reader's own to name.
type Column = { id: string; name: string }
const START: Column[] = [{ id: 'idea', name: 'Ideas' }, { id: 'now', name: 'Working on' }, { id: 'done', name: 'Finished' }]

function Lane({ column, notes, onMove, onName, onDrop }: { column: Column; notes: Note[]; onMove(notebook: string, to: string, order: string[]): void; onName(name: string): void; onDrop?(): void }) {
  const host = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const move = useRef(onMove)
  move.current = onMove
  useEffect(() => {
    const list = Sortable.create(host.current!, {
      group: 'notes', animation: 160, delay: 180, delayOnTouchOnly: true, ghostClass: 'lane-ghost', dragClass: 'lane-drag',
      onEnd: ({ item, from, to, oldIndex }) => {
        const order = [...to.children].map(child => (child as HTMLElement).dataset.note ?? ''), notebook = item.dataset.note!
        // React draws the lists: the card is put back where it was, and drawn in its new place from what is kept.
        if (from !== to || oldIndex !== [...from.children].indexOf(item)) { item.remove(); from.insertBefore(item, from.children[oldIndex!] ?? null) }
        move.current(notebook, to.dataset.column!, order)
      },
    })
    return () => list.destroy()
  }, [])
  return (
    <section className="lane">
      <header><input value={column.name} aria-label="Name of the column" onChange={e => onName(e.target.value)} /><small>{notes.length}</small>
        {onDrop && !notes.length && <button className="tool" title="Take this column away" aria-label="Take this column away" onClick={onDrop}><X size={14} aria-hidden /></button>}</header>
      <div ref={host} className="lane-cards" data-column={column.id}>
        {notes.map(note => <button key={note.notebook} data-note={note.notebook} data-colour={note.meta.colour} className="lane-card" onClick={() => openNoteNow(note.notebook)}><b className="note-name">{note.meta.icon ? `${note.meta.icon} ` : ''}{note.title}</b>{note.preview && <small className="note-name">{note.preview.split('\n')[0]}</small>}{note.tasks.all > 0 && <span className="meter"><i style={{ width: `${100 * note.tasks.done / note.tasks.all}%` }} /></span>}</button>)}
      </div>
      {adding === null ? <button className="lane-add" onClick={() => setAdding('')}><Plus size={15} aria-hidden /> <span>Add a note</span></button>
        : <form onSubmit={e => { e.preventDefault(); if (adding.trim()) void newNote(adding.trim(), { stage: column.id }); setAdding('') }}><input autoFocus value={adding} placeholder="A few words" onChange={e => setAdding(e.target.value)} onBlur={() => { if (!adding) setAdding(null) }} onKeyDown={e => { if (e.key === 'Escape') setAdding(null) }} /></form>}
    </section>
  )
}
export default function Board({ notes }: { notes: Note[] }) {
  const [columns, setColumns] = usePref<Column[]>('board-columns', START)
  const ids = columns.map(column => column.id)
  // A note never placed waits in the first column.
  const of = (id: string) => notes.filter(note => (ids.includes(note.meta.stage ?? '') ? note.meta.stage : ids[0]) === id).sort((a, b) => (a.meta.place ?? 1e6) - (b.meta.place ?? 1e6))
  const move = (notebook: string, to: string, order: string[]) => { void setMeta(notebook, { stage: to }); order.forEach((name, place) => { if (name) void setMeta(name, { place }) }) }
  return (
    <div className="board">
      {columns.map((column, i) => <Lane key={column.id} column={column} notes={of(column.id)} onMove={move} onName={name => setColumns(columns.map(old => (old.id === column.id ? { ...old, name } : old)))} onDrop={i > 0 ? () => setColumns(columns.filter(old => old.id !== column.id)) : undefined} />)}
      <button className="lane-new" onClick={() => setColumns([...columns, { id: `c${Date.now().toString(36)}`, name: '' }])}><Plus size={16} aria-hidden /> <span>Column</span></button>
    </div>
  )
}
