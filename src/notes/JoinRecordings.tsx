import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, ListMusic, Plus, X } from 'lucide-react'
import { joinRecordings } from '../lib/media'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { addonProblem } from '../lib/addons'
import '../notes.css'

// Recordings put one after another (lib/media.ts joinRecordings): picked, put in order, joined.
export default function JoinRecordings({ onClose }: { onClose(): void }) {
  const [files, setFiles] = useState<File[]>([])
  const [step, setStep] = useState('')
  const [said, setSaid] = useState('')
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    return () => { gone.current = true; removeEventListener('keydown', esc) }
  }, [onClose])
  const add = async () => {
    try {
      const picked = await pickFiles([...KINDS.audio, ...KINDS.video], 'Recordings')
      setSaid('')
      setFiles([...files, ...picked.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))])
    } catch (error) { setSaid(addonProblem(error)) }
  }
  const move = (i: number, by: number) => { const next = [...files]; [next[i], next[i + by]] = [next[i + by], next[i]]; setFiles(next) }
  const join = async () => {
    setSaid(''); setStep('Getting ready…')
    try { const done = await joinRecordings(files, now => { if (!gone.current) setStep(now) }); setSaid(done) } catch (error) { setSaid(addonProblem(error)) }
    setStep('')
  }
  return createPortal(
    <div className="palette-shade" onClick={() => { if (!step) onClose() }}>
      <div className="palette shrink" role="dialog" aria-label="Join recordings" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Join recordings</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <p className="menu-note">One after another, in this order: sound into one MP3, videos into one MP4. Done on this device; long videos take a while.</p>
        {files.length > 0 && <ol className="join-list">
          {files.map((file, i) => <li key={`${file.name}-${i}`}>
            <span translate="no">{file.name}</span>
            <button aria-label="Earlier" disabled={!i || !!step} onClick={() => move(i, -1)}><ArrowUp size={15} aria-hidden /></button>
            <button aria-label="Later" disabled={i === files.length - 1 || !!step} onClick={() => move(i, 1)}><ArrowDown size={15} aria-hidden /></button>
            <button aria-label="Take out" disabled={!!step} onClick={() => setFiles(files.filter((_, n) => n !== i))}><X size={15} aria-hidden /></button>
          </li>)}
        </ol>}
        {(step || said) && <p className="menu-note" role="status">{step || said}</p>}
        <div className="shrink-go">
          <button className={files.length ? 'soft' : 'primary'} disabled={!!step} onClick={() => void add()}><Plus size={16} aria-hidden /> {files.length ? 'Add more' : 'Choose recordings'}</button>
          {files.length > 0 && <button className="primary" disabled={files.length < 2 || !!step} onClick={() => void join()}><ListMusic size={16} aria-hidden /> Join</button>}
        </div>
      </div>
    </div>, document.body)
}
