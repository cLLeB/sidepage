import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { hertz, nameOf, nearest, NOTES, pitchOf, STRINGS } from '../lib/beat'
import { ToolSheet } from './ToolSheet'

const KEY = 'sidepage:tuner'
const kept = (): { kind: string; a4: number } => { try { return { kind: 'Guitar', a4: 440, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { kind: 'Guitar', a4: 440 } } }

// The note an instrument or a voice makes and how far it is from true (lib/beat.ts), heard by the microphone on this device;
// a string touched is played, to tune by ear.
export default function Tuner({ onClose }: { onClose(): void }) {
  const [set, setSet] = useState(kept)
  const [on, setOn] = useState(false)
  const [pitch, setPitch] = useState<number | null>(null)
  const [said, setSaid] = useState('')
  const [played, setPlayed] = useState(-1)
  const stopTone = useRef<(() => void) | null>(null)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(set)) } catch { /* not kept */ } }, [set])
  useEffect(() => () => stopTone.current?.(), [])
  useEffect(() => {
    if (!on) return
    let stream: MediaStream | null = null, sound: AudioContext | null = null, timer = 0, gone = false, quiet = 0
    const last: number[] = []
    void (async () => {
      try {
        // Everything a call does to a voice (echo, noise, loudness) would bend the note.
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
        if (gone) { stream.getTracks().forEach(t => t.stop()); return }
        sound = new AudioContext()
        const ear = sound.createAnalyser(), wave = new Float32Array(4096)
        ear.fftSize = 4096
        sound.createMediaStreamSource(stream).connect(ear)
        timer = window.setInterval(() => {
          ear.getFloatTimeDomainData(wave)
          const heard = pitchOf(wave, sound!.sampleRate)
          if (!heard) { if (++quiet > 12) { last.length = 0; setPitch(null) } return }
          quiet = 0
          // A new note begins afresh; the same one is steadied by the middle of the last few.
          if (last.length && Math.abs(Math.log2(heard / last[last.length - 1])) > 0.04) last.length = 0
          last.push(heard); if (last.length > 7) last.shift()
          if (last.length > 2) setPitch([...last].sort((a, b) => a - b)[last.length >> 1])
        }, 60)
      } catch { if (!gone) { setSaid('The microphone is not available to Sidepage on this device.'); setOn(false) } }
    })()
    return () => { gone = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); void sound?.close(); setPitch(null) }
  }, [on])
  const play = (note: number) => {
    const same = played === note
    stopTone.current?.(); stopTone.current = null; setPlayed(-1)
    if (same) return
    const sound = new AudioContext(), level = sound.createGain()
    level.gain.setValueAtTime(0, sound.currentTime); level.gain.linearRampToValueAtTime(0.25, sound.currentTime + 0.03); level.connect(sound.destination)
    // The note with a few of the ones above it, so that a low string is heard on a phone too.
    const voices = [1, 0.5, 0.3, 0.15].map((loud, i) => { const v = sound.createOscillator(), g = sound.createGain(); g.gain.value = loud; v.frequency.value = hertz(note, set.a4) * (i + 1); v.connect(g).connect(level); v.start(); return v })
    const timer = setTimeout(() => { stopTone.current?.(); stopTone.current = null; setPlayed(-1) }, 6000)
    stopTone.current = () => { clearTimeout(timer); level.gain.linearRampToValueAtTime(0, sound.currentTime + 0.05); voices.forEach(v => v.stop(sound.currentTime + 0.06)); setTimeout(() => void sound.close(), 120) }
    setPlayed(note)
  }
  const strings = STRINGS.find(s => s.name === set.kind)?.notes ?? []
  // For an instrument, the string nearest to what is heard; otherwise the nearest note of all.
  const near = pitch === null ? null : nearest(pitch, set.a4), exact = pitch === null ? 0 : 69 + 12 * Math.log2(pitch / set.a4)
  const aim = !near ? null : strings.length ? strings.reduce((a, b) => Math.abs(b - exact) < Math.abs(a - exact) ? b : a) : near.note
  const cents = aim === null ? 0 : Math.round((exact - aim) * 100), true_ = aim !== null && Math.abs(cents) <= 5
  return (
    <ToolSheet name="Tuner" said={said} onClose={onClose} actions={
      <button className="primary" onClick={() => { setSaid(''); setOn(!on) }}>{on ? <Square size={16} aria-hidden /> : <Mic size={16} aria-hidden />} {on ? 'Stop listening' : 'Listen'}</button>}>
      <div className="tuner" data-true={true_ || undefined}>
        <b translate="no">{aim === null ? '–' : NOTES[aim % 12]}<sub>{aim === null ? '' : Math.floor(aim / 12) - 1}</sub></b>
        <div className="tuner-scale" aria-hidden><i style={{ left: `${50 + Math.max(-50, Math.min(50, cents))}%`, opacity: aim === null ? 0.25 : 1 }} /></div>
        <p role="status">{aim === null ? on ? 'Play a note' : 'Nothing leaves this device.' : true_ ? 'In tune' : cents < 0 ? 'Too low: tighten' : 'Too high: loosen'}</p>
        <small translate="no">{pitch === null ? '\u00a0' : `${pitch.toFixed(1)} Hz · ${cents > 0 ? '+' : ''}${cents} cents`}</small>
      </div>
      {strings.length > 0 && <div className="tuner-strings" role="group" aria-label="Hear a string">{strings.map((note, i) => <button key={i} translate="no" className={note === played ? 'on' : note === aim ? 'near' : undefined} title={`${hertz(note, set.a4).toFixed(1)} Hz`} onClick={() => play(note)}>{nameOf(note)}</button>)}</div>}
      <div className="tool-row">
        <label>Instrument<select value={set.kind} onChange={e => setSet({ ...set, kind: e.target.value })}>{STRINGS.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
        <label>A is (Hz)<input type="number" min={400} max={480} value={set.a4} onChange={e => { const v = Number(e.target.value); if (v >= 400 && v <= 480) setSet({ ...set, a4: v }) }} /></label>
      </div>
    </ToolSheet>
  )
}
