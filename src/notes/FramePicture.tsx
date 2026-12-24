import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, ImagePlus } from 'lucide-react'
import { framePicture, GROUNDS, type Frame } from '../lib/framePicture'
import { coloursOf } from '../lib/palette'
import { openPicture, pictureBytes } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

const swatch = (colours: string[]) => colours.length === 1 ? colours[0] : `linear-gradient(135deg, ${colours.join(', ')})`

// A screenshot or a photo on a ground of its own (lib/framePicture.ts), to post or to put in slides.
export default function FramePicture({ onClose }: { onClose(): void }) {
  const [picture, setPicture] = useState<{ name: string; canvas: HTMLCanvasElement } | null>(null)
  const [frame, setFrame] = useState<Frame>({ ground: 'dusk', space: 12, round: 3, shadow: true, bar: false, shape: '' })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)
  const own = useMemo(() => {
    if (!picture) return []
    const small = document.createElement('canvas'), scale = 200 / Math.max(picture.canvas.width, picture.canvas.height)
    small.width = Math.max(1, picture.canvas.width * scale); small.height = Math.max(1, picture.canvas.height * scale)
    const ctx = small.getContext('2d')!; ctx.drawImage(picture.canvas, 0, 0, small.width, small.height)
    return coloursOf(ctx.getImageData(0, 0, small.width, small.height), 3).map(c => c.hex)
  }, [picture])
  useEffect(() => { const canvas = view.current; if (!canvas || !picture) return; const drawn = framePicture(picture.canvas, frame, own, 900); canvas.width = drawn.width; canvas.height = drawn.height; canvas.getContext('2d')!.drawImage(drawn, 0, 0) }, [picture, frame, own])
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (file) setPicture({ name: baseName(file.name), canvas: await openPicture(file, 6000) }); return '' })
  const made = async () => pictureBytes(framePicture(picture!.canvas, frame, own), 'png')
  const save = () => work(async () => { await saveFileAs(`${picture!.name} (framed).png`, await made()); return 'Saved.' })
  const copy = () => work(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([await made() as BlobPart], { type: 'image/png' }) })]); return 'Copied: paste it anywhere' })
  const slide = (key: 'space' | 'round', label: string, most: number) => <label>{label}<input type="range" min={0} max={most} step={0.5} value={frame[key]} onChange={e => setFrame({ ...frame, [key]: Number(e.target.value) })} /></label>
  return (
    <ToolSheet name="A frame round a picture" note="A screenshot or a photo on a ground of its own, with round corners and a shadow." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={picture ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {picture ? 'Another picture' : 'Choose a picture'}</button>
      {picture && <button className="soft" disabled={busy} onClick={() => void copy()}><Copy size={16} aria-hidden /> Copy</button>}
      {picture && <button className="primary" disabled={busy} onClick={() => void save()}><Download size={16} aria-hidden /> Save</button>}
    </>}>
      {picture && <>
        <canvas ref={view} className="tool-canvas" aria-hidden />
        <div className="frame-grounds" role="group" aria-label="Ground">
          {GROUNDS.map(g => <button key={g.id} className={frame.ground === g.id ? 'on' : undefined} aria-label={g.name} title={g.name} style={{ background: swatch(g.id === 'own' ? own.length ? own : ['#d8dbe2'] : g.colours) }} onClick={() => setFrame({ ...frame, ground: g.id })} />)}
          <input type="color" aria-label="Another colour" title="Another colour" value={/^#/.test(frame.ground) ? frame.ground : '#dfe3ea'} onChange={e => setFrame({ ...frame, ground: e.target.value })} />
        </div>
        <div className="tool-row">{slide('space', 'Space round it', 40)}{slide('round', 'Round corners', 15)}
          <label>Shape<select value={frame.shape} onChange={e => setFrame({ ...frame, shape: e.target.value as Frame['shape'] })}><option value="">As it is</option><option value="16:9">16:9</option><option value="1:1">Square</option><option value="4:5">4:5</option><option value="9:16">9:16</option></select></label></div>
        <div className="tool-checks"><label><input type="checkbox" checked={frame.shadow} onChange={e => setFrame({ ...frame, shadow: e.target.checked })} /> A shadow under it</label><label><input type="checkbox" checked={frame.bar} onChange={e => setFrame({ ...frame, bar: e.target.checked })} /> In a window</label></div>
      </>}
    </ToolSheet>
  )
}
