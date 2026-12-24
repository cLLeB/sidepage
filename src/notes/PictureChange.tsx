import { useEffect, useRef, useState } from 'react'
import { Download, ImagePlus } from 'lucide-react'
import { changedBetween, type Changed } from '../lib/pictureChange'
import { openPicture, pictureBytes } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { baseName, saveFileAs } from '../lib/platform'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

type One = { name: string; canvas: HTMLCanvasElement }
// Two pictures compared (lib/pictureChange.ts): what changed marked, or one drawn across the other.
export default function PictureChange({ onClose }: { onClose(): void }) {
  const [pair, setPair] = useState<[One | null, One | null]>([null, null])
  const [found, setFound] = useState<Changed | null>(null)
  const [way, setWay] = useState<'marked' | 'across'>('marked')
  const [at, setAt] = useState(50)
  const [small, setSmall] = useState(40)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)
  const [first, second] = pair
  useEffect(() => { if (!first || !second) return; const late = setTimeout(() => { const next = changedBetween(first.canvas, second.canvas, small); setFound(next); setSaid(!next.places.length ? 'They are the same.' : `${many(next.places.length, 'place')} changed, ${(next.share * 100).toLocaleString(undefined, { maximumFractionDigits: next.share < 0.01 ? 2 : 1 })} % of the picture.${next.resized ? ' The second was made as large as the first.' : ''}`) }, 60); return () => clearTimeout(late) }, [first, second, small])
  useEffect(() => {
    const canvas = view.current
    if (!canvas || !found) return
    canvas.width = found.marked.width; canvas.height = found.marked.height
    const ctx = canvas.getContext('2d')!, edge = Math.round(canvas.width * at / 100)
    if (way === 'marked') { ctx.drawImage(found.marked, 0, 0); return }
    ctx.drawImage(found.after, 0, 0)
    if (edge) ctx.drawImage(found.before, 0, 0, edge, canvas.height, 0, 0, edge, canvas.height)
    ctx.fillStyle = '#ffffff'; ctx.fillRect(edge - canvas.width / 400, 0, canvas.width / 200, canvas.height); ctx.fillStyle = '#17191c'; ctx.fillRect(edge - canvas.width / 1200, 0, canvas.width / 600, canvas.height)
  }, [found, way, at])
  const pick = async (which: 0 | 1) => {
    setBusy(true)
    try {
      const files = await pickFiles(['*'], 'Pictures')
      if (files.length) {
        const next: [One | null, One | null] = [...pair]
        // Two picked at once are both of them.
        const slots = files.length > 1 ? [0, 1] : [which]
        for (const [i, slot] of slots.entries()) next[slot] = { name: files[i].name, canvas: await openPicture(files[i], 2400) }
        setPair(next); setSaid('')
      }
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  const save = async () => { try { await saveFileAs(`${baseName(second!.name)} (what changed).png`, await pictureBytes(found!.marked, 'png')); setSaid('Saved.') } catch (error) { setSaid(addonProblem(error)) } }
  return (
    <ToolSheet wide={!!found} name="Compare two pictures" note="Two versions of a poster, a plan or a screenshot: what is not the same is marked." said={said} busy={busy} onClose={onClose} actions={<>
      {([0, 1] as const).map(i => <button key={i} className={pair[i] ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick(i)}><ImagePlus size={16} aria-hidden /> <span translate={pair[i] ? 'no' : undefined}>{pair[i]?.name ?? (i ? 'The second' : 'The first')}</span></button>)}
      {found && <button className="primary" disabled={busy} onClick={() => void save()}><Download size={16} aria-hidden /> Save what changed</button>}
    </>}>
      {found && <>
        <canvas ref={view} className="tool-canvas change-view" />
        <div className="tool-row">
          <label>Show<select value={way} onChange={e => setWay(e.target.value as 'marked' | 'across')}><option value="marked">What changed</option><option value="across">One across the other</option></select></label>
          {way === 'across' ? <label>From the first to the second<input type="range" min={0} max={100} value={100 - at} onChange={e => setAt(100 - Number(e.target.value))} /></label>
            : <label>Small changes<select value={small} onChange={e => setSmall(Number(e.target.value))}><option value={14}>Mark them too</option><option value={40}>Leave out the smallest</option><option value={90}>Only what stands out</option></select></label>}
        </div>
      </>}
    </ToolSheet>
  )
}
