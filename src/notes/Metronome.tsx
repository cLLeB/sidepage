import { useCallback, useEffect, useRef, useState } from 'react'
import { Minus, Play, Plus, Square } from 'lucide-react'
import { startBeat, type Beat } from '../lib/beat'
import { ToolSheet } from './ToolSheet'

const KEY = 'sidepage:metronome', FIRST: Beat = { speed: 90, beats: 4, parts: 1, accent: true, loud: 0.7 }
const kept = (): Beat => { try { return { ...FIRST, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Beat } } catch { return FIRST } }
const NAMES: [number, string][] = [[40, 'Grave'], [60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']]

// A steady beat to practise with (lib/beat.ts): its speed by the slider, the buttons or tapping along.
export default function Metronome({ onClose }: { onClose(): void }) {
  const [beat, setBeat] = useState<Beat>(kept)
  const [on, setOn] = useState(false)
  const [now, setNow] = useState(-1)
  const live = useRef(beat), taps = useRef<number[]>([])
  useEffect(() => { live.current = beat; try { localStorage.setItem(KEY, JSON.stringify(beat)) } catch { /* not kept */ } }, [beat])
  useEffect(() => { if (!on) { setNow(-1); return } return startBeat(() => live.current, setNow) }, [on])
  const speed = (to: number) => setBeat(b => ({ ...b, speed: Math.min(300, Math.max(30, Math.round(to))) }))
  const tap = useCallback(() => {
    const at = performance.now(), had = taps.current
    if (had.length && at - had[had.length - 1] > 2200) had.length = 0
    had.push(at); if (had.length > 6) had.shift()
    if (had.length > 1) speed(60000 / ((at - had[0]) / (had.length - 1)))
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('select')) return; if (e.key === ' ') { e.preventDefault(); if (!e.repeat) setOn(v => !v) } else if (e.key.toLowerCase() === 't' && !e.repeat) tap() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [tap])
  return (
    <ToolSheet name="Metronome" onClose={onClose} actions={<>
      <button className="soft" title="T" onClick={tap}>Tap the beat</button>
      <button className="primary" onClick={e => { e.currentTarget.blur(); setOn(!on) }}>{on ? <Square size={16} aria-hidden /> : <Play size={16} aria-hidden />} {on ? 'Stop' : 'Start'}</button>
    </>}>
      <div className="beat-dots" aria-hidden>{Array.from({ length: beat.beats }, (_, i) => <i key={i} className={i === now ? 'on' : undefined} data-first={i === 0 && beat.accent || undefined} />)}</div>
      <div className="beat-speed">
        <button aria-label="Slower" onClick={() => speed(beat.speed - 1)}><Minus size={18} aria-hidden /></button>
        <div><b>{beat.speed}</b><small translate="no">{NAMES.find(([most]) => beat.speed < most)![1]}</small></div>
        <button aria-label="Faster" onClick={() => speed(beat.speed + 1)}><Plus size={18} aria-hidden /></button>
      </div>
      <input type="range" aria-label="Beats a minute" min={30} max={300} value={beat.speed} onChange={e => speed(Number(e.target.value))} />
      <div className="tool-row">
        <label>Beats in a bar<select value={beat.beats} onChange={e => setBeat({ ...beat, beats: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map(n => <option key={n}>{n}</option>)}</select></label>
        <label>Each beat in<select value={beat.parts} onChange={e => setBeat({ ...beat, parts: Number(e.target.value) })}><option value={1}>One</option><option value={2}>Halves</option><option value={3}>Thirds</option><option value={4}>Quarters</option></select></label>
        <label>Volume<input type="range" min={0.05} max={1} step={0.05} value={beat.loud} onChange={e => setBeat({ ...beat, loud: Number(e.target.value) })} /></label>
      </div>
      <div className="tool-checks"><label><input type="checkbox" checked={beat.accent} onChange={e => { setBeat({ ...beat, accent: e.target.checked }); e.currentTarget.blur() }} /> The first beat stands out</label></div>
    </ToolSheet>
  )
}
