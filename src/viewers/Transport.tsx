import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react'

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`
}

// A sound's own controls, as a music player draws them, whatever plays it: a scrubber with the time gone and the time
// left, and one large play button between the skips.
export function Transport({ at, length, playing, onToggle, onSeek }: { at: number; length: number; playing: boolean; onToggle(): void; onSeek(to: number): void }) {
  const skip = (by: number) => onSeek(Math.max(0, Math.min(length || Infinity, at + by)))
  return (
    <div className="transport">
      <input
        type="range" className="transport-scrub" aria-label="Position" min={0} max={length || 1} step={0.1} value={Math.min(at, length || 1)} disabled={!length}
        style={{ '--done': `${length ? (at / length) * 100 : 0}%` } as CSSProperties}
        onChange={e => onSeek(Number(e.target.value))}
      />
      <div className="transport-times"><span>{clock(at)}</span><span>{length ? `−${clock(length - at)}` : ''}</span></div>
      <div className="transport-buttons">
        <button aria-label="Back 15 s" title="Back 15 s" disabled={!length} onClick={() => skip(-15)}><RotateCcw size={22} /></button>
        <button className="transport-play" aria-label={playing ? 'Pause' : 'Play'} onClick={onToggle}>
          {playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
        </button>
        <button aria-label="On 15 s" title="On 15 s" disabled={!length} onClick={() => skip(15)}><RotateCw size={22} /></button>
      </div>
    </div>
  )
}

// The same for the browser's own player. (A video keeps the system's controls over the picture.)
export function MediaTransport({ media, ready }: { media: RefObject<HTMLMediaElement | null>; ready: boolean }) {
  const [now, setNow] = useState({ at: 0, length: 0, playing: false })
  useEffect(() => {
    const el = media.current
    if (!el) return
    const look = () => setNow({ at: el.currentTime, length: Number.isFinite(el.duration) ? el.duration : 0, playing: !el.paused && !el.ended })
    const events = ['timeupdate', 'play', 'pause', 'durationchange', 'loadedmetadata', 'ended', 'seeked']
    events.forEach(name => el.addEventListener(name, look))
    look()
    return () => events.forEach(name => el.removeEventListener(name, look))
  }, [media, ready])
  return <Transport {...now} onToggle={() => { const el = media.current; if (el) { if (el.paused) void el.play(); else el.pause() } }} onSeek={to => { if (media.current) media.current.currentTime = to }} />
}

// Art for a sound that brings none: a soft gradient of its own, made from its name.
export const artOf = (name: string): CSSProperties => {
  const hue = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 360, 17)
  return { background: `linear-gradient(135deg, hsl(${hue} 62% 66%), hsl(${(hue + 38) % 360} 58% 48%))` }
}
