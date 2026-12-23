import { useEffect, useState } from 'react'
import { Clapperboard, Plus } from 'lucide-react'
import { makeGif, type GifWay } from '../lib/makeGif'
import { saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { PictureRow, usePictures } from './usePictures'
import { ToolSheet } from './ToolSheet'

// Pictures one after another as an animated GIF (lib/makeGif.ts), playing here as it will be saved.
export default function MakeGif({ onClose }: { onClose(): void }) {
  const { pictures, setPictures, add, said, setSaid, busy, setBusy } = usePictures(120, 1000)
  const [way, setWay] = useState<GifWay>({ seconds: 0.5, width: 640, again: true, back: false, fill: false })
  const [at, setAt] = useState(0)
  const order = way.back && pictures.length > 2 ? [...pictures, ...pictures.slice(1, -1).reverse()] : pictures
  const count = order.length
  useEffect(() => { if (count < 2) return; const timer = setInterval(() => setAt(n => n + 1), Math.max(40, way.seconds * 1000)); return () => clearInterval(timer) }, [count, way.seconds])
  const save = async () => {
    setBusy(true)
    try { await saveFileAs(`${pictures[0].name}.gif`, await makeGif(pictures.map(p => p.canvas), way, (done, total) => setSaid(`Drawing ${done} of ${total}…`))); setSaid('Saved.') } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  const shown = order[at % Math.max(1, count)]
  return (
    <ToolSheet name="Make an animated GIF" note="From photos, drawings or screenshots, one after another. Tap one to move it earlier." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={pictures.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {pictures.length ? 'Add more' : 'Choose pictures'}</button>
      {pictures.length > 0 && <button className="primary" disabled={pictures.length < 2 || busy} onClick={() => void save()}><Clapperboard size={16} aria-hidden /> Save the GIF</button>}
    </>}>
      {shown && <div className="tool-preview" style={{ aspectRatio: `${pictures[0].canvas.width} / ${pictures[0].canvas.height}` }}><img src={shown.thumb} alt="" style={{ objectFit: way.fill ? 'cover' : 'contain' }} /></div>}
      <PictureRow pictures={pictures} busy={busy} onChange={setPictures} />
      {pictures.length > 0 && <>
        <div className="tool-row">
          <label>Seconds for each<input type="number" min={0.04} max={20} step={0.1} value={way.seconds} onChange={e => setWay({ ...way, seconds: Math.min(20, Math.max(0.04, Number(e.target.value) || 0.5)) })} /></label>
          <label>Width<select value={way.width} onChange={e => setWay({ ...way, width: Number(e.target.value) })}>{[320, 480, 640, 800, 1000].map(w => <option key={w} value={w}>{w} px</option>)}</select></label>
        </div>
        <div className="tool-checks">
          <label><input type="checkbox" checked={way.again} onChange={e => setWay({ ...way, again: e.target.checked })} /> Go round again at the end</label>
          <label><input type="checkbox" checked={way.back} onChange={e => setWay({ ...way, back: e.target.checked })} /> There and back</label>
          <label><input type="checkbox" checked={way.fill} onChange={e => setWay({ ...way, fill: e.target.checked })} /> Fill the frame, trimming what does not fit</label>
        </div>
      </>}
    </ToolSheet>
  )
}
