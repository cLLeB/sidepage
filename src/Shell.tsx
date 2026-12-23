import { useEffect, useMemo, useRef, useState } from 'react'
import { NotebookPen, Plus, ChevronDown, ChevronUp, CircleHelp, Home as HomeIcon, Map as MapIcon, Search, Settings2, Sparkle, X, LayoutGrid } from 'lucide-react'
import { lookupText, plainly } from './lib/language'
import { VERBS, VERB_ORDER, fits, isFresh, kindName, markTried, tell, toldAbout, type Feature, type Verb } from './lib/features'

// How Sidepage finds its way round each kind of device. Every feature lives in one list (lib/features.ts) and is
// reached the same way everywhere, by what you are doing (a verb), but the frame differs:
//   • a computer: a slim rail down the left edge; a verb opens a drawer beside it, the page staying in view
//   • a tablet: a dock floating at the foot of the screen, which tucks itself away once you touch the page
//   • a phone: tabs under the thumb, each opening a sheet from the bottom
// The Atlas shows everything at once, to browse; the first time a kind of file is opened, a tip says what it can do.
export type Form = 'desktop' | 'tablet' | 'phone'
const formNow = (): Form => matchMedia('(max-width: 700px)').matches ? 'phone' : matchMedia('(pointer: coarse)').matches ? 'tablet' : 'desktop'
export function useForm(): Form {
  const [form, setForm] = useState(formNow)
  useEffect(() => {
    const queries = [matchMedia('(max-width: 700px)'), matchMedia('(pointer: coarse)')]
    const change = () => setForm(formNow())
    for (const query of queries) query.addEventListener('change', change)
    return () => { for (const query of queries) query.removeEventListener('change', change) }
  }, [])
  return form
}

const run = (feature: Feature, done: () => void) => { markTried(feature.id); done(); feature.run() }

function Row({ feature, blocked, onRun }: { feature: Feature; blocked: boolean; onRun(): void }) {
  const Icon = feature.icon
  return (
    <button className="feature-row" disabled={blocked} title={blocked ? 'Open a book first' : feature.does} onClick={onRun}>
      <Icon size={18} strokeWidth={1.9} aria-hidden />
      <span className="feature-text">
        <b>{feature.name}{isFresh(feature) && <i className="fresh">New</i>}</b>
        <small>{feature.does}</small>
      </span>
      {feature.keys && <kbd>{feature.keys}</kbd>}
    </button>
  )
}

const matches = (feature: Feature, words: string[]) => { const text = lookupText(feature.name, feature.does, VERBS[feature.verb].name); return words.every(word => text.includes(word)) }

// One verb's tools: those for the file in front first, then the rest. Typing searches every verb.
export function Drawer({ verb, features, ext, empty, form, onClose, onAtlas }: {
  verb: Verb; features: Feature[]; ext: string; empty: boolean; form: Form; onClose(): void; onAtlas(): void
}) {
  const [wanted, setWanted] = useState('')
  const words = plainly(wanted).split(/\s+/).filter(Boolean)
  const mine = features.filter(feature => feature.verb === verb)
  const shown = words.length ? features.filter(feature => matches(feature, words)) : mine
  const here = words.length ? [] : shown.filter(feature => fits(feature, ext))
  // Tools for another kind of file than the one in front stay out of the way (the Atlas still lists them).
  const rest = shown.filter(feature => !here.includes(feature) && (words.length || !ext || !feature.kinds))
  const kind = kindName(ext)
  const { name, blurb, icon: Icon } = VERBS[verb]
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <>
      <div className={`drawer-shade ${form}`} onClick={onClose} />
      <aside className={`drawer ${form}`} role="dialog" aria-label={name}>
        <header className="drawer-head">
          <Icon size={20} aria-hidden />
          <div><b>{name}</b><small>{blurb}</small></div>
          <button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
        </header>
        <label className="drawer-find">
          <Search size={15} aria-hidden />
          <input value={wanted} placeholder="Find any tool" aria-label="Find any tool" onChange={e => setWanted(e.target.value)} />
        </label>
        <div className="drawer-list">
          {here.length > 0 && <>
            <p className="menu-head">{kind ? `For ${kind}` : 'For this file'}</p>
            {here.map(feature => <Row key={feature.id} feature={feature} blocked={false} onRun={() => run(feature, onClose)} />)}
            <p className="menu-head">Always</p>
          </>}
          {rest.map(feature => <Row key={feature.id} feature={feature} blocked={empty && (!!feature.needsBook || !!feature.kinds)} onRun={() => run(feature, onClose)} />)}
          {!shown.length && <p className="menu-note">Nothing by that name. The Atlas lists everything.</p>}
        </div>
        <button className="drawer-atlas" onClick={() => { onClose(); onAtlas() }}><MapIcon size={16} aria-hidden /> Everything Sidepage can do</button>
      </aside>
    </>
  )
}

