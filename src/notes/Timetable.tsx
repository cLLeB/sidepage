import { useMemo, useState } from 'react'
import { CalendarPlus, Image as ImageIcon, Plus, Trash2 } from 'lucide-react'
import { usePref } from '../lib/prefs'
import { beside, clock, COLOURS, dayName, daysOf, drawWeek, hoursOf, minutes, right, today, weekCalendar, type Lesson } from '../lib/timetable'
import { pictureBytes } from '../lib/pictures'
import { saveFileAs } from '../lib/platform'
import { dayKey } from '../lib/notebooks'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

const fresh = (id: number, like?: Lesson): Lesson => ({ id, name: '', day: like?.day ?? 0, from: like?.to ?? '08:00', to: like ? `${String(Math.min(23, Math.floor((minutes(like.to) + 60) / 60))).padStart(2, '0')}:${String(minutes(like.to) % 60).padStart(2, '0')}` : '09:00', place: '', colour: COLOURS[0] })

// The week's lessons (lib/timetable.ts): a click on one changes it, a click on an empty hour adds one there.
export default function Timetable({ onClose }: { onClose(): void }) {
  const [lessons, setLessons] = usePref<Lesson[]>('timetable', [])
  const [title, setTitle] = usePref('timetable-title', '')
  const [draft, setDraft] = useState<Lesson | null>(null)
  const [term, setTerm] = useState(() => { const last = new Date(); last.setDate(last.getDate() + 98); return { first: dayKey(), last: dayKey(last) } })
  const [dated, setDated] = useState(false)
  const [said, setSaid] = useState('')
  const days = daysOf(lessons), [from, to] = hoursOf(lessons), places = useMemo(() => beside(lessons), [lessons]), now = today()
  const put = () => {
    if (!draft || !right(draft)) return
    // The same name keeps its colour: a new one takes the next.
    const like = lessons.find(l => l.id !== draft.id && l.name.trim().toLowerCase() === draft.name.trim().toLowerCase()), known = lessons.some(l => l.id === draft.id)
    const made = known ? draft : { ...draft, colour: like?.colour ?? COLOURS[new Set(lessons.map(l => l.name.trim().toLowerCase())).size % COLOURS.length] }
    setLessons([...lessons.filter(l => l.id !== draft.id), made]); setDraft(null)
  }
  const next = () => Math.max(0, ...lessons.map(l => l.id)) + 1
  const work = async (job: () => Promise<string>) => { try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } }
  const name = title.trim() || 'Timetable'
  const picture = () => void work(async () => { await saveFileAs(`${name}.png`, await pictureBytes(drawWeek(lessons, title), 'png')); return 'Saved.' })
  const calendar = () => void work(async () => { await saveFileAs(`${name}.ics`, new TextEncoder().encode(await weekCalendar(lessons, term.first, term.last))); setDated(false); return 'Saved. Open it to add the lessons to your calendar.' })
  return (
    <ToolSheet wide name="Timetable" said={said} onClose={onClose} actions={<>
      {lessons.length > 0 && <button className="soft" onClick={() => setDated(!dated)}><CalendarPlus size={16} aria-hidden /> Into my calendar</button>}
      {lessons.length > 0 && <button className="soft" onClick={picture}><ImageIcon size={16} aria-hidden /> Save to print</button>}
      <button className="primary" onClick={() => { setSaid(''); setDraft(fresh(next(), lessons.at(-1))) }}><Plus size={16} aria-hidden /> Add a lesson</button>
    </>}>
      <input className="week-title" aria-label="Title" placeholder="My timetable" value={title} onChange={e => setTitle(e.target.value)} />
      <div className="week" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(0, 1fr))` }}>
        <span />{days.map(day => <b key={day} className={day === now ? 'now' : undefined}>{dayName(day, 'short')}</b>)}
        <div className="week-hours" style={{ height: (to - from) * 46 }}>{Array.from({ length: to - from }, (_, i) => <small key={i} style={{ top: i * 46 }}>{clock((from + i) * 60)}</small>)}</div>
        {days.map(day => <div key={day} className="week-day" style={{ height: (to - from) * 46 }} onClick={e => { if (e.target !== e.currentTarget) return; const hour = from + Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / 46); setDraft({ ...fresh(next()), day, from: `${String(hour).padStart(2, '0')}:00`, to: `${String(Math.min(23, hour + 1)).padStart(2, '0')}:00` }) }}>
          {lessons.filter(l => l.day === day).map(lesson => { const { at, of } = places.get(lesson.id)!; return <button key={lesson.id} translate="no" title={`${lesson.name} · ${clock(minutes(lesson.from))} – ${clock(minutes(lesson.to))}${lesson.place ? ` · ${lesson.place}` : ''}`} style={{ top: (minutes(lesson.from) / 60 - from) * 46, height: (minutes(lesson.to) - minutes(lesson.from)) / 60 * 46 - 2, left: `${at / of * 100}%`, width: `${100 / of}%`, background: lesson.colour }} onClick={() => setDraft(lesson)}><b>{lesson.name}</b><small>{lesson.place || clock(minutes(lesson.from))}</small></button> })}
        </div>)}
      </div>
      {draft && <form className="week-form" onSubmit={e => { e.preventDefault(); put() }}>
        <div className="tool-row">
          <label style={{ flexGrow: 2 }}>Lesson<input autoFocus value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label>Room<input value={draft.place} onChange={e => setDraft({ ...draft, place: e.target.value })} /></label>
        </div>
        <div className="tool-row">
          <label>Day<select value={draft.day} onChange={e => setDraft({ ...draft, day: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map(day => <option key={day} value={day}>{dayName(day)}</option>)}</select></label>
          <label>From<input type="time" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label>
          <label>To<input type="time" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} /></label>
        </div>
        <div className="week-colours" role="group" aria-label="Colour">{lessons.some(l => l.id === draft.id) && COLOURS.map(c => <button type="button" key={c} aria-label={c} className={draft.colour === c ? 'on' : undefined} style={{ background: c }} onClick={() => setDraft({ ...draft, colour: c })} />)}</div>
        <div className="shrink-go">
          {lessons.some(l => l.id === draft.id) && <button type="button" className="soft" onClick={() => { setLessons(lessons.filter(l => l.id !== draft.id)); setDraft(null) }}><Trash2 size={15} aria-hidden /> Remove</button>}
          <button type="button" className="soft" onClick={() => setDraft(null)}>Cancel</button>
          <button className="primary" disabled={!right(draft)}>Put it in</button>
        </div>
      </form>}
      {dated && <div className="tool-row"><label>From<input type="date" value={term.first} onChange={e => setTerm({ ...term, first: e.target.value })} /></label><label>Until<input type="date" value={term.last} min={term.first} onChange={e => setTerm({ ...term, last: e.target.value })} /></label><button className="soft" disabled={!term.first || !term.last || term.last < term.first} onClick={calendar}>Save for the calendar</button></div>}
    </ToolSheet>
  )
}
