import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, FileArchive, X } from 'lucide-react'
import type { Pack } from '../lib/batch'
import '../notes.css'

// What to pack files into (lib/batch.ts zipFiles): a zip, which opens everywhere, or a 7z, which is smaller; and a
// password, as 7-Zip and WinRAR ask for one, that locks it with AES-256.
export default function PackFiles({ onGo, onClose }: { onGo(pack: Pack): void; onClose(): void }) {
  const [pack, setPack] = useState<Pack>(() => ({ type: localStorage.getItem('sidepage:pack-type') === '7z' ? '7z' : 'zip', password: '' }))
  const [seen, setSeen] = useState(false)
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose])
  const go = () => { try { localStorage.setItem('sidepage:pack-type', pack.type) } catch { /* not kept */ } onGo(pack) }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <form className="palette shrink" role="dialog" aria-label="Pack files" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); go() }}>
        <div className="study-sheet-head"><b>Pack files</b><button type="button" className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <div className="shrink-sizes" role="radiogroup" aria-label="Kind">
          {([['zip', 'Zip', 'opens on any device'], ['7z', '7z', 'smaller; opens with 7-Zip, WinRAR or a Mac']] as const).map(([type, name, use]) => <label key={type} className={pack.type === type ? 'on' : ''}>
            <input type="radio" name="pack-type" checked={pack.type === type} onChange={() => setPack({ ...pack, type })} /><b>{name}</b><small>{use}</small>
          </label>)}
        </div>
        <label className="shrink-row pack-password"><span>Password</span>
          <input type={seen ? 'text' : 'password'} value={pack.password} autoComplete="new-password" placeholder="None: anyone can open it" onChange={e => setPack({ ...pack, password: e.target.value })} />
          <button type="button" className="tool" aria-label={seen ? 'Hide the password' : 'Show the password'} onClick={() => setSeen(!seen)}>{seen ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}</button>
        </label>
        {pack.password && <p className="menu-note">Locked with AES-256{pack.type === '7z' ? ', and the names of the files hidden too' : ''}. Keep the password safe: without it, nobody can open it, Sidepage included.</p>}
        <div className="shrink-go"><button type="button" className="soft" onClick={onClose}>Cancel</button><button className="primary"><FileArchive size={16} aria-hidden /> Choose files</button></div>
      </form>
    </div>, document.body)
}
