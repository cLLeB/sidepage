import { useState } from 'react'
import { Download } from 'lucide-react'
import { ToolSheet } from '../notes/ToolSheet'
import { isChanged, UNCHANGED, type Change } from '../lib/recordingChange'

// The changes a recording can have (lib/recordingChange.ts), chosen together and made in one go.
export function ChangeSheet({ video, stretch, busy, onSave, onClose }: { video: boolean; stretch: string; busy: string; onSave(change: Change): void; onClose(): void }) {
  const [change, setChange] = useState<Change>(UNCHANGED)
  const set = <K extends keyof Change>(key: K, value: Change[K]) => setChange({ ...change, [key]: value })
  const pick = (label: string, value: number, choices: [number, string][], put: (n: number) => void) => <label>{label}<select value={value} onChange={e => put(Number(e.target.value))}>{choices.map(([n, name]) => <option key={n} value={n}>{name}</option>)}</select></label>
  const fades: [number, string][] = [[0, 'None'], [1, '1 second'], [2, '2 seconds'], [3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds']]
  return (
    <ToolSheet name="Change this recording" note={stretch || 'The whole recording, in a copy. Set A and B (in Repeat) to change only a stretch.'} said={busy} busy={!!busy && busy !== 'Saved.'} onClose={onClose} actions={
      <button className="primary" disabled={!isChanged(change) || (!!busy && busy !== 'Saved.')} onClick={() => onSave(change)}><Download size={16} aria-hidden /> Save the copy</button>}>
      <div className="tool-row">
        {pick('Loudness', change.loud, [[0.5, 'Half as loud'], [1, 'As it is'], [1.5, 'A little louder'], [2, 'Twice as loud'], [3, 'Three times as loud'], [5, 'As loud as it goes']], n => set('loud', n))}
        {pick('Speed', change.speed, [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(n => [n, `${n}×`]), n => set('speed', n))}
      </div>
      <div className="tool-row">
        {pick('Fade in', change.fadeIn, fades, n => set('fadeIn', n))}
        {pick('Fade out', change.fadeOut, fades, n => set('fadeOut', n))}
      </div>
      {video && <div className="tool-row"><label>Turn<select value={change.turn} onChange={e => set('turn', e.target.value as Change['turn'])}><option value="">As it is</option><option value="right">A quarter to the right</option><option value="left">A quarter to the left</option><option value="half">Upside down</option><option value="mirror">Mirrored</option></select></label></div>}
      {video && <div className="tool-checks"><label><input type="checkbox" checked={change.mute} onChange={e => set('mute', e.target.checked)} /> Without its sound</label></div>}
    </ToolSheet>
  )
}
