import { useEffect, useRef, useState } from 'react'
import { GitCompareArrows } from 'lucide-react'
import { openEntry, type Folder } from '../lib/folders'
import { compareFolders, type Pair } from '../lib/folderCompare'
import { openFileNow, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { FolderPick, letIn, useFolders } from './FolderPick'
import { ToolSheet } from './ToolSheet'

const HOW: { id: Pair['how']; name: string }[] = [{ id: 'different', name: 'Not the same' }, { id: 'left', name: 'Only in the first' }, { id: 'right', name: 'Only in the second' }, { id: 'same', name: 'Alike' }]

// Two folders compared file by file (lib/folderCompare.ts). A file that is not the same in both opens as the two versions,
// what changed marked; any other opens as itself.
export default function FolderCompare({ onClose }: { onClose(): void }) {
  const folders = useFolders()
  const [two, setTwo] = useState<[Folder | null, Folder | null]>([folders.list[0] ?? null, folders.list[1] ?? null])
  const [pairs, setPairs] = useState<Pair[] | null>(null)
  const [shown, setShown] = useState<Pair['how']>('different')
  const [step, setStep] = useState('')
  const [said, setSaid] = useState('')
  const stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])
  const choose = (i: number) => (folder: Folder) => { setTwo(i ? [two[0], folder] : [folder, two[1]]); setPairs(null); setSaid('') }
  const look = async () => {
    const [a, b] = two
    if (!a || !b) return
    stop.current = false
    setPairs(null); setSaid('')
    try {
      await letIn(a); await letIn(b)
      setStep('Looking through the folders…')
      const found = await compareFolders(a, b, (done, total) => { if (done % 10 === 0) setStep(`Looking at ${done} of ${total}…`) }, () => stop.current)
      setPairs(found)
      setShown(HOW.find(how => how.id !== 'same' && found.some(p => p.how === how.id))?.id ?? 'same')
      if (found.length && found.every(p => p.how === 'same')) setSaid('The two folders hold the very same files.')
    } catch (error) { setSaid(addonProblem(error)) }
    setStep('')
  }
  const open = async (pair: Pair) => {
    try {
      const l = pair.left && await openEntry(two[0]!, pair.left.id), r = pair.right && await openEntry(two[1]!, pair.right.id)
      if (pair.how === 'different' && l && r) window.dispatchEvent(new CustomEvent('sidepage:compare-files', { detail: [l, r] }))
      else openFileNow((l ?? r)!)
      if (pair.how !== 'different') onClose()
    } catch (error) { setSaid(addonProblem(error)) }
  }
  const save = () => {
    const cell = (text: string) => `"${text.replace(/"/g, '""')}"`
    void saveFileAs(`${two[0]!.name} and ${two[1]!.name}.csv`, new TextEncoder().encode(`\uFEFFFile,What\r\n${pairs!.map(p => `${cell(p.path)},${cell(HOW.find(h => h.id === p.how)!.name)}`).join('\r\n')}\r\n`))
  }
  const list = pairs?.filter(p => p.how === shown) ?? []
  return (
    <ToolSheet wide name="Compare two folders" note="File by file, by what is in them: which are only in one, and which are not the same. Nothing is copied, changed or deleted." said={step || said} onClose={onClose} actions={<>
      {step ? <button className="soft" onClick={() => { stop.current = true }}>Stop</button> : pairs?.length ? <button className="soft" onClick={save}>Save the list</button> : null}
      <button className="primary" disabled={!two[0] || !two[1] || two[0].id === two[1].id || !!step} onClick={() => void look()}><GitCompareArrows size={16} aria-hidden /> Compare</button>
    </>}>
      <FolderPick label="The first folder" folders={folders} chosen={two[0]?.id ?? ''} busy={!!step} onChoose={choose(0)} onProblem={error => setSaid(addonProblem(error))} />
      <FolderPick label="The second folder" folders={folders} chosen={two[1]?.id ?? ''} busy={!!step} onChoose={choose(1)} onProblem={error => setSaid(addonProblem(error))} />
      {pairs && <>
        <div className="tool-tabs" role="tablist">{HOW.map(how => <button key={how.id} role="tab" aria-selected={shown === how.id} className={shown === how.id ? 'chip on' : 'chip'} onClick={() => setShown(how.id)}><span>{how.name}</span> <b>{pairs.filter(p => p.how === how.id).length.toLocaleString()}</b></button>)}</div>
        <div className="copies-list" translate="no">{list.slice(0, 500).map(pair => <button key={pair.path} onClick={() => void open(pair)}>{pair.path}</button>)}</div>
        {list.length > 500 && <p className="menu-note">The first 500 are shown. Save the list for all of them.</p>}
      </>}
    </ToolSheet>
  )
}
