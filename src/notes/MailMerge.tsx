import { useState } from 'react'
import { FileText, Mails, Table } from 'lucide-react'
import { mergeLetters, readPeople, tryLetter, type People } from '../lib/mailMerge'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Letters from a list (lib/mailMerge.ts): the letter, the list, the first of them shown filled in, then all saved.
export default function MailMerge({ onClose }: { onClose(): void }) {
  const [letter, setLetter] = useState<File | null>(null)
  const [list, setList] = useState<{ name: string; people: People } | null>(null)
  const [first, setFirst] = useState<{ text: string; missing: string[] } | null>(null)
  const [name, setName] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const look = async (file: File | null, people: People | undefined) => { setFirst(null); if (file && people?.rows.length) setFirst(await tryLetter(file, people)) }
  const work = async (job: () => Promise<void>) => { setBusy(true); setSaid(''); try { await job() } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pickLetter = () => work(async () => { const [file] = await pickFiles(['docx', 'docm', 'dotx'], 'Word'); if (file) { setLetter(file); await look(file, list?.people) } })
  const pickList = () => work(async () => {
    const [file] = await pickFiles([...KINDS.sheet], 'Table')
    if (!file) return
    const people = await readPeople(file)
    if (!people.rows.length) throw new Error('This list has no rows under its first one, which names the columns.')
    setList({ name: file.name, people }); setName(people.heads[0]); await look(letter, people)
  })
  const save = () => work(async () => { const made = await mergeLetters(letter!, list!.people, name, done => setSaid(`Writing ${done} of ${list!.people.rows.length}…`)); setSaid(made === 1 ? 'Saved the letter.' : `Saved ${made} letters, together in a zip.`) })
  return (
    <ToolSheet wide name="Letters from a list" note="Write the letter once in Word, with the names of the list’s columns in braces where they go, such as Dear {First name}. Word’s own merge fields work too." said={said} busy={busy} onClose={onClose} actions={
      <button className="primary" disabled={!letter || !list || !first || busy} onClick={() => void save()}><Mails size={16} aria-hidden /> Save the letters</button>}>
      <div className="copies-row">
        <button className="soft" disabled={busy} onClick={() => void pickLetter()}><FileText size={15} aria-hidden /> <span translate={letter ? 'no' : undefined}>{letter?.name ?? 'Choose the letter'}</span></button>
        <button className="soft" disabled={busy} onClick={() => void pickList()}><Table size={15} aria-hidden /> <span translate={list ? 'no' : undefined}>{list?.name ?? 'Choose the list'}</span></button>
      </div>
      {list && <>
        <p className="menu-note merge-names" translate="no">{list.people.heads.map(head => <code key={head}>{`{${head}}`}</code>)}</p>
        <div className="tool-row"><label>Each file is named by<select value={name} onChange={e => setName(e.target.value)}>{list.people.heads.map(head => <option key={head} translate="no">{head}</option>)}</select></label></div>
      </>}
      {first && first.missing.length > 0 && <p className="menu-note" role="alert">{`Not in the list, so left empty: ${first.missing.join(', ')}`}</p>}
      {first && <pre className="merge-first" translate="no">{first.text.slice(0, 1500)}</pre>}
    </ToolSheet>
  )
}
