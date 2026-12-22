import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ImagePlus, ListChecks, Mic, Palette, Square, X } from 'lucide-react'
import { baseName, isMobile, placeLink, placeNow, saveNoteFile } from '../lib/platform'
import { addToNote, dayKey, journalDay, newNote, openNoteNow, say } from '../lib/notebooks'
import { NOTE_COLOURS, partOfDay, promptFor } from '../lib/noteTemplates'
import { useDictate } from '../lib/dictate'
import { usePref } from '../lib/prefs'
import { uiLanguage, uiLocale } from '../lib/language'
import { placeName } from '../lib/library'
import '../notes.css'

// A thought caught before it goes: type, speak or drop a picture, and it is kept. Where it goes is chosen once and
// remembered; while a book is open it can go to that book's notes, with the page it was thought on. What is typed is safe
// from the first letter: closed by mistake, it is there again next time.
type To = 'new' | 'journal' | 'book'
export function Capture({ focus, floating, onDone }: { focus?: boolean; floating?: boolean; onDone?(): void }) {
  const [text, setText] = usePref('capture-draft', '')
  const [to, setTo] = usePref<To>('capture-to', 'new')
  const [colour, setColour] = useState('')
  const [colours, setColours] = useState(false)
  const [pictures, setPictures] = useState<{ file: File; url: string }[]>([])
  const [active, setActive] = useState(!!focus)
  const field = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLFormElement>(null)
  const here = floating ? placeNow() : null
  const goes: To = to === 'book' && !here ? 'new' : to
  const speech = useDictate(uiLanguage(), heard => setText(text ? `${text.trimEnd()} ${heard}` : heard))
  useEffect(() => { if (focus) field.current?.focus() }, [focus])
  useLayoutEffect(() => { const el = field.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, innerHeight * 0.45)}px` } }, [text, active])
  const add = (files: Iterable<File>) => setPictures(old => [...old, ...[...files].filter(file => file.type.startsWith('image/')).map(file => ({ file, url: URL.createObjectURL(file) }))])
  useEffect(() => () => pictures.forEach(({ url }) => URL.revokeObjectURL(url)), []) // eslint-disable-line react-hooks/exhaustive-deps

  const keep = async (open = false) => {
    if (!text.trim() && !pictures.length) return
    // On its way: a second press does not keep it twice.
    const words = text.trim(), files = pictures
    setText(''); setPictures([]); setColour(''); setColours(false)
    let notebook: string, said: string
    if (goes === 'journal') { notebook = await journalDay(); said = 'Kept in today’s journal.' }
    else if (goes === 'book' && here) { notebook = baseName(here.book); said = 'Kept with this book’s notes.' }
    else { notebook = await newNote('', { colour: colour || undefined }); said = 'Kept.' }
    const names: string[] = []
    for (const { file } of files) {
      const name = `picture-${Date.now().toString(36)}${names.length}.${file.name.split('.').pop() || 'png'}`
      await saveNoteFile(notebook, name, file)
      names.push(name)
    }
    const time = new Date().toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' })
    const link = goes === 'book' && here?.place ? ` [${placeName(here.place)}](${placeLink(here)})` : ''
    // Lines typed one under another stay so in Markdown; a list keeps its own line breaks.
    const lined = words.split('\n').reduce((out, line, i, all) => i === 0 ? line : `${out}${/^\s*([-*+]|\d+\.) /.test(line) && /^\s*([-*+]|\d+\.) /.test(all[i - 1]) || !line || !all[i - 1] ? '\n' : '\n\n'}${line}`, '')
    await addToNote(notebook, [goes === 'journal' ? `**${time}** ${lined}` : `${lined}${link}`, ...names.map(name => `![](${name})`)].filter(Boolean).join('\n\n'))
    if (open) openNoteNow(notebook)
    else say(said)
    onDone?.()
  }
  // A box to tick before each line, or taken off again.
  const boxes = () => {
    const lines = text.split('\n')
    const on = lines.every(line => !line.trim() || /^- \[[ x]\] /.test(line))
    setText(on && text.trim() ? lines.map(line => line.replace(/^- \[[ x]\] /, '')).join('\n') : lines.map(line => (/^- \[/.test(line) ? line : `- [ ] ${line}`)).join('\n'))
    field.current?.focus()
  }
  const goOn = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return void keep(e.shiftKey) }
    if (e.key === 'Escape' && floating) return onDone?.()
    if (e.key !== 'Enter' || e.shiftKey) return
    // Enter in a list goes on with the list; on an empty line of it, the list ends.
    const at = e.currentTarget.selectionStart, line = text.slice(0, at).split('\n').at(-1) ?? ''
    const start = line.match(/^(- \[[ x]\] |- )/)?.[1]
    if (!start) return
    e.preventDefault()
    const el = e.currentTarget
    const [next, spot] = line === start ? [text.slice(0, at - start.length) + text.slice(at), at - start.length] : [`${text.slice(0, at)}\n${start.replace('x', ' ')}${text.slice(at)}`, at + 1 + start.length]
    // Drawn at once, so the next letter typed lands after the new box and not before it.
    flushSync(() => setText(next))
    el.setSelectionRange(spot, spot)
  }
  const open = active || !!text || pictures.length > 0 || floating
  const hint = goes === 'journal' ? promptFor() : { morning: 'What is on your mind this morning?', day: 'A thought, an idea, anything', evening: 'Anything to put down before the day ends?' }[partOfDay()]
  return (
    <form ref={box} className={['capture', open && 'open', floating && 'floating'].filter(Boolean).join(' ')} data-colour={goes === 'new' ? colour : undefined}
      onSubmit={e => { e.preventDefault(); void keep() }} onFocus={() => setActive(true)}
      onBlur={e => { if (!box.current?.contains(e.relatedTarget)) setTimeout(() => { if (!box.current?.contains(document.activeElement)) setActive(false) }, 150) }}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation() } }}
      onDrop={e => { const files = [...e.dataTransfer.files]; if (files.some(file => file.type.startsWith('image/'))) { e.preventDefault(); e.stopPropagation(); add(files) } }}>
      <textarea ref={field} rows={1} value={text} placeholder={hint} aria-label="Write a note" onChange={e => setText(e.target.value)} onKeyDown={goOn} onPaste={e => add(e.clipboardData.files)} />
      {pictures.length > 0 && <div className="capture-pictures">{pictures.map(({ url }, i) => <span key={url}><img src={url} alt="" /><button type="button" aria-label="Take the picture out" onClick={() => setPictures(pictures.filter((_, n) => n !== i))}><X size={13} aria-hidden /></button></span>)}</div>}
      {speech.busy && <p className="menu-note">{speech.busy}</p>}
      {open && <div className="capture-tools">
        <button type="button" className="tool" title="Boxes to tick" aria-label="Boxes to tick" onClick={boxes}><ListChecks size={18} aria-hidden /></button>
        <button type="button" className="tool" title="Add a picture" aria-label="Add a picture" onClick={() => picker.current?.click()}><ImagePlus size={18} aria-hidden /></button>
        <button type="button" className={speech.recording ? 'tool on' : 'tool'} title={speech.recording ? 'Stop and write it out' : 'Speak instead of typing'} aria-label={speech.recording ? 'Stop and write it out' : 'Speak instead of typing'} onClick={() => void speech.toggle()}>{speech.recording ? <Square size={16} aria-hidden /> : <Mic size={18} aria-hidden />}</button>
        {goes === 'new' && <button type="button" className="tool" title="Colour" aria-label="Colour" aria-expanded={colours} onClick={() => setColours(!colours)}><Palette size={18} aria-hidden /></button>}
        <span className="spacer" />
        <select value={goes} aria-label="Where it goes" onChange={e => setTo(e.target.value as To)}>
          <option value="new">A new note</option>
          <option value="journal">Today’s journal</option>
          {here && <option value="book">This book’s notes</option>}
        </select>
        <button className="primary" disabled={!text.trim() && !pictures.length} title={isMobile ? undefined : 'Ctrl+Enter'}>Keep</button>
      </div>}
      {colours && goes === 'new' && <div className="swatches capture-colours">{['', ...NOTE_COLOURS].map(name => <button type="button" key={name} className={colour === name ? 'swatch on' : 'swatch'} data-colour={name || 'none'} aria-label={name || 'No colour'} title={name || 'No colour'} onClick={() => setColour(name)} />)}</div>}
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files ?? []); e.target.value = '' }} />
    </form>
  )
}

// The same, over whatever is open (Ctrl+Shift+N, or the + on a phone).
export default function QuickCapture({ onClose }: { onClose(): void }) {
  const today = dayKey()
  return createPortal(
    <div className="palette-shade capture-shade" onClick={onClose} data-day={today}>
      <div className="capture-window" role="dialog" aria-label="Quick note" onClick={e => e.stopPropagation()}><Capture focus floating onDone={onClose} /></div>
    </div>, document.body)
}
