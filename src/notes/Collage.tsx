import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Images, X } from 'lucide-react'
import { drawCollage, type Layout, type Placed } from '../lib/collage'
import { baseName, saveFileAs } from '../lib/platform'
import { pickFiles } from '../lib/pdfTools'
import { addonProblem } from '../lib/addons'
import '../notes.css'

const MOST = 60

// Several pictures on one (lib/collage.ts): how many to a row, whole or as squares, the space between, their names.
// A picture and then another, touched in the preview, change places.
export default function Collage({ onClose }: { onClose(): void }) {
  const [pictures, setPictures] = useState<{ name: string; canvas: HTMLCanvasElement }[]>([])
  const [layout, setLayout] = useState<Layout>({ squares: false, inRow: 3, gap: 24, names: false, ground: '#ffffff' })
  const [places, setPlaces] = useState<Placed[]>([])
  const [held, setHeld] = useState(-1)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose])
  useEffect(() => { if (preview.current && pictures.length) setPlaces(drawCollage(preview.current, pictures, 900, layout)) }, [pictures, layout])
  const add = async () => {
    try {
      const files = (await pickFiles(['*'], 'Pictures')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      if (!files.length) return
      setBusy(true); setHeld(-1)
      const { decodePicture } = await import('../viewers/MoreViews')
      const read: typeof pictures = [], failed: string[] = []
      for (const [i, file] of files.slice(0, MOST - pictures.length).entries()) {
        setSaid(`Reading ${i + 1} of ${files.length}…`)
        try {
          const found = await decodePicture(file)
          const from = found.canvas ?? await createImageBitmap(found.blob ?? file)
          // Kept no larger than the collage can show it, so many photos fit in a phone's memory.
          const scale = Math.min(1, 1800 / Math.max(from.width, from.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(from.width * scale)); canvas.height = Math.max(1, Math.round(from.height * scale))
          const ctx = canvas.getContext('2d')!
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(from, 0, 0, canvas.width, canvas.height)
          if (from instanceof ImageBitmap) from.close()
          read.push({ name: baseName(file.name), canvas })
        } catch { failed.push(file.name) }
      }
      setPictures([...pictures, ...read])
      setSaid([failed.length ? `Could not be read as pictures: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}` : '', files.length > MOST - pictures.length ? `A collage holds ${MOST} pictures at most.` : ''].filter(Boolean).join(' '))
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  const touch = (i: number) => {
    if (held < 0) { setHeld(i); return }
    const next = [...pictures]
    ;[next[held], next[i]] = [next[i], next[held]]
    setPictures(next); setHeld(-1)
  }
  const save = async (type: 'jpeg' | 'png') => {
    setBusy(true)
    try {
      const canvas = document.createElement('canvas')
      drawCollage(canvas, pictures, 3600, layout)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(made => made ? resolve(made) : reject(new Error('This picture is too large for this device.')), `image/${type}`, 0.92))
      await saveFileAs(`${pictures[0].name} (collage).${type === 'jpeg' ? 'jpg' : 'png'}`, new Uint8Array(await blob.arrayBuffer()))
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  const most = Math.min(8, Math.max(1, pictures.length))
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette shrink collage" role="dialog" aria-label="Pictures on one sheet" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Pictures on one sheet</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        {pictures.length ? <>
          <p className="menu-note">Touch one picture, then another, to change their places.</p>
          <div className="collage-view"><div>
            <canvas ref={preview} aria-hidden />
            {places.length === pictures.length && places.map((at, i) => <button key={i} translate="no" aria-label={pictures[i].name} aria-pressed={held === i} title={pictures[i].name} className={held === i ? 'on' : ''} onClick={() => touch(i)}
              style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, width: `${at.w * 100}%`, height: `${at.h * 100}%` }} />)}
          </div></div>
          <label className="shrink-row"><span>In a row</span><input type="range" min={1} max={most} value={Math.min(most, layout.inRow)} onChange={e => setLayout({ ...layout, inRow: +e.target.value })} /><small>{Math.min(most, layout.inRow)}</small></label>
          <label className="shrink-row"><span>Space</span><input type="range" min={0} max={96} step={4} value={layout.gap} onChange={e => setLayout({ ...layout, gap: +e.target.value })} /><small>{layout.gap}</small></label>
          <div className="collage-ways">
            <label><input type="checkbox" checked={layout.squares} onChange={e => setLayout({ ...layout, squares: e.target.checked })} /> Squares</label>
            <label><input type="checkbox" checked={layout.names} onChange={e => setLayout({ ...layout, names: e.target.checked })} /> Names under them</label>
            <label><input type="checkbox" checked={layout.ground !== '#ffffff'} onChange={e => setLayout({ ...layout, ground: e.target.checked ? '#111111' : '#ffffff' })} /> Black behind</label>
          </div>
        </> : <p className="menu-note">Photos, screenshots or scans side by side in one picture: a collage, a before and after, or a contact sheet with their names.</p>}
        {said && <p className="menu-note" role="status">{said}</p>}
        <div className="shrink-go">
          <button className={pictures.length ? 'soft' : 'primary'} disabled={busy || pictures.length >= MOST} onClick={() => void add()}><Images size={16} aria-hidden /> {pictures.length ? 'Add more' : 'Choose pictures'}</button>
          {pictures.length > 0 && <><button className="soft" disabled={busy} onClick={() => void save('png')}>Save as PNG</button><button className="primary" disabled={busy} onClick={() => void save('jpeg')}>Save as JPEG</button></>}
        </div>
      </div>
    </div>, document.body)
}
