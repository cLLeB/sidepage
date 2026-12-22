import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CloudOff, Eraser, Pin, Search, SmilePlus, Star, Target, Trash2, Undo2, Waypoints, X } from 'lucide-react'
import { Connections, useConnectionCount } from './Connections'
import { sheetNow } from '../ui'
import { uiLanguage, uiLocale } from '../lib/language'
import { dayTitle, readFacts, setMeta, useNotesVersion, metaNow, type Meta } from '../lib/notebooks'
import { dropTemplate, fillIn, FEELINGS, inWords, MOODS, templates, type Template } from '../lib/noteTemplates'
import { textStats } from '../lib/noteTools'
import { addon, fromNpm } from '../lib/addons'
import { many } from '../lib/counts'

// The parts round the writing in a note: what opens as you type, the head and the foot of the page, the gallery of layouts,
// the emoji and the sketch pad. The note itself is WrittenNote.tsx.

// ── What opens as you type: / for anything, # for a tag, @ for a day, : for an emoji, [[ for another note ──
export type Choice = { id: string; group?: string; icon?: ReactNode; name: string; about?: string; words?: string; run(): void }
export type Typed = { sign: '/' | '#' | '@' | ':' | '[['; query: string; x: number; top: number; bottom: number }
// Whether what was typed is meant for the list, just before the cursor.
export function typedSign(before: string): { sign: Typed['sign']; query: string; length: number } | null {
  const link = before.match(/\[\[([^\]\n]{0,40})$/)
  if (link) return { sign: '[[', query: link[1], length: link[0].length }
  const found = before.match(/(?:^|[\s(])([/#@:])([^\s/#@:][^/#@:\n]{0,24}|)$/u)
  if (!found) return null
  const sign = found[1] as Typed['sign'], query = found[2]
  // A tag or an emoji is one word; an emoji needs two letters, so a time or a colon in a sentence opens nothing.
  if ((sign === '#' || sign === ':') && /\s/.test(query)) return null
  if (sign === ':' && !/^\p{L}{2}/u.test(query)) return null
  if (sign === '/' && query.split(' ').length > 3) return null
  if (sign === '@' && query.split(' ').length > 5) return null
  return { sign, query, length: query.length + 1 }
}
// The best of a list for a few letters: a name that starts with them, then a word that does, then letters found in order.
export function bestOf(all: Choice[], query: string, most = 60): Choice[] {
  const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const wanted = plain(query.trim())
  if (!wanted) return all.slice(0, most)
  const score = (choice: Choice) => {
    const name = plain(choice.name), rest = plain(`${choice.words ?? ''} ${choice.about ?? ''}`)
    if (name.startsWith(wanted)) return 5
    if (name.split(/[\s(,’'-]+/).some(word => word.startsWith(wanted))) return 4
    if (name.includes(wanted)) return 3
    if (rest.split(/[\s(,]+/).some(word => word.startsWith(wanted))) return 2
    if (wanted.length > 2) { let at = 0; for (const letter of name) if (letter === wanted[at]) at++; if (at === wanted.length) return 1 }
    return 0
  }
  const found = all.map(choice => ({ choice, score: score(choice) }))
  // Letters merely in the right order count only when nothing fits better.
  const least = found.some(one => one.score > 1) ? 2 : 1
  return found.filter(one => one.score >= least).sort((a, b) => b.score - a.score).slice(0, most).map(found => found.choice)
}
export function TypingMenu({ typed, choices, at, onPick, onAt }: { typed: Typed; choices: Choice[]; at: number; onPick(choice: Choice): void; onAt(at: number): void }) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    // Above the cursor when there is no room under it: on a phone the keyboard takes the lower half.
    const seen = window.visualViewport
    const floor = seen ? seen.offsetTop + seen.height : innerHeight
    const below = floor - typed.bottom - 14, above = typed.top - 14
    const down = below >= Math.min(el.scrollHeight, 220) || below >= above
    el.style.maxHeight = `${Math.max(120, Math.min(340, down ? below : above))}px`
    el.style.left = `${Math.max(8, Math.min(typed.x, innerWidth - el.offsetWidth - 8))}px`
    el.style.top = down ? `${typed.bottom + 6}px` : `${Math.max(8, typed.top - Math.min(el.scrollHeight, 340, Math.max(120, above)) - 6)}px`
  })
  useEffect(() => { panel.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) }, [at])
  if (!choices.length) return null
  return createPortal(
    <div className="typing-menu" ref={panel} role="listbox" onMouseDown={e => e.preventDefault()}>
      {choices.map((choice, i) => <div key={choice.id}>
        {!typed.query && choice.group && choice.group !== choices[i - 1]?.group && <p className="menu-head">{choice.group}</p>}
        <button role="option" aria-selected={i === at} className={i === at ? 'typing-item on' : 'typing-item'} onPointerMove={() => { if (i !== at) onAt(i) }} onClick={() => onPick(choice)}>
          <span className="typing-icon" aria-hidden>{choice.icon}</span>
          <span className="typing-words"><b>{choice.name}</b>{choice.about && <small>{choice.about}</small>}</span>
        </button>
      </div>)}
    </div>, document.body)
}

// ── Emoji: emoji-picker-element (github.com/nolanlawson/emoji-picker-element, Apache-2.0), fetched on first use ──
const EMOJI = 'emoji-picker-element@1.30.2'
type Emoji = { unicode: string; annotation: string }
type EmojiBook = { getEmojiBySearchQuery(query: string): Promise<Emoji[]> }
let emojiBook: Promise<EmojiBook> | null = null
const emojiData = () => (uiLanguage() === 'fr' ? { locale: 'fr', dataSource: 'https://cdn.jsdelivr.net/npm/emoji-picker-element-data@^1/fr/emojibase/data.json' } : {})
export async function findEmoji(query: string): Promise<Emoji[]> {
  emojiBook ??= addon<{ default: new (options?: object) => EmojiBook }>(fromNpm(EMOJI, 'database.js')).then(({ default: Book }) => new Book(emojiData()))
  try { return (await (await emojiBook).getEmojiBySearchQuery(query)).sort((a, b) => Number(b.annotation.toLowerCase().startsWith(query.toLowerCase())) - Number(a.annotation.toLowerCase().startsWith(query.toLowerCase()))).slice(0, 12) } catch { emojiBook = null; return [] }
}
const NEAR = '📝 💡 📚 🎓 🌱 ❤️ ⭐ 🔥 🎯 🧠 🗓️ ✅ 🎵 🍲 ✈️ 🏠 💼 💶 🎨 🧪 🌙 ☀️ 🌊 🕊️ 🏆 🐾 📷 🎁 💬 🚀'.split(' ')
export function EmojiPicker({ onPick, onClose, onNone }: { onPick(emoji: string): void; onClose(): void; onNone?(): void }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'away'>('loading')
  const pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const { Picker } = await addon<{ Picker: new (options?: object) => HTMLElement }>(fromNpm(EMOJI, 'picker.js'))
        const words = uiLanguage() === 'fr' ? (await addon<{ default: object }>(fromNpm(EMOJI, 'i18n/fr.js'))).default : undefined
        if (gone || !host.current) return
        const picker = new Picker({ ...emojiData(), ...(words ? { i18n: words } : {}) })
        picker.classList.add(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
        picker.addEventListener('emoji-click', e => pick.current((e as CustomEvent<{ unicode: string }>).detail.unicode))
        host.current.replaceChildren(picker)
        setState('ready')
      } catch { if (!gone) setState('away') }
    })()
    return () => { gone = true }
  }, [])
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette emoji-window" role="dialog" aria-label="Choose an emoji" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Choose an emoji</b>{onNone && <button className="soft" onClick={onNone}>None</button>}<button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <div className="emoji-near">{NEAR.map(emoji => <button key={emoji} onClick={() => onPick(emoji)}>{emoji}</button>)}</div>
        <div ref={host} className="emoji-all" />
        {state === 'loading' && <p className="menu-note">Fetching the rest…</p>}
        {state === 'away' && <p className="menu-note">The full list needs the internet the first time. These work offline.</p>}
      </div>
    </div>, document.body)
}

// ── The head of a note of its own: its icon and title; for a day of the journal, how it felt ──
export function MoodRow({ meta, onChange }: { meta: Meta; onChange(change: Partial<Meta>): void }) {
  const [more, setMore] = useState(false)
  const chosen = meta.feelings ?? []
  return (
    <div className="moods">
      <div className="mood-faces" role="radiogroup" aria-label="How does today feel?">
        {MOODS.map((mood, i) => (
          <button key={mood.face} role="radio" aria-checked={meta.mood === i} className={meta.mood === i ? 'mood-face on' : 'mood-face'} style={{ '--mood': mood.colour } as React.CSSProperties} title={inWords(mood.name)}
            onClick={() => { onChange({ mood: meta.mood === i ? undefined : i }); setMore(true) }}><span>{mood.face}</span></button>
        ))}
        {meta.mood !== undefined && <button className="mood-more" aria-expanded={more} onClick={() => setMore(!more)}>{chosen.length ? chosen.map(name => inWords(FEELINGS.find(found => found[0] === name) ?? [name, name])).join(', ') : inWords(MOODS[meta.mood].name)} <ChevronDown size={13} aria-hidden /></button>}
      </div>
      {more && meta.mood !== undefined && (
        <div className="feelings">
          {FEELINGS.map(feeling => <button key={feeling[0]} className={chosen.includes(feeling[0]) ? 'feeling on' : 'feeling'} aria-pressed={chosen.includes(feeling[0])}
            onClick={() => onChange({ feelings: chosen.includes(feeling[0]) ? chosen.filter(name => name !== feeling[0]) : [...chosen, feeling[0]] })}>{inWords(feeling)}</button>)}
        </div>
      )}
    </div>
  )
}
export function NoteHead({ notebook, onEnter }: { notebook: string; onEnter(): void }) {
  useNotesVersion()
  const meta = metaNow(notebook)
  const [title, setTitle] = useState(meta.title ?? '')
  const [picking, setPicking] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { setTitle(metaNow(notebook).title ?? '') }, [notebook, meta.title])
  useLayoutEffect(() => { const el = field.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` } }, [title])
  if (!meta.free) return null
  return (
    <header className="note-head">
      <div className="note-head-line">
        <button className={meta.icon ? 'note-icon' : 'note-icon none'} title="Choose an icon" aria-label="Choose an icon" onClick={() => setPicking(true)}>{meta.icon ?? <SmilePlus size={20} aria-hidden />}</button>
        {meta.day
          ? <h1 className="note-title day">{dayTitle(meta.day)}</h1>
          : <textarea ref={field} className="note-title" rows={1} value={title} placeholder="Title" aria-label="Title" onChange={e => { const text = e.target.value.replace(/\n/g, ' '); setTitle(text); void setMeta(notebook, { title: text.trim() || undefined }) }}
              onKeyDown={e => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && e.currentTarget.selectionStart === title.length)) { e.preventDefault(); onEnter() } }} />}
        {meta.pin && <Pin size={15} className="note-pinned" aria-label="Pinned" />}
      </div>
      {meta.day && <MoodRow meta={meta} onChange={change => void setMeta(notebook, change)} />}
      {picking && <EmojiPicker onClose={() => setPicking(false)} onPick={icon => { void setMeta(notebook, { icon }); setPicking(false) }} onNone={meta.icon ? () => { void setMeta(notebook, { icon: undefined }); setPicking(false) } : undefined} />}
    </header>
  )
}

// ── The foot: how much is written, what is ticked, whether it is kept ──
export function NoteFoot({ notebook, words, boxes, saved, textNow }: {
  notebook: string; words: number; boxes: { done: number; all: number }; saved: 'saved' | 'saving' | 'failed'
  textNow(): string
}) {
  useNotesVersion()
  const goal = metaNow(notebook).goal ?? 0
  const ties = useConnectionCount(notebook)
  const [open, setOpen] = useState<'' | 'facts' | 'links'>('')
  const foot = useRef<HTMLElement>(null)
  // What opens from the foot closes like any menu: Esc, or a click anywhere else.
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen('') }
    const away = (e: PointerEvent) => { if (!foot.current?.contains(e.target as Node)) setOpen('') }
    addEventListener('keydown', esc)
    addEventListener('pointerdown', away)
    return () => { removeEventListener('keydown', esc); removeEventListener('pointerdown', away) }
  }, [open])
  const facts = useMemo(() => (open === 'facts' ? textStats(textNow()) : null), [open, words]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = goal ? Math.min(1, words / goal) : 0
  // Reaching the goal is marked once, quietly.
  const reached = useRef(done >= 1)
  const [cheer, setCheer] = useState(false)
  useEffect(() => { if (goal && done >= 1 && !reached.current) { setCheer(true); setTimeout(() => setCheer(false), 2600) } reached.current = done >= 1 }, [done, goal])
  return (
    <footer ref={foot} className="note-foot">
      <button className="foot-item" aria-expanded={open === 'facts'} title="About this text" onClick={() => setOpen(open === 'facts' ? '' : 'facts')}>
        {goal > 0 && <span className={done >= 1 ? 'goal-ring full' : 'goal-ring'} style={{ '--done': `${done * 360}deg` } as React.CSSProperties} aria-hidden />}
        <span>{goal ? `${words.toLocaleString(uiLocale())} of ${goal.toLocaleString(uiLocale())} words` : many(words, 'word')}</span>
      </button>
      {boxes.all > 0 && <span className={boxes.done === boxes.all ? 'foot-item done' : 'foot-item'} title="Checklist boxes ticked"><Check size={13} aria-hidden /> <span>{`${boxes.done} of ${boxes.all}`}</span></span>}
      <button className="foot-item" aria-expanded={open === 'links'} title="Notes that link here, say its name, or are about the same things" onClick={() => setOpen(open === 'links' ? '' : 'links')}><Waypoints size={13} aria-hidden /> <span className="foot-word">Connections</span>{ties > 0 && <b>{ties}</b>}</button>
      <span className="spacer" />
      {cheer && <span className="foot-cheer">Goal reached</span>}
      <span className={saved === 'failed' ? 'save-state failed' : `save-state ${saved}`} title="Notes save themselves as you write">{saved === 'failed' ? <><CloudOff size={13} aria-hidden /> <span>Not saved: storage refused</span></> : <><i aria-hidden /><span>{saved === 'saving' ? 'Saving…' : 'Saved'}</span></>}</span>
      {open !== '' && <div className="foot-shade" onClick={() => setOpen('')} />}
      {open === 'links' && <Connections notebook={notebook} onDone={() => setOpen('')} />}
      {facts && (
        <div className="foot-panel facts" role="dialog" aria-label="About this text">
          <dl>
            <div><dt>Words</dt><dd>{facts.words.toLocaleString(uiLocale())}</dd></div>
            <div><dt>Characters</dt><dd>{facts.all.toLocaleString(uiLocale())}</dd></div>
            <div><dt>Sentences</dt><dd>{facts.sentences}</dd></div>
            <div><dt>Paragraphs</dt><dd>{facts.paragraphs}</dd></div>
            <div><dt>To read</dt><dd>{`${facts.read} min`}</dd></div>
            <div><dt>To say aloud</dt><dd>{`${facts.speak} min`}</dd></div>
            <div><dt>Different words</dt><dd>{`${facts.different}%`}</dd></div>
          </dl>
          {facts.often.length > 0 && <p className="often"><small>Used most</small>{facts.often.map(([word, n]) => <span key={word} className="note-name">{word} {n}</span>)}</p>}
          <label className="menu-row"><span><Target size={14} aria-hidden /> Goal</span>
            <select value={goal} onChange={e => void setMeta(notebook, { goal: Number(e.target.value) || undefined })}>
              <option value={0}>None</option>
              {[100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000].map(n => <option key={n} value={n}>{`${n} words`}</option>)}
            </select>
          </label>
        </div>
      )}
    </footer>
  )
}

// ── The headings of a long note, as short lines at its edge that open into their words ──
export type Heading = { text: string; level: number; at: number }
export function Outline({ headings, current, onGo }: { headings: Heading[]; current: number; onGo(at: number): void }) {
  if (headings.length < 3) return null
  return (
    <nav className="outline" aria-label="Headings in this note">
      {headings.map((heading, i) => <button key={i} data-level={heading.level} className={i === current ? 'on' : ''} title={heading.text} onClick={() => onGo(heading.at)}><i aria-hidden /><span className="note-name">{heading.text}</span></button>)}
    </nav>
  )
}

// ── The gallery of layouts ──
export function TemplateGallery({ onPick, onClose, inNote }: { onPick(template: Template, body: string): void; onClose(): void; inNote?: boolean }) {
  const [all, setAll] = useState(templates)
  const [wanted, setWanted] = useState('')
  const [group, setGroup] = useState('')
  const [seen, setSeen] = useState<Template | null>(null)
  const words = wanted.toLowerCase()
  const groups = [...new Set(all.map(template => template.group))]
  const shown = all.filter(template => (!group || template.group === group) && `${template.name} ${template.about} ${template.group}`.toLowerCase().includes(words))
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose])
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette gallery" role="dialog" aria-label="Layouts" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Layouts</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <label className="files-search"><Search size={15} aria-hidden /><input value={wanted} autoFocus={!sheetNow()} placeholder={`Find among ${all.length} layouts`} onChange={e => setWanted(e.target.value)} /></label>
        <div className="chips note-name"><button className={group ? 'chip' : 'chip on'} onClick={() => setGroup('')}>{uiLanguage() === 'fr' ? 'Tout' : 'All'}</button>{groups.map(name => <button key={name} className={group === name ? 'chip on' : 'chip'} onClick={() => setGroup(name)}>{name}</button>)}</div>
        <div className="gallery-body">
          <div className="gallery-grid">
            {shown.map(template => (
              <button key={template.id} className={seen?.id === template.id ? 'gallery-card on' : 'gallery-card'} onPointerEnter={e => { if (e.pointerType === 'mouse') setSeen(template) }} onFocus={() => setSeen(template)} onClick={() => onPick(template, fillIn(template.body))}>
                <span className="gallery-icon" aria-hidden>{template.icon}</span><b className="note-name">{template.name}</b><small className="note-name">{template.about}</small>
                {template.own && <span role="button" tabIndex={0} className="gallery-drop" title="Remove this layout" onClick={e => { e.stopPropagation(); dropTemplate(template.id); setAll(templates()) }}><Trash2 size={14} aria-hidden /></span>}
              </button>
            ))}
            {!shown.length && <p className="menu-note">No layout by that name.</p>}
          </div>
          {seen && !sheetNow() && <aside className="gallery-look note-name" aria-hidden><b>{seen.icon} {seen.name}</b>{fillIn(seen.body).split('\n').filter(line => line.trim() && !/^[|\s-]+$/.test(line) && !line.startsWith('```')).slice(0, 16).map((line, i) => <Look key={i} line={line} />)}</aside>}
        </div>
        <p className="menu-note gallery-foot"><Star size={13} aria-hidden /> <span>{inNote ? 'Any note can become a layout of yours: More, then Keep as a layout.' : 'Pick one to start a note from it.'}</span></p>
      </div>
    </div>, document.body)
}
const Look = ({ line }: { line: string }) => {
  const plain = readFacts(line).title || '\u00a0'
  if (/^#+ /.test(line)) return <h4>{plain}</h4>
  if (/^- \[/.test(line)) return <p className="box-line"><i />{plain}</p>
  if (/^(-|\d+\.) ?/.test(line)) return <p className="dot-line">{plain}</p>
  if (line.startsWith('>')) return <p className="tint-line">{plain}</p>
  if (line.startsWith('|')) return <p className="row-line">{line.split('|').slice(1, -1).map((cell, i) => <span key={i}>{cell.trim() || '\u00a0'}</span>)}</p>
  return <p className={line.startsWith('**') ? 'bold-line' : ''}>{plain}</p>
}

// ── A sketch by hand: strokes shaped by perfect-freehand (github.com/steveruizok/perfect-freehand, MIT) ──
type Stroke = { ink: string; size: number; points: number[][] }
type Shape = (points: number[][], options: object) => number[][]
const plainShape: Shape = points => points
const outline = (stroke: Stroke, shape: Shape) => {
  if (shape === plainShape) return stroke.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const edge = shape(stroke.points, { size: stroke.size * 2.2, thinning: 0.55, smoothing: 0.6, streamline: 0.45, simulatePressure: stroke.points.every(point => point[2] === 0.5) })
  if (!edge.length) return ''
  return `${edge.reduce((path, [x0, y0], i) => { const [x1, y1] = edge[(i + 1) % edge.length]; return `${path}${i ? 'Q' : 'M'}${i ? `${x0.toFixed(1)} ${y0.toFixed(1)} ` : ''}${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}` }, '')}Z`
}
const INKS = ['#1f2430', '#2f6fed', '#e0484f', '#1f9d6b', '#e5822a', '#8e6bd8']
export function Sketch({ start, onKeep, onClose }: { start?: string; onKeep(svg: Blob): void; onClose(): void }) {
  const page = useRef<SVGSVGElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>(() => { try { return JSON.parse(decodeURIComponent(start?.match(/data-strokes="([^"]*)"/)?.[1] ?? '%5B%5D')) as Stroke[] } catch { return [] } })
  const [ink, setInk] = useState(INKS[0]), [size, setSize] = useState(4), [rubbing, setRubbing] = useState(false)
  const [shape, setShape] = useState<Shape>(() => plainShape)
  const drawing = useRef<Stroke | null>(null)
  useEffect(() => { void addon<{ getStroke: Shape }>(fromNpm('perfect-freehand@1.2.3')).then(m => setShape(() => m.getStroke)).catch(() => {}) }, [])
  const point = (e: React.PointerEvent) => { const box = page.current!.getBoundingClientRect(); return [(e.clientX - box.left) * 800 / box.width, (e.clientY - box.top) * 500 / box.height, e.pressure || 0.5] }
  const rub = (e: React.PointerEvent) => { const [x, y] = point(e); setStrokes(all => all.filter(stroke => !stroke.points.some(([a, b]) => Math.hypot(a - x, b - y) < 12))) }
  const path = (stroke: Stroke, i: number) => <path key={i} d={outline(stroke, shape)} {...(shape === plainShape ? { fill: 'none', stroke: stroke.ink, strokeWidth: stroke.size, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const } : { fill: stroke.ink })} />
  const keep = () => {
    const box = strokes.flatMap(stroke => stroke.points)
    const edge = 16, left = Math.max(0, Math.min(...box.map(p => p[0])) - edge), top = Math.max(0, Math.min(...box.map(p => p[1])) - edge)
    const wide = Math.min(800, Math.max(...box.map(p => p[0])) + edge) - left, tall = Math.min(500, Math.max(...box.map(p => p[1])) + edge) - top
    // The strokes travel inside the picture, so it can be drawn on again.
    onKeep(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${wide} ${tall}" width="${Math.round(wide)}" height="${Math.round(tall)}" data-strokes="${encodeURIComponent(JSON.stringify(strokes.map(stroke => ({ ...stroke, points: stroke.points.map(p => p.map(n => Math.round(n * 100) / 100)) }))))}">${page.current!.innerHTML}</svg>`], { type: 'image/svg+xml' }))
  }
  return createPortal(
    <div className="palette-shade sketch-shade">
      <div className="palette sketch" role="dialog" aria-label="Sketch">
        <div className="study-sheet-head"><b>Sketch</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <svg ref={page} viewBox="0 0 800 500" className={rubbing ? 'sketch-page rubbing' : 'sketch-page'}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); if (rubbing) return rub(e); drawing.current = { ink, size, points: [point(e)] }; setStrokes(all => [...all, drawing.current!]) }}
          onPointerMove={e => {
            if (rubbing) { if (e.buttons) rub(e); return }
            const now = drawing.current
            if (!now) return
            // A pen reports more places than the screen draws; all of them make the line smooth.
            const seen = (e.nativeEvent.getCoalescedEvents?.() ?? []).map(event => point({ clientX: event.clientX, clientY: event.clientY, pressure: event.pressure } as React.PointerEvent))
            drawing.current = { ...now, points: [...now.points, ...(seen.length ? seen : [point(e)])] }
            const made = drawing.current
            setStrokes(all => [...all.slice(0, -1), made])
          }}
          onPointerUp={() => { drawing.current = null }} onPointerCancel={() => { drawing.current = null }}>{strokes.map(path)}</svg>
        <div className="sketch-tools">
          {INKS.map(colour => <button key={colour} className={ink === colour && !rubbing ? 'swatch on' : 'swatch'} style={{ background: colour }} aria-label={`Ink ${colour}`} onClick={() => { setInk(colour); setRubbing(false) }} />)}
          <span className="divider" />
          {[2, 4, 8].map(n => <button key={n} className={size === n ? 'sketch-size on' : 'sketch-size'} aria-label={`Line ${n}`} onClick={() => setSize(n)}><i style={{ width: n + 3, height: n + 3 }} /></button>)}
          <button className={rubbing ? 'tool on' : 'tool'} title="Rubber" aria-label="Rubber" aria-pressed={rubbing} onClick={() => setRubbing(!rubbing)}><Eraser size={18} aria-hidden /></button>
          <button className="tool" title="Undo" aria-label="Undo" disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))}><Undo2 size={18} aria-hidden /></button>
          <span className="spacer" />
          <button className="primary" disabled={!strokes.length} onClick={keep}>Put in the note</button>
        </div>
      </div>
    </div>, document.body)
}
