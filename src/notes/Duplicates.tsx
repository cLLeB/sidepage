import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CopyCheck, FolderPlus, X } from 'lucide-react'
import { addFolder, askLeave, bookNameOf, folders as savedFolders, needsLeave, openEntry, type Entry, type Folder } from '../lib/folders'
import { findCopies, wasted, type Copies } from '../lib/duplicates'
import { openFileNow, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import '../notes.css'

const size = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`

// Files kept more than once in a folder (lib/duplicates.ts): which they are, where each copy lies and the room the
// extra ones take. It only looks: any tidying is done by the reader, in their own file manager.
export default function Duplicates({ onClose }: { onClose(): void }) {
  const [list, setList] = useState<Folder[]>(savedFolders)
  const [chosen, setChosen] = useState(list[0]?.id ?? '')
  const [step, setStep] = useState('')
  const [said, setSaid] = useState('')
  const [found, setFound] = useState<{ folder: Folder; copies: Copies[]; looked: number } | null>(null)
  const stop = useRef(false)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    return () => { stop.current = true; removeEventListener('keydown', esc) }
  }, [onClose])
  const look = async (folder: Folder | undefined) => {
    if (!folder) return
    stop.current = false
    setFound(null); setSaid('')
    try {
      if (await needsLeave(folder) && !await askLeave(folder)) { setSaid('Permission wasn’t given. Allow it when asked, then try again.'); return }
      setStep('Looking through the folder…')
      const answer = await findCopies(folder, (done, total) => { if (done % 10 === 0 || done === total) setStep(`Looking at ${done} of ${total}…`) }, () => stop.current)
      setFound({ folder, ...answer })
    } catch (error) { setSaid(addonProblem(error)) }
    setStep('')
  }
  const another = async () => { try { const folder = await addFolder(); if (folder) { setList(savedFolders()); setChosen(folder.id); void look(folder) } } catch (error) { setSaid(addonProblem(error)) } }
  const open = async (entry: Entry) => {
    try { openFileNow(await openEntry(found!.folder, entry.id, bookNameOf(entry, found!.copies.flatMap(one => one.files)))); onClose() } catch (error) { setSaid(addonProblem(error)) }
  }
  const saveList = () => {
    const cell = (text: string) => `"${text.replace(/"/g, '""')}"`
    const rows = found!.copies.flatMap((one, i) => one.files.map(file => [i + 1, cell(file.id), one.size].join(',')))
    void saveFileAs(`${found!.folder.name} (copies).csv`, new TextEncoder().encode(`\uFEFFGroup,File,Bytes\r\n${rows.join('\r\n')}\r\n`))
  }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette shrink copies" role="dialog" aria-label="Find files kept twice" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Find files kept twice</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <p className="menu-note">Files with the very same contents, whatever they are called. Sidepage only shows them: nothing is deleted.</p>
        <div className="copies-row">
          {list.length > 0 && <select aria-label="Folder" value={chosen} disabled={!!step} onChange={e => { setChosen(e.target.value); setFound(null) }}>{list.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select>}
          <button className="soft" disabled={!!step} onClick={() => void another()}><FolderPlus size={15} aria-hidden /> Another folder</button>
        </div>
        {found && (found.copies.length ? <>
          <p className="copies-sum"><b>{`${found.copies.length} ${found.copies.length === 1 ? 'file is' : 'files are'} kept more than once`}</b> <small>{`${size(wasted(found.copies))} taken by the extra copies`}</small></p>
          <div className="copies-list">
            {found.copies.slice(0, 200).map(one => <section key={one.files[0].id}>
              <small>{`${one.files.length} copies · ${size(one.size)} each`}</small>
              {one.files.map(file => <button key={file.id} title="Open it" translate="no" onClick={() => void open(file)}>{file.id}</button>)}
            </section>)}
          </div>
        </> : <p className="copies-sum">{`No file is kept twice among the ${found.looked} here.`}</p>)}
        {(step || said) && <p className="menu-note" role="status">{step || said}</p>}
        <div className="shrink-go">
          {step ? <button className="soft" onClick={() => { stop.current = true }}>Stop</button> : found?.copies.length ? <button className="soft" onClick={saveList}>Save the list</button> : null}
          <button className="primary" disabled={!chosen || !!step} onClick={() => void look(list.find(folder => folder.id === chosen))}><CopyCheck size={16} aria-hidden /> Look</button>
        </div>
      </div>
    </div>, document.body)
}