// A computer's rail, and a tablet's dock: the verbs, the Atlas, and settings.
export function Rail({ form, verb, tucked, onVerb, onAtlas, onSettings, onHelp, onUntuck }: {
  form: 'desktop' | 'tablet'; verb: Verb | null; tucked: boolean
  onVerb(verb: Verb): void; onAtlas(): void; onSettings(): void; onHelp(): void; onUntuck(): void
}) {
  if (form === 'tablet' && tucked) return <button className="dock-handle" title="Show the tools" onClick={onUntuck}><LayoutGrid size={17} aria-hidden /> Tools <ChevronUp size={15} aria-hidden /></button>
  return (
    <nav className={form === 'desktop' ? 'rail' : 'dock'} aria-label="Tools">
      {VERB_ORDER.map(key => {
        const { name, icon: Icon } = VERBS[key]
        return (
          <button key={key} className={verb === key ? 'rail-verb on' : 'rail-verb'} aria-pressed={verb === key} title={VERBS[key].blurb} onClick={() => onVerb(key)}>
            <Icon size={20} strokeWidth={1.9} aria-hidden /><span>{name}</span>
          </button>
        )
      })}
      <span className="rail-gap" />
      <button className="rail-verb" title="Everything Sidepage can do" onClick={onAtlas}><LayoutGrid size={20} strokeWidth={1.9} aria-hidden /><span>Atlas</span></button>
      <button className="rail-verb small" title="Settings" aria-label="Settings" onClick={onSettings}><Settings2 size={18} strokeWidth={1.9} aria-hidden /><span>Settings</span></button>
      {form === 'desktop' && <button className="rail-verb small" title="Help and how to" aria-label="Help" onClick={onHelp}><CircleHelp size={18} strokeWidth={1.9} aria-hidden /><span>Help</span></button>}
    </nav>
  )
}

// A computer: no sidebar. The tools stay in view as quiet words in the top bar, and fold into one Tools menu when the
// window is narrow; the Atlas, Settings and Help are small icons at the end of the bar.
export function TopTools({ verb, onVerb, onAtlas, onSettings, onHelp }: { verb: Verb | null; onVerb(verb: Verb): void; onAtlas(): void; onSettings(): void; onHelp(): void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away)
    return () => removeEventListener('pointerdown', away)
  }, [open])
  return (
    <>
      <nav className="top-verbs" aria-label="Tools">
        {VERB_ORDER.map(key => (
          <button key={key} className={verb === key ? 'top-verb on' : 'top-verb'} aria-pressed={verb === key} title={VERBS[key].blurb} onClick={() => onVerb(key)}>{VERBS[key].name}</button>
        ))}
      </nav>
      <div ref={box} className="top-tools-menu">
        <button className={open || verb ? 'top-verb on' : 'top-verb'} aria-expanded={open} onClick={() => setOpen(!open)}>{verb ? VERBS[verb].name : 'Tools'} <ChevronDown size={14} aria-hidden /></button>
        {open && <div className="top-tools-list" role="menu">
          {VERB_ORDER.map(key => {
            const { name, icon: Icon } = VERBS[key]
            return <button key={key} role="menuitem" className={verb === key ? 'on' : ''} onClick={() => { setOpen(false); onVerb(key) }}><Icon size={17} aria-hidden /><span><b>{name}</b><small>{VERBS[key].blurb}</small></span></button>
          })}
        </div>}
      </div>
      <span className="top-icons">
        <button title="Everything Sidepage can do" aria-label="Everything Sidepage can do" onClick={onAtlas}><LayoutGrid size={17} aria-hidden /></button>
        <button title="Settings" aria-label="Settings" onClick={onSettings}><Settings2 size={17} aria-hidden /></button>
        <button title="Help and how to" aria-label="Help" onClick={onHelp}><CircleHelp size={17} aria-hidden /></button>
      </span>
    </>
  )
}

