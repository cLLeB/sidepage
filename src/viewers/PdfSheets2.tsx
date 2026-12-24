import { useEffect, useRef, useState } from 'react'
import { BookMarked, BookOpen, Download, Eraser, Paperclip, Search, WandSparkles } from 'lucide-react'
import { ToolSheet } from '../notes/ToolSheet'
import { plainProblem } from '../lib/problems'
import { many } from '../lib/counts'
import { asText, contentsNow, findHeadings, readContents, saveContents } from '../lib/pdfContents'
import { findBlank, withoutPages } from '../lib/pdfBlank'
import { readRanges } from '../lib/pdfParts'
import { attach, attachedTo, withoutAttached, type Attached } from '../lib/pdfAttached'
import { pickFiles } from '../lib/pdfTools'
import { openFileNow, saveFileAs } from '../lib/platform'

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

// The empty pages of a scan, found and taken out (lib/pdfBlank.ts).
export function PdfBlankSheet({ file, onClose }: { file: File; onClose(): void }) {
  const [pages, setPages] = useState<string | null>(null)
  const [count, setCount] = useState(0)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const stop = useRef(false)
  useEffect(() => { stop.current = false; return () => { stop.current = true } }, [])
  const work = async (doing: () => Promise<string>) => { setBusy(true); try { setSaid(await doing()) } catch (error) { if (!stop.current) setSaid(plainProblem(error)) } setBusy(false) }
  const look = () => void work(async () => {
    const { blank, count } = await findBlank(file, (done, total) => setSaid(`Looking at page ${done} of ${total}…`), () => stop.current)
    setCount(count); setPages(blank.join(', '))
    return blank.length ? `${many(blank.length, 'empty page', 'empty pages')} found. Change the list if you like.` : 'No empty pages were found. Type any you want taken out.'
  })
  const chosen = pages ? readRanges(pages, count)?.flatMap(part => part.pages.map(n => n + 1)) : undefined
  return (
    <ToolSheet name="Take out empty pages" note="The empty backs of sheets in a scan, left out of a copy." said={said} busy={busy} onClose={onClose} actions={<>
      <button className={pages === null ? 'primary' : 'soft'} disabled={busy} onClick={look}><Search size={16} aria-hidden /> {pages === null ? 'Find them' : 'Look again'}</button>
      {pages !== null && <button className="primary" disabled={busy || !chosen?.length} onClick={() => void work(async () => { const left = await withoutPages(file, chosen!); return `Saved a copy with ${many(left, 'page')}.` })}><Eraser size={16} aria-hidden /> Save a copy without them</button>}
    </>}>
      {pages !== null && <div className="tool-row"><label>Pages to take out<input value={pages} placeholder="2, 4, 8-10" onChange={e => setPages(e.target.value)} /></label></div>}
    </ToolSheet>
  )
}

// The files inside a PDF (lib/pdfAttached.ts): opened here, saved, added to a copy or left out of one.
export function PdfAttachedSheet({ file, onClose }: { file: File; onClose(): void }) {
  const [list, setList] = useState<Attached[] | null>(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { let gone = false; void attachedTo(file).then(found => { if (!gone) setList(found) }, error => { if (!gone) { setList([]); setSaid(plainProblem(error)) } }); return () => { gone = true } }, [file])
  const work = async (doing: () => Promise<string>) => { setBusy(true); try { setSaid(await doing()) } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  const add = () => void work(async () => { const extra = await pickFiles(['*'], 'Files'); if (!extra.length) return ''; await attach(file, extra); return `Saved a copy with ${many(extra.length, 'more file')} inside.` })
  return (
    <ToolSheet name="Files inside this PDF" note="Put in it as a paper clip holds them. Any PDF reader shows them." said={said || (list ? '' : 'Looking for files…')} busy={busy} onClose={onClose} actions={<>
      {!!list?.length && <button className="soft" disabled={busy} onClick={() => void work(async () => { await withoutAttached(file); return 'Saved a copy with no files inside.' })}><Eraser size={16} aria-hidden /> Save a copy without them</button>}
      <button className="primary" disabled={busy || !list} onClick={add}><Paperclip size={16} aria-hidden /> Put files in a copy</button>
    </>}>
      {list && (list.length ? <ul className="join-list">{list.map((one, i) => <li key={i}>
        <span translate="no" title={one.about || one.name}>{one.name}</span>
        <button aria-label="Open" title="Open" onClick={() => { openFileNow(new File([one.bytes as BlobPart], one.name)); onClose() }}><BookOpen size={15} aria-hidden /></button>
        <button aria-label="Save" title="Save" onClick={() => void saveFileAs(one.name, one.bytes)}><Download size={15} aria-hidden /></button>
      </li>)}</ul> : !said && <p className="menu-note">There are none in it yet.</p>)}
    </ToolSheet>
  )
}
