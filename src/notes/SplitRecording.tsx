import { useState } from 'react'
import { AudioLines, Scissors } from 'lucide-react'
import { splitRecording, type Cut } from '../lib/splitRecording'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// A recording cut into parts (lib/splitRecording.ts).
export default function SplitRecording({ onClose }: { onClose(): void }) {
  const [file, setFile] = useState<File | null>(null)
  const [cut, setCut] = useState<Cut>({ how: 'minutes', many: 10, quiet: 1.5 })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = async () => { try { const [picked] = await pickFiles([...KINDS.audio, ...KINDS.video], 'Recordings'); if (picked) { setFile(picked); setSaid('') } } catch (error) { setSaid(addonProblem(error)) } }
  const save = async () => { setBusy(true); try { setSaid(`Saved ${await splitRecording(file!, cut, setSaid)} parts, together in a zip.`) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  return (
    <ToolSheet name="Cut a recording into parts" note="A long lecture, a tape side or an album in one file. The sound itself is not changed." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={file ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><AudioLines size={16} aria-hidden /> <span translate={file ? 'no' : undefined}>{file?.name ?? 'Choose a recording'}</span></button>
      {file && <button className="primary" disabled={busy || (cut.how !== 'silence' && !(cut.many > 0))} onClick={() => void save()}><Scissors size={16} aria-hidden /> Cut it</button>}
    </>}>
      <div className="tool-row">
        <label>Cut it<select value={cut.how} onChange={e => { const how = e.target.value as Cut['how']; setCut({ ...cut, how, many: how === 'parts' ? 2 : 10 }) }}><option value="minutes">Every so many minutes</option><option value="parts">Into equal parts</option><option value="silence">Where it falls silent</option></select></label>
        {cut.how === 'silence' ? <label>For at least<select value={cut.quiet} onChange={e => setCut({ ...cut, quiet: Number(e.target.value) })}>{[0.5, 1, 1.5, 2, 3, 5].map(n => <option key={n} value={n}>{n === 1 ? '1 second' : `${n} seconds`}</option>)}</select></label>
          : <label>{cut.how === 'minutes' ? 'Minutes' : 'How many parts'}<input type="number" min={cut.how === 'minutes' ? 0.1 : 2} max={400} value={cut.many || ''} onChange={e => setCut({ ...cut, many: Number(e.target.value) })} /></label>}
      </div>
    </ToolSheet>
  )
}
