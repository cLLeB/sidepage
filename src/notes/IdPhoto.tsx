import { useEffect, useRef, useState } from 'react'
import { IdCard, ImagePlus, Printer } from 'lucide-react'
import { blank, openPicture, printedJpeg, toSize, underWeight } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// The sizes passports, visas and forms ask for, in millimetres, and how much of the height the face takes, chin to crown.
const SIZES = [
  { id: '35x45', name: '35 × 45 mm: Ghana, UK, EU, Schengen, most of the world', w: 35, h: 45, face: 0.75 },
  { id: '51x51', name: '2 × 2 in (51 × 51 mm): USA, India', w: 51, h: 51, face: 0.6 },
  { id: '50x70', name: '50 × 70 mm: Canada', w: 50, h: 70, face: 0.48 },
  { id: '33x48', name: '33 × 48 mm: China', w: 33, h: 48, face: 0.66 },
  { id: '40x60', name: '40 × 60 mm: Dubai and others', w: 40, h: 60, face: 0.65 },
  { id: '25x35', name: '25 × 35 mm: a card or a CV', w: 25, h: 35, face: 0.72 },
] as const
const PAPERS = [{ id: '10x15', name: '10 × 15 cm photo paper', w: 152, h: 102 }, { id: 'a4', name: 'A4', w: 210, h: 297 }] as const
const DPI = 300, px = (mm: number) => Math.round(mm / 25.4 * DPI)

