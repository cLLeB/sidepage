import { useEffect, useMemo, useRef, useState } from 'react'
import { ChartPie, ChevronRight } from 'lucide-react'
import { bookNameOf, filesIn, openEntry, type Folder } from '../lib/folders'
import { measure, tiles, type Kind, type Sized } from '../lib/folderSizes'
import { openFileNow } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import { many } from '../lib/counts'
import { FolderPick, letIn, useFolders } from './FolderPick'
import { ToolSheet } from './ToolSheet'

export const roomOf = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`
const W = 720, H = 340

// What takes up the room in a folder (lib/folderSizes.ts): tiles as large as the files and folders they stand for, a folder
// gone into by a click, and how much each kind of file takes.
export default function FolderSizes({ onClose }: { onClose(): void }) {
  const folders = useFolders()
  const [folder, setFolder] = useState<Folder | null>(folders.list[0] ?? null)
  const [path, setPath] = useState<Sized[]>([])
  const [step, setStep] = useState('')
  const [said, setSaid] = useState('')
  const stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])
  const look = async (which = folder) => {
    if (!which) return
    stop.current = false
    setSaid(''); setPath([])
    try { await letIn(which); setStep('Looking through the folder…'); setPath([await measure(which, (done, total) => { if (done % 25 === 0) setStep(`Looking at ${done} of ${total}…`) }, () => stop.current)]) } catch (error) { setSaid(addonProblem(error)) }
    setStep('')
  }
  const here = path.at(-1)
  // Past the largest hundred and twenty, a tile would be too small to see: those are put together as one.
  const laid = useMemo(() => {
    const items = here?.children ?? []
    const rest = items.slice(120)
    return tiles<Sized>(rest.length ? [...items.slice(0, 120), { id: '…', name: `+${rest.length}`, kind: 'Everything else', size: rest.reduce((n, i) => n + i.size, 0) }] : items, W, H)
  }, [here])
  const kinds = useMemo(() => {
    const sums = new Map<Kind, { size: number; count: number }>()
    for (const file of here ? filesIn([here]) as Sized[] : []) { const had = sums.get(file.kind) ?? { size: 0, count: 0 }; sums.set(file.kind, { size: had.size + file.size, count: had.count + 1 }) }
    return [...sums].sort((a, b) => b[1].size - a[1].size)
  }, [here])
  const press = async (item: Sized) => {
    if (item.children) { setPath([...path, item]); return }
    if (item.id === '…') return
    try { openFileNow(await openEntry(folder!, item.id, bookNameOf(item, filesIn([path[0]])))); onClose() } catch (error) { setSaid(addonProblem(error)) }
  }
  return (
    <ToolSheet wide name="What takes up the room" note="Each tile is as large as the file or folder it stands for. Click a folder to go into it. Nothing is changed or deleted." said={step || said} onClose={onClose} actions={<>
      {step && <button className="soft" onClick={() => { stop.current = true }}>Stop</button>}
      <button className="primary" disabled={!folder || !!step} onClick={() => void look()}><ChartPie size={16} aria-hidden /> Look through it</button>
    </>}>
      <FolderPick folders={folders} chosen={folder?.id ?? ''} busy={!!step} onChoose={f => { setFolder(f); void look(f) }} onProblem={error => setSaid(addonProblem(error))} />
      {here && <>
        <nav className="room-path" aria-label="Folder" translate="no">{path.map((one, i) => <span key={one.id || '/'}>{i > 0 && <ChevronRight size={13} aria-hidden />}<button disabled={i === path.length - 1} onClick={() => setPath(path.slice(0, i + 1))}>{one.name}</button></span>)}<small>{roomOf(here.size)}</small></nav>
        {here.size > 0 ? <div className="room-tiles" style={{ aspectRatio: `${W} / ${H}` }}>
          {laid.map(({ item, x, y, w, h }) => <button key={item.id} data-kind={item.kind} title={`${item.name} · ${roomOf(item.size)}`} aria-label={`${item.name}, ${roomOf(item.size)}`} onClick={() => void press(item)} style={{ left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, height: `${h / H * 100}%` }}>
            {w > 62 && h > 24 && <span translate="no">{item.name}</span>}{w > 62 && h > 42 && <small>{roomOf(item.size)}</small>}
          </button>)}
        </div> : <p className="menu-note">There is nothing in this folder that takes up room.</p>}
        <ul className="room-kinds">{kinds.map(([kind, { size, count }]) => <li key={kind}><i data-kind={kind} aria-hidden /><span>{kind}</span><small>{many(count, 'file')}</small><b>{roomOf(size)}</b></li>)}</ul>
      </>}
    </ToolSheet>
  )
}
