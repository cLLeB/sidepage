import { useMemo, useState } from 'react'
import { ArrowRight, PencilLine, Plus } from 'lucide-react'
import { newNames, RENAME, type Rename } from '../lib/rename'
import { pickFiles } from '../lib/pdfTools'
import { extensionOf, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Copies of many files under names made the same way (lib/rename.ts), each new name shown beside the old one before
// anything is saved. The files picked are left as they are.
export default function RenameFiles({ onClose }: { onClose(): void }) {
  const [files, setFiles] = useState<{ file: File; name: string; when: Date }[]>([])
  const [how, setHow] = useState<Rename>(RENAME)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Rename>(key: K, value: Rename[K]) => setHow(h => ({ ...h, [key]: value }))
  const { names, problem } = useMemo(() => newNames(files, how), [files, how])
  const add = async () => {
    try {
      const picked = await pickFiles(['*'], 'Files to rename')
      if (!picked.length) return
      setSaid('')
      // A photo's day is the day it was taken, not the day it was copied here.
      const { photoDay } = await import('../lib/photoInfo')
      const dated = await Promise.all(picked.map(async file => ({ file, name: file.name, when: (/^(jpe?g|heic|heif|tiff?|png|dng|cr2|cr3|nef|arw)$/.test(extensionOf(file.name)) ? await photoDay(file) : null) ?? new Date(file.lastModified) })))
      setFiles([...files, ...dated].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))
    } catch (error) { setSaid(addonProblem(error)) }
  }
  const save = async () => {
    setBusy(true)
    try {
      if (files.length === 1) await saveFileAs(names[0], new Uint8Array(await files[0].file.arrayBuffer()))
      else {
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        files.forEach(({ file }, i) => zip.file(names[i], file, { date: new Date(file.lastModified) }))
        await saveFileAs('Renamed files.zip', await zip.generateAsync({ type: 'uint8array' }, meta => setSaid(`Packing… ${Math.round(meta.percent)}%`)))
      }
      setSaid(files.length === 1 ? 'Saved a copy under its new name.' : `Saved ${files.length} copies under their new names, in a zip.`)
    } catch (error) { setSaid(addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet wide name="Rename many files" note="Copies under new names; your files stay as they are. In a name, {name} is the old one, {n} counts ({n:3} for 001), {date} and {time} are when a photo was taken or a file changed." said={problem ?? said} busy={busy} onClose={onClose} actions={<>
      <button className={files.length ? 'soft' : 'primary'} disabled={busy} onClick={() => void add()}><Plus size={16} aria-hidden /> {files.length ? 'Add more' : 'Choose files'}</button>
      {files.length > 0 && <button className="primary" disabled={busy || !!problem} onClick={() => void save()}><PencilLine size={16} aria-hidden /> Save the copies</button>}
    </>}>
      <div className="tool-row">
        <label>Find<input value={how.find} onChange={e => set('find', e.target.value)} placeholder="IMG_" /></label>
        <label>Replace with<input value={how.replace} onChange={e => set('replace', e.target.value)} /></label>
        <label>New name<input value={how.name} onChange={e => set('name', e.target.value)} placeholder="{name}" /></label>
      </div>
      <div className="tool-row">
        <label>Count from<input type="number" min={0} value={how.start} onChange={e => set('start', Math.max(0, Math.floor(Number(e.target.value)) || 0))} /></label>
        <label>Letters<select value={how.letters} onChange={e => set('letters', e.target.value as Rename['letters'])}><option value="same">As they are</option><option value="lower">lower case</option><option value="upper">UPPER CASE</option><option value="title">Title Case</option></select></label>
        <label>Ending<select value={how.ending} onChange={e => set('ending', e.target.value as Rename['ending'])}><option value="same">As it is</option><option value="lower">In small letters (.jpg)</option></select></label>
      </div>
      <div className="tool-checks"><label><input type="checkbox" checked={how.pattern} onChange={e => set('pattern', e.target.checked)} /> What to find is a pattern (regular expression)</label></div>
      {files.length > 0 && <ol className="rename-list" translate="no">{files.slice(0, 400).map((one, i) => <li key={`${one.name}-${i}`} className={one.name === names[i] ? 'same' : ''}><span>{one.name}</span><ArrowRight size={13} aria-hidden /><b>{names[i]}</b></li>)}</ol>}
    </ToolSheet>
  )
}
