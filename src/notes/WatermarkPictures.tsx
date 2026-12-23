import { useEffect, useRef, useState } from 'react'
import { Plus, Stamp } from 'lucide-react'
import { blank, openPicture, pictureBytes, savePictures } from '../lib/pictures'
import { drawWatermark, type WaterMark } from '../lib/watermark'
import { pickFiles } from '../lib/pdfTools'
import { extensionOf } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { usePictures, PictureRow } from './usePictures'
import { ToolSheet } from './ToolSheet'

const KEY = 'sidepage:watermark'
const kept = (): WaterMark => { const first: WaterMark = { words: '', logo: null, where: 'corner', strength: 60, size: 5, colour: '#ffffff' }; try { return { ...first, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), logo: null } } catch { return first } }

// A name or a logo over many pictures at once (lib/watermark.ts), seen on the first of them before they are saved.
export default function WatermarkPictures({ onClose }: { onClose(): void }) {
  const { pictures, setPictures, add, said, setSaid, busy, setBusy } = usePictures(200, 900)
  const [mark, setMark] = useState<WaterMark>(kept)
  const preview = useRef<HTMLCanvasElement>(null)
  const first = pictures[0]?.canvas
  const ready = !!mark.logo || !!mark.words.trim()
  useEffect(() => {
    const canvas = preview.current
    if (!canvas || !first) return
    canvas.width = first.width; canvas.height = first.height
    canvas.getContext('2d')!.drawImage(first, 0, 0)
    if (ready) drawWatermark(canvas, mark)
  }, [first, mark, ready])
  const logo = async () => { try { const [file] = await pickFiles(['*'], 'Pictures'); if (file) setMark({ ...mark, logo: await openPicture(file, 1200) }) } catch (error) { setSaid(addonProblem(error)) } }
  const save = async () => {
    setBusy(true)
    try { localStorage.setItem(KEY, JSON.stringify({ ...mark, logo: null })) } catch { /* not kept */ }
    try {
      const made: { name: string; bytes: Uint8Array }[] = []
      for (const [i, { file, name }] of pictures.entries()) {
        setSaid(`Marking ${i + 1} of ${pictures.length}…`)
        const whole = await openPicture(file), type = ['png', 'webp', 'svg', 'gif'].includes(extensionOf(file.name)) ? 'png' : 'jpeg'
        const sheet = type === 'jpeg' ? blank(whole.width, whole.height, '#ffffff') : whole
        if (sheet !== whole) sheet.getContext('2d')!.drawImage(whole, 0, 0)
        drawWatermark(sheet, mark)
        made.push({ name: `${name}${pictures.length === 1 ? ' (marked)' : ''}.${type === 'jpeg' ? 'jpg' : 'png'}`, bytes: await pictureBytes(sheet, type) })
      }
      await savePictures(made, 'Marked pictures.zip')
      setSaid(made.length === 1 ? 'Saved.' : `Saved ${made.length} pictures, together in a zip.`)
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet name="Put your mark on pictures" note="Your name or your logo over many pictures at once. Your pictures stay as they are; marked copies are saved." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={pictures.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {pictures.length ? 'Add more' : 'Choose pictures'}</button>
      {pictures.length > 0 && <button className="primary" disabled={!ready || busy} onClick={() => void save()}><Stamp size={16} aria-hidden /> Save the copies</button>}
    </>}>
      {first && <canvas ref={preview} className="tool-canvas" />}
      <PictureRow pictures={pictures} busy={busy} onChange={setPictures} />
      <div className="tool-row">
        <label style={{ flexGrow: 3 }}>Words<input value={mark.words} disabled={!!mark.logo} placeholder="© Ama Mensah" onChange={e => setMark({ ...mark, words: e.target.value })} /></label>
        <button className="soft" disabled={busy} onClick={() => mark.logo ? setMark({ ...mark, logo: null }) : void logo()}>{mark.logo ? 'Words instead' : 'A logo instead'}</button>
      </div>
      <div className="tool-row">
        <label>Where<select value={mark.where} onChange={e => setMark({ ...mark, where: e.target.value as WaterMark['where'] })}><option value="corner">In the corner</option><option value="middle">In the middle</option><option value="across">All across</option></select></label>
        <label>Size<input type="range" min={2} max={20} value={mark.size} onChange={e => setMark({ ...mark, size: Number(e.target.value) })} /></label>
        <label>Strength<input type="range" min={10} max={100} value={mark.strength} onChange={e => setMark({ ...mark, strength: Number(e.target.value) })} /></label>
        {!mark.logo && <label>Colour<select value={mark.colour} onChange={e => setMark({ ...mark, colour: e.target.value })}><option value="#ffffff">White</option><option value="#111111">Black</option><option value="#e5383b">Red</option><option value="#1f6feb">Blue</option></select></label>}
      </div>
    </ToolSheet>
  )
}
