import { useEffect, useRef, useState } from 'react'
import { BookMarked, WandSparkles } from 'lucide-react'
import { ToolSheet } from '../notes/ToolSheet'
import { plainProblem } from '../lib/problems'
import { many } from '../lib/counts'
import { asText, contentsNow, findHeadings, readContents, saveContents } from '../lib/pdfContents'

// A PDF's contents, a line for each, to write, mend or have found (lib/pdfContents.ts).
export function PdfContentsSheet({ file, onClose }: { file: File; onClose(): void }) {
  const [text, setText] = useState('')
  const [count, setCount] = useState(0)
  const [said, setSaid] = useState('Reading the contents…')
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    let gone = false
    contentsNow(file).then(({ lines, count }) => { if (gone) return; setText(asText(lines)); setCount(count); setSaid(lines.length ? '' : 'This PDF has no contents yet. Find its headings, or type them.') }, error => { if (!gone) setSaid(plainProblem(error)) }).finally(() => { if (!gone) setBusy(false) })
    return () => { gone = true }
  }, [file])
  const { lines, wrong } = readContents(text, count)
  const work = async (doing: () => Promise<string>) => { setBusy(true); try { setSaid(await doing()) } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  const find = () => void work(async () => {
    const found = await findHeadings(file, setSaid)
    if (!found.length) return 'No headings were found: all its words are the same size.'
    setText(asText(found))
    return `${many(found.length, 'heading')} found. Look them over before you save.`
  })
  return (
    <ToolSheet wide name="Contents of this PDF" note="A line for each chapter, with its page at the end. Two spaces at the start step a line in. The contents show beside the pages in any PDF reader." said={said} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy || !count} onClick={find}><WandSparkles size={16} aria-hidden /> Find the headings</button>
      <button className="primary" disabled={busy || !count || wrong !== null} onClick={() => void work(async () => { await saveContents(file, lines); return lines.length ? 'Saved a copy with these contents.' : 'Saved a copy without contents.' })}><BookMarked size={16} aria-hidden /> Save a copy</button>
    </>}>
      <textarea className="contents-text" aria-label="Contents" spellCheck={false} disabled={!count} value={text} placeholder={'Introduction … 1\nChapter 1 … 5\n  The first part … 7'} onChange={e => { setText(e.target.value); setSaid('') }}
        onKeyDown={e => { if (e.key !== 'Tab') return; e.preventDefault(); const box = e.currentTarget, from = text.lastIndexOf('\n', box.selectionStart - 1) + 1, at = box.selectionStart, back = e.shiftKey
          if (back && !text.startsWith('  ', from)) return
          setText(back ? text.slice(0, from) + text.slice(from + 2) : `${text.slice(0, from)}  ${text.slice(from)}`)
          requestAnimationFrame(() => box.setSelectionRange(at + (back ? -2 : 2), at + (back ? -2 : 2))) }} />
      {wrong !== null && count > 0 && <p className="menu-note" role="alert">{`Line ${wrong} needs a page between 1 and ${count} at its end.`}</p>}
    </ToolSheet>
  )
}
