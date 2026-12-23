import { useMemo } from 'react'
import { GalleryVertical, Plus } from 'lucide-react'
import { joinLong } from '../lib/longPicture'
import { pictureBytes } from '../lib/pictures'
import { saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { PictureRow, usePictures } from './usePictures'
import { ToolSheet } from './ToolSheet'

// Screenshots of one long page or chat made one picture (lib/longPicture.ts), where they meet found by itself.
export default function LongPicture({ onClose }: { onClose(): void }) {
  const { pictures, setPictures, add, said, setSaid, busy, setBusy } = usePictures(30, 4000)
  const made = useMemo(() => { if (pictures.length < 2) return null; try { const { canvas, unsure } = joinLong(pictures.map(p => p.canvas)); return { canvas, unsure, url: canvas.toDataURL('image/jpeg', 0.7), problem: '' } } catch (error) { return { canvas: null, unsure: [], url: '', problem: addonProblem(error) } } }, [pictures])
  const save = async () => { setBusy(true); try { await saveFileAs(`${pictures[0].name} (long).png`, await pictureBytes(made!.canvas!, 'png')); setSaid('Saved.') } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  return (
    <ToolSheet name="Join screenshots into a long one" note="Scroll a page or a chat and take screenshots that overlap a little. They are joined where they meet, and bars that stay on the screen are kept once." said={said || made?.problem} busy={busy} onClose={onClose} actions={<>
      <button className={pictures.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {pictures.length ? 'Add more' : 'Choose pictures'}</button>
      {pictures.length > 0 && <button className="primary" disabled={!made?.canvas || busy} onClick={() => void save()}><GalleryVertical size={16} aria-hidden /> Save as PNG</button>}
    </>}>
      <PictureRow pictures={pictures} busy={busy} onChange={setPictures} />
      {made && made.unsure.length > 0 && <p className="menu-note" role="alert">{`Nothing in common was found above picture ${made.unsure.join(', ')}: it is put right under the one before.`}</p>}
      {made?.url && <div className="long-preview"><img src={made.url} alt="" /></div>}
    </ToolSheet>
  )
}
