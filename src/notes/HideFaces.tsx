import { useEffect, useRef, useState } from 'react'
import { Download, ImagePlus } from 'lucide-react'
import { findFaces, hideFaces, type Face, type Hide } from '../lib/faces'
import { openPicture, pictureBytes } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName, saveFileAs } from '../lib/platform'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Faces found and hidden (lib/faces.ts). A tap on one shows it again; a tap anywhere else hides what is there.
export default function HideFaces({ onClose }: { onClose(): void }) {
  const [picture, setPicture] = useState<{ name: string; canvas: HTMLCanvasElement } | null>(null)
  const [faces, setFaces] = useState<(Face & { shown?: boolean })[]>([])
  const [how, setHow] = useState<Hide>('squares')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)
  const hidden = faces.filter(face => !face.shown)
  useEffect(() => {
    const canvas = view.current
    if (!canvas || !picture) return
    const drawn = hideFaces(picture.canvas, faces.filter(face => !face.shown), how), scale = Math.min(1, 1000 / Math.max(drawn.width, drawn.height))
    canvas.width = drawn.width * scale; canvas.height = drawn.height * scale
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(drawn, 0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5])
    for (const face of faces) if (face.shown) ctx.strokeRect(face.x * scale, face.y * scale, face.w * scale, face.h * scale)
  }, [picture, faces, how])
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => {
    const [file] = await pickFiles(['*'], 'Pictures')
    if (!file) return said
    const canvas = await openPicture(file, 6000)
    setFaces([]); setPicture({ name: file.name, canvas })
    const found = await findFaces(canvas, setSaid)
    setFaces(found)
    return found.length ? `${many(found.length, 'face')} found. Tap one to show it, or tap anywhere to hide what is there.` : 'No faces were found. Tap anywhere to hide what is there.'
  })
  const tap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!picture || busy) return
    const box = e.currentTarget.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * picture.canvas.width, y = (e.clientY - box.top) / box.height * picture.canvas.height
    const at = faces.findIndex(f => x > f.x - f.w * 0.2 && x < f.x + f.w * 1.2 && y > f.y - f.h * 0.4 && y < f.y + f.h * 1.2)
    if (at >= 0) { setFaces(faces.map((f, i) => i === at ? { ...f, shown: !f.shown } : f)); return }
    // As large as the other faces, or a tenth of the picture.
    const side = hidden.length ? hidden.reduce((n, f) => n + f.w, 0) / hidden.length : Math.min(picture.canvas.width, picture.canvas.height) / 8
    setFaces([...faces, { x: x - side / 2, y: y - side / 2, w: side, h: side }])
  }
  const save = () => work(async () => {
    const photo = !/\.(png|webp|gif|bmp|svg)$/i.test(picture!.name)
    await saveFileAs(`${baseName(picture!.name)} (faces hidden).${photo ? 'jpg' : 'png'}`, await pictureBytes(hideFaces(picture!.canvas, hidden, how), photo ? 'jpeg' : 'png', 0.94))
    return 'Saved a copy, without when and where it was taken.'
  })
  return (
    <ToolSheet wide={!!picture} name="Hide faces in a photo" note="Found on this device: the photo is sent nowhere." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={picture ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {picture ? 'Another photo' : 'Choose a photo'}</button>
      {picture && <button className="primary" disabled={busy || !hidden.length} onClick={() => void save()}><Download size={16} aria-hidden /> Save a copy</button>}
    </>}>
      {picture && <>
        <canvas ref={view} className="tool-canvas faces-view" onClick={tap} />
        <div className="tool-row"><label>Hidden by<select value={how} onChange={e => setHow(e.target.value as Hide)}><option value="squares">Large squares</option><option value="smile">A smile</option><option value="black">Black</option></select></label></div>
      </>}
    </ToolSheet>
  )
}
