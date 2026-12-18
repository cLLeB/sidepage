import { useEffect, useRef, useState } from 'react'
import { NotebookText, Presentation, TextQuote } from 'lucide-react'
import { Tool } from '../ui'
import { Present } from './Present'
import { keepWords } from '../lib/library'
import { addonProblem } from '../lib/addons'
import { baseName, onGoToPlace, placeNow, sendQuote, tellPlace } from '../lib/platform'
import type { OdpDeck } from '../lib/odp'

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
export default function OdpView({ file }: { file: File }) {
  const [deck, setDeck] = useState<OdpDeck | null>(null)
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
      made = d; setDeck(d); setState(d.slides.length ? '' : 'This file has no slides.')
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
  if (!deck || !deck.slides.length) return <div className="viewer"><div className="viewer-message">{state}</div></div>
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <span className="viewer-pos">{slide + 1} / {deck.slides.length}</span>
        <span className="spacer" />
        <Tool icon={Presentation} label="Present" hint="Show the slides on the whole screen, from this one (F5 from the start)" onClick={() => setPresenting(true)} />
        <Tool icon={TextQuote} label="Quote" hint="Copy the selected text into your notes" onClick={quote} />
        {hasNotes && <Tool icon={NotebookText} label="Speaker notes" on={notes} onClick={() => setNotes(!notes)} />}
      </div>
      <div className="viewer-body">
        <div ref={host} className="odp-slides">
          {deck.slides.map((s, i) => (
            <section key={i} className="odp-item">
              <Slide html={s.html} width={deck.width} height={deck.height} index={i} onSeen={setSlide} />
              {notes && s.notes && <p className="odp-notes">{s.notes}</p>}
            </section>
          ))}
        </div>
        {presenting && <Present slides={() => [...(host.current?.querySelectorAll<HTMLElement>('.odp-slide') ?? [])]} start={slide}
          onSlide={index => { setSlide(index); go(index) }} onClose={() => setPresenting(false)} />}
      </div>
    </div>
  )
}
