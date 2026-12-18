import { useEffect, useMemo, useRef, useState } from 'react'
import { DocxEditor, type DocxEditorRef } from '@eigenpal/docx-editor-react'
import '@eigenpal/docx-editor-react/styles.css'
import { Check, Save } from 'lucide-react'
import { saveFileAs } from '../lib/platform'
import { plainProblem } from '../lib/problems'
import { useTheme } from '../lib/theme'
import { setGoogleFontsEnabled } from '@eigenpal/docx-editor-core'
import { installOfficeFonts, missingOfficeFonts } from '../lib/officeFonts'

// Office's fonts, shared with every other office viewer (lib/officeFonts.ts), instead of the editor's own copies
// from Google: the same files, fetched once, and no document's fonts asked of Google.
installOfficeFonts()
setGoogleFontsEnabled(false)
const FONTS = missingOfficeFonts()

// Word documents edited as Word edits them (docx-editor, Apache-2.0): text, styles, tables, pictures, comments and
// tracked changes, written back as a real .docx. Loaded only when Edit is chosen.
// encode: for a document that is not Word's own (OpenDocument, RTF), turns the saved .docx back into its kind.
export default function WordEditor({ file, original, encode, onDone }: { file: File; original?: File; encode?(docx: Uint8Array): Promise<Uint8Array>; onDone(edited: File | null): void }) {
  const target = original ?? file
  const editor = useRef<DocxEditorRef>(null)
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null)
  const [changed, setChanged] = useState(false)
  const [state, setState] = useState('')
  const kept = useRef<File | null>(null)
  const theme = useTheme()
  const [fonts, setFonts] = useState<Awaited<typeof FONTS> | null>(null)
  useEffect(() => { void FONTS.then(setFonts) }, [])
  useEffect(() => { void file.arrayBuffer().then(setBuffer) }, [file])
  // Saved back into the file it was opened from, on a computer; elsewhere (or for a file from an archive) as a copy.
  const save = async (): Promise<File | null> => {
    setState('Saving…')
    try {
      const out = await editor.current?.save()
      if (!out) { setState('It could not be saved.'); return null }
      const bytes = encode ? await encode(new Uint8Array(out)) : new Uint8Array(out)
      const { saveBack } = await import('../lib/disk')
      if (!(await saveBack(target.name, bytes).catch(() => false))) await saveFileAs(target.name, bytes)
      setChanged(false); setState('Saved')
      setTimeout(() => setState(now => now === 'Saved' ? '' : now), 2500)
      kept.current = new File([bytes as BlobPart], target.name, { type: target.type })
      return kept.current
    } catch (error) { setState(`It could not be saved. ${plainProblem(error)}`); return null }
  }
  // Done saves what is not saved yet, and the reader then shows the last saved version.
  const done = async () => {
    if (changed && !(await save())) return
    onDone(kept.current)
  }
  const extra = useMemo(() => (
    <span className="word-actions">
      {state && <span className="word-state">{state}</span>}
      <button onClick={() => void save()} disabled={!changed} title="Save (Ctrl+S)"><Save size={15} /> Save</button>
      <button className="primary" onClick={() => void done()}><Check size={15} /> Done</button>
    </span>
  ), [state, changed]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="viewer word-editor" onKeyDownCapture={e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save() } }}>
      {buffer && fonts && (
        <DocxEditor
          ref={editor}
          documentBuffer={buffer}
          mode="editing"
          fonts={fonts}
          showFileOpen={false}
          showHelpMenu={false}
          colorMode={theme === 'dark' ? 'dark' : 'light'}
          toolbarExtra={extra}
          onChange={() => setChanged(true)}
          onSave={() => void save()}
          onError={e => setState(plainProblem(e))}
        />
      )}
    </div>
  )
}
