import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { usePinchZoom } from '../lib/pinch'
import { BookA, Download, Languages, ListTree, Minus, Pause, PenLine, Play, Plus, Search, Square, TextQuote, Volume2 } from 'lucide-react'
import { useReadHere } from '../lib/readHere'
import { canSpeak } from '../lib/speech'
import { HighlightsMenu } from './ReaderMenus'
import { useTextHighlights } from './TextHighlights'
import { lookUp, translate } from '../Extras'
import { Menu, Tool } from '../ui'
import { baseName, extensionOf, onGoToPlace, saveFileAs, sendQuote, tellPlace } from '../lib/platform'
import { keepWords } from '../lib/library'
import { installOfficeFonts } from '../lib/officeFonts'
import { plainProblem } from '../lib/problems'

// Office's fonts, shared with every other office viewer (lib/officeFonts.ts).
installOfficeFonts()

// The pages a document was drawn as: Word's own pages, or the one sheet the others are set on.
const pagesOf = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('section.docx, .sheet')]

// Word documents can be edited as Word edits them; the editor is loaded only when Edit is chosen.
const WordEditor = lazy(() => import('./WordEditor'))
const EDITABLE = ['docx', 'docm', 'dotx', 'dotm']
// OpenDocument text and RTF are edited in the same editor: made into a .docx by Pandoc, and back on saving.
const BY_PANDOC: Record<string, 'odt' | 'rtf'> = { odt: 'odt', ott: 'odt', rtf: 'rtf' }
export default function OfficeView({ file }: { file: File }) {
  const [editing, setEditing] = useState<File | null>(null)
  const [edited, setEdited] = useState<File | null>(null)
  const [state, setState] = useState('')
  useEffect(() => { setEdited(null); setEditing(null); setState('') }, [file])
  const shown = edited ?? file
  const kind = extensionOf(file.name)
  const startEditing = async () => {
    if (EDITABLE.includes(kind)) { setEditing(shown); return }
    try {
      const { convertToBytes } = await import('../lib/convert')
      const docx = await convertToBytes(shown, 'docx', step => setState(step))
      setState(''); setEditing(new File([docx as BlobPart], `${baseName(file.name)}.docx`))
    } catch (error) {
      // Said for a moment, then the document is shown again.
      setState(`It could not be opened for editing. ${plainProblem(error)}`)
      setTimeout(() => setState(''), 6000)
    }
  }
  const encode = BY_PANDOC[kind] ? async (docx: Uint8Array) => {
    const { convertToBytes } = await import('../lib/convert')
    return convertToBytes(new File([docx as BlobPart], 'edited.docx'), BY_PANDOC[kind])
  } : undefined
  if (editing) return <Suspense fallback={<div className="viewer-message">Opening the editor…</div>}><WordEditor file={editing} original={encode ? shown : undefined} encode={encode} onDone={next => { if (next) setEdited(next); setEditing(null) }} /></Suspense>
  if (state) return <div className="viewer"><div className="viewer-message">{state}</div></div>
  return <OfficeReader key={edited ? edited.lastModified : 'first'} file={shown} onEdit={EDITABLE.includes(kind) || BY_PANDOC[kind] ? () => void startEditing() : undefined} pandoc={!!BY_PANDOC[kind]} />
}