// A photo for a passport or a form: moved and enlarged behind the frame until the face fits the oval, its background made
// white if asked, saved alone or as many as fit on a sheet of photo paper with lines to cut along.
export default function IdPhoto({ onClose }: { onClose(): void }) {
  const [photo, setPhoto] = useState<{ name: string; canvas: HTMLCanvasElement; original: HTMLCanvasElement } | null>(null)
  const [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[0])
  const [place, setPlace] = useState({ x: 0.5, y: 0.45, zoom: 1.3 })
  const [paper, setPaper] = useState<(typeof PAPERS)[number]>(PAPERS[0])
  const [most, setMost] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const stage = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ x: number; y: number } | null>(null)
  const draw = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!, from = photo!.canvas
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    const scale = Math.max(canvas.width / from.width, canvas.height / from.height) * place.zoom
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(from, canvas.width / 2 - place.x * from.width * scale, canvas.height / 2 - place.y * from.height * scale, from.width * scale, from.height * scale)
  }
  useEffect(() => { const c = stage.current; if (!c || !photo) return; c.height = 420; c.width = Math.round(420 * size.w / size.h); draw(c) }, [photo, size, place]) // eslint-disable-line react-hooks/exhaustive-deps
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (file) { const canvas = await openPicture(file, 3600); setPhoto({ name: baseName(file.name), canvas, original: canvas }); setPlace({ x: 0.5, y: 0.45, zoom: 1.3 }) } return '' })
  const white = () => work(async () => {
    if (photo!.canvas !== photo!.original) { setPhoto({ ...photo!, canvas: photo!.original }); return '' }
    const { hfPipeline } = await import('../lib/addons')
    const remover = await hfPipeline<(input: string) => Promise<unknown>>('background-removal', 'onnx-community/ISNet-ONNX', step => setSaid(step))
    setSaid('Taking the background away…')
    const small = photo!.original.width > 2000 || photo!.original.height > 2000 ? toSize(photo!.original, photo!.original.width / 2, photo!.original.height / 2) : photo!.original
    const answer = await remover(small.toDataURL('image/png')), cut = ((Array.isArray(answer) ? answer[0] : answer) as { toCanvas(): HTMLCanvasElement | OffscreenCanvas }).toCanvas()
    const canvas = blank(cut.width, cut.height, '#ffffff')
    canvas.getContext('2d')!.drawImage(cut, 0, 0)
    setPhoto({ ...photo!, canvas })
    return ''
  })
  const one = () => { const canvas = blank(px(size.w), px(size.h)); draw(canvas); return canvas }
  const saveOne = () => work(async () => {
    const limit = Number(most) * 1024, canvas = one()
    await saveFileAs(`${photo!.name} ${size.w}x${size.h}mm.jpg`, limit > 0 ? await underWeight(canvas, 'jpeg', limit, false) : await printedJpeg(canvas, DPI))
    return `Saved: ${canvas.width} × ${canvas.height} px.`
  })
  const saveSheet = () => work(async () => {
    const photoCanvas = one(), gap = px(3), edge = px(4), W = px(paper.w), H = px(paper.h)
    const fit = (w: number, h: number) => ({ across: Math.floor((W - 2 * edge + gap) / (w + gap)), down: Math.floor((H - 2 * edge + gap) / (h + gap)) })
    const { across, down } = fit(photoCanvas.width, photoCanvas.height)
    if (across * down < 1) throw new Error('This photo is larger than the paper.')
    const sheet = blank(W, H, '#ffffff'), ctx = sheet.getContext('2d')!
    const x0 = (W - across * (photoCanvas.width + gap) + gap) / 2, y0 = (H - down * (photoCanvas.height + gap) + gap) / 2
    ctx.strokeStyle = '#b8b8b8'; ctx.lineWidth = 1
    for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) { const x = Math.round(x0 + c * (photoCanvas.width + gap)), y = Math.round(y0 + r * (photoCanvas.height + gap)); ctx.drawImage(photoCanvas, x, y); ctx.strokeRect(x - 0.5, y - 0.5, photoCanvas.width + 1, photoCanvas.height + 1) }
    await saveFileAs(`${photo!.name} (${across * down} to print).jpg`, await printedJpeg(sheet, DPI))
    return `Saved ${across * down} photos on one sheet. Print it at its own size (100%).`
  })
  const at = (e: React.PointerEvent) => { const box = stage.current!.getBoundingClientRect(); return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height } }
  const drag = (e: React.PointerEvent) => {
    if (!held.current || !photo) return
    const now = at(e), from = photo.canvas, c = stage.current!, scale = Math.max(c.width / from.width, c.height / from.height) * place.zoom
    const dx = (now.x - held.current.x) * c.width / (from.width * scale), dy = (now.y - held.current.y) * c.height / (from.height * scale)
    held.current = now
    setPlace({ ...place, x: Math.min(1, Math.max(0, place.x - dx)), y: Math.min(1, Math.max(0, place.y - dy)) })
  }
  return (
    <ToolSheet name="Passport or ID photo" note="Drag and enlarge the photo until the face fills the oval, chin at the bottom and top of the head at the top." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={photo ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {photo ? 'Another photo' : 'Choose a photo'}</button>
      {photo && <button className="soft" disabled={busy} onClick={() => void saveOne()}><IdCard size={16} aria-hidden /> Save one</button>}
      {photo && <button className="primary" disabled={busy} onClick={() => void saveSheet()}><Printer size={16} aria-hidden /> Save a sheet to print</button>}
    </>}>
      <div className="tool-row"><label>Size<select value={size.id} onChange={e => setSize(SIZES.find(s => s.id === e.target.value)!)}>{SIZES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
      {photo && <>
        <div className="id-photo"><canvas ref={stage} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); held.current = at(e) }} onPointerMove={drag} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }} /><i aria-hidden style={{ height: `${size.face * 100}%`, aspectRatio: '0.74', top: `${(1 - size.face) * 42}%` }} /></div>
        <div className="tool-row">
          <label style={{ flexGrow: 2 }}>Enlarge<input type="range" min={1} max={6} step={0.02} value={place.zoom} onChange={e => setPlace({ ...place, zoom: Number(e.target.value) })} /></label>
          <button className="soft" disabled={busy} onClick={() => void white()}>{photo.canvas === photo.original ? 'White background' : 'Its own background'}</button>
        </div>
        <div className="tool-row">
          <label>Print on<select value={paper.id} onChange={e => setPaper(PAPERS.find(p => p.id === e.target.value)!)}>{PAPERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>One no heavier than (KB)<input type="number" min={5} value={most} placeholder="No limit" onChange={e => setMost(e.target.value)} /></label>
        </div>
      </>}
    </ToolSheet>
  )
}
