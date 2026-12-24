import { useEffect, useRef, useState } from 'react'
import { TableProperties } from 'lucide-react'
import type { Folder } from '../lib/folders'
import { saveFolderList } from '../lib/folderList'
import { addonProblem } from '../lib/addons'
import { many } from '../lib/counts'
import { FolderPick, letIn, useFolders } from './FolderPick'
import { ToolSheet } from './ToolSheet'

// A folder's files listed in a spreadsheet (lib/folderList.ts).
export default function FolderList({ onClose }: { onClose(): void }) {
  const folders = useFolders()
  const [folder, setFolder] = useState<Folder | null>(folders.list[0] ?? null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const stop = useRef(false)
  useEffect(() => { stop.current = false; return () => { stop.current = true } }, [])
  const save = async () => {
    setBusy(true); stop.current = false; setSaid('Looking through the folder…')
    try {
      await letIn(folder!)
      const { count, whole } = await saveFolderList(folder!, (done, total) => setSaid(`Looking at ${done} of ${total}…`), () => stop.current)
      setSaid(`Saved a list of ${many(count, 'file')}.${whole ? '' : ' Only the first 5,000 are in it.'}`)
    } catch (error) { setSaid(stop.current ? '' : addonProblem(error)) }
    setBusy(false)
  }
  return (
    <ToolSheet name="List the files of a folder" note="A spreadsheet of every file in it and in its folders: its name, kind, size and when it was last changed." said={said} onClose={onClose} actions={<>
      {busy && <button className="soft" onClick={() => { stop.current = true }}>Stop</button>}
      <button className="primary" disabled={!folder || busy} onClick={() => void save()}><TableProperties size={16} aria-hidden /> Save the list</button>
    </>}>
      <FolderPick folders={folders} chosen={folder?.id ?? ''} busy={busy} onChoose={f => { setFolder(f); setSaid('') }} onProblem={error => setSaid(addonProblem(error))} />
    </ToolSheet>
  )
}