// A phone's tabs: what you read, what you write, a thought to catch in the middle under the thumb, study, and the rest.
const PHONE_TABS: Verb[] = ['study']
export function TabBar({ verb, more, at, onHome, onNotes, onCapture, onVerb, onMore }: { verb: Verb | null; more: boolean; at?: 'library' | 'notes'; onHome(): void; onNotes(): void; onCapture(): void; onVerb(verb: Verb): void; onMore(): void }) {
  return (
    <nav className="tabbar" aria-label="Tools">
      <button className={at === 'library' && !verb && !more ? 'tab on' : 'tab'} onClick={onHome}><HomeIcon size={21} strokeWidth={1.9} aria-hidden /><span>Library</span></button>
      <button className={at === 'notes' && !verb && !more ? 'tab on' : 'tab'} onClick={onNotes}><NotebookPen size={21} strokeWidth={1.9} aria-hidden /><span>Notes</span></button>
      <button className="tab tab-new" title="Quick note" aria-label="Quick note" onClick={onCapture}><i><Plus size={22} strokeWidth={2.2} aria-hidden /></i></button>
      {PHONE_TABS.map(key => {
        const { name, icon: Icon } = VERBS[key]
        return <button key={key} className={verb === key ? 'tab on' : 'tab'} aria-pressed={verb === key} onClick={() => onVerb(key)}><Icon size={21} strokeWidth={1.9} aria-hidden /><span>{name}</span></button>
      })}
      <button className={more ? 'tab on' : 'tab'} aria-pressed={more} onClick={onMore}><LayoutGrid size={21} strokeWidth={1.9} aria-hidden /><span>More</span></button>
    </nav>
  )
}

// A phone's More: the other verbs as large tiles, then the Atlas and settings.
export function MoreSheet({ onVerb, onAtlas, onSettings, onHelp, onClose }: { onVerb(verb: Verb): void; onAtlas(): void; onSettings(): void; onHelp(): void; onClose(): void }) {
  return (
    <>
      <div className="drawer-shade phone" onClick={onClose} />
      <aside className="drawer phone more-sheet" role="dialog" aria-label="More">
        <div className="more-tiles">
          {VERB_ORDER.filter(key => !PHONE_TABS.includes(key)).map(key => {
            const { name, blurb, icon: Icon } = VERBS[key]
            return <button key={key} className="more-tile" onClick={() => onVerb(key)}><Icon size={22} aria-hidden /><b>{name}</b><small>{blurb}</small></button>
          })}
          <button className="more-tile" onClick={onAtlas}><LayoutGrid size={22} aria-hidden /><b>Atlas</b><small>Everything Sidepage can do, to browse</small></button>
        </div>
        <div className="more-foot">
          <button onClick={onSettings}><Settings2 size={17} aria-hidden /> Settings</button>
          <button onClick={onHelp}><CircleHelp size={17} aria-hidden /> Help and how to</button>
        </div>
      </aside>
    </>
  )
}

