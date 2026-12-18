import { useEffect, useRef, useState } from 'react'
import { PptxEditor, type PptxEditorRef } from '@pptx-editor.dev/react'
import '@pptx-editor.dev/core/styles/editor.css'
import { Check, Save } from 'lucide-react'
import { saveFileAs } from '../lib/platform'
import { plainProblem } from '../lib/problems'
import { useTheme } from '../lib/theme'
import { installOfficeFonts } from '../lib/officeFonts'

// Office's fonts, shared with every other office viewer (lib/officeFonts.ts).
installOfficeFonts()

// PowerPoint decks edited as PowerPoint edits them (PPTX Editor, Apache-2.0): text, shapes, pictures, tables,
// slides added, moved, duplicated and hidden, layouts, notes; written back as a real .pptx. Loaded only when Edit is
// chosen.
export default function SlideEditor({ file, onDone }: { file: File; onDone(edited: File | null): void }) {
  const editor = useRef<PptxEditorRef>(null)
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [changed, setChanged] = useState(false)
  const [state, setState] = useState('')
  const kept = useRef<File | null>(null)
  const ready = useRef(false)
  const theme = useTheme()
  // On a phone, or in a narrow panel: the slides as a strip under the slide, as phone slide apps show them, and the
  // speaker notes folded until asked for, so the slide itself has the room.
  const box = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState<boolean | null>(null)
  useEffect(() => { setNarrow((box.current?.clientWidth ?? innerWidth) < 700) }, [])
  useEffect(() => { void file.arrayBuffer().then(b => setBytes(new Uint8Array(b))) }, [file])
  // Saved back into the file it was opened from, on a computer; elsewhere (or for a file from an archive) as a copy.
  const save = async (): Promise<File | null> => {
    const out = editor.current?.save()
    if (!out) { setState('It could not be saved: a slide in it could not be read.'); return null }
    setState('Saving…')
    try {
      const { saveBack } = await import('../lib/disk')
      if (!(await saveBack(file.name, out).catch(() => false))) await saveFileAs(file.name, out)
      kept.current = new File([out], file.name, { type: file.type })
      setChanged(false); setState('Saved')
      setTimeout(() => setState(now => now === 'Saved' ? '' : now), 2500)
      return kept.current
    } catch (error) { setState(`It could not be saved. ${plainProblem(error)}`); return null }
  }
  // Done saves what is not saved yet, and the slides are then shown as saved.
  const done = async () => {
    if (changed && !(await save())) return
    onDone(kept.current)
  }
  return (
    <div ref={box} className={`viewer slide-editor${narrow ? ' narrow' : ''}`} onKeyDownCapture={e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save() } }}>
      <div className="slide-editor-bar">
        <span className="grow" />
        {state && <span className="word-state">{state}</span>}
        <span className="word-actions">
          <button onClick={() => void save()} disabled={!changed} title="Save (Ctrl+S)"><Save size={15} /> Save</button>
          <button className="primary" onClick={() => void done()}><Check size={15} /> Done</button>
        </span>
      </div>
      {bytes && narrow !== null && (
        <PptxEditor
          slideRail={narrow ? { orientation: 'horizontal' } : true}
          notesPane={narrow ? { defaultOpen: false } : true}
          ref={editor}
          document={bytes}
          mode="edit"
          colorMode={theme === 'dark' ? 'dark' : 'light'}
          className="slide-editor-body"
          onReady={() => { ready.current = true }}
          // The first state changes come from opening the deck; only later ones are changes made to it.
          onChange={ed => { if (ready.current && ed.snapshot().canUndo) setChanged(true) }}
        />
      )}
    </div>
  )
}
