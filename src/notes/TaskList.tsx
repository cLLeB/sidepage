import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, CalendarPlus, Check, Ellipsis, Flag, NotebookPen, Repeat, Trash2 } from 'lucide-react'
import { Menu } from '../ui'
import { saveFileAs } from '../lib/platform'
import { addToNote, dayKey, noteList, openNoteNow, setMeta, type Note } from '../lib/notebooks'
import { dateFrom, dropTask, sayDay, setDue, setEvery, setWeight, taskLine, tasksAsCalendar, tasksOf, tick, WEIGHTS, type Task } from '../lib/tasks'
import { usePref } from '../lib/prefs'
import { uiLanguage } from '../lib/language'

// Everything to do, from every note, in the order it is due. Ticking one here ticks it in its note.
const LIST = 'To do'
const ahead = (n: number) => { const date = new Date(); date.setDate(date.getDate() + n); return dayKey(date) }
// "Call the bank tomorrow", "read chapter 4 in 3 days": the day at the end is taken as its date.
const DAY_WORDS = /\s+(?:(?:on|by|for|le|pour|avant)\s+)?((?:next\s+)?(?:today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|aujourd[’']hui|demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?|(?:in|dans)\s+\d+\s+(?:days?|weeks?|months?|jours?|semaines?|mois)|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|fév|avr|mai|juin|juil|août|déc)\p{L}*)$/iu

function Line({ task }: { task: Task }) {
  // The tick is seen before the list moves on.
  const [closing, setClosing] = useState(false)
  const done = task.done !== closing
  const late = !task.done && !!task.due && task.due < dayKey()
  const set = (work: Promise<void>) => void work
  return (
    <li className={['task', done && 'done', closing && 'closing', late && 'late'].filter(Boolean).join(' ')} data-weight={task.weight}>
      <button className={done ? 'box-tick on' : 'box-tick'} role="checkbox" aria-checked={done} aria-label={task.text} onClick={() => { if (closing) return; setClosing(true); navigator.vibrate?.(6); setTimeout(() => void tick(task).finally(() => setClosing(false)), task.done ? 0 : 420) }}><Check size={13} strokeWidth={3} aria-hidden /></button>
      <button className="task-main" onClick={() => openNoteNow(task.note)}>
        <span className="note-name">{task.text}</span>
        <small>
          {task.due && <span className={late ? 'task-day late' : 'task-day'}><CalendarDays size={12} aria-hidden /> <span className="note-name">{sayDay(task.due)}</span></span>}
          {task.every && <span className="task-day"><Repeat size={12} aria-hidden /> <span>{task.every}</span></span>}
          <span className="note-name">{task.noteTitle}</span>
        </small>
      </button>
      {WEIGHTS[task.weight][0] && <span className="task-weight" title={WEIGHTS[task.weight][1]}>{WEIGHTS[task.weight][0]}</span>}
      <Menu quiet icon={Ellipsis} label="More for this task">
        <p className="menu-head"><CalendarDays size={12} aria-hidden /> When</p>
        {[0, 1, 2, 7].map(n => <button key={n} className={task.due === ahead(n) ? 'menu-item on' : 'menu-item'} onClick={() => set(setDue(task, ahead(n)))}><span className="note-name">{n === 7 ? (uiLanguage() === 'fr' ? 'Dans une semaine' : 'In a week') : sayDay(ahead(n))}</span></button>)}
        <label className="menu-row stay">Another day<input type="date" value={task.due ?? ''} onChange={e => { if (e.target.value) set(setDue(task, e.target.value)) }} /></label>
        {task.due && <button className="menu-item" onClick={() => set(setDue(task, null))}>No date</button>}
        <p className="menu-head"><Flag size={12} aria-hidden /> How pressing</p>
        <div className="menu-line">{Object.entries(WEIGHTS).map(([weight, [sign, name]]) => <button key={weight} className={task.weight === Number(weight) ? 'weight on' : 'weight'} title={name} aria-label={name} onClick={() => set(setWeight(task, Number(weight)))}>{sign || '·'}</button>)}</div>
        <p className="menu-head"><Repeat size={12} aria-hidden /> Comes back</p>
        <select value={task.every ?? ''} aria-label="Comes back" onChange={e => set(setEvery(task, e.target.value || null))}>
          {['', 'every day', 'every weekday', 'every week', 'every 2 weeks', 'every month', 'every year', ...(task.every && !['every day', 'every weekday', 'every week', 'every 2 weeks', 'every month', 'every year'].includes(task.every) ? [task.every] : [])].map(every => <option key={every} value={every}>{every || 'Never'}</option>)}
        </select>
        <button className="menu-item danger" onClick={() => set(dropTask(task))}><Trash2 size={15} aria-hidden /> <span>Take it out of the note</span></button>
      </Menu>
    </li>
  )
}

export default function TaskList({ notes }: { notes: Note[] | null }) {
  const [text, setText] = useState('')
  const [showDone, setShowDone] = usePref('tasks-done', false)
  const all = useMemo(() => (notes ?? []).filter(note => !note.meta.archived).flatMap(note => (note.tasks.all ? tasksOf(note) : [])), [notes])
  const open = all.filter(task => !task.done)
  const today = dayKey(), week = ahead(7)
  const parts: [string, Task[]][] = [
    ['Overdue', open.filter(task => task.due && task.due < today)], ['Today', open.filter(task => task.due === today)],
    ['The next seven days', open.filter(task => task.due && task.due > today && task.due <= week)], ['Later', open.filter(task => task.due && task.due > week)],
    ['Whenever', open.filter(task => !task.due)],
  ]
  for (const [, list] of parts) list.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.weight - b.weight)
  const finished = all.filter(task => task.done).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
  const doneToday = finished.filter(task => task.finished === today).length, dueToday = parts[0][1].length + parts[1][1].length
  // The last thing due today just done: a small moment for it.
  const before = useRef(-1)
  const [clear, setClear] = useState(false)
  useEffect(() => { if (before.current > 0 && dueToday === 0) { setClear(true); const timer = setTimeout(() => setClear(false), 3200); before.current = dueToday; return () => clearTimeout(timer) } if (notes) before.current = dueToday }, [dueToday, notes])
  const add = async () => {
    const said = text.trim()
    if (!said) return
    setText('')
    const word = said.match(DAY_WORDS)
    const due = word ? await dateFrom(word[1]) : null
    if (!(await noteList())[LIST]) await setMeta(LIST, { free: true, title: uiLanguage() === 'fr' ? 'À faire' : 'To do', icon: '✅', made: Date.now() })
    await addToNote(LIST, taskLine(due ? said.slice(0, -word![0].length) : said, due))
  }
  return (
    <section className="tasks">
      <form className="capture open one-line" onSubmit={e => { e.preventDefault(); void add() }}>
        <input value={text} placeholder="Something to do, and when: “Call the bank tomorrow”" aria-label="Something to do" onChange={e => setText(e.target.value)} />
        <button className="primary" disabled={!text.trim()}>Add</button>
      </form>
      {all.length > 0 && <div className="tasks-top">
        <span className="tasks-ring" style={{ '--done': `${360 * (doneToday / Math.max(1, doneToday + dueToday))}deg` } as React.CSSProperties} aria-hidden />
        <p>{dueToday ? `${doneToday} done today, ${dueToday} to go` : doneToday ? `${doneToday} done today. Nothing else is due.` : 'Nothing is due today.'}</p>
        <span className="spacer" />
        {open.some(task => task.due) && <button className="soft" title="Your dates in any calendar app" onClick={() => void saveFileAs('Sidepage to do.ics', new TextEncoder().encode(tasksAsCalendar(open)))}><CalendarPlus size={16} aria-hidden /> <span>Calendar</span></button>}
      </div>}
      {clear && <p className="all-clear" role="status">🌿 <span>All clear for today.</span></p>}
      {parts.filter(([, list]) => list.length).map(([name, list]) => (
        <div key={name} className={name === 'Overdue' ? 'task-part late' : 'task-part'}><h2><span>{name}</span> <small>{list.length}</small></h2><ul>{list.map(task => <Line key={`${task.note}|${task.line}|${task.raw}`} task={task} />)}</ul></div>
      ))}
      {finished.length > 0 && <div className="task-part">
        <button className="task-done-switch" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide what is done' : `Show what is done (${finished.length})`}</button>
        {showDone && <ul>{finished.slice(0, 200).map(task => <Line key={`${task.note}|${task.line}|${task.raw}`} task={task} />)}</ul>}
      </div>}
      {notes && !all.length && <div className="desk-empty"><NotebookPen size={28} aria-hidden /><h2>Nothing to do yet</h2><p>Add something above, or tick boxes into any note: every one of them is gathered here, whichever note it is in.</p></div>}
    </section>
  )
}
