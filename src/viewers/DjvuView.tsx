import { useEffect, useRef, useState } from 'react'
import { usePinchZoom } from '../lib/pinch'
import FlipBook from './FlipBook'
import { BookOpen, Download, Ellipsis, FileText, ImagePlus, Moon, ZoomIn, ZoomOut } from 'lucide-react'
import { Menu, Tool } from '../ui'
import { baseName, prefersFlip, rememberFlip, saveFileAs, sendClip, sendQuote } from '../lib/platform'
import { useTheme } from '../lib/theme'
import { plainProblem } from '../lib/problems'

type Size = { width: number; height: number; dpi?: number }
type Task<T> = { run(): Promise<T> }
type DjvuWorker = {
  createDocument(buffer: ArrayBuffer): Promise<void>
  terminate(): void
  doc: {
    getPagesSizes(): Task<Size[]>
    getPage(page: number): { getImageData(): Task<ImageData> }
  }
}

const FLIP_CHUNK = 60
const libraryUrl = () => new URL('djvu/djvu.js', document.baseURI).href

// DjVu.js is a classic script that defines a global; it is loaded once, on first use.
let library: Promise<{ Worker: new (path: string) => DjvuWorker }> | undefined
const loadLibrary = () => (library ??= new Promise((resolve, reject) => {
  const script = document.createElement('script')
  script.src = libraryUrl()
  script.onload = () => resolve((window as unknown as { DjVu: { Worker: new (path: string) => DjvuWorker } }).DjVu)
  script.onerror = () => reject(new Error('DjVu.js did not load'))
  document.head.append(script)
}))

const toCanvas = (image: ImageData) => {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  return canvas
}

