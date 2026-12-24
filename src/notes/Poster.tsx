import { useEffect, useMemo, useRef, useState } from 'react'
import { Grid2x2, ImagePlus } from 'lucide-react'
import { layPoster, POSTER_PAPERS, savePoster, type Poster } from '../lib/poster'
import { openPicture } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// A picture over several sheets of paper (lib/poster.ts), shown with the sheets it falls on.
export default function PosterSheet({ onClose }: { onClose(): void }) {
  const [picture, setPicture] = useState<{ name: string; canvas: HTMLCanvasElement } | null>(null)
  const [poster, setPoster] = useState<Poster>({ paper: 'a4', across: 2, way: 'auto', overlap: 10 })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)
  const laid = useMemo(() => picture && layPoster(picture.canvas.width, picture.canvas.height, poster), [picture, poster])
  useEffect(() => {
    const canvas = view.current
    if (!canvas || !picture || !laid) return
    const { across, down, innerW, innerH, w, h } = laid, stepX = innerW - poster.overlap, stepY = innerH - poster.overlap
    const allW = across * innerW - (across - 1) * poster.overlap, allH = down * innerH - (down - 1) * poster.overlap, scale = 900 / Math.max(allW, allH)
    canvas.width = allW * scale; canvas.height = allH * scale
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(picture.canvas, 0, (allH - h) / 2 * scale, w * scale, h * scale)
    ctx.lineWidth = 2; ctx.setLineDash([9, 6])
    const line = (x1: number, y1: number, x2: number, y2: number) => { for (const [colour, off] of [['#ffffff', 0], ['#1f6feb', 7.5]] as const) { ctx.strokeStyle = colour; ctx.lineDashOffset = off; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke() } }
    for (let c = 1; c < across; c++) line((c * stepX + poster.overlap / 2) * scale, 0, (c * stepX + poster.overlap / 2) * scale, canvas.height)
    for (let r = 1; r < down; r++) line(0, (r * stepY + poster.overlap / 2) * scale, canvas.width, (r * stepY + poster.overlap / 2) * scale)
  }, [picture, laid, poster])
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (file) setPicture({ name: file.name, canvas: await openPicture(file, 8000) }); return '' })
  const save = () => work(async () => { const sheets = await savePoster(picture!.name, picture!.canvas, poster); return `Saved ${many(sheets, 'sheet')}. Print them at their own size (100%), cut along the marks and glue.` })
  // Fewer than about 60 dots an inch looks blocky even from across a room.
  const coarse = picture && laid && picture.canvas.width / (laid.w / 25.4) < 60
  return (
    <ToolSheet wide name="A picture as a wall poster" note="Printed over several sheets that overlap a little, to cut and glue into one." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={picture ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {picture ? 'Another picture' : 'Choose a picture'}</button>
      {picture && <button className="primary" disabled={busy} onClick={() => void save()}><Grid2x2 size={16} aria-hidden /> Save the sheets</button>}
    </>}>
      {picture && laid && <>
        <canvas ref={view} className="tool-canvas" aria-hidden />
        <p className="menu-note">{`${Math.round(laid.w / 10)} × ${Math.round(laid.h / 10)} cm, on ${many(laid.across * laid.down, 'sheet')}`}</p>
        <div className="tool-row">
          <label>Sheets across<select value={poster.across} onChange={e => setPoster({ ...poster, across: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 8].map(n => <option key={n}>{n}</option>)}</select></label>
          <label>Paper<select value={poster.paper} onChange={e => setPoster({ ...poster, paper: e.target.value as Poster['paper'] })}>{Object.entries(POSTER_PAPERS).map(([id, paper]) => <option key={id} value={id}>{paper.name}</option>)}</select></label>
          <label>The sheets<select value={poster.way} onChange={e => setPoster({ ...poster, way: e.target.value as Poster['way'] })}><option value="auto">Whichever saves paper</option><option value="tall">Upright</option><option value="wide">On their side</option></select></label>
          <label>They overlap by<select value={poster.overlap} onChange={e => setPoster({ ...poster, overlap: Number(e.target.value) })}><option value={0}>Nothing</option><option value={5}>5 mm</option><option value={10}>10 mm</option><option value={20}>20 mm</option></select></label>
        </div>
        {coarse && <p className="menu-note" role="alert">This picture is small for this size: it will look blocky from near.</p>}
      </>}
    </ToolSheet>
  )
}
