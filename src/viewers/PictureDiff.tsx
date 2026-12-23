import { useEffect, useRef, useState } from 'react'
import { addonProblem } from '../lib/addons'

// Two pictures compared, as Beyond Compare and Photoshop's Difference show them: one over the other with a line to
// drag between them, or only what is not the same, bright on black. The newer is drawn at the size of the older.
export function PictureDiff({ older, newer }: { older: File; newer: File }) {
  const under = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), changes = useRef<HTMLCanvasElement>(null)
  const [at, setAt] = useState(50)
  const [only, setOnly] = useState(false)
  const [said, setSaid] = useState('Reading the pictures…')
  const [facts, setFacts] = useState('')
  useEffect(() => {
    let gone = false
    void (async () => {
      const { decodePicture } = await import('./MoreViews')
      const read = async (file: File) => { const found = await decodePicture(file); return found.canvas ?? createImageBitmap(found.blob ?? file) }
      const [a, b] = [await read(older), await read(newer)]
      if (gone || !under.current || !over.current || !changes.current) return
      const scale = Math.min(1, 2400 / Math.max(a.width, a.height)), w = Math.max(1, Math.round(a.width * scale)), h = Math.max(1, Math.round(a.height * scale))
      const [first, second, third] = [under.current, over.current, changes.current].map(canvas => { canvas.width = w; canvas.height = h; return canvas.getContext('2d', { willReadFrequently: true })! })
      first.drawImage(a, 0, 0, w, h); second.drawImage(b, 0, 0, w, h)
      const x = first.getImageData(0, 0, w, h), y = second.getImageData(0, 0, w, h), out = third.createImageData(w, h)
      let many = 0
      for (let i = 0; i < x.data.length; i += 4) {
        // A see-through dot has no colour of its own: it counts as white, as it is shown.
        const seen = (from: Uint8ClampedArray, k: number) => 255 + (from[i + k] - 255) * from[i + 3] / 255
        const far = Math.max(...[0, 1, 2].map(k => Math.abs(seen(x.data, k) - seen(y.data, k))))
        // Less than this is what saving a JPEG again does, not a change.
        const changed = far > 24
        if (changed) many++
        out.data[i] = out.data[i + 1] = out.data[i + 2] = changed ? Math.min(255, 90 + far) : 0; out.data[i + 3] = 255
      }
      third.putImageData(out, 0, 0)
      const share = many / (w * h) * 100
      setFacts([many ? `${share < 0.1 ? 'Less than 0.1' : share.toFixed(1)}% is different` : 'They look the same', a.width !== b.width || a.height !== b.height ? `${a.width} × ${a.height} and ${b.width} × ${b.height} dots` : ''].filter(Boolean).join(' · '))
      setSaid('')
    })().catch(error => { if (!gone) setSaid(addonProblem(error)) })
    return () => { gone = true }
  }, [older, newer])
  return (
    <div className="picture-diff">
      <div className="picture-diff-bar"><span translate="no">{older.name}</span><b role="status">{facts}</b><span translate="no">{newer.name}</span></div>
      {said && <p className="menu-note" role="status">{said}</p>}
      <div className="picture-diff-view" hidden={!!said}><div>
        <canvas ref={under} aria-label={older.name} />
        <canvas ref={over} aria-label={newer.name} style={{ clipPath: `inset(0 0 0 ${at}%)` }} />
        <canvas ref={changes} aria-label="What is different" hidden={!only} />
        {!only && <i style={{ left: `${at}%` }} aria-hidden />}
        {!only && <input type="range" min={0} max={100} step={0.1} value={at} aria-label="How much of each picture is shown" onChange={e => setAt(+e.target.value)} />}
      </div></div>
      <label className="picture-diff-only"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> Only what is different</label>
    </div>
  )
}
