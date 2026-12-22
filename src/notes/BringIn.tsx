import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FolderOpen, FileUp, X } from 'lucide-react'
import { isMobile } from '../lib/platform'
import { openDesk } from '../lib/notebooks'
import { many } from '../lib/counts'
import '../notes.css'

// Notes from another app: which app, how to get them out of it, and the file or folder that came of it.
const FROM: { id: string; name: string; icon: string; how: string; accept: string; folder?: boolean }[] = [
  { id: 'obsidian', name: 'Obsidian', icon: '💎', how: 'Choose the folder of your vault, or a zip of it. Links, tags, pictures and daily notes come along.', accept: '.zip,.md', folder: true },
  { id: 'notion', name: 'Notion', icon: '📓', how: 'In Notion: Settings, then Export all workspace content, as Markdown & CSV. Choose the zip it gives you.', accept: '.zip,.md' },
  { id: 'keep', name: 'Google Keep', icon: '💛', how: 'On takeout.google.com choose only Keep, then download. Choose that zip. Lists, colours, labels and pictures come along.', accept: '.zip,.json' },
  { id: 'evernote', name: 'Evernote', icon: '🐘', how: 'In Evernote: right-click a notebook, then Export, as ENEX. Choose the file.', accept: '.enex' },
  { id: 'files', name: 'Files', icon: '📄', how: 'Markdown, plain text or web pages, or a zip of them.', accept: '.md,.markdown,.txt,.html,.htm,.zip' },
]
export default function BringIn({ onClose }: { onClose(): void }) {
  const [from, setFrom] = useState('obsidian')
  const [state, setState] = useState<{ done: number; all: number } | null>(null)
  const [said, setSaid] = useState('')
  const [came, setCame] = useState(0)
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null)
  const one = FROM.find(app => app.id === from)!
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !state) onClose() }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc) }, [onClose, state])
  const bring = async (picked: File[]) => {
    if (!picked.length) return
    setSaid(''); setCame(0); setState({ done: 0, all: 0 })
    try {
      const { importNotes } = await import('../lib/notesImport')
      const { added, kept } = await importNotes(picked, (done, all) => setState({ done, all }))
      setCame(added)
      setSaid(added ? (kept ? `${many(added, 'note')} brought in. ${kept} already here.` : `${many(added, 'note')} brought in.`) : kept ? 'All of these are already here.' : 'No notes were found in there.')
    } catch (error) { console.warn('Bringing notes in failed', error); setSaid('That file could not be read. Is it the one the app gave you?') }
    setState(null)
  }
  const take = (e: React.ChangeEvent<HTMLInputElement>) => { const picked = [...e.target.files ?? []]; e.target.value = ''; void bring(picked) }
  return createPortal(
    <div className="palette-shade" onClick={() => { if (!state) onClose() }}>
      <div className="palette bring-in" role="dialog" aria-label="Bring in notes" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Bring in notes</b><button className="menu-x" aria-label="Close" disabled={!!state} onClick={onClose}><X size={16} aria-hidden /></button></div>
        <div className="bring-apps" role="radiogroup" aria-label="From which app">
          {FROM.map(app => <button key={app.id} role="radio" aria-checked={from === app.id} className={from === app.id ? 'on' : ''} disabled={!!state} onClick={() => { setFrom(app.id); setSaid('') }}><i aria-hidden>{app.icon}</i><span>{app.name}</span></button>)}
        </div>
        <p className="bring-how">{one.how}</p>
        <p className="menu-note">Nothing you already have is changed.</p>
        {state && <progress max={state.all || 1} value={state.all ? state.done : undefined} aria-label="Bringing them in" />}
        {said && <p className="bring-said" role="status">{said}</p>}
        <div className="lookup-actions">
          {came > 0 ? <button className="primary" onClick={() => { onClose(); openDesk({ tab: 'notes' }) }}>See them</button> : <>
            {one.folder && !isMobile && <button className="soft" disabled={!!state} onClick={() => folder.current?.click()}><FolderOpen size={16} aria-hidden /> <span>Choose a folder</span></button>}
            <button className="primary" disabled={!!state} onClick={() => files.current?.click()}><FileUp size={16} aria-hidden /> <span>Choose a file</span></button>
          </>}
        </div>
        {/* A phone's own picker greys out what it does not know, so there every file can be chosen. */}
        <input ref={files} type="file" multiple hidden accept={isMobile ? undefined : one.accept} onChange={take} />
        <input ref={folder} type="file" hidden {...{ webkitdirectory: '' }} onChange={take} />
      </div>
    </div>, document.body)
}
