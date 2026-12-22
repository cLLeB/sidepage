import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type MiniSearch from 'minisearch'
import {
  Archive, ArchiveRestore, BookOpenText, Check, CheckSquare, Copy, Ellipsis, FileDown, FolderClosed, FolderPlus, Hash, KanbanSquare, LayoutGrid, LayoutTemplate, Link2, List, Merge, NotebookPen, PenLine, Pin, PinOff, Plus, Search,
  BookmarkPlus, Combine, PanelRight, Zap, Shuffle, Sparkles, Tags, Trash2, Undo2, Workflow, X,
} from 'lucide-react'
import { Menu, Tool } from '../ui'
import { loadNoteFile, noteLink, saveFileAs } from '../lib/platform'
import {
  addToNote, allNotes, bringBack, copyOfNote, dayKey, journalDay, newNote, openNoteNow, removeForGood, rewriteNote, say, setMeta, throwAway, useNotesVersion, writingHabit, type Note,
} from '../lib/notebooks'
import { NOTE_COLOURS, partOfDay, type Template } from '../lib/noteTemplates'
import { tasksOf, tick } from '../lib/tasks'
import { many } from '../lib/counts'
import { usePref } from '../lib/prefs'
import { canBeside, goBeside, JOT_KEYS, setJotKey } from '../lib/beside'
import { uiLocale } from '../lib/language'
import { Capture } from './Capture'
import { TemplateGallery } from './NoteParts'
import '../notes.css'

// Every note in one place: those of their own and those beside a book. It is the other face of Home, and opens beside a
// book too, where it narrows to one column. Catch a thought at the top; below it, find, sort and go on with the rest.
const Journal = lazy(() => import('./Journal'))
const TaskList = lazy(() => import('./TaskList'))
const Board = lazy(() => import('./Board'))

export type DeskTab = 'notes' | 'journal' | 'tasks'
type View = 'cards' | 'list' | 'board'
type Order = 'edited' | 'made' | 'title' | 'longest'
export type DeskAt = { tab?: string; tag?: string }

