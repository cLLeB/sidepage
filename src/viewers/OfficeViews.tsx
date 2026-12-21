import { uiLocale } from '../lib/language'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChartGantt, FileText, ListTree, Lock, Minus, Plus, StickyNote } from 'lucide-react'
import { many } from '../lib/counts'
import { Aside, WithAside, useAsideOpen } from './Aside'
import { Tool } from '../ui'
import { Frame } from './MoreViews'
import { GridTools } from './Takeaway'
import { addonProblem } from '../lib/addons'
import { baseName, sendQuote } from '../lib/platform'
import type { NoteSection } from '../lib/onenote'
import type { Plan } from '../lib/office'

// ── OneNote (.one, .onepkg): the section's pages in a list, and the page being read, as OneNote lays them out ──
const PAPER = `<style>html{background:#fff}body{font:15px/1.5 Calibri,'Segoe UI',system-ui,sans-serif;color:#1c1c1f;margin:0;padding:28px 32px 60px;max-width:60rem;overflow-wrap:anywhere}p{margin:0 0 2px;min-height:1.2em}h1,h2,h3,h4,h5,h6{margin:14px 0 4px;font-weight:600;line-height:1.3}h1{font-size:1.5em}h2{font-size:1.25em}h3{font-size:1.1em}header{margin-bottom:20px;padding-bottom:10px;border-bottom:1px solid #e3e4e8}header>:first-child{font-size:1.7em!important;line-height:1.25}header :nth-child(n+2){color:#62636b!important}section{margin-bottom:20px}table{border-collapse:collapse;margin:6px 0}td{border:1px solid #c9ccd3;padding:4px 8px;vertical-align:top}img{max-width:100%;height:auto;margin:4px 0}.deeper{padding-left:26px}.item{display:list-item;list-style:disc;margin-left:24px}.numbered{list-style:decimal}.quiet{color:#62636b}.file{display:inline-block;padding:6px 12px;border:1px solid #d9dbe0;border-radius:8px}a{color:#0b57d0}</style>`
export function NotebookView({ file }: { file: File }) {
  const [sections, setSections] = useState<NoteSection[] | null>(null)
  const [state, setState] = useState('Opening the notebook…')
  const [locked, setLocked] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState<[number, number]>([0, 0])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useAsideOpen('onenote', true)
  const load = async (given?: string) => {
    const { readNotebook, NeedsPassword } = await import('../lib/onenote')
    try {
      const found = (await readNotebook(new Uint8Array(await file.arrayBuffer()), file.name, given)).filter(s => s.pages.length || s.locked)
      if (given && found.some(s => s.locked)) { setLocked('That password did not open it.'); return }
      setSections(found); setShown([Math.max(0, found.findIndex(s => s.pages.length)), 0]); setLocked(''); setState(found.length ? '' : 'There are no pages in this section.')
      if (found.length && !found.some(s => s.pages.length)) setLocked('This section is locked with a password.')
    } catch (error) { if (error instanceof NeedsPassword) { setLocked(error.message); setState('') } else setState(`This section could not be opened. ${addonProblem(error)}`) }
  }
  useEffect(() => { setSections(null); setState('Opening the notebook…'); void load() }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  const page = sections?.[shown[0]]?.pages[shown[1]]
  const plain = (html: string) => new DOMParser().parseFromString(html.replace(/<\/(p|h\d|div|tr|section)>|<br>/g, '$&\n'), 'text/html').body.textContent?.replace(/\n{3,}/g, '\n\n').trim() ?? ''
  const wanted = query.trim().toLowerCase()
  const html = useMemo(() => page ? `<!doctype html><meta charset="utf-8"><base target="_blank">${PAPER}${page.html}` : '', [page])
  if (locked) return (
    <Frame state={state}>
      <form className="unlock" onSubmit={e => { e.preventDefault(); if (password) void load(password) }}>
        <Lock size={28} strokeWidth={1.5} /><p>{locked}</p>
        <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" aria-label="Password" />
        <button type="submit" disabled={!password}>Open</button>
        {page && <button type="button" onClick={() => setLocked('')}>Back</button>}
      </form>
    </Frame>
  )
  return (
    <Frame state={state} bar={page && <>
      <span className="file-facts"><b>{page.title}</b><span>{sections!.length > 1 ? sections![shown[0]].name : baseName(file.name)}</span></span>
      <span className="grow" />
      <Tool quiet icon={StickyNote} label="Into notes" hint="The words of this page, into your notes" onClick={() => sendQuote({ text: plain(page.html), source: `${baseName(file.name)}, ${page.title}`, book: file.name })} />
      <Tool quiet icon={ListTree} label="Pages" on={open} onClick={() => setOpen(!open)} />
    </>}>
      {page && <WithAside>
        <div className="aside-main"><iframe key={shown.join()} className="small-page" title={page.title} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={html} /></div>
        <Aside id="onenote" start title="Pages" open={open} onClose={() => setOpen(false)}>
          <input className="chm-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the pages" aria-label="Search the pages" />
          <nav className="chm-topics">{sections!.map((section, s) => <div key={s}>
            {sections!.length > 1 && <p className="menu-head section-name">{section.name}</p>}
            {section.locked && <button className="data-node" onClick={() => { setPassword(''); setLocked('This section is locked with a password.') }}><Lock size={14} /><span>Locked: open with its password</span></button>}
            {section.pages.map((p, i) => (!wanted || p.title.toLowerCase().includes(wanted) || p.html.replace(/src="[^"]*"|<[^>]+>/g, ' ').toLowerCase().includes(wanted)) &&
              <button key={i} className={`data-node${s === shown[0] && i === shown[1] ? ' on' : ''}`} style={{ paddingLeft: 10 + (Math.min(3, p.level) - 1) * 16 }} onClick={() => setShown([s, i])}><FileText size={14} /><span className="data-node-name">{p.title}</span></button>)}
          </div>)}</nav>
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Microsoft Project (.mpp): the tasks in a table, and beside each its bar on the calendar ──
const DAY = 86400000
const SCALES = [4, 8, 16, 28, 44]
const short = (d: Date | null) => d ? d.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', year: '2-digit' }) : ''
const lasting = (minutes: number) => minutes ? `${+(minutes / 480).toFixed(2)} ${minutes / 480 === 1 ? 'day' : 'days'}` : '0 days'
export function ProjectView({ file }: { file: File }) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [state, setState] = useState('Opening the plan…')
  const [scale, setScale] = useState(2)
  const [folded, setFolded] = useState<Set<number>>(new Set())
  const [chart, setChart] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let gone = false
    setPlan(null); setFolded(new Set()); setState('Opening the plan…')
    void (async () => {
      const { openStreams, readPlan } = await import('../lib/office')
      const read = readPlan(await openStreams(new Uint8Array(await file.arrayBuffer())))
      if (gone) return
      const days = read.from && read.to ? (read.to.getTime() - read.from.getTime()) / DAY : 0
      // A short plan opens close up, a long one from further off, as Project itself does.
      setScale(days < 20 ? 4 : days < 45 ? 3 : days < 120 ? 2 : days < 365 ? 1 : 0)
      setPlan(read); setState(read.tasks.length ? '' : read.people.length ? `There are no tasks in this plan, only its people: ${read.people.join(', ')}.` : 'There are no tasks in this plan.')
    })().catch(error => { if (!gone) setState(`This plan could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  const rows = useMemo(() => {
    let under = Infinity
    return (plan?.tasks ?? []).filter(task => { if (task.level > under) return false; under = folded.has(task.id) ? task.level : Infinity; return true })
  }, [plan, folded])
  if (!plan?.tasks.length) return <Frame state={state}><span /></Frame>
  const wide = SCALES[scale], from = new Date((plan.from ?? new Date()).getTime() - 2 * DAY)
  from.setHours(0, 0, 0, 0)
  const days = Math.min(8000, Math.ceil(((plan.to ?? from).getTime() - from.getTime()) / DAY) + 4), x = (d: Date) => (d.getTime() - from.getTime()) / DAY * wide
  const day = (n: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + n)
  // Months along the top; under them days when there is room, else the Mondays.
  const months: { at: number; name: string }[] = [], marks: { at: number; name: string }[] = []
  for (let n = 0; n < days; n++) {
    const d = day(n)
    if (!n || d.getDate() === 1) months.push({ at: n, name: d.toLocaleDateString(uiLocale(), { month: wide < 8 ? 'short' : 'long', year: 'numeric' }) })
    if (wide >= 28 || (wide >= 8 && d.getDay() === 1)) marks.push({ at: n, name: String(d.getDate()) })
  }
  const today = x(new Date()), HEADS = ['Task', 'Length', 'Starts', 'Ends', 'Done', 'Who', 'Notes']
  const cell = (r: number, c: number) => { const t = plan.tasks[r]; return [`${'  '.repeat(t.level - 1)}${t.name}`, lasting(t.minutes), t.start?.toLocaleString(uiLocale()) ?? '', t.finish?.toLocaleString(uiLocale()) ?? '', `${t.done}%`, t.who.join(', '), t.notes][c] }
  const fold = (id: number) => setFolded(f => { const next = new Set(f); if (!next.delete(id)) next.add(id); return next })
  return (
    <Frame state={state} bar={<>
      <span className="file-facts"><b>{baseName(file.name)}</b><span>{`${many(plan.tasks.length, 'task')} · ${short(plan.from)} to ${short(plan.to)}`}</span></span>
      <span className="grow" />
      <GridTools file={file} heads={HEADS} rows={plan.tasks.length} cell={cell} />
      <Tool quiet icon={ChartGantt} label="Timeline" on={chart} onClick={() => setChart(!chart)} />
      {chart && <Tool quiet icon={Minus} label="Further off" disabled={!scale} onClick={() => setScale(scale - 1)} />}
      {chart && <Tool quiet icon={Plus} label="Closer" disabled={scale === SCALES.length - 1} onClick={() => setScale(scale + 1)} />}
    </>}>
      <div className={`gantt${chart ? ' with-chart' : ''}`} ref={scroller}>
        <div className="gantt-table" role="table">
          <div className="gantt-head" role="row">{HEADS.slice(0, 6).map(h => <span key={h}>{h}</span>)}</div>
          {rows.map(task => (
            <div key={task.id} className={`gantt-row${task.summary ? ' summary' : ''}`} role="row" title={task.notes || undefined}>
              <span className="gantt-name" style={{ paddingLeft: 10 + (task.level - 1) * 16 }}>
                {task.summary ? <button aria-expanded={!folded.has(task.id)} aria-label={folded.has(task.id) ? 'Unfold' : 'Fold'} onClick={() => fold(task.id)}>{folded.has(task.id) ? '▸' : '▾'}</button> : <i />}
                <b>{task.name || 'Untitled'}</b>
              </span>
              <span>{lasting(task.minutes)}</span><span>{short(task.start)}</span><span>{short(task.finish)}</span><span>{task.done}%</span><span>{task.who.join(', ')}</span>
            </div>
          ))}
        </div>
        {chart && <div className="gantt-chart" style={{ width: days * wide }} aria-hidden="true">
          <div className="gantt-head">{months.map(m => <em key={m.at} style={{ left: m.at * wide }}>{m.name}</em>)}{marks.map(m => <small key={m.at} style={{ left: m.at * wide, width: wide >= 28 ? wide : undefined }}>{m.name}</small>)}</div>
          {wide >= 8 && <div className="gantt-weekends" style={{ backgroundSize: `${7 * wide}px 100%`, backgroundPositionX: ((6 - from.getDay()) % 7) * wide, ['--day' as string]: `${wide}px` }} />}
          {today > 0 && today < days * wide && <div className="gantt-today" style={{ left: today }} />}
          {rows.map(task => <div key={task.id} className="gantt-row">
            {task.start && (task.milestone
              ? <i className="gantt-stone" style={{ left: x(task.start) }} />
              : <i className={`gantt-bar${task.summary ? ' summary' : ''}`} style={{ left: x(task.start), width: Math.max(3, x(task.finish ?? task.start) - x(task.start)) }}><s style={{ width: `${task.done}%` }} /></i>)}
            {task.start && !task.summary && <span style={{ left: x(task.finish ?? task.start) + 10 }}>{task.who.join(', ')}</span>}
          </div>)}
        </div>}
      </div>
    </Frame>
  )
}
