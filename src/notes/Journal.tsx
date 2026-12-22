import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, PenLine, Shuffle } from 'lucide-react'
import { dayFrom, dayKey, dayTitle, journalDay, journalName, openNoteNow, rewriteNote, setMeta, metaNow, type Note } from '../lib/notebooks'
import { FEELINGS, inWords, MOODS, PROMPTS, promptFor } from '../lib/noteTemplates'
import { MoodRow } from './NoteParts'
import { usePref } from '../lib/prefs'
import { uiLocale } from '../lib/language'
import { many } from '../lib/counts'

// A page for each day: how it felt, in one tap, and as many words as there are. The month shows the days by their mood;
// the year, at a glance, is a row of small squares, as the "year in pixels" paper journals draw it.
const mondayFirst = (date: Date) => (date.getDay() + 6) % 7
export default function Journal({ notes }: { notes: Note[] | null }) {
  const today = dayKey()
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [turn, setTurn] = useState(0)
  const [showYear, setShowYear] = usePref('journal-year', false)
  const days = useMemo(() => new Map((notes ?? []).filter(note => note.meta.day).map(note => [note.meta.day!, note])), [notes])
  const mine = days.get(today)
  const meta = metaNow(journalName(today))
  const list = [...days.values()].sort((a, b) => b.meta.day!.localeCompare(a.meta.day!))
  const open = (day: string) => void journalDay(day).then(name => openNoteNow(name))
  const change = (what: Parameters<typeof setMeta>[1]) => void journalDay(today).then(name => setMeta(name, what))
  const question = promptFor(meta.mood, turn)
  const answer = () => void journalDay(today).then(async name => { await rewriteNote(name, text => (text.includes(question) ? text : `${text.trimEnd()}${text.trim() ? '\n\n' : ''}**${question}**\n\n`)); openNoteNow(name) })

  const cells = useMemo(() => {
    const first = new Date(month), before = mondayFirst(first), length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return [...Array.from({ length: before }, () => ''), ...Array.from({ length }, (_, n) => dayKey(new Date(month.getFullYear(), month.getMonth(), n + 1)))]
  }, [month])
  const week = Array.from({ length: 7 }, (_, n) => new Date(2024, 0, 1 + n).toLocaleDateString(uiLocale(), { weekday: 'narrow' }))
  const past = list.filter(note => note.meta.day !== today && note.meta.day!.slice(5) === today.slice(5))
  // What the moods say, once there are enough of them to say something.
  const felt = list.filter(note => note.meta.mood !== undefined)
  const facts = useMemo(() => {
    if (felt.length < 7) return null
    const by = Array.from({ length: 7 }, () => [] as number[]), feelings = new Map<string, number>()
    for (const note of felt) { by[mondayFirst(dayFrom(note.meta.day!))].push(note.meta.mood!); for (const name of note.meta.feelings ?? []) feelings.set(name, (feelings.get(name) ?? 0) + 1) }
    const mean = by.map(moods => (moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : -1))
    const best = mean.indexOf(Math.max(...mean))
    return { best: new Date(2024, 0, 1 + best).toLocaleDateString(uiLocale(), { weekday: 'long' }), often: [...feelings].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => inWords(FEELINGS.find(found => found[0] === name) ?? [name, name])) }
  }, [felt])
  const year = useMemo(() => { const now = new Date(); return Array.from({ length: 365 }, (_, n) => { const date = new Date(now); date.setDate(date.getDate() - 364 + n); return dayKey(date) }) }, [])
  const colourOf = (day: string) => { const mood = days.get(day)?.meta.mood; return mood === undefined ? undefined : MOODS[mood].colour }
  const spare = 6 - ((cells.length - 1) % 7)

  return (
    <div className="journal">
      <section className="today" style={{ '--mood': meta.mood === undefined ? 'transparent' : MOODS[meta.mood].colour } as React.CSSProperties}>
        <span className="eyebrow">Today</span>
        <h2 className="note-name">{dayTitle(today)}</h2>
        <p className="today-ask">How does it feel?</p>
        <MoodRow meta={meta} onChange={change} />
        <div className="today-question"><q className="note-name">{question}</q><button className="tool" title="Another question" aria-label="Another question" onClick={() => setTurn(turn + 1)}><Shuffle size={16} aria-hidden /></button></div>
        <div className="today-go"><button className="primary" onClick={() => open(today)}><PenLine size={16} aria-hidden /> <span>{mine?.words ? 'Go on writing' : 'Write about today'}</span></button><button className="soft" onClick={answer}>Answer the question</button></div>
        {!!mine?.words && <p className="today-so-far note-name">{mine.text.replace(/[*_#>`[\]]/g, '').trim().slice(0, 220)}</p>}
      </section>
      <section className="month" aria-label="Days of the month">
        <header><button className="tool" aria-label="The month before" title="The month before" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={17} aria-hidden /></button>
          <b className="note-name">{month.toLocaleDateString(uiLocale(), { month: 'long', year: 'numeric' })}</b>
          <button className="tool" aria-label="The month after" title="The month after" disabled={dayKey(month).slice(0, 7) >= today.slice(0, 7)} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={17} aria-hidden /></button></header>
        <div className="cal-grid">
          {week.map((name, i) => <small key={i} className="note-name" aria-hidden>{name}</small>)}
          {[...cells, ...Array.from({ length: spare }, () => '')].map((day, i) => day
            ? <button key={day} disabled={day > today} className={['cal-day', day === today && 'today-day', days.get(day)?.words && 'written'].filter(Boolean).join(' ')} style={{ '--mood': colourOf(day) } as React.CSSProperties} data-felt={colourOf(day) ? '' : undefined} title={dayTitle(day)} onClick={() => open(day)}>{Number(day.slice(8))}</button>
            : <span key={`e${i}`} />)}
        </div>
        <button className="menu-link" aria-expanded={showYear} onClick={() => setShowYear(!showYear)}>{showYear ? 'Hide the year' : 'The whole year'}</button>
      </section>
      {showYear && <section className="year" aria-label="The last twelve months"><div className="year-grid">{year.map(day => <button key={day} tabIndex={-1} style={{ '--mood': colourOf(day) } as React.CSSProperties} className={days.has(day) ? 'on' : ''} title={dayTitle(day)} onClick={() => open(day)} />)}</div>
        <p className="year-key">{MOODS.map(mood => <span key={mood.face}><i style={{ background: mood.colour }} /><span className="note-name">{inWords(mood.name)}</span></span>)}</p></section>}
      {facts && <section className="felt"><span className="eyebrow">What your days say</span>
        <p>{`You tend to feel best on: ${facts.best}`}</p>{facts.often.length > 0 && <p>{`You felt most often: ${facts.often.join(', ')}`}</p>}</section>}
      {past.length > 0 && <section className="on-this-day"><span className="eyebrow">On this day</span>{past.map(note => <Entry key={note.notebook} note={note} />)}</section>}
      {list.some(note => note.meta.day !== today) && <section className="entries"><h2 className="shelf-title">{many(list.length, 'day')}</h2>{list.filter(note => note.meta.day !== today).slice(0, 120).map(note => <Entry key={note.notebook} note={note} />)}</section>}
      {!list.length && notes && <p className="menu-note journal-hint">{`${Object.values(PROMPTS).reduce((n, all) => n + all.length, 0)} questions wait here for days when nothing comes. Only you can read this: it stays on this device.`}</p>}
    </div>
  )
}
const Entry = ({ note }: { note: Note }) => (
  <button className="entry" style={{ '--mood': note.meta.mood === undefined ? undefined : MOODS[note.meta.mood].colour } as React.CSSProperties} onClick={() => openNoteNow(note.notebook)}>
    <span className="entry-face" aria-hidden>{note.meta.mood === undefined ? '·' : MOODS[note.meta.mood].face}</span>
    <span className="row-main"><b className="note-name">{note.title}</b><small className="note-name">{note.text.replace(/[*_#>`[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180)}</small></span>
  </button>
)