const when = (time?: number) => {
  if (!time) return ''
  const date = new Date(time)
  if (dayKey(date) === dayKey()) return date.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

export function useNotes(trash = false) {
  const version = useNotesVersion()
  const [notes, setNotes] = useState<Note[] | null>(null)
  useEffect(() => {
    let gone = false
    void allNotes({ trash }).then(found => { if (!gone) setNotes(found) }, () => { if (!gone) setNotes([]) })
    return () => { gone = true }
  }, [version, trash])
  return notes
}

// What is asked for besides plain words: "these words exactly", -without, #tag.
function asked(wanted: string) {
  const exact: string[] = [], without: string[] = [], tags: string[] = []
  const words = wanted.replace(/(-?)["“”«»]([^"“”«»]+)["“”«»]/g, (_, not: string, said: string) => { (not ? without : exact).push(said.trim().toLowerCase()); return ' ' })
    .replace(/(^|\s)-(\S+)/g, (_, gap: string, word: string) => { without.push(word.toLowerCase()); return gap })
    .replace(/(^|\s)#(\S+)/g, (_, gap: string, tag: string) => { tags.push(tag.toLowerCase()); return gap }).trim()
  const fits = (note: Note) => {
    const text = `${note.title}\n${note.text}`.toLowerCase(), mine = note.tags.map(tag => tag.toLowerCase())
    return exact.every(said => text.includes(said)) && !without.some(word => (word[0] === '#' ? mine.includes(word.slice(1)) : text.includes(word))) && tags.every(tag => mine.some(one => one.startsWith(tag)))
  }
  return { words, fits }
}
// Found by words that are near enough, in the title first, then the tags, then the text: MiniSearch
// (github.com/lucaong/minisearch, MIT).
function useFound(notes: Note[], wanted: string): Note[] {
  const [found, setFound] = useState<Note[]>(notes)
  const book = useRef<{ notes: Note[]; index: MiniSearch } | null>(null)
  useEffect(() => {
    const { words: query, fits } = asked(wanted)
    if (!query) return setFound(wanted.trim() ? notes.filter(fits) : notes)
    let gone = false
    void (async () => {
      if (book.current?.notes !== notes) {
        const { default: Mini } = await import('minisearch')
        const index = new Mini({ idField: 'notebook', fields: ['title', 'tagged', 'text'], processTerm: term => term.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '') })
        index.addAll(notes.map(note => ({ notebook: note.notebook, title: note.title, tagged: `${note.tags.join(' ')} ${note.meta.group ?? ''} ${note.book ?? ''}`, text: note.text })))
        book.current = { notes, index }
      }
      if (gone) return
      const by = new Map(notes.map(note => [note.notebook, note]))
      setFound(book.current.index.search(query, { prefix: true, fuzzy: term => (term.length > 4 ? 0.2 : false), boost: { title: 4, tagged: 2 }, combineWith: 'AND' }).map(hit => by.get(hit.id as string)!).filter(note => note && fits(note)))
    })()
    return () => { gone = true }
  }, [notes, wanted])
  return wanted.trim() ? found : notes
}

function CardPicture({ note }: { note: Note }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let made = ''
    void loadNoteFile(note.notebook, note.picture!).then(blob => { if (blob) setUrl(made = URL.createObjectURL(note.picture!.endsWith('.svg') ? new Blob([blob], { type: 'image/svg+xml' }) : blob)) })
    return () => { if (made) URL.revokeObjectURL(made) }
  }, [note.notebook, note.picture])
  return url ? <img className={note.picture!.endsWith('.svg') ? 'card-picture drawn' : 'card-picture'} src={url} alt="" loading="lazy" /> : null
}
const asFile = (note: Note) => `${/^#\s/.test(note.text) || note.text.startsWith(note.title) ? '' : `# ${note.title}\n\n`}${note.text.trim().replace(/#sidepage-file\?file=(file-[\w.-]+)&name=[^)\s]*/g, '$1')}\n`
const fileName = (note: Note) => `${note.title.replace(/[<>:"/\\|?*]/g, ' ').trim().slice(0, 80) || 'Note'}.md`
export async function exportNotes(notes: Note[]) {
  if (notes.length === 1 && !notes[0].picture) return saveFileAs(fileName(notes[0]), new TextEncoder().encode(asFile(notes[0])))
  const { default: JSZip } = await import('jszip')
  const { picturesIn } = await import('../lib/platform')
  const zip = new JSZip(), taken = new Set<string>()
  for (const note of notes) {
    let name = fileName(note)
    for (let n = 2; taken.has(name); n++) name = fileName(note).replace(/\.md$/, ` (${n}).md`)
    taken.add(name)
    zip.file(name, asFile(note))
    for (const file of picturesIn(note.text)) { const data = await loadNoteFile(note.notebook, file); if (data) zip.file(file, await data.arrayBuffer()) }
  }
  await saveFileAs('Sidepage notes.zip', await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }))
}

