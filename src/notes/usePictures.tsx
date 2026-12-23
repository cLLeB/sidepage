import { useState } from 'react'
import { X } from 'lucide-react'
import { openPicture } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName } from '../lib/platform'
import { addonProblem } from '../lib/addons'

export type Picked = { name: string; file: File; canvas: HTMLCanvasElement; thumb: string }
// Pictures picked for a tool, read as the picture viewer reads them, and shown small in their order: each can be moved a place
// earlier with a tap, or taken out.
export function usePictures(most: number, longest: number) {
  const [pictures, setPictures] = useState<Picked[]>([])
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    try {
      const files = (await pickFiles(['*'], 'Pictures')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      if (!files.length) return
      setBusy(true)
      const read: Picked[] = [], failed: string[] = []
      for (const [i, file] of files.slice(0, most - pictures.length).entries()) {
        setSaid(`Reading ${i + 1} of ${files.length}…`)
        try {
          const canvas = await openPicture(file, longest), small = document.createElement('canvas'), scale = 300 / Math.max(canvas.width, canvas.height)
          small.width = Math.max(1, canvas.width * scale); small.height = Math.max(1, canvas.height * scale)
          small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
          read.push({ name: baseName(file.name), file, canvas, thumb: small.toDataURL('image/webp', 0.7) })
        } catch { failed.push(file.name) }
      }
      setPictures([...pictures, ...read])
      setSaid(failed.length ? `Could not be read as pictures: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}` : files.length > most - pictures.length ? `Only the first ${most} are taken.` : '')
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return { pictures, setPictures, add, said, setSaid, busy, setBusy }
}
export function PictureRow({ pictures, busy, onChange }: { pictures: Picked[]; busy: boolean; onChange(next: Picked[]): void }) {
  if (!pictures.length) return null
  const earlier = (i: number) => { if (!i) return; const next = [...pictures]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; onChange(next) }
  return <ol className="picture-row">{pictures.map((one, i) => <li key={`${one.name}-${i}`}>
    <button className="picture-thumb" disabled={busy || !i} title={i ? 'Move it one place earlier' : undefined} aria-label={`${one.name}: move it one place earlier`} onClick={() => earlier(i)}><img src={one.thumb} alt="" /><small>{i + 1}</small></button>
    <button className="picture-out" disabled={busy} aria-label="Take out" onClick={() => onChange(pictures.filter((_, n) => n !== i))}><X size={12} aria-hidden /></button>
  </li>)}</ol>
}
