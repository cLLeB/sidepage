import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Circle, Download, MonitorPlay, Square } from 'lucide-react'
import { openFileNow, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// The screen, a window or a browser tab recorded, with your voice if wanted, as Loom and the Snipping Tool do it. While it
// records there is only a small clock with a stop button; nothing leaves this device.
export default function RecordScreen({ onClose }: { onClose(): void }) {
  const [voice, setVoice] = useState(true)
  const [said, setSaid] = useState('')
  const [seconds, setSeconds] = useState(-1)
  const [made, setMade] = useState<{ file: File; url: string } | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const letGo = useRef<() => void>(() => {})
  // One at a time: a second click while it is being chosen what to record would start another that Stop knows nothing of.
  const asking = useRef(false), gone = useRef(false)
  const [choosing, setChoosing] = useState(false)
  useEffect(() => { gone.current = false; return () => { gone.current = true; letGo.current() } }, [])
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url) }, [made])
  const going = seconds >= 0
  useEffect(() => { if (!going) return; const timer = setInterval(() => setSeconds(s => s + 1), 1000); return () => clearInterval(timer) }, [going])
  const start = async () => {
    if (asking.current || recorder.current) return
    asking.current = true; setChoosing(true); setSaid(''); setMade(null)
    let screen: MediaStream | null = null, mic: MediaStream | null = null, context: AudioContext | null = null
    letGo.current = () => { for (const stream of [screen, mic]) stream?.getTracks().forEach(track => track.stop()); void context?.close().catch(() => {}); context = null }
    try {
      screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })
      if (voice) mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => { setSaid('The microphone was not allowed: recorded without your voice.'); return null })
      // The computer's sound and the voice are mixed into one track: a recorder keeps only one.
      const sounds = [screen, mic].filter((s): s is MediaStream => !!s?.getAudioTracks().length)
      const tracks = [...screen.getVideoTracks()]
      if (sounds.length === 1) tracks.push(...sounds[0].getAudioTracks())
      else if (sounds.length) { context = new AudioContext(); const out = context.createMediaStreamDestination(); for (const sound of sounds) context.createMediaStreamSource(sound).connect(out); tracks.push(...out.stream.getAudioTracks()) }
      const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) ?? ''
      const take = new MediaRecorder(new MediaStream(tracks), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5_000_000 }), parts: Blob[] = []
      take.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
      take.onstop = () => {
        letGo.current(); setSeconds(-1); recorder.current = null
        const now = new Date(), two = (n: number) => String(n).padStart(2, '0'), mp4 = take.mimeType.includes('mp4')
        const file = new File(parts, `Screen ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${mp4 ? 'mp4' : 'webm'}`, { type: mp4 ? 'video/mp4' : 'video/webm', lastModified: Date.now() })
        if (file.size) setMade({ file, url: URL.createObjectURL(file) }); else setSaid('Nothing was recorded.')
      }
      // Stopped from the browser's own bar as well.
      screen.getVideoTracks()[0].addEventListener('ended', () => { if (take.state !== 'inactive') take.stop() })
      // Closed while it was still being chosen: nothing is recorded.
      if (gone.current) { letGo.current(); return }
      // The clock counts from the first picture, which comes a moment after the screen is chosen.
      take.onstart = () => setSeconds(0)
      take.start(1000)
      recorder.current = take
      setSeconds(0)
    } catch (error) { letGo.current(); setSaid((error as Error).name === 'NotAllowedError' ? '' : addonProblem(error)) } finally { asking.current = false; setChoosing(false) }
  }
  if (going) return createPortal(<div className="record-pill" role="status"><Circle size={12} fill="currentColor" aria-hidden /><b>{clock(seconds)}</b><button onClick={() => recorder.current?.stop()}><Square size={12} fill="currentColor" aria-hidden /> Stop</button></div>, document.body)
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
