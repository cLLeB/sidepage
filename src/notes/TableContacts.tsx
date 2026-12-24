import { useState } from 'react'
import { ContactRound, Table } from 'lucide-react'
import { guess, PARTS, saveContacts, type Places } from '../lib/tableContacts'
import { readPeople, type People } from '../lib/mailMerge'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// A spreadsheet of people into contacts (lib/tableContacts.ts).
export default function TableContacts({ onClose }: { onClose(): void }) {
  const [list, setList] = useState<{ name: string; people: People } | null>(null)
  const [places, setPlaces] = useState<Places>({})
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => {
    const [file] = await pickFiles([...KINDS.sheet], 'Table')
    if (!file) return ''
    const people = await readPeople(file)
    if (!people.rows.length) throw new Error('This list has no rows under its first one, which names the columns.')
    setList({ name: file.name, people }); setPlaces(guess(people.heads))
    return `${many(people.rows.length, 'person', 'people')} in it.`
  })
  const save = () => work(async () => `Saved ${many(await saveContacts(list!.name, list!.people, places), 'contact')}. Open the file on your phone to add them all.`)
  return (
    <ToolSheet wide={!!list} name="A spreadsheet into contacts" note="A class, a club or customers in a spreadsheet, made into one file that a phone, Google or Outlook adds to its contacts." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={list ? 'soft' : 'primary'} disabled={busy} onClick={() => void pick()}><Table size={16} aria-hidden /> <span translate={list ? 'no' : undefined}>{list?.name ?? 'Choose the list'}</span></button>
      {list && <button className="primary" disabled={busy} onClick={() => void save()}><ContactRound size={16} aria-hidden /> Save the contacts</button>}
    </>}>
      {list && <div className="tool-row contact-parts">{PARTS.map(part => <label key={part.id}>{part.name}<select value={places[part.id] ?? ''} onChange={e => setPlaces({ ...places, [part.id]: e.target.value || undefined })}><option value="">–</option>{list.people.heads.map(head => <option key={head} translate="no">{head}</option>)}</select></label>)}</div>}
    </ToolSheet>
  )
}
