import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ImageDown, X } from 'lucide-react'
import type { Shrink } from '../lib/batch'
import '../notes.css'

// How much smaller to make pictures (lib/batch.ts shrinkPictures): their longest side, the quality and the kind, as
// PowerToys' Image Resizer asks; the choice is kept for next time.
const KEY = 'sidepage:shrink'
const SIZES = [[640, 'Small', 'for a message'], [1280, 'Medium', 'for the web'], [1920, 'Large', 'for a screen'], [3840, 'Very large', 'for printing'], [100000, 'Their own size', 'only packed tighter']] as const
const kept = (): Shrink => { try { return { longest: 1920, quality: 0.8, as: 'same', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Shrink> } } catch { return { longest: 1920, quality: 0.8, as: 'same' } } }

export default function ShrinkPictures({ onGo, onClose }: { onGo(shrink: Shrink): void; onClose(): void }) {
  const [shrink, setShrink] = useState<Shrink>(kept)
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose])
  const go = () => { try { localStorage.setItem(KEY, JSON.stringify(shrink)) } catch { /* not kept */ } onGo(shrink) }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette shrink" role="dialog" aria-label="Make pictures smaller" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Make pictures smaller</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <p className="menu-note">Many at once, of any kind Sidepage opens. Camera details and places are left out of the copies.</p>
        <div className="shrink-sizes" role="radiogroup" aria-label="Size">
          {SIZES.map(([px, name, use]) => <label key={px} className={shrink.longest === px ? 'on' : ''}>
            <input type="radio" name="shrink-size" checked={shrink.longest === px} onChange={() => setShrink({ ...shrink, longest: px })} />
            <b>{name}</b><small>{px < 100000 ? `${px} px, ${use}` : use}</small>
          </label>)}
        </div>
        <label className="shrink-row"><span>Quality</span><input type="range" min={0.4} max={0.95} step={0.05} value={shrink.quality} onChange={e => setShrink({ ...shrink, quality: Number(e.target.value) })} /><small>{Math.round(shrink.quality * 100)}%</small></label>
        <label className="shrink-row"><span>Save as</span>
          <select value={shrink.as} onChange={e => setShrink({ ...shrink, as: e.target.value as Shrink['as'] })}>
            <option value="same">JPEG, or PNG where they are see-through</option>
            <option value="jpeg">JPEG, opens everywhere</option>
            <option value="webp">WebP, smallest</option>
          </select>
        </label>
        <div className="shrink-go"><button className="soft" onClick={onClose}>Cancel</button><button className="primary" onClick={go}><ImageDown size={16} aria-hidden /> Choose pictures</button></div>
      </div>
    </div>, document.body)
}
