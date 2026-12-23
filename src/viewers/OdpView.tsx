import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, NotebookText, PenLine, Presentation, Save, TextQuote, Trash2 } from 'lucide-react'
import { Tool } from '../ui'
import { Present } from './Present'
import { keepWords } from '../lib/library'
import { addonProblem } from '../lib/addons'
import { baseName, onGoToPlace, placeNow, saveFileAs, sendQuote, tellPlace } from '../lib/platform'
import type { OdpDeck } from '../lib/odp'
import { installOfficeFonts } from '../lib/officeFonts'

// Office's fonts, shared with every other office viewer (lib/officeFonts.ts).
installOfficeFonts()

// OpenDocument presentations and drawings (Impress and Draw), laid out by lib/odp.ts: every slide fitted to the
// width, the one in front counted, presented on the whole screen, quoted and searched as PowerPoint decks are.
function Slide({ html, width, height, index, onSeen }: { html: string; width: number; height: number; index: number; onSeen(i: number): void }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = new ResizeObserver(() => setScale(el.clientWidth / width))
    fit.observe(el)
    // The slide most in view is the one in front.
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) onSeen(index) }, { threshold: 0.55 })
    seen.observe(el)
    return () => { fit.disconnect(); seen.disconnect() }
  }, [width, index, onSeen])
  return (
    <div ref={box} className="odp-frame" data-slide={index} style={{ aspectRatio: `${width} / ${height}` }}>
      <div className="odp-scaled" style={{ transform: `scale(${scale})` }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}
// A deck edited and saved is opened again from what was saved, so what is shown is what the file now holds.
export default function OdpView({ file }: { file: File }) {
  const [saved, setSaved] = useState<File | null>(null)
  useEffect(() => setSaved(null), [file])
  return <OdpDeckView key={saved ? saved.lastModified : 'first'} file={saved ?? file} onSaved={setSaved} />
}
function OdpDeckView({ file, onSaved }: { file: File; onSaved(next: File): void }) {
  const [deck, setDeck] = useState<OdpDeck | null>(null)
  // Edited as in Impress: text typed on the slides, slides moved, duplicated and deleted; saved into the file itself.
  const [editing, setEditing] = useState(false)
  const [order, setOrder] = useState<number[]>([])
  const [changed, setChanged] = useState(false)
  const [saving, setSaving] = useState('')
  const firstText = useRef(new Map<number, string>())
  const [state, setState] = useState('Opening the slides…')
  const [slide, setSlide] = useState(0)
  const [presenting, setPresenting] = useState(false)
  const [notes, setNotes] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let gone = false, made: OdpDeck | null = null
    setDeck(null); setState('Opening the slides…')
    void import('../lib/odp').then(m => m.openOdp(file)).then(d => {
      if (gone) { d.close(); return }
      made = d; setDeck(d); setOrder(d.slides.map((_, i) => i)); setState(d.slides.length ? '' : 'This file has no slides.')
      void keepWords(file.name, d.slides.map((s, i) => ({ place: `slide=${i + 1}`, text: [s.text, s.notes].filter(Boolean).join('\n') })))
    }).catch(error => { if (!gone) setState(`These slides could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made?.close() }
  }, [file])
  const go = (index: number) => host.current?.querySelector(`[data-slide="${index}"]`)?.scrollIntoView({ block: 'start' })
  useEffect(() => { if (deck) tellPlace({ book: file.name, place: `slide=${slide + 1}` }) }, [slide, deck, file])
  useEffect(() => onGoToPlace(({ book, place }) => {
    const number = Number(place.match(/^slide=(\d+)/)?.[1])
    if (book === file.name && number) go(number - 1)
  }), [file])
  // F5 presents from the start, Shift+F5 from this slide, as in Impress and PowerPoint.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'F5' && deck && placeNow()?.book === file.name) { e.preventDefault(); if (!e.shiftKey) setSlide(0); setPresenting(true) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [deck, file])
  const quote = () => {
    const text = window.getSelection()?.toString().trim()
    if (text) sendQuote({ text, source: `${baseName(file.name)}, slide ${slide + 1}`, book: file.name, place: `slide=${slide + 1}` })
  }
  const hasNotes = !!deck?.slides.some(s => s.notes)
  // In editing, the text of each slide can be typed into where it stands.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const paras = [...el.querySelectorAll<HTMLElement>('[data-odp-p]')]
    // A slide just duplicated shares its paragraphs with the one it was copied from until it is saved: its own
    // text can be changed once the copy is saved.
    const seen = new Set<string>()
    paras.forEach(p => {
      const again = seen.has(p.dataset.odpP!)
      seen.add(p.dataset.odpP!)
      p.contentEditable = editing && !again ? 'true' : 'false'
      p.title = editing && again ? 'Save first, then this copy can be changed on its own' : ''
      if (editing && !firstText.current.has(Number(p.dataset.odpP))) firstText.current.set(Number(p.dataset.odpP), p.innerText)
    })
    if (!editing) return
    const typed = () => setChanged(true)
    el.addEventListener('input', typed)
    return () => el.removeEventListener('input', typed)
  }, [editing, order, deck])
  const move = (at: number, by: number) => { const next = [...order]; const [taken] = next.splice(at, 1); next.splice(Math.max(0, Math.min(next.length, at + by)), 0, taken); setOrder(next); setChanged(true) }
  const duplicate = (at: number) => { const next = [...order]; next.splice(at + 1, 0, order[at]); setOrder(next); setChanged(true) }
  const remove = (at: number) => { if (order.length > 1) { setOrder(order.filter((_, i) => i !== at)); setChanged(true) } }
  const save = async () => {
    if (!deck || !host.current) return false
    setSaving('Saving…')
    try {
      // What was typed, from the first place each paragraph is shown.
      const edits = new Map<number, string>()
      for (const p of host.current.querySelectorAll<HTMLElement>('[data-odp-p]')) {
        const id = Number(p.dataset.odpP)
        if (edits.has(id) || !firstText.current.has(id)) continue
        if (p.innerText !== firstText.current.get(id)) edits.set(id, p.innerText.replace(/\u00a0/g, ' '))
      }
      const bytes = await deck.save(edits, order)
      const { saveBack } = await import('../lib/disk')
      if (!(await saveBack(file.name, bytes).catch(() => false))) await saveFileAs(file.name, bytes)
      setSaving('')
      onSaved(new File([bytes as BlobPart], file.name, { lastModified: Date.now() }))
      return true
    } catch (error) { setSaving(`It could not be saved. ${addonProblem(error)}`); return false }
  }
  if (!deck || !deck.slides.length) return <div className="viewer"><div className="viewer-message">{state}</div></div>
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <span className="viewer-pos">{slide + 1} / {deck.slides.length}</span>
        <span className="spacer" />
        <Tool icon={Presentation} label="Present" hint="Show the slides on the whole screen, from this one (F5 from the start)" onClick={() => setPresenting(true)} />
        <Tool icon={TextQuote} label="Quote" hint="Copy the selected text into your notes" onClick={quote} />
        {hasNotes && <Tool icon={NotebookText} label="Speaker notes" on={notes} onClick={() => setNotes(!notes)} />}
        {!editing && <Tool icon={PenLine} label="Edit" hint="Type on the slides; move, duplicate or delete slides; save it back" onClick={() => setEditing(true)} />}
        {editing && saving && <span className="word-state">{saving}</span>}
        {editing && <Tool icon={Save} label="Save" disabled={!changed} onClick={() => void save()} />}
        {editing && <Tool icon={Check} label="Done" onClick={() => { if (changed) void save(); else setEditing(false) }} />}
      </div>
      <div className="viewer-body">
        <div ref={host} className={`odp-slides${editing ? ' odp-editing' : ''}`}>
          {order.map((n, i) => deck.slides[n] && { s: deck.slides[n], n, i }).filter(Boolean).map(x => { const { s, n, i } = x as { s: OdpDeck['slides'][number]; n: number; i: number }; return (
            <section key={`${n}-${i}`} className="odp-item">
              {editing && <div className="odp-slide-tools">
                <span>{i + 1}</span>
                <button onClick={() => move(i, -1)} disabled={i === 0} title="Move earlier" aria-label="Move earlier"><ArrowUp size={15} /></button>
                <button onClick={() => move(i, 1)} disabled={i === order.length - 1} title="Move later" aria-label="Move later"><ArrowDown size={15} /></button>
                <button onClick={() => duplicate(i)} title="Duplicate" aria-label="Duplicate"><Copy size={15} /></button>
                <button onClick={() => remove(i)} disabled={order.length < 2} title="Delete" aria-label="Delete"><Trash2 size={15} /></button>
              </div>}
              <Slide html={s.html} width={deck.width} height={deck.height} index={i} onSeen={setSlide} />
              {notes && s.notes && <p className="odp-notes">{s.notes}</p>}
            </section>
          ) })}
        </div>
        {presenting && <Present slides={() => [...(host.current?.querySelectorAll<HTMLElement>('.odp-slide') ?? [])]} start={slide} notes={index => order.map(i => deck?.slides[i]).filter(Boolean)[index]?.notes ?? ''}
          onSlide={index => { setSlide(index); go(index) }} onClose={() => setPresenting(false)} />}
      </div>
    </div>
  )
}
