import { useEffect, useRef, useState } from 'react'
import { Grid3x3, ImagePlus } from 'lucide-react'
import { tilesOf } from '../lib/framePicture'
import { openPicture, pictureBytes, savePictures } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// A picture cut into tiles (lib/framePicture.ts), numbered in the order they are read.
export default function PictureTiles({ onClose }: { onClose(): void }) {
  const [picture, setPicture] = useState<{ name: string; canvas: HTMLCanvasElement; photo: boolean } | null>(null)
  const [grid, setGrid] = useState({ across: 3, down: 3, square: false })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = view.current
    if (!canvas || !picture) return
    const { width, height } = picture.canvas, tile = grid.square ? Math.min(width / grid.across, height / grid.down) : 0, w = tile || width / grid.across, h = tile || height / grid.down, gap = 8
    const scale = 800 / (w * grid.across)
    canvas.width = 800 + gap * (grid.across - 1); canvas.height = h * grid.down * scale + gap * (grid.down - 1)
    const ctx = canvas.getContext('2d')!, x0 = (width - w * grid.across) / 2, y0 = (height - h * grid.down) / 2
    ctx.imageSmoothingQuality = 'high'
    for (let r = 0; r < grid.down; r++) for (let c = 0; c < grid.across; c++) ctx.drawImage(picture.canvas, x0 + c * w, y0 + r * h, w, h, c * (w * scale + gap), r * (h * scale + gap), w * scale, h * scale)
  }, [picture, grid])
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (file) setPicture({ name: baseName(file.name), canvas: await openPicture(file), photo: /\.(jpe?g|heic|heif)$/i.test(file.name) }); return '' })
  const save = () => work(async () => {
    const tiles = tilesOf(picture!.canvas, grid.across, grid.down, grid.square), digits = String(tiles.length).length, type = picture!.photo ? 'jpeg' : 'png', made = []
    for (const [i, tile] of tiles.entries()) made.push({ name: `${picture!.name} ${String(i + 1).padStart(digits, '0')}.${type === 'jpeg' ? 'jpg' : 'png'}`, bytes: await pictureBytes(tile, type, 0.95) })
    await savePictures(made, `${picture!.name} (tiles).zip`)
    return `Saved ${tiles.length} tiles, together in a zip.`
  })
  const count = (key: 'across' | 'down', label: string) => <label>{label}<input type="number" min={1} max={20} value={grid[key]} onChange={e => setGrid({ ...grid, [key]: Math.min(20, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} /></label>
  return (
    <ToolSheet name="Cut a picture into tiles" note="For a grid of posts, a puzzle, or a map in pieces. They are numbered row by row." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={picture ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {picture ? 'Another picture' : 'Choose a picture'}</button>
      {picture && <button className="primary" disabled={busy || grid.across * grid.down < 2} onClick={() => void save()}><Grid3x3 size={16} aria-hidden /> Save the tiles</button>}
    </>}>
      {picture && <>
        <canvas ref={view} className="tool-canvas tiles-view" aria-hidden />
        <div className="tool-row">{count('across', 'Columns')}{count('down', 'Rows')}</div>
        <div className="tool-checks"><label><input type="checkbox" checked={grid.square} onChange={e => setGrid({ ...grid, square: e.target.checked })} /> Every tile a square</label></div>
      </>}
    </ToolSheet>
  )
}
