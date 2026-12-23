import { useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { addFolder, askLeave, folders as savedFolders, needsLeave, type Folder } from '../lib/folders'

// Which folder a tool works on: one of those kept, or another opened now.
export function useFolders() {
  const [list, setList] = useState<Folder[]>(savedFolders)
  const add = async () => { const folder = await addFolder(); if (folder) setList(savedFolders()); return folder }
  return { list, add }
}
export async function letIn(folder: Folder) {
  if (await needsLeave(folder) && !await askLeave(folder)) throw new Error('Permission wasn’t given. Allow it when asked, then try again.')
}
export function FolderPick({ label = 'Folder', folders, chosen, busy, onChoose, onProblem }: { label?: string; folders: ReturnType<typeof useFolders>; chosen: string; busy?: boolean; onChoose(folder: Folder): void; onProblem(error: unknown): void }) {
  return (
    <div className="copies-row">
      {folders.list.length > 0 && <select aria-label={label} value={chosen} disabled={busy} onChange={e => onChoose(folders.list.find(f => f.id === e.target.value)!)}>{!chosen && <option value="">{label}</option>}{folders.list.map(folder => <option key={folder.id} value={folder.id} translate="no">{folder.name}</option>)}</select>}
      <button className="soft" disabled={busy} onClick={() => void folders.add().then(folder => { if (folder) onChoose(folder) }, onProblem)}><FolderPlus size={15} aria-hidden /> {folders.list.length ? 'Another folder' : 'Choose a folder'}</button>
    </div>
  )
}
