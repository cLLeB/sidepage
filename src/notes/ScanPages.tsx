import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, FileDown, ImagePlus, Trash2, X } from 'lucide-react'
import { addonProblem, addonScript, fromNpm } from '../lib/addons'
import { openFileNow } from '../lib/platform'

// Paper pages into a PDF: photos of pages (or the camera), each page found in the picture, straightened and
// flattened by jscanify (puffinsoft/jscanify, MIT) on OpenCV.js (Apache-2.0), then put together by pdf-lib.
// Everything happens on this device.
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
let ready: Promise<Any> | null = null
function scanner(): Promise<Any> {
  ready ??= (async () => {
    await addonScript(fromNpm('@techstark/opencv-js@4.10.0-release.1', 'dist/opencv.js'))
    const win = window as unknown as { cv: Any; jscanify: new () => Any }
    // OpenCV.js starts its engine after loading: wait for it.
    if (win.cv instanceof Promise) win.cv = await win.cv
    if (!win.cv.Mat) await new Promise<void>(resolve => { win.cv.onRuntimeInitialized = () => resolve() })
    await addonScript(fromNpm('jscanify@1.4.3', 'src/jscanify.min.js'))
    return new win.jscanify()
  })()
  ready.catch(() => { ready = null })
  return ready
}
// A4 at about 150 dots per inch.
const WIDTH = 1240, HEIGHT = 1754

export default function ScanPages({ onClose }: { onClose(): void }) {
  const [pages, setPages] = useState<string[]>([])
  const [busy, setBusy] = useState('Getting the page finder ready…')
  const [live, setLive] = useState(false)
  const [clean, setClean] = useState(true)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => { void scanner().then(() => setBusy('')).catch(error => setBusy(addonProblem(error))) }, [])
  useEffect(() => () => stream.current?.getTracks().forEach(track => track.stop()), [])

  // One picture: the page in it found and straightened (the whole picture when no page edge is found).
  const add = async (source: HTMLImageElement | HTMLCanvasElement) => {
    const found = await scanner()
    let page: HTMLCanvasElement
    try { page = found.extractPaper(source, WIDTH, HEIGHT) } catch { page = document.createElement('canvas') }
    if (!page.width) {
      page = document.createElement('canvas')
      page.width = WIDTH; page.height = HEIGHT
      page.getContext('2d')!.drawImage(source, 0, 0, WIDTH, HEIGHT)
    }
    // Like a scanner: grey, with the paper white and the ink dark.
    if (clean) {
      const flat = document.createElement('canvas')
      flat.width = page.width; flat.height = page.height
      const ctx = flat.getContext('2d')!
      ctx.filter = 'grayscale(1) contrast(1.45) brightness(1.08)'
      ctx.drawImage(page, 0, 0)
      page = flat
    }
    setPages(all => [...all, page.toDataURL('image/jpeg', 0.85)])
  }
  const fromFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy('Finding the pages…')
    try {
      for (const file of [...files]) {
        const image = new Image()
        image.src = URL.createObjectURL(file)
        await image.decode()
        await add(image)
        URL.revokeObjectURL(image.src)
      }
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  const camera = async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 } } })
      setLive(true)
      setTimeout(() => { if (video.current) { video.current.srcObject = stream.current; void video.current.play() } }, 0)
    } catch { setBusy('The camera could not be used. Add photos of the pages instead.') }
  }
  const snap = async () => {
    const el = video.current
    if (!el) return
    const frame = document.createElement('canvas')
    frame.width = el.videoWidth; frame.height = el.videoHeight
    frame.getContext('2d')!.drawImage(el, 0, 0)
    await add(frame)
  }
  const makePdf = async () => {
    setBusy('Making the PDF…')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.create()
      for (const page of pages) {
        const jpg = await pdf.embedJpg(await (await fetch(page)).arrayBuffer())
        pdf.addPage([595, 842]).drawImage(jpg, { x: 0, y: 0, width: 595, height: 842 })
      }
      const name = `Scanned pages ${new Date().toLocaleDateString('en-CA')} ${new Date().toTimeString().slice(0, 5).replace(':', '.')}.pdf`
      openFileNow(new File([(await pdf.save()) as Uint8Array<ArrayBuffer>], name, { type: 'application/pdf' }))
      onClose()
    } catch (error) { setBusy(String((error as Error)?.message ?? error)) }
  }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette scan-pages" role="dialog" aria-label="Scan pages" onClick={e => e.stopPropagation()}>
        <div className="scan-head">
          <h2>Scan pages</h2>
          <button className="menu-x" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button>
        </div>
        <p className="guide-wait">Photograph each page on a darker surface. Each page is found, straightened and flattened, then they become one PDF. It all happens on this device.</p>
        <div className="device-ai-row">
          <button className="soft" disabled={!!busy && !busy.startsWith('The camera')} onClick={() => picker.current?.click()}><ImagePlus size={16} aria-hidden /> Add photos</button>
          {!live && <button className="soft" disabled={!!busy && !busy.startsWith('The camera')} onClick={() => void camera()}><Camera size={16} aria-hidden /> Use the camera</button>}
          <label className="scan-clean"><input type="checkbox" checked={clean} onChange={e => setClean(e.target.checked)} /> Make it look scanned</label>
        </div>
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={e => { void fromFiles(e.target.files); e.target.value = '' }} />
        {live && <div className="scan-live">
          <video ref={video} muted playsInline />
          <button className="primary" onClick={() => void snap()}><Camera size={16} aria-hidden /> Take this page</button>
        </div>}
        {busy && <p className="guide-wait">{busy}</p>}
        {pages.length > 0 && <div className="scan-pages-list">
          {pages.map((page, i) => <figure key={i}>
            <img src={page} alt={`Page ${i + 1}`} />
            <figcaption>{i + 1}<button aria-label={`Take out page ${i + 1}`} onClick={() => setPages(all => all.filter((_, j) => j !== i))}><Trash2 size={13} aria-hidden /></button></figcaption>
          </figure>)}
        </div>}
        <div className="dialog-actions">
          <button className="primary" disabled={!pages.length || !!busy} onClick={() => void makePdf()}><FileDown size={16} aria-hidden /> Make a PDF of {pages.length} {pages.length === 1 ? 'page' : 'pages'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