// What can be done with one note, or with several chosen together.
function Actions({ notes, groups, onDone }: { notes: Note[]; groups: string[]; onDone?(): void }) {
  const [naming, setNaming] = useState<'' | 'group' | 'tag'>('')
  const [name, setName] = useState('')
  const one = notes.length === 1 ? notes[0] : null
  const all = (change: Parameters<typeof setMeta>[1]) => { for (const note of notes) void setMeta(note.notebook, change); onDone?.() }
  const pinned = notes.every(note => note.meta.pin), away = notes.every(note => note.meta.archived)
  const merge = async () => {
    const [first, ...rest] = notes
    const { saveNoteFile, picturesIn } = await import('../lib/platform')
    for (const note of rest) {
      for (const file of picturesIn(note.text)) { const data = await loadNoteFile(note.notebook, file); if (data) await saveNoteFile(first.notebook, file, data) }
      await addToNote(first.notebook, `## ${note.title}\n\n${note.text.trim()}`)
      if (!note.book) await throwAway(note.notebook)
    }
    say('Merged. The others are in the trash.')
    onDone?.()
  }
  return <>
    <div className="menu-tiles">
      <Tool icon={pinned ? PinOff : Pin} label={pinned ? 'Unpin' : 'Pin'} onClick={() => all({ pin: pinned ? undefined : true })} />
      {one && <Tool icon={Copy} label="Make a copy" onClick={() => void copyOfNote(one).then(name => openNoteNow(name))} />}
      {one && <Tool icon={Link2} label="Copy a link" hint="Paste it in another note" onClick={() => void navigator.clipboard?.writeText(`[${one.title}](${noteLink(one.book ?? one.notebook)})`)} />}
      {one && <Tool icon={PenLine} label="Canvas" hint="Draw beside this note" onClick={() => openNoteNow(one.notebook, 'canvas')} />}
      {one && <Tool icon={Workflow} label="Mind map" onClick={() => openNoteNow(one.notebook, 'mindmap')} />}
      {!one && <Tool icon={Merge} label="Merge" hint="Put them one after another in the first" onClick={() => void merge()} />}
      <Tool icon={Combine} label="Into one file" hint="Stitched with other files and notes into one .sidepage file" onClick={() => { window.dispatchEvent(new CustomEvent('sidepage:stitch', { detail: notes.map(note => note.book ?? note.notebook) })); onDone?.() }} />
      <Tool icon={FileDown} label="Save a copy" hint="As Markdown files, pictures too" onClick={() => { void exportNotes(notes); onDone?.() }} />
      <Tool icon={away ? ArchiveRestore : Archive} label={away ? 'Bring out' : 'Put away'} hint="Out of the list, still found by search" onClick={() => all({ archived: away ? undefined : true })} />
      {notes.every(note => !note.book) && <Tool icon={Trash2} label="Throw away" hint="To the trash, where it can be brought back" onClick={() => {
        for (const note of notes) void throwAway(note.notebook)
        window.dispatchEvent(new CustomEvent('sidepage:thrown', { detail: notes.map(note => note.notebook) }))
        onDone?.()
      }} />}
    </div>
    <p className="menu-head">Colour</p>
    <span className="swatches">{['', ...NOTE_COLOURS].map(colour => <button key={colour} className={one && (one.meta.colour ?? '') === colour ? 'swatch on' : 'swatch'} data-colour={colour || 'none'} title={colour || 'No colour'} aria-label={colour || 'No colour'} onClick={() => all({ colour: colour || undefined })} />)}</span>
    <p className="menu-head">Group</p>
    <div className="menu-scroll">
      {groups.map(group => <button key={group} className="menu-item" onClick={() => all({ group: one?.meta.group === group ? undefined : group })}>{one?.meta.group === group ? <Check size={14} aria-hidden /> : <FolderClosed size={14} aria-hidden />} <span className="note-name">{group}</span></button>)}
    </div>
    {naming ? (
      <form className="ask" onSubmit={e => {
        e.preventDefault()
        const said = name.trim()
        if (!said) return
        if (naming === 'group') all({ group: said })
        else { const tag = said.replace(/^#/, '').replace(/\s+/g, '-'); for (const note of notes) if (!note.tags.includes(tag)) void rewriteNote(note.notebook, text => `${text.trimEnd()}\n\n#${tag}\n`); onDone?.() }
        setNaming(''); setName('')
      }}><input autoFocus className="menu-input" value={name} placeholder={naming === 'group' ? 'Name of the group' : 'Tag'} onChange={e => setName(e.target.value)} /><button className="primary">Add</button></form>
    ) : <div className="menu-line">
      <button className="menu-item stay" onClick={() => setNaming('group')}><FolderPlus size={15} aria-hidden /> <span>New group</span></button>
      <button className="menu-item stay" onClick={() => setNaming('tag')}><Hash size={15} aria-hidden /> <span>Add a tag</span></button>
    </div>}
  </>
}

function Card({ note, groups, chosen, choosing, onChoose, onTag }: { note: Note; groups: string[]; chosen: boolean; choosing: boolean; onChoose(range?: boolean): void; onTag(tag: string): void }) {
  const press = useRef<{ timer: number; held: boolean }>({ timer: 0, held: false })
  const tasks = useMemo(() => (note.tasks.all ? tasksOf(note).slice(0, 6) : []), [note])
  const open = () => openNoteNow(note.notebook)
  // The text without its boxes and its title: the boxes are shown as boxes, to tick right here.
  const lines = useMemo(() => {
    const done = new Set(tasks.map(task => task.text))
    return note.preview.split('\n').filter(line => ![...done].some(text => line.startsWith(text)) && line !== note.title).join('\n')
  }, [note, tasks])
  return (
    <article className={['desk-card', chosen && 'chosen', note.meta.pin && 'pinned'].filter(Boolean).join(' ')} data-colour={note.meta.colour} tabIndex={0} role="button" aria-label={note.title}
      onClick={e => { if (press.current.held) { press.current.held = false; return } if ((e.target as HTMLElement).closest('button')) return; if (choosing || e.ctrlKey || e.metaKey || e.shiftKey) onChoose(e.shiftKey); else open() }}
      onKeyDown={e => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') open(); if (e.key === ' ') { e.preventDefault(); onChoose() } }}
      onPointerDown={e => { if (e.pointerType === 'mouse') return; press.current.held = false; press.current.timer = window.setTimeout(() => { press.current.held = true; navigator.vibrate?.(8); onChoose() }, 480) }}
      onPointerUp={() => clearTimeout(press.current.timer)} onPointerCancel={() => clearTimeout(press.current.timer)} onPointerMove={e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(press.current.timer) }}
      onContextMenu={e => { if (press.current.held) e.preventDefault() }}>
      {note.picture && <CardPicture note={note} />}
      {/* A list with no title of its own is only its boxes. */}
      {(note.meta.title || tasks[0]?.text !== note.title) && <h3 className="note-name">{note.meta.icon && <span aria-hidden>{note.meta.icon} </span>}{note.title}</h3>}
      {lines && <p className="note-name">{lines}</p>}
      {tasks.length > 0 && <ul className="card-tasks">{tasks.map(task => <li key={task.line}><button className={task.done ? 'box-tick on' : 'box-tick'} role="checkbox" aria-checked={task.done} aria-label={task.text} onClick={() => void tick(task)}><Check size={11} strokeWidth={3} aria-hidden /></button><span className={task.done ? 'note-name done' : 'note-name'}>{task.text}</span></li>)}{note.tasks.all > tasks.length && <li className="more">{`+${note.tasks.all - tasks.length}`}</li>}</ul>}
      <footer>
        {note.book && <span className="card-book" title={note.book}><BookOpenText size={12} aria-hidden /> <span className="note-name">{note.book.split('.').pop()}</span></span>}
        {note.tags.slice(0, 3).map(tag => <button key={tag} className="card-tag note-name" onClick={() => onTag(tag)}>#{tag}</button>)}
        <time>{when(note.meta.edited)}</time>
      </footer>
      <span className="card-tools">
        <button className={chosen ? 'card-pick on' : 'card-pick'} title="Choose" aria-label="Choose" aria-pressed={chosen} onClick={e => onChoose(e.shiftKey)}><Check size={13} strokeWidth={3} aria-hidden /></button>
        <Menu quiet icon={Ellipsis} label="More for this note" wide><Actions notes={[note]} groups={groups} /></Menu>
      </span>
      {note.meta.pin && <Pin size={13} className="card-pin" aria-label="Pinned" />}
    </article>
  )
}

// Cards laid in columns as wide as reads well, each put where there is most room, so the newest stay near the top.
export function Columns({ children }: { children: { key: string; weight: number; node: ReactNode }[] }) {
  const host = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(1)
  useEffect(() => {
    const el = host.current!
    const watch = new ResizeObserver(() => setCount(Math.max(1, Math.min(5, Math.floor((el.clientWidth + 12) / (el.clientWidth < 460 ? 168 : 232))))))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const columns = useMemo(() => {
    const made = Array.from({ length: count }, () => ({ tall: 0, items: [] as typeof children }))
    for (const child of children) { const column = made.reduce((a, b) => (b.tall < a.tall - 0.01 ? b : a)); column.items.push(child); column.tall += child.weight }
    return made
  }, [children, count])
  return <div className="columns" ref={host}>{columns.map((column, i) => <div key={i} className="column">{column.items.map(item => <div key={item.key}>{item.node}</div>)}</div>)}</div>
}
const weightOf = (note: Note) => 60 + Math.min(150, note.preview.length * 0.45) + (note.picture ? 130 : 0) + Math.min(6, note.tasks.all) * 22

function Habit() {
  const version = useNotesVersion()
  const [habit, setHabit] = useState<Awaited<ReturnType<typeof writingHabit>> | null>(null)
  useEffect(() => { void writingHabit().then(setHabit) }, [version])
  if (!habit || (!habit.week && !habit.streak)) return null
  const parts = [habit.today > 1 ? `${many(habit.today, 'word')} today` : '', habit.streak > 1 ? `${habit.streak} days in a row` : ''].filter(Boolean)
  return parts.length ? <p className="home-day">{parts.map((part, i) => <span key={part}>{i ? ' · ' : ''}<span>{part}</span></span>)}</p> : null
}

export default function Desk({ at, switcher }: { at?: DeskAt; switcher?: ReactNode }) {
  const [tab, setTab] = usePref<DeskTab>('desk-tab', 'notes')
  const [view, setView] = usePref<View>('desk-view', 'cards')
  const [order, setOrder] = usePref<Order>('desk-order', 'edited')
  const [trash, setTrash] = useState(false)
  const [wanted, setWanted] = useState('')
  const late = useDeferredValue(wanted)
  // What is shown: '' everything, #tag, or a group's name after /.
  const [filter, setFilter] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [most, setMost] = useState(60)
  const [gallery, setGallery] = useState(false)
  const [thrown, setThrown] = useState<string[]>([])
  // Searches kept to use again.
  const [searches, setSearches] = usePref<string[]>('desk-searches', [])
  const [jot] = usePref('jot-key', false)
  const notes = useNotes(trash)
  const last = useRef('')
  useEffect(() => {
    if (at?.tab) setTab(at.tab as DeskTab)
    if (at?.tag) { setFilter(`#${at.tag}`); setTrash(false) }
  }, [at]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let timer = 0
    const told = (e: Event) => { setThrown((e as CustomEvent<string[]>).detail); clearTimeout(timer); timer = window.setTimeout(() => setThrown([]), 7000) }
    window.addEventListener('sidepage:thrown', told)
    return () => { window.removeEventListener('sidepage:thrown', told); clearTimeout(timer) }
  }, [])

  const all = useMemo(() => notes ?? [], [notes])
  const due = useMemo(() => { const today = dayKey(); return all.filter(note => !note.meta.archived && note.tasks.all > note.tasks.done).flatMap(tasksOf).filter(task => !task.done && task.due && task.due <= today).length }, [all])
  const groups = useMemo(() => [...new Set(all.map(note => note.meta.group).filter((group): group is string => !!group))].sort((a, b) => a.localeCompare(b)), [all])
  const tags = useMemo(() => {
    const count = new Map<string, number>()
    for (const note of all) for (const tag of note.tags) count.set(tag, (count.get(tag) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [all])
  const kept = useMemo(() => all.filter(note => {
    if (trash) return true
    if (filter === '@away') return note.meta.archived
    if (note.meta.archived && !late.trim()) return false
    // A day of the journal has its own page; it is found here by search and by its tags.
    if (note.meta.day && !filter && !late.trim()) return false
    if (filter === '@books') return !!note.book
    if (filter === '@tasks') return note.tasks.all > note.tasks.done
    if (filter.startsWith('#')) return note.tags.some(tag => tag === filter.slice(1) || tag.startsWith(`${filter.slice(1)}/`))
    if (filter.startsWith('/')) return note.meta.group === filter.slice(1)
    return true
  }), [all, filter, trash, late])
  const found = useFound(kept, late)
  const shown = useMemo(() => {
    if (late.trim()) return found
    const by: Record<Order, (a: Note, b: Note) => number> = {
      edited: (a, b) => (b.meta.edited ?? 0) - (a.meta.edited ?? 0), made: (a, b) => (b.meta.made ?? 0) - (a.meta.made ?? 0),
      title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }), longest: (a, b) => b.words - a.words,
    }
    return [...found].sort((a, b) => Number(!!b.meta.pin) - Number(!!a.meta.pin) || by[order](a, b))
  }, [found, late, order])
  // One from a while ago, a different one each day, to meet again.
  const [turn, setTurn] = useState(0)
  const again = useMemo(() => {
    const old = all.filter(note => !note.meta.archived && !note.meta.day && note.words > 12 && Date.now() - (note.meta.edited ?? Date.now()) > 14 * 86_400_000)
    return old.length ? old[(Math.floor(Date.now() / 86_400_000) + turn) % old.length] : null
  }, [all, turn])

  const choose = useCallback((notebook: string, range?: boolean) => setChosen(old => {
    if (range && last.current) {
      const names = shown.map(note => note.notebook), [a, b] = [names.indexOf(last.current), names.indexOf(notebook)].sort((x, y) => x - y)
      if (a >= 0) return [...new Set([...old, ...names.slice(a, b + 1)])]
    }
    last.current = notebook
    return old.includes(notebook) ? old.filter(name => name !== notebook) : [...old, notebook]
  }), [shown])
  const start = async (template?: Template, body = '') => {
    setGallery(false)
    // The layout's own heading becomes the note's title, not said twice.
    if (template) body = body.replace(/^\s*#+ ([^\n]*)\n+/, (line, heading: string) => (heading.trim() === template.name ? '' : line))
    openNoteNow(await newNote(body, { ...(template && !template.own ? { icon: template.icon } : {}), ...(template ? { title: template.name } : {}), ...(filter.startsWith('/') ? { group: filter.slice(1) } : {}) }))
  }
  const more = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = more.current
    if (!el) return
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setMost(n => n + 60) }, { rootMargin: '600px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [shown.length, most, view])
  const picked = all.filter(note => chosen.includes(note.notebook))
  // Everything is only said to be shown when no kept search narrows it.
  const on = (id: string) => filter === id && !(id === '' && searches.includes(wanted.trim()))
  const chip = (id: string, label: ReactNode, name: string, count?: number) => <button key={id} className={on(id) ? 'chip on' : 'chip'} aria-pressed={on(id)} title={name} onClick={() => { setFilter(filter === id ? '' : id); setMost(60) }}>{label}{count !== undefined && <span>{count}</span>}</button>
  const greeting = { morning: 'Good morning', day: 'Good afternoon', evening: 'Good evening' }[partOfDay()]
  const page = (body: ReactNode) => <Suspense fallback={<p className="menu-note">Opening…</p>}>{body}</Suspense>

  return (
    <div className="desk" data-tab={tab} onKeyDown={e => { if (e.key === 'Escape' && chosen.length) { e.stopPropagation(); setChosen([]) } }}>
      <div className="desk-inner">
        <header className="home-top desk-top">
          <div>{switcher ?? <h1>{trash ? 'Trash' : greeting}</h1>}<Habit /></div>
          <div className="home-actions">
            <button className="soft" onClick={() => setGallery(true)} title="Start from a ready-made page"><LayoutTemplate size={18} aria-hidden /> <span>Layouts</span></button>
            <button className="primary" onClick={() => void start()}><Plus size={18} aria-hidden /> <span>New note</span></button>
          </div>
        </header>
        <nav className="desk-tabs" role="tablist" aria-label="Notes">
          {([['notes', 'Notes', NotebookPen], ['journal', 'Journal', Sparkles], ['tasks', 'To do', CheckSquare]] as const).map(([id, name, Icon]) => (
            <button key={id} role="tab" aria-selected={tab === id && !trash} className={tab === id && !trash ? 'on' : ''} onClick={() => { setTab(id); setTrash(false); setChosen([]) }}><Icon size={16} aria-hidden /><span>{name}</span>{id === 'tasks' && due > 0 && <b className="tab-count" title="Due today or before">{due}</b>}</button>
          ))}
          <span className="spacer" />
          <Menu quiet icon={Ellipsis} label="More for your notes">
            <button className="menu-item" onClick={() => { setTab('notes'); setTrash(!trash); setFilter(''); setChosen([]) }}><Trash2 size={16} aria-hidden /> <span>{trash ? 'Back to the notes' : 'Trash'}</span></button>
            <button className="menu-item" onClick={() => { setTab('notes'); setTrash(false); setFilter('@away') }}><Archive size={16} aria-hidden /> <span>Notes put away</span></button>
            <button className="menu-item" onClick={() => void exportNotes(all)}><FileDown size={16} aria-hidden /> <span>Save every note as Markdown</span></button>
            <button className="menu-item" onClick={() => window.dispatchEvent(new Event('sidepage:import-notes'))}><FileDown size={16} aria-hidden /> <span>Bring in notes from another app</span></button>
            {canBeside && <>
              <p className="menu-head">With other apps</p>
              <button className="menu-item" onClick={() => void goBeside(true)}><PanelRight size={16} aria-hidden /> <span>Beside other apps</span></button>
              <button className="menu-item" role="menuitemcheckbox" aria-checked={jot} title="Opens a quick note from whichever app is in front" onClick={() => void setJotKey(!jot).then(done => say(done ? (jot ? 'The key is off.' : `Press ${JOT_KEYS} in any app to catch a note.`) : 'Another app already uses that key.'))}><Zap size={16} aria-hidden /> <span>Catch notes from any app</span> <kbd>{JOT_KEYS}</kbd>{jot && <Check size={14} aria-hidden />}</button>
            </>}
          </Menu>
        </nav>

        {tab === 'journal' && !trash && page(<Journal notes={notes} />)}
        {tab === 'tasks' && !trash && page(<TaskList notes={notes} />)}
        {(tab === 'notes' || trash) && <>
          {!trash && <Capture />}
          {all.length > 0 && <div className="desk-bar">
            <label className="files-search"><Search size={15} aria-hidden /><input type="search" value={wanted} title={'Try "exact words", -without, #tag'} placeholder={`Search ${many(all.length, 'note')}`} onChange={e => { setWanted(e.target.value); setMost(60) }} />
              {wanted.trim() && <button className={searches.includes(wanted.trim()) ? 'tool on' : 'tool'} title={searches.includes(wanted.trim()) ? 'Forget this search' : 'Keep this search'} aria-label={searches.includes(wanted.trim()) ? 'Forget this search' : 'Keep this search'} onClick={() => setSearches(searches.includes(wanted.trim()) ? searches.filter(one => one !== wanted.trim()) : [...searches, wanted.trim()])}><BookmarkPlus size={16} aria-hidden /></button>}</label>
            {!trash && <>
              <div className="segment views" role="group" aria-label="How they are shown">
                {([['cards', 'Cards', LayoutGrid], ['list', 'List', List], ['board', 'Board', KanbanSquare]] as const).map(([id, name, Icon]) => <button key={id} className={view === id ? 'tool on' : 'tool'} title={name} aria-label={name} aria-pressed={view === id} onClick={() => setView(id)}><Icon size={17} aria-hidden /></button>)}
              </div>
              <select value={order} aria-label="Order of the notes" onChange={e => setOrder(e.target.value as Order)}>
                <option value="edited">Last written</option><option value="made">Newest</option><option value="title">By title</option><option value="longest">Longest</option>
              </select>
            </>}
          </div>}
          {!trash && all.length > 0 && <div className="chips desk-chips" role="group" aria-label="Show only">
            {chip('', 'All', 'Every note')}
            {all.some(note => note.book) && all.some(note => !note.book) && chip('@books', 'With a file', 'Notes beside a book or a file')}
            {all.some(note => note.tasks.all > note.tasks.done) && chip('@tasks', 'Something to do', 'Notes with boxes not ticked yet')}
            {filter === '@away' && chip('@away', 'Put away', 'Notes put away')}
            {searches.map(one => <button key={`?${one}`} className={wanted.trim() === one ? 'chip on' : 'chip'} aria-pressed={wanted.trim() === one} title={one} onClick={() => { setWanted(wanted.trim() === one ? '' : one); setMost(60) }}><Search size={13} aria-hidden /> <b className="note-name">{one}</b></button>)}
            {groups.map(group => chip(`/${group}`, <><FolderClosed size={13} aria-hidden /> <b className="note-name">{group}</b></>, group, all.filter(note => note.meta.group === group).length))}
            {tags.slice(0, 14).map(([tag, count]) => chip(`#${tag}`, <b className="note-name">#{tag}</b>, tag, count))}
            {tags.length > 14 && <Menu quiet icon={Tags} label="Every tag"><div className="menu-scroll">{tags.map(([tag, count]) => <button key={tag} className="menu-item" onClick={() => setFilter(`#${tag}`)}><span className="note-name">#{tag}</span> <small>{count}</small></button>)}</div></Menu>}
          </div>}

          {notes && !all.length && (trash
            ? <div className="desk-empty"><Trash2 size={28} aria-hidden /><h2>The trash is empty</h2><p>Notes you throw away wait here until you remove them yourself.</p></div>
            : <div className="desk-empty"><span className="desk-empty-art" aria-hidden><i>💡</i><i>📝</i><i>🌙</i></span><h2>A place for what you think</h2><p>Write anything above: an idea, a list, how today went. It is kept as you type, on this device, with or without a file open.</p>
                <div className="desk-starts">
                  <button className="soft" onClick={() => void journalDay().then(name => openNoteNow(name))}>🌤️ <span>Today’s journal</span></button>
                  <button className="soft" onClick={() => void start(undefined, '- [ ] ')}>✅ <span>A list</span></button>
                  <button className="soft" onClick={() => setGallery(true)}>✨ <span>A ready-made page</span></button>
                </div></div>)}
          {again && !wanted && !filter && !trash && view !== 'board' && (
            <section className="again" aria-label="Meet again">
              <span className="eyebrow">Meet again</span>
              <button className="again-note" onClick={() => openNoteNow(again.notebook)}><b className="note-name">{again.title}</b><span className="note-name">{again.preview.split('\n')[0]}</span></button>
              <button className="tool" title="Another one" aria-label="Another one" onClick={() => setTurn(turn + 1)}><Shuffle size={16} aria-hidden /></button>
            </section>
          )}
          {trash ? <div className="desk-list">{shown.map(note => (
              <div key={note.notebook} className="desk-row"><span className="row-main"><b className="note-name">{note.title}</b><small className="note-name">{note.preview.split('\n')[0]}</small></span>
                <button className="soft" onClick={() => void bringBack(note.notebook)}><Undo2 size={15} aria-hidden /> <span>Bring back</span></button>
                <RemoveForGood note={note} /></div>))}</div>
            : view === 'board' ? page(<Board notes={shown} />)
            : view === 'list' ? <div className="desk-list">{shown.slice(0, most).map(note => (
              <div key={note.notebook} className={chosen.includes(note.notebook) ? 'desk-row chosen' : 'desk-row'} data-colour={note.meta.colour}>
                <button className={chosen.includes(note.notebook) ? 'card-pick on' : 'card-pick'} aria-label="Choose" aria-pressed={chosen.includes(note.notebook)} onClick={e => choose(note.notebook, e.shiftKey)}><Check size={13} strokeWidth={3} aria-hidden /></button>
                <button className="row-main" onClick={() => openNoteNow(note.notebook)}><b className="note-name">{note.meta.icon ? `${note.meta.icon} ` : ''}{note.title}</b><small className="note-name">{note.preview.split('\n')[0]}</small></button>
                {note.meta.pin && <Pin size={13} aria-label="Pinned" />}
                {note.tasks.all > 0 && <small className="row-tasks">{note.tasks.done}/{note.tasks.all}</small>}
                <time>{when(note.meta.edited)}</time>
                <Menu quiet icon={Ellipsis} label="More for this note" wide><Actions notes={[note]} groups={groups} /></Menu>
              </div>))}</div>
            : <Columns>{shown.slice(0, most).map(note => ({ key: note.notebook, weight: weightOf(note), node: <Card note={note} groups={groups} chosen={chosen.includes(note.notebook)} choosing={chosen.length > 0} onChoose={range => choose(note.notebook, range)} onTag={tag => setFilter(`#${tag}`)} /> }))}</Columns>}
          {view !== 'board' && shown.length > most && <div ref={more} className="desk-more" />}
          {notes && all.length > 0 && !shown.length && <p className="menu-note desk-none">Nothing here matches.</p>}
        </>}
      </div>
      {picked.length > 0 && (
        <div className="desk-chosen" role="toolbar" aria-label="Chosen notes">
          <b>{many(picked.length, 'note')}</b>
          <button className="soft" onClick={() => setChosen(shown.map(note => note.notebook))}>All</button>
          <Menu quiet icon={Ellipsis} label="Do something with them" wide><Actions notes={picked} groups={groups} onDone={() => setChosen([])} /></Menu>
          <button className="tool" aria-label="Choose none" title="Choose none" onClick={() => setChosen([])}><X size={17} aria-hidden /></button>
        </div>
      )}
      {thrown.length > 0 && <div className="desk-chosen thrown" role="status"><span>{`${many(thrown.length, 'note')} in the trash`}</span><button className="soft" onClick={() => { for (const name of thrown) void bringBack(name); setThrown([]) }}>Bring back</button></div>}
      {gallery && <TemplateGallery onClose={() => setGallery(false)} onPick={(template, body) => void start(template, body)} />}
    </div>
  )
}
// Gone for good is asked twice, on the button itself.
function RemoveForGood({ note }: { note: Note }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const timer = setTimeout(() => setSure(false), 4000); return () => clearTimeout(timer) }, [sure])
  return <button className="soft danger" onClick={() => (sure ? void removeForGood(note.notebook) : setSure(true))}><Trash2 size={15} aria-hidden /> <span>{sure ? 'Remove for good?' : 'Remove'}</span></button>
}
