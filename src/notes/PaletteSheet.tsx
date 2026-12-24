import { useCallback, useEffect, useMemo, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { coloursOf, savePalette, type PaletteKind } from '../lib/palette'
import { openPicture } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// The colours a picture is made of (lib/palette.ts), to copy one by one or save together. given: the picture already open.
export default function PaletteSheet({ given, onClose }: { given?: File; onClose(): void }) {
  const [picture, setPicture] = useState<{ name: string; data: ImageData; url: string } | null>(null)
  const [count, setCount] = useState(6)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const read = useCallback(async (file: File) => {
    setBusy(true); setSaid('')
    try { const canvas = await openPicture(file, 420); setPicture({ name: file.name, data: canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height), url: canvas.toDataURL('image/webp', 0.8) }) } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }, [])
  useEffect(() => { if (given) void read(given) }, [given, read])
  const pick = async () => { try { const [file] = await pickFiles(['*'], 'Pictures'); if (file) await read(file) } catch (error) { setSaid(addonProblem(error)) } }
  const colours = useMemo(() => picture ? coloursOf(picture.data, count) : [], [picture, count])
  const copy = (text: string, words = text) => void navigator.clipboard.writeText(text).then(() => setSaid(`${words} copied`), () => setSaid('This device would not copy it.'))
  const save = (kind: PaletteKind) => void savePalette(picture!.name, colours, kind).catch(error => setSaid(addonProblem(error)))
  return (
    <ToolSheet name="The colours of a picture" note="Tap one to copy it." said={said} busy={busy} onClose={onClose} actions={
      <button className={picture ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><ImagePlus size={16} aria-hidden /> {picture ? 'Another picture' : 'Choose a picture'}</button>}>
      {picture && <>
        <div className="palette-picture"><img src={picture.url} alt="" /></div>
        <div className="palette-colours">{colours.map(({ hex, share }) => <button key={hex} style={{ background: hex, flexGrow: 1 + share * 3 }} data-dark={parseInt(hex.slice(1, 3), 16) * 0.3 + parseInt(hex.slice(3, 5), 16) * 0.59 + parseInt(hex.slice(5), 16) * 0.11 < 140 || undefined} title={`${Math.round(share * 100)}% of the picture`} onClick={() => copy(hex)}><b>{hex}</b><small>{Math.round(share * 100)}%</small></button>)}</div>
        <div className="tool-row"><label>How many<input type="range" min={2} max={12} value={count} onChange={e => setCount(Number(e.target.value))} /></label></div>
        <div className="picture-saves" role="group" aria-label="Save as">
          <button onClick={() => copy(colours.map(c => c.hex).join(', '), 'All of them')}>Copy all</button>
          <button title="For a web page" onClick={() => save('css')}>CSS</button>
          <button title="For GIMP, Inkscape and Krita" onClick={() => save('gpl')}>GPL</button>
          <button title="For Photoshop, Illustrator and InDesign" onClick={() => save('ase')}>ASE</button>
        </div>
      </>}
    </ToolSheet>
  )
}
