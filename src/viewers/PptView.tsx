import LectureChip from './LectureChip'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { usePinchZoom } from '../lib/pinch'
import { ReactPptxViewer, setWasmSource, type PptxViewerController } from '@extend-ai/react-pptx'
import wasmUrl from '@extend-ai/react-pptx/pptx_wasm_bg.wasm?url'
import '@extend-ai/react-pptx/styles.css'
import SlidesView from './SlidesView'
import { BookOpen, PenLine, Presentation, TextQuote } from 'lucide-react'
import { Tool } from '../ui'
import { Present } from './Present'
import { keepWords } from '../lib/library'
import { installOfficeFonts } from '../lib/officeFonts'

// Office's fonts, shared with every other office viewer (lib/officeFonts.ts).
installOfficeFonts()
import { baseName, extensionOf, onGoToPlace, placeNow, prefersFlip, rememberFlip, sendQuote, tellPlace } from '../lib/platform'
import { plainProblem } from '../lib/problems'

setWasmSource(new URL(wasmUrl, document.baseURI).href)

// PowerPoint decks (.pptx and the older .ppt), read natively by react-pptx: real text to select and quote.
// "Flip" leafs through the same slides as pages (SlidesView).
// Decks in PowerPoint's own format can be edited as in PowerPoint; the editor is loaded only when Edit is chosen.
const SlideEditor = lazy(() => import('./SlideEditor'))
const EDITABLE = ['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm']
export default function PptView({ file }: { file: File }) {
  const [editing, setEditing] = useState(false)
  const [edited, setEdited] = useState<File | null>(null)
  useEffect(() => { setEdited(null); setEditing(false) }, [file])
  const shown = edited ?? file
  if (editing) return <Suspense fallback={<div className="viewer-message">Opening the editor…</div>}><SlideEditor file={shown} onDone={next => { if (next) setEdited(next); setEditing(false) }} /></Suspense>
  return <SlideReader key={edited ? edited.lastModified : 'first'} file={shown} onEdit={EDITABLE.includes(extensionOf(file.name)) ? () => setEditing(true) : undefined} />
}
function SlideReader({ file, onEdit }: { file: File; onEdit?: () => void }) {
  const [slide, setSlide] = useState(0)
  const zoomBody = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [error, setError] = useState('')
  const [controller, setController] = useState<PptxViewerController | null>(null)
  const [flip, setFlip] = useState(prefersFlip)
  const [presenting, setPresenting] = useState(false)
  // The speaker's notes, read from the deck for the Presenter View.
  const [speakerNotes, setSpeakerNotes] = useState<string[]>([])
  useEffect(() => { let gone = false; void import('../lib/pptNotes').then(({ pptNotes }) => pptNotes(file)).then(found => { if (!gone) setSpeakerNotes(found) }, () => {}); return () => { gone = true } }, [file])
  // F5 presents from the start, Shift+F5 from this slide, as in PowerPoint.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'F5' && count && placeNow()?.book === file.name) { e.preventDefault(); if (!e.shiftKey) setSlide(0); setPresenting(true) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [count, file])
  usePinchZoom(zoomBody, `${!!controller}${flip}`)
  const turning = flip && !!controller && count > 0

  // The notes and the guide follow the slide in front; a link in a note brings its slide back.
  useEffect(() => { if (count) tellPlace({ book: file.name, place: `slide=${slide + 1}` }) }, [slide, count, file])
  useEffect(() => onGoToPlace(({ book, place }) => {
    const number = Number(place.match(/^slide=(\d+)/)?.[1])
    if (book !== file.name || !number) return
    setSlide(number - 1)
    void controller?.goToSlide(number - 1)
  }), [file, controller])

  // Each slide's words, kept so the deck can be searched, asked and studied like a book.
  useEffect(() => {
    if (!count) return
    const timer = setTimeout(() => {
      const slides = [...document.querySelectorAll<HTMLElement>('.ppt-host .rpv-normalized-slide')]
      if (slides.length) void keepWords(file.name, slides.map((slide, i) => ({ place: `slide=${i + 1}`, text: slide.textContent?.replace(/\s+/g, ' ') ?? '' })))
    }, 1500)
    return () => clearTimeout(timer)
  }, [count, file])

  const toggleFlip = () => {
    rememberFlip(!flip)
    // Leaving the page-turn view: bring the scrolling view to the slide that was open.
    if (flip) void controller?.goToSlide(slide)
    setFlip(!flip)
  }

  const quote = () => {
    const text = window.getSelection()?.toString().trim()
    if (text) sendQuote({ text, source: `${baseName(file.name)}, slide ${slide + 1}`, book: file.name, place: `slide=${slide + 1}` })
  }

  if (error) return <div className="viewer-message">These slides could not be opened. {error}</div>

  return (
    <div className="viewer" onPointerDownCapture={() => { if (count) tellPlace({ book: file.name, place: `slide=${slide + 1}` }) }}>
      <div className="viewer-bar">
        <span className="viewer-pos">{count ? `${slide + 1} / ${count}` : '…'}</span>
        {count > 0 && <LectureChip book={file.name} place={`slide=${slide + 1}`} />}
        <span className="spacer" />
        {count > 0 && <Tool icon={Presentation} label="Present" hint="Show the slides on the whole screen, from this one (F5 from the start)" onClick={() => setPresenting(true)} />}
        <Tool icon={TextQuote} label="Quote" hint="Copy the selected text into your notes" onClick={quote} />
        <Tool icon={BookOpen} label="Flip" hint="Turn slides like pages" on={flip} onClick={toggleFlip} />
        {onEdit && <Tool icon={PenLine} label="Edit" hint="Change it as in PowerPoint: text, shapes, pictures, tables, slides and their order, notes; save it back" onClick={onEdit} />}
      </div>
      <div ref={zoomBody} className="viewer-body">
        {/* The scrolling view stays in place underneath: the page-turn view draws its slides through it. */}
        <div className="ppt-host" style={{ visibility: turning ? 'hidden' : undefined }}>
          <ReactPptxViewer
            source={file}
            defaultZoom="fit-width"
            showToolbar={false}
            showThumbnails={false}
            height="100%"
            onReady={setController}
            onLoad={presentation => setCount(presentation.document.slides.length)}
            onSlideChange={index => { if (!turning) setSlide(index) }}
            onError={e => setError(plainProblem(e))}
          />
        </div>
        {turning && <SlidesView controller={controller} count={count} start={slide} onSlide={setSlide} />}
        {presenting && <Present slides={() => [...document.querySelectorAll<HTMLElement>('.ppt-host .rpv-normalized-slide')]} start={slide} notes={index => speakerNotes[index] ?? ''}
          onSlide={index => { setSlide(index); void controller?.goToSlide(index) }} onClose={() => setPresenting(false)} />}
      </div>
    </div>
  )
}