// DjVu books, decoded page by page with DjVu.js.
export default function DjvuView({ file }: { file: File }) {
  const list = useRef<HTMLDivElement>(null)
  const worker = useRef<DjvuWorker | null>(null)
  const [sizes, setSizes] = useState<Size[] | null>(null)
  const zoomBody = useRef<HTMLDivElement>(null)
  usePinchZoom(zoomBody, !!sizes)
  const [page, setPage] = useState(() => Number(localStorage.getItem(`sidepage:place:${file.name}`)) || 1)
  const [flip, setFlip] = useState<{ pages: string[]; ratio: number; first: number } | null>(null)
  const [flipping, setFlipping] = useState(prefersFlip)
  const [error, setError] = useState('')
  // A scan is one picture: the app cannot tell its text from its photographs. In the dark theme the reader
  // decides: leave it dimmed, or turn the whole page light-on-dark (which turns photographs too).
  const theme = useTheme()
  const [inverted, setInverted] = useState(() => localStorage.getItem('sidepage:invert-scans') === '1')
  const toggleInverted = () => {
    localStorage.setItem('sidepage:invert-scans', inverted ? '0' : '1')
    setInverted(!inverted)
  }
  const placeKey = `sidepage:place:${file.name}`

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const DjVu = await loadLibrary()
      const instance = new DjVu.Worker(libraryUrl())
      worker.current = instance
      await instance.createDocument(await file.arrayBuffer())
      const pages = await instance.doc.getPagesSizes().run()
      if (!cancelled) setSizes(pages)
    })().catch(e => setError(plainProblem(e)))
    return () => {
      cancelled = true
      worker.current?.terminate()
      worker.current = null
    }
  }, [file])

  // Pages are decoded as they come into view, and the one on screen is remembered.
  useEffect(() => {
    if (!sizes || flipping || !list.current) return
    const slots = [...list.current.children] as HTMLElement[]
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const slot = entry.target as HTMLElement
        const number = Number(slot.dataset.page)
        if (!entry.isIntersecting) continue
        if (slot.dataset.drawn) continue
        slot.dataset.drawn = '1'
        void worker.current?.doc.getPage(number).getImageData().run().then(image => slot.replaceChildren(toCanvas(image)))
      }
    }, { root: list.current.parentElement, rootMargin: '600px 0px' })
    // The page being read is the one across the middle of the window. (Pages are drawn well before they come into view,
    // so what is being drawn says nothing about where the reader is.)
    const reading = new IntersectionObserver(entries => {
      const here = entries.find(entry => entry.isIntersecting)
      if (!here) return
      const number = Number((here.target as HTMLElement).dataset.page)
      setPage(number)
      localStorage.setItem(placeKey, String(number))
    }, { root: list.current.parentElement, rootMargin: '-50% 0px -50% 0px' })
    slots.forEach(slot => { observer.observe(slot); reading.observe(slot) })
    const saved = Number(localStorage.getItem(placeKey))
    if (saved > 1 && saved <= slots.length) slots[saved - 1].scrollIntoView()
    return () => { observer.disconnect(); reading.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizes, flipping])

  useEffect(() => {
    if (!flipping || !sizes || !worker.current) return
    let cancelled = false
    const urls: string[] = []
    const first = Math.floor((page - 1) / FLIP_CHUNK) * FLIP_CHUNK + 1
    const last = Math.min(sizes.length, first + FLIP_CHUNK - 1)
    ;(async () => {
      for (let n = first; n <= last && !cancelled; n++) {
        const canvas = toCanvas(await worker.current!.doc.getPage(n).getImageData().run())
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
        if (blob) urls.push(URL.createObjectURL(blob))
      }
      if (!cancelled) setFlip({ pages: urls, ratio: sizes[first - 1].height / sizes[first - 1].width, first })
    })()
    return () => {
      cancelled = true
      setFlip(null)
      urls.forEach(url => URL.revokeObjectURL(url))
    }
    // The chunk is chosen when flip mode is entered; flipping inside it must not re-render it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipping, sizes])

  // What a DjVu reader offers besides reading: go to a page, larger or smaller, the page as a picture or its words in
  // the notes, and the whole book made into a PDF that any device opens.
  const [zoom, setZoom] = useState(1)
  const [busy, setBusy] = useState('')
  const pageCanvas = async (n: number) => toCanvas(await worker.current!.doc.getPage(n).getImageData().run())
  const goToPage = (n: number) => { const to = Math.max(1, Math.min(sizes?.length ?? 1, n)); setPage(to); list.current?.querySelector(`[data-page="${to}"]`)?.scrollIntoView({ block: 'start' }) }
  const pageToNotes = async () => sendClip({ image: (await pageCanvas(page)).toDataURL('image/jpeg', 0.88), source: `${baseName(file.name)}, p. ${page}`, book: file.name, place: `page=${page}` })
  const pageWords = async () => {
    setBusy('Reading the words on this page…')
    try { const { readText } = await import('../lib/ocr'); const text = await readText(await pageCanvas(page)); sendQuote({ text, source: `${baseName(file.name)}, p. ${page}`, book: file.name, place: `page=${page}` }); setBusy('') }
    catch { setBusy('The text reader could not be fetched. It needs the internet the first time.') }
  }
  const asPdf = async () => {
    if (!sizes) return
    const { PDFDocument } = await import('pdf-lib')
    const out = await PDFDocument.create()
    for (let n = 1; n <= sizes.length; n++) {
      setBusy(`Making the PDF… page ${n} of ${sizes.length}`)
      const canvas = await pageCanvas(n)
      const jpeg = await out.embedJpg(await (await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!), 'image/jpeg', 0.85))).arrayBuffer())
      // Pages keep their printed size, from the resolution each was scanned at (300 dots an inch when none is given).
      const dpi = sizes[n - 1]?.dpi || 300
      const w = canvas.width * 72 / dpi, h = canvas.height * 72 / dpi
      out.addPage([w, h]).drawImage(jpeg, { x: 0, y: 0, width: w, height: h })
    }
    await saveFileAs(`${baseName(file.name)}.pdf`, await out.save())
    setBusy('')
  }
  useEffect(() => { if (list.current) (list.current.style as unknown as { zoom: string }).zoom = String(zoom) }, [zoom, sizes, flipping])

  if (error) return <div className="viewer-message">This DjVu file could not be opened. {error}</div>
  if (!sizes) return <div className="viewer-message">Opening…</div>

  return (
    <div className={inverted ? 'viewer invert-scans' : 'viewer'}>
      <div className="viewer-bar">
        <label className="viewer-pos page-jump"><input type="number" min={1} max={sizes.length} value={page} aria-label="Page" onChange={e => goToPage(+e.target.value)} /> / {sizes.length}</label>
        {busy && <span className="viewer-pos">{busy}</span>}
        <span className="spacer" />
        {!flipping && <>
          <Tool quiet icon={ZoomOut} label="Zoom out" onClick={() => setZoom(z => Math.max(0.4, +(z - 0.15).toFixed(2)))} />
          <Tool quiet icon={ZoomIn} label="Zoom in" onClick={() => setZoom(z => Math.min(4, +(z + 0.15).toFixed(2)))} />
        </>}
        <Menu quiet icon={Ellipsis} label="Tools" hint="This page into notes, its words, the book as a PDF">
          <div className="picture-menu">
            <button onClick={() => void pageToNotes()}><ImagePlus size={16} />This page into notes</button>
            <button onClick={() => void pageWords()}><FileText size={16} />The words of this page into notes</button>
            <button onClick={() => void asPdf()}><Download size={16} />Save the book as a PDF</button>
          </div>
        </Menu>
        {theme === 'dark' && <Tool icon={Moon} label="Dark pages" hint="Show scanned pages light-on-dark. Photographs in them are inverted too." on={inverted} onClick={toggleInverted} />}
        <Tool icon={BookOpen} label="Flip" hint="Turn pages like paper" on={flipping} onClick={() => { rememberFlip(!flipping); setFlipping(!flipping) }} />
      </div>
      <div ref={zoomBody} className="viewer-body">
        {flipping
          ? flip
            ? <FlipBook tinted pages={flip.pages} ratio={flip.ratio} startPage={page - flip.first} onFlip={i => {
                setPage(flip.first + i)
                localStorage.setItem(placeKey, String(flip.first + i))
              }} />
            : <div className="viewer-message">Preparing pages…</div>
          : <div ref={list} className="slide-list djvu-list">
              {sizes.map((size, i) => (
                <div key={i} data-page={i + 1} className="djvu-page" style={{ aspectRatio: `${size.width} / ${size.height}` }} />
              ))}
            </div>}
      </div>
    </div>
  )
}
