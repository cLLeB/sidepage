import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { bookNameOf, openEntry, type Folder } from '../lib/folders'
import { patternOf, searchFolder, type Ask, type Found, type Memory } from '../lib/folderSearch'
import { goToPlace, openFileNow } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { many } from '../lib/counts'
import { FolderPick, letIn, useFolders } from './FolderPick'
import { ToolSheet } from './ToolSheet'

// Words looked for in every file of a folder (lib/folderSearch.ts): each file that has them, and where, to open there.
export default function FolderSearch({ onClose }: { onClose(): void }) {
  const folders = useFolders()
  const [folder, setFolder] = useState<Folder | null>(folders.list[0] ?? null)
  const [ask, setAsk] = useState<Ask>({ words: '', cased: false, whole: false, pattern: false, names: '' })
  const [found, setFound] = useState<Found[]>([])
  const [step, setStep] = useState('')
  const [said, setSaid] = useState('')
  const stop = useRef(false)
  const memory = useRef<Memory>(new Map())
  useEffect(() => () => { stop.current = true }, [])
  const look = async () => {
    if (!folder) return
    if (!patternOf(ask)) { setSaid(ask.pattern ? 'Not a pattern that can be read' : 'Type the words to look for.'); return }
    stop.current = false
    setFound([]); setSaid('')
    const all: Found[] = []
    try {
      await letIn(folder)
      setStep('Looking through the folder…')
      const { looked, missed } = await searchFolder(folder, ask, memory.current, (done, total) => { if (done % 5 === 0 || done === total) { setStep(`Looking in ${done} of ${total}…`); setFound([...all]) } }, one => all.push(one), () => stop.current)
      const places = all.reduce((n, one) => n + one.count, 0)
      setSaid(`${all.length ? `${many(places, 'place')} in ${many(all.length, 'file')}, of ${looked} looked in.` : `Not found in the ${looked} files looked in.`}${missed ? ` ${many(missed, 'file')} could not be read.` : ''}`)
    } catch (error) { setSaid(addonProblem(error)) }
    setFound([...all]); setStep('')
  }
  const open = async (one: Found, at: number) => {
    try {
      const name = bookNameOf(one.entry, found.map(f => f.entry))
      openFileNow(await openEntry(folder!, one.entry.id, name))
      if (one.unit === 'page') for (const delay of [900, 2600]) setTimeout(() => goToPlace({ book: name, place: `page=${at}` }), delay)
      onClose()
    } catch (error) { setSaid(addonProblem(error)) }
  }
  return (
    <ToolSheet wide name="Find words in a folder" note="In texts, code, PDFs, Word, PowerPoint, Excel, OpenDocument, e-books and emails. Nothing leaves this device." said={step || said} onClose={onClose} actions={<>
      {step && <button className="soft" onClick={() => { stop.current = true }}>Stop</button>}
      <button className="primary" disabled={!folder || !!step} onClick={() => void look()}><Search size={16} aria-hidden /> Look through it</button>
    </>}>
      <FolderPick folders={folders} chosen={folder?.id ?? ''} busy={!!step} onChoose={f => { setFolder(f); setFound([]); setSaid(''); memory.current = new Map() }} onProblem={error => setSaid(addonProblem(error))} />
      <form className="tool-row" onSubmit={e => { e.preventDefault(); if (!step) void look() }}>
        <label style={{ flexGrow: 3 }}>Words<input autoFocus type="search" value={ask.words} onChange={e => setAsk({ ...ask, words: e.target.value })} placeholder="What to look for" /></label>
        <label>Only in files called<input value={ask.names} onChange={e => setAsk({ ...ask, names: e.target.value })} placeholder="*.docx, report" /></label>
        <span className="editor-find-ways">
          <button type="button" className={ask.cased ? 'on' : ''} aria-pressed={ask.cased} title="Match case" onClick={() => setAsk({ ...ask, cased: !ask.cased })}>Aa</button>
          <button type="button" className={ask.whole ? 'on' : ''} aria-pressed={ask.whole} title="Whole words only" onClick={() => setAsk({ ...ask, whole: !ask.whole })}><u>ab</u></button>
          <button type="button" className={ask.pattern ? 'on' : ''} aria-pressed={ask.pattern} title="A pattern (regular expression)" onClick={() => setAsk({ ...ask, pattern: !ask.pattern })}>.*</button>
        </span>
        <button hidden />
      </form>
      {found.length > 0 && <div className="folder-hits" translate="no">
        {found.slice(0, 300).map(one => <section key={one.entry.id}>
          <h4><span>{one.entry.id}</span><small>{one.count.toLocaleString()}</small></h4>
          {one.hits.map((hit, i) => <button key={i} onClick={() => void open(one, hit.at)}><small>{one.unit === 'line' ? hit.at : one.unit === 'page' ? `p. ${hit.at}` : `${one.unit === 'slide' ? '▭' : '§'} ${hit.at}`}</small><span>{hit.before}<mark>{hit.match}</mark>{hit.after}</span></button>)}
        </section>)}
      </div>}
    </ToolSheet>
  )
}
