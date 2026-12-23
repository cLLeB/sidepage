import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Circle, Download, MonitorPlay, Square } from 'lucide-react'
import { openFileNow, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { recordScreen, type Take } from '../lib/screen'
import { ToolSheet } from './ToolSheet'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// The screen, a window or a browser tab recorded, with your voice if wanted, as Loom and the Snipping Tool do it. While it
// records there is only a small clock with a stop button; nothing leaves this device.
export default function RecordScreen({ onClose }: { onClose(): void }) {
  const [voice, setVoice] = useState(true)
  const [said, setSaid] = useState('')
  const [seconds, setSeconds] = useState(-1)
  const [made, setMade] = useState<{ file: File; url: string } | null>(null)
  const take = useRef<Take | null>(null)
  // One at a time: a second click while it is being chosen what to record would start another that Stop knows nothing of.
  const asking = useRef(false), gone = useRef(false)
  const [choosing, setChoosing] = useState(false)
  useEffect(() => { gone.current = false; return () => { gone.current = true; take.current?.drop() } }, [])
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url) }, [made])
  const going = seconds >= 0
  useEffect(() => { if (!going) return; const timer = setInterval(() => setSeconds(s => s + 1), 1000); return () => clearInterval(timer) }, [going])
  const start = async () => {
    if (asking.current || take.current) return
    asking.current = true; setChoosing(true); setSaid(''); setMade(null)
    try {
      take.current = await recordScreen(voice, {
        begun: () => setSeconds(0),
        noVoice: () => setSaid('The microphone was not allowed: recorded without your voice.'),
        done: film => {
          setSeconds(-1); take.current = null
          const now = new Date(), two = (n: number) => String(n).padStart(2, '0')
          const file = new File([film], `Screen ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${film.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: film.type, lastModified: Date.now() })
          if (file.size) setMade({ file, url: URL.createObjectURL(file) }); else setSaid('Nothing was recorded.')
        },
      }, () => gone.current)
      if (take.current) setSeconds(s => Math.max(s, 0))
    } catch (error) { setSaid((error as Error).name === 'NotAllowedError' ? '' : addonProblem(error)) } finally { asking.current = false; setChoosing(false) }
  }
  if (going) return createPortal(<div className="record-pill" role="status"><Circle size={12} fill="currentColor" aria-hidden /><b>{clock(seconds)}</b><button onClick={() => take.current?.stop()}><Square size={12} fill="currentColor" aria-hidden /> Stop</button></div>, document.body)
  const can = !!navigator.mediaDevices?.getDisplayMedia
  return (
    <ToolSheet name="Record the screen" note="The whole screen, one window or a browser tab. It stays on this device." said={can ? said : 'This device does not let an app record its screen. Its own screen recorder can: open what it makes here.'} onClose={onClose} actions={<>
      {made && <button className="soft" onClick={() => void made.file.arrayBuffer().then(bytes => saveFileAs(made.file.name, new Uint8Array(bytes))).then(() => setSaid('Saved.'), error => setSaid(addonProblem(error)))}><Download size={16} aria-hidden /> Save</button>}
      {made && <button className="soft" onClick={() => { openFileNow(made.file); onClose() }}><MonitorPlay size={16} aria-hidden /> Open it here</button>}
      <button className="primary" disabled={!can || choosing} onClick={() => void start()}><Circle size={14} fill="currentColor" aria-hidden /> {made ? 'Record again' : 'Record'}</button>
    </>}>
      {made && <video className="tool-canvas" src={made.url} controls playsInline />}
      <div className="tool-checks"><label><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} /> With my voice, from the microphone</label></div>
    </ToolSheet>
  )
}