// Everything at once, by verb, to browse or search; new things are marked until tried.
export function Atlas({ features, empty, onClose }: { features: Feature[]; empty: boolean; onClose(): void }) {
  const [wanted, setWanted] = useState('')
  const [only, setOnly] = useState<Verb | 'new' | null>(null)
  const words = plainly(wanted).split(/\s+/).filter(Boolean)
  const shown = features.filter(feature => (!words.length || matches(feature, words)) && (!only || (only === 'new' ? isFresh(feature) : feature.verb === only)))
  const fresh = features.filter(isFresh).length
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="palette-shade" onClick={onClose} onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <div className="atlas" role="dialog" aria-label="Atlas" onClick={e => e.stopPropagation()}>
        <header className="atlas-head">
          <div><b>Atlas</b><small>{`Everything Sidepage can do: ${features.length} tools. Pick one to try it.`}</small></div>
          <button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
        </header>
        <label className="drawer-find">
          <Search size={15} aria-hidden />
          <input ref={input} value={wanted} placeholder="What do you want to do?" aria-label="What do you want to do?" onChange={e => setWanted(e.target.value)} />
        </label>
        <div className="atlas-chips" role="tablist">
          <button role="tab" aria-selected={!only} className={!only ? 'chip on' : 'chip'} onClick={() => setOnly(null)}>All</button>
          {fresh > 0 && <button role="tab" aria-selected={only === 'new'} className={only === 'new' ? 'chip on' : 'chip'} onClick={() => setOnly('new')}><Sparkle size={12} aria-hidden /> {`New (${fresh})`}</button>}
          {VERB_ORDER.map(key => <button key={key} role="tab" aria-selected={only === key} className={only === key ? 'chip on' : 'chip'} onClick={() => setOnly(key)}>{VERBS[key].name}</button>)}
        </div>
        <div className="atlas-body">
          {VERB_ORDER.map(key => {
            const mine = shown.filter(feature => feature.verb === key)
            if (!mine.length) return null
            const { name, blurb, icon: Icon } = VERBS[key]
            return (
              <section key={key} className="atlas-verb">
                <h3><Icon size={16} aria-hidden /> {name} <small>{blurb}</small></h3>
                <div className="atlas-grid">
                  {mine.map(feature => <Row key={feature.id} feature={feature} blocked={empty && (!!feature.needsBook || !!feature.kinds)} onRun={() => run(feature, onClose)} />)}
                </div>
              </section>
            )
          })}
          {!shown.length && <p className="menu-note">Nothing by that name.</p>}
        </div>
      </div>
    </div>
  )
}

// The first time a kind of file is opened: a few of the things it can do, without having to look for them.
export function FirstTip({ ext, features, onMore }: { ext: string; features: Feature[]; onMore(): void }) {
  const [gone, setGone] = useState<string[]>([])
  const kind = kindName(ext)
  const these = useMemo(() => features.filter(feature => feature.kinds && feature.kinds.includes(ext)).slice(0, 4), [features, ext])
  // Shown the first time a kind of file is opened, and never again (it is marked told at once, so another tab of
  // the same kind does not bring it back); it goes by itself after a few seconds unless the pointer rests on it.
  const [fresh, setFresh] = useState<string[]>([])
  const first = !!kind && !!these.length && !toldAbout(ext)
  // It waits for the file to be on show, and steps aside for one that could not be opened (on a slow device that is
  // only known a while later): such a file has none of these things to offer.
  const [message, setMessage] = useState(false)
  const watching = first || (fresh.includes(ext) && !gone.includes(ext))
  useEffect(() => {
    if (!watching) return
    let clear = 0
    const look = window.setInterval(() => {
      const said = [...document.querySelectorAll('.viewer-message')].some(el => el.checkVisibility?.({ visibilityProperty: true }) ?? true)
      setMessage(said)
      clear = said ? 0 : clear + 1
      if (clear === 3 && first) { tell(ext); setFresh(f => f.includes(ext) ? f : [...f, ext]) }
    }, 400)
    return () => clearInterval(look)
  }, [watching, first, ext])
  const showing = fresh.includes(ext) && !gone.includes(ext) && !message
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!showing || held) return
    const t = window.setTimeout(() => setGone(g => [...g, ext]), 7000)
    return () => clearTimeout(t)
  }, [showing, ext, held])
  if (!showing) return null
  const close = () => { tell(ext); setGone([...gone, ext]) }
  return (
    <aside className="first-tip" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <header><b>{`You opened ${kind}`}</b><button className="menu-x" aria-label="Close" onClick={close}><X size={15} aria-hidden /></button></header>
      <p className="menu-note">A few things you can do with it:</p>
      {these.map(feature => <Row key={feature.id} feature={feature} blocked={false} onRun={() => run(feature, close)} />)}
      <button className="first-tip-more" onClick={() => { close(); onMore() }}>See all the tools for it</button>
    </aside>
  )
}
