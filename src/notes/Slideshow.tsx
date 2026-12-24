import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Music, Plus, X } from 'lucide-react'
import { lengthOf, saveShow, setIn, type Show } from '../lib/slideshow'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { addonProblem } from '../lib/addons'
import { PictureRow, usePictures } from './usePictures'
import { ToolSheet } from './ToolSheet'

const MOST = 60

// Photos and music made into a video (lib/slideshow.ts).
export default function Slideshow({ onClose }: { onClose(): void }) {
  const { pictures, setPictures, add, said, setSaid, busy, setBusy } = usePictures(MOST, 1920)
  const [show, setShow] = useState<Show>({ seconds: 3, shape: '16:9', melt: true, fill: false, title: '' })
  const [music, setMusic] = useState<File | null>(null)
  const view = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const canvas = view.current; if (!canvas || !pictures[0]) return; const drawn = setIn(pictures[0].canvas, show); canvas.width = drawn.width; canvas.height = drawn.height; canvas.getContext('2d')!.drawImage(drawn, 0, 0) }, [pictures, show])
  const pickMusic = async () => { try { const [file] = await pickFiles([...KINDS.audio], 'Music'); if (file) setMusic(file) } catch (error) { setSaid(addonProblem(error)) } }
  const save = async () => { setBusy(true); try { await saveShow(pictures[0].name, pictures.map(p => p.canvas), music, show, setSaid); setSaid('Saved.') } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const seconds = lengthOf(pictures.length, show)
  return (
    <ToolSheet name="Photos into a video" note="One after another, with music under them if you like. Made on this device; it takes about as long as the video lasts." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={pictures.length ? 'soft' : 'primary'} disabled={busy || pictures.length >= MOST} onClick={() => void add()}><Plus size={16} aria-hidden /> {pictures.length ? 'Add more' : 'Choose pictures'}</button>
      {pictures.length > 0 && <button className="primary" disabled={busy} onClick={() => void save()}><Clapperboard size={16} aria-hidden /> Save the video</button>}
    </>}>
      <PictureRow pictures={pictures} busy={busy} onChange={setPictures} />
      {pictures.length > 0 && <>
        <canvas ref={view} className="tool-canvas" aria-hidden />
        <div className="copies-row">
          <button className="soft" disabled={busy} onClick={() => void pickMusic()}><Music size={15} aria-hidden /> <span translate={music ? 'no' : undefined}>{music?.name ?? 'Add music'}</span></button>
          {music && <button className="soft" disabled={busy} aria-label="Without music" title="Without music" onClick={() => setMusic(null)}><X size={15} aria-hidden /></button>}
          <small className="menu-note">{`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`}</small>
        </div>
        <div className="tool-row">
          <label>A title at the start<input value={show.title} onChange={e => setShow({ ...show, title: e.target.value })} /></label>
          <label>Each for<select value={show.seconds} onChange={e => setShow({ ...show, seconds: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 7, 10].map(n => <option key={n} value={n}>{n === 1 ? '1 second' : `${n} seconds`}</option>)}</select></label>
          <label>Shape<select value={show.shape} onChange={e => setShow({ ...show, shape: e.target.value as Show['shape'] })}><option value="16:9">Wide, as a television (16:9)</option><option value="9:16">Tall, as a phone (9:16)</option><option value="1:1">Square</option></select></label>
        </div>
        <div className="tool-checks">
          <label><input type="checkbox" checked={show.melt} onChange={e => setShow({ ...show, melt: e.target.checked })} /> Each melts into the next</label>
          <label><input type="checkbox" checked={show.fill} onChange={e => setShow({ ...show, fill: e.target.checked })} /> Fill the frame, trimming what stands out</label>
        </div>
      </>}
    </ToolSheet>
  )
}