// Word documents (docx-preview, and @file-viewer/doc for Word 97–2003), RTF (rtf.js) and OpenDocument text (odf-kit).
function OfficeReader({ file, onEdit, pandoc }: { file: File; onEdit?: () => void; pandoc?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const marks = useTextHighlights(host, file, ready)
  // Read aloud as Word's and Edge's Read Aloud do: from the words picked or the top of the view, each sentence lit.
  const voice = useReadHere(host)

  useEffect(() => {
    const el = host.current!
    let cancelled = false
    // Pages keep their real width; shrink them to fit a narrow panel.
    const fit = () => {
      const page = el.querySelector<HTMLElement>('section.docx')
      if (page) el.style.setProperty('--fit', String(Math.min(1, (el.clientWidth - 40) / page.offsetWidth)))
    }
    const resize = new ResizeObserver(fit)
    resize.observe(el)
    const kind = extensionOf(file.name)
    const page = () => {
      const sheet = document.createElement('article')
      sheet.className = 'sheet'
      el.append(sheet)
      return sheet
    }
    const render = async () => {
      if (kind === 'rtf') {
        const { RTFJS } = await import('rtf.js')
        RTFJS.loggingEnabled(false)
        const parts = await new RTFJS.Document(await file.arrayBuffer(), {}).render()
        if (!cancelled) page().append(...parts)
      } else if (kind === 'doc' || kind === 'dot') {
        const { parseMsDocToHtml, mountMsDoc } = await import('@file-viewer/doc')
        const rendered = await parseMsDocToHtml(await file.arrayBuffer())
        if (!cancelled) mountMsDoc(page(), rendered)
      } else if (kind === 'odt' || kind === 'ott') {
        const [{ odtToHtml }, { default: purify }] = await Promise.all([import('odf-kit/odt/to-html'), import('dompurify')])
        const html = odtToHtml(new Uint8Array(await file.arrayBuffer()), { fragment: true })
        if (!cancelled) page().innerHTML = purify.sanitize(html)
      } else {
        const { renderAsync } = await import('docx-preview')
        if (!cancelled) await renderAsync(file, el, undefined, { inWrapper: true, breakPages: true })
      }
    }
    render()
      .then(fit)
      .then(() => {
        if (cancelled) return
        setReady(true)
        // Its words, page by page, so the document can be searched, asked and studied like any book.
        void keepWords(file.name, pagesOf(el).map((page, i) => ({ place: `page=${i + 1}`, text: page.innerText })))
      })
      .catch(e => setError(plainProblem(e)))
    return () => {
      cancelled = true
      resize.disconnect()
      el.replaceChildren()
    }
  }, [file])

  // Which page is in view, told to the notes and the study guide; a link in a note brings its page back.
  const [page, setPage] = useState(1)
  // One zoom, whichever way it is asked for: the buttons, Ctrl and the wheel, or a pinch.
  const [zoom, setZoom] = usePinchZoom(host, ready)
  useEffect(() => {
    const el = host.current
    if (!el || !ready) return
    const look = () => {
      const pages = pagesOf(el)
      const top = el.getBoundingClientRect().top + 80
      const index = pages.findIndex(found => found.getBoundingClientRect().bottom > top)
      setPage(Math.max(1, index + 1))
    }
    look()
    el.addEventListener('scroll', look, { passive: true })
    return () => el.removeEventListener('scroll', look)
  }, [ready])
  useEffect(() => { if (ready) tellPlace({ book: file.name, place: `page=${page}` }) }, [page, ready, file])
  useEffect(() => onGoToPlace(({ book, place }) => {
    const number = Number(place.match(/^page=(\d+)/)?.[1])
    if (book !== file.name || !number || !host.current) return
    pagesOf(host.current)[number - 1]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }), [file])

  const quote = () => {
    const text = window.getSelection()?.toString().trim()
    if (text) sendQuote({ text, source: `${baseName(file.name)}, p. ${page}`, book: file.name, place: `page=${page}` })
  }

  // What a word processor offers a reader: the headings to go to, find, larger or smaller, how long it is, and the
  // words saved as Markdown or plain text.
  const [find, setFind] = useState('')
  const headings = () => ready && host.current ? [...host.current.querySelectorAll<HTMLElement>('h1, h2, h3, p[class*="Heading"], p[class*="heading"], p[class*="Title"]')]
    .map(el => ({ el, text: (el.textContent ?? '').trim(), depth: /3/.test(el.tagName + el.className) ? 2 : /2/.test(el.tagName + el.className) ? 1 : 0 })).filter(h => h.text).slice(0, 200) : []
  const words = () => (host.current?.innerText.trim().split(/\s+/).length ?? 0)
  const findNext = () => { if (find) (window as unknown as { find(t: string, c: boolean, b: boolean, w: boolean): boolean }).find(find, false, false, true) }
  const saveAsText = async (markdown: boolean) => {
    const el = host.current
    if (!el) return
    let text = el.innerText
    if (markdown) { const { default: Turndown } = await import('turndown'); text = new Turndown({ headingStyle: 'atx' }).turndown(el.innerHTML) }
    await saveFileAs(`${baseName(file.name)}.${markdown ? 'md' : 'txt'}`, new TextEncoder().encode(text))
  }
  if (error) return <div className="viewer-message">This document could not be opened. {error}</div>

  return (
    <div className="viewer" onPointerDownCapture={() => { if (ready) tellPlace({ book: file.name, place: `page=${page}` }) }}>
      <div className="viewer-bar">
        {ready && pagesOf(host.current!).length > 1 && <span className="viewer-pos">p. {page} / {pagesOf(host.current!).length}</span>}
        <span className="spacer" />
        <Tool quiet icon={Minus} label="Zoom out" onClick={() => setZoom(+(zoom - 0.1).toFixed(2))} />
        <button className="zoom-level" title="Back to 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <Tool quiet icon={Plus} label="Zoom in" onClick={() => setZoom(+(zoom + 0.1).toFixed(2))} />
        <Menu icon={ListTree} label="Contents and find" quiet>
          {close => <div className="picture-menu doc-menu">
            <label className="table-filter"><Search size={14} /><input className="stay" placeholder="Find in the document" value={find} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') findNext() }} /></label>
            {headings().length > 0 && <ul className="aside-list">{headings().map((h, i) => <li key={i}><button style={{ paddingLeft: 8 + h.depth * 14 }} onClick={() => { h.el.scrollIntoView({ behavior: 'smooth', block: 'start' }); close() }}><span className="row-main">{h.text}</span></button></li>)}</ul>}
            <hr />
            <button onClick={() => void saveAsText(true)}><Download size={16} />Save the words as Markdown</button>
            <button onClick={() => void saveAsText(false)}><Download size={16} />Save the words as plain text</button>
            <p className="menu-note">{ready ? `${words().toLocaleString()} words · about ${Math.max(1, Math.round(words() / 230))} min to read` : ''}</p>
          </div>}
        </Menu>
        {voice.speaking && <Tool quiet icon={voice.paused ? Play : Pause} label={voice.paused ? 'Resume reading' : 'Pause reading'} on={voice.paused} onClick={voice.paused ? voice.resume : voice.pause} />}
        {canSpeak && ready && <Tool quiet icon={voice.speaking ? Square : Volume2} label={voice.speaking ? 'Stop reading' : 'Read aloud'} hint="Read aloud from the words picked, or from the top of the view" on={voice.speaking} onClick={voice.toggle} />}
        <HighlightsMenu marks={marks.marks} notebook={baseName(file.name)} onHighlight={colour => void marks.highlight(colour)} onGo={marks.go} onChange={marks.change} onRemove={marks.remove} />
        <Tool icon={TextQuote} label="Quote" hint="Copy the selected text into your notes" onClick={quote} />
        <Tool icon={BookA} label="Look up" hint="What the selected word means" onClick={() => lookUp(window.getSelection()?.toString())} />
          <Tool icon={Languages} label="Translate" hint="Translate the selected passage (sent to a free online service)" onClick={() => translate(window.getSelection()?.toString())} />
        {onEdit && <Tool icon={PenLine} label="Edit" hint={pandoc ? 'Change it in the Word editor, and save it back as it was (page layout may be simplified)' : 'Change it as in Word: text, styles, tables, comments, tracked changes; save it back'} onClick={onEdit} />}
      </div>
      <div ref={host} className="viewer-body office-host" />
    </div>
  )
}
