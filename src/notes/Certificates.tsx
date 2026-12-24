import { useMemo, useState } from 'react'
import { Award, ImagePlus, Table, X } from 'lucide-react'
import { certificateDraw, type Certificate, type Person } from '../lib/certificate'
import { readPeople, type People } from '../lib/mailMerge'
import { openPicture } from '../lib/pictures'
import { paperHere, savePages, sizeOf } from '../lib/print'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { usePref } from '../lib/prefs'
import { many } from '../lib/counts'
import { t } from '../lib/language'
import { addonProblem } from '../lib/addons'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

// Certificates for a whole class (lib/certificate.ts): names typed, or a spreadsheet whose other columns can be used too.
export default function Certificates({ onClose }: { onClose(): void }) {
  const [c, setC] = usePref<Certificate>('certificate', { look: 'frame', colour: '#2f5d8a', title: t('Certificate of achievement'), before: t('This is to certify that'), after: '', date: '', signs: '' })
  const [names, setNames] = useState('')
  const [list, setList] = useState<{ name: string; people: People; by: string } | null>(null)
  const [ground, setGround] = useState<HTMLCanvasElement | null>(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const people = useMemo<Person[]>(() => list ? list.people.rows.map(row => ({ name: row[list.by] ?? '', row })).filter(p => p.name) : names.split('\n').map(n => n.trim()).filter(Boolean).map(name => ({ name, row: {} })), [list, names])
  const size = useMemo(() => sizeOf(paperHere(), true), []), draw = useMemo(() => certificateDraw(size, c, people, ground), [size, c, people, ground])
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pickList = () => work(async () => { const [file] = await pickFiles([...KINDS.sheet], 'Table'); if (!file) return ''; const read = await readPeople(file); if (!read.rows.length) throw new Error('This list has no rows under its first one, which names the columns.'); setList({ name: file.name, people: read, by: read.heads.find(h => /name|nom|student|pupil/i.test(h)) ?? read.heads[0] }); return '' })
  const pickGround = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (file) setGround(await openPicture(file, 3600)); return '' })
  const save = () => work(async () => { await savePages('Certificates', size, people.length, draw, setSaid); return `Saved ${many(people.length, 'certificate')}, each on a page.` })
  const field = (key: 'title' | 'before' | 'after' | 'date' | 'signs', label: string, placeholder = '') => <label>{label}<input value={c[key]} placeholder={placeholder} onChange={e => setC({ ...c, [key]: e.target.value })} /></label>
  return (
    <ToolSheet wide name="Certificates" note="One for everyone on a list, on a page each, to print or send." said={said} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy} onClick={() => void pickGround()}><ImagePlus size={16} aria-hidden /> A design of your own</button>
      <button className="primary" disabled={busy || !people.length} onClick={() => void save()}><Award size={16} aria-hidden /> Save the certificates</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          {!list && <label className="tool-words">Names, one on each line<textarea translate="no" rows={4} value={names} onChange={e => setNames(e.target.value)} /></label>}
          <div className="copies-row">
            <button className="soft" disabled={busy} onClick={() => void pickList()}><Table size={15} aria-hidden /> <span translate={list ? 'no' : undefined}>{list?.name ?? 'Fill in from a list'}</span></button>
            {list && <button className="soft" aria-label="Without this list" title="Without this list" onClick={() => setList(null)}><X size={15} aria-hidden /></button>}
          </div>
          {list && <><div className="tool-row"><label>Name<select value={list.by} onChange={e => setList({ ...list, by: e.target.value })}>{list.people.heads.map(h => <option key={h} translate="no">{h}</option>)}</select></label></div>
            <p className="menu-note">Other columns can be used in the words below, as in {'{'}<span translate="no">{list.people.heads.find(h => h !== list.by) ?? list.by}</span>{'}'}.</p></>}
          <div className="tool-row">{field('title', 'Title')}</div>
          <div className="tool-row">{field('before', 'Before the name')}</div>
          <div className="tool-row">{field('after', 'After the name', t('for finishing the course with distinction'))}</div>
          <div className="tool-row">{field('date', 'Date')}{field('signs', 'Who signs it (several with ;)')}</div>
          {ground ? <div className="copies-row"><button className="soft" onClick={() => setGround(null)}><X size={15} aria-hidden /> Without the design</button></div> : <div className="tool-row">
            <label>Look<select value={c.look} onChange={e => setC({ ...c, look: e.target.value as Certificate['look'] })}><option value="frame">A frame</option><option value="band">Bands</option><option value="plain">Plain</option></select></label>
            <label>Colour<input type="color" value={c.colour} onChange={e => setC({ ...c, colour: e.target.value })} /></label></div>}
        </div>
        <PrintView size={size} count={Math.max(1, people.length)} draw={draw} />
      </div>
    </ToolSheet>
  )
}
