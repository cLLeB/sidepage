import { useEffect, useRef, useState } from 'react'
import { Copy, Dices, NotebookPen, Users } from 'lucide-react'
import { usePref } from '../lib/prefs'
import { sendQuote } from '../lib/platform'
import { ToolSheet } from './ToolSheet'

// Fair chance, from the computer's own source of it: every name as likely as any other.
const chance = (below: number) => { const most = Math.floor(2 ** 32 / below) * below, box = new Uint32Array(1); do crypto.getRandomValues(box); while (box[0] >= most); return box[0] % below }
export const shuffled = <T,>(list: T[]): T[] => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = chance(i + 1); [out[i], out[j]] = [out[j], out[i]] } return out }
export function groupsOf(names: string[], by: 'size' | 'count', n: number): string[][] {
  // Never one left alone: those left over are spread among the others.
  const count = Math.max(1, Math.min(names.length, by === 'count' ? n : Math.max(1, Math.floor(names.length / n)))), out: string[][] = Array.from({ length: count }, () => [])
  shuffled(names).forEach((name, i) => out[i % count].push(name))
  return out
}

// A name drawn from a list, or the list made into groups, as ClassDojo and the wheel of names do it.
export default function PickNames({ onClose }: { onClose(): void }) {
  const [text, setText] = usePref('pick-names', '')
  const [without, setWithout] = usePref('pick-names-once', true)
  const [drawn, setDrawn] = useState<string[]>([])
  const [shown, setShown] = useState('')
  const [turning, setTurning] = useState(false)
  const [way, setWay] = useState<{ by: 'size' | 'count'; n: number }>({ by: 'size', n: 3 })
  const [groups, setGroups] = useState<string[][] | null>(null)
  const [said, setSaid] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const names = text.split(text.trim().includes('\n') ? '\n' : /[,;]/).map(name => name.trim()).filter(Boolean), left = without ? names.filter((name, i) => !drawn.includes(`${i}:${name}`)) : names
  const draw = () => {
    const pool = names.map((name, i) => `${i}:${name}`).filter(key => !without || !drawn.includes(key))
    if (!pool.length) { setDrawn([]); setShown(''); setSaid('Everyone has been picked. The next one begins again.'); return }
    const key = pool[chance(pool.length)]
    setGroups(null); setSaid(''); setTurning(true)
    let turn = 0
    const step = () => {
      if (turn++ < 14 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(pool[chance(pool.length)].replace(/^\d+:/, '')); timer.current = window.setTimeout(step, 40 + turn * turn) } else { setShown(key.replace(/^\d+:/, '')); setDrawn(had => [...had, key]); setTurning(false) }
    }
    step()
  }
  const make = () => { setShown(''); setSaid(''); setGroups(groupsOf(names, way.by, Math.max(1, way.n))) }
  const asText = (heading: (i: number) => string) => groups!.map((group, i) => `${heading(i)}\n${group.map(name => `- ${name}`).join('\n')}`).join('\n\n')
  return (
    <ToolSheet name="Pick a name, make groups" note="One name on each line. They stay on this device." said={said} onClose={onClose} actions={<>
      <button className="soft" disabled={names.length < 2 || turning} onClick={make}><Users size={16} aria-hidden /> Make groups</button>
      <button className="primary" disabled={!names.length || turning} onClick={draw}><Dices size={16} aria-hidden /> Pick a name</button>
    </>}>
      <textarea aria-label="Names" placeholder={'Ama\nKofi\nEsi'} translate="no" value={text} onChange={e => { setText(e.target.value); setDrawn([]); setGroups(null) }} />
      {shown && <p className="picked-name" data-turning={turning || undefined} role="status" translate="no">{shown}</p>}
      {groups && <>
        <div className="made-groups" translate="no">{groups.map((group, i) => <div key={i}><b>{i + 1}</b><ul>{group.map((name, n) => <li key={n}>{name}</li>)}</ul></div>)}</div>
        <div className="copies-row">
          <button className="soft" onClick={() => void navigator.clipboard.writeText(asText(i => `${i + 1}.`)).then(() => setSaid('Copied: paste it anywhere'), () => {})}><Copy size={15} aria-hidden /> Copy</button>
          <button className="soft" onClick={() => { sendQuote({ table: true, text: asText(i => `**${i + 1}**\n`), source: '' }); setSaid('In your notes.') }}><NotebookPen size={15} aria-hidden /> Into notes</button>
        </div>
      </>}
      <div className="tool-row">
        <label>Groups<select value={way.by} onChange={e => setWay({ ...way, by: e.target.value as 'size' | 'count' })}><option value="size">Of so many people</option><option value="count">So many groups</option></select></label>
        <label>How many<input type="number" min={1} max={200} value={way.n || ''} onChange={e => setWay({ ...way, n: Number(e.target.value) })} /></label>
      </div>
      <div className="tool-checks"><label><input type="checkbox" checked={without} onChange={e => { setWithout(e.target.checked); setDrawn([]) }} /> Nobody twice</label></div>
      {names.length > 0 && <p className="menu-note">{without && drawn.length ? `${left.length} of ${names.length} left` : `${names.length} in the list`}</p>}
    </ToolSheet>
  )
}
