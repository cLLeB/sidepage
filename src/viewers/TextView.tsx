import { useEffect, useRef, useState } from 'react'
import { onPinch, textPinch } from '../lib/pinch'
import { FONTS, setTextStyle, textStyleNow, useTextStyle } from '../lib/reading'
import { addReadingFonts } from '../lib/fonts'
import { fixate, unfixate } from '../lib/fixation'
import { GitCompareArrows, ListTree, Pause, PenLine, Play, Square, TextQuote, Volume2 } from 'lucide-react'
import { useReadHere } from '../lib/readHere'
import { canSpeak } from '../lib/speech'
import { Aside, WithAside, useAsideOpen } from './Aside'
import { DiffView } from './DiffView'
import { Editor } from './Editor'
import { ReadAs } from './ReadAs'
import { decodeText, textOf, UTF8 } from '../lib/encoding'
import { HighlightsMenu, TextMenu } from './ReaderMenus'
import { useTextHighlights } from './TextHighlights'
import { Tool } from '../ui'
import MarkdownBody from './MarkdownBody'
import { openLink } from '../lib/links'
import { baseName, extensionOf, pickFile, sendQuote } from '../lib/platform'
import { keepWords } from '../lib/library'

// Plain text, Markdown (shown as GitHub shows it, see MarkdownBody.tsx) and HTML (in a sandboxed frame).
export default function TextView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const [text, setText] = useState<string | null>(null)
  // The way its letters are written, found in the file or chosen when some come out wrong (lib/encoding.ts).
  const [form, setForm] = useState(UTF8)
  const [readAs, setReadAs] = useState<string | undefined>(undefined)
  const kind = extensionOf(file.name)
  const isMarkdown = kind === 'md' || kind === 'markdown'
  const isHtml = kind === 'html' || kind === 'htm'
  const [ready, setReady] = useState(false)
  const pre = useRef<HTMLPreElement>(null)
  const marks = useTextHighlights(isMarkdown ? host : pre, file, ready)
  // The reader's typeface and fixation reading, as for books.
  const style = useTextStyle()
  useEffect(addReadingFonts, [])
  useEffect(() => {
    const el = (isMarkdown ? host : pre).current
    if (!el || !ready) return
    el.style.fontFamily = FONTS[style.font].css
    el.style.fontSize = `${style.size}%`
    el.style.lineHeight = String(style.spacing)
    void (style.fixation ? fixate(el) : unfixate(el))
  }, [style.font, style.fixation, style.size, style.spacing, ready, isMarkdown])
  // Pinching makes the words larger or smaller, the same as the text size in Aa.
  useEffect(() => {
    const el = (isMarkdown ? host : pre).current
    if (!el || !ready) return
    return onPinch(el, textPinch(() => el.firstElementChild as HTMLElement ?? el, scale => setTextStyle({ size: Math.round(textStyleNow().size * scale) })))
  }, [ready, isMarkdown])

  useEffect(() => {
    let cancelled = false
    void file.arrayBuffer().then(bytes => {
      if (cancelled) return
      const found = decodeText(new Uint8Array(bytes), readAs), t = found.text.replace(/\r\n/g, '\n')
      setForm(found.form)
      setText(t)
      if (!isMarkdown) setTimeout(() => setReady(true), 50)
      // Its words, in parts of a few thousand letters cut between paragraphs.
      const words = isHtml ? new DOMParser().parseFromString(t, 'text/html').body.innerText || new DOMParser().parseFromString(t, 'text/html').body.textContent || '' : t
      const parts: string[] = []
      for (const paragraph of words.split(/\n\s*\n/)) {
        if (parts.length && parts[parts.length - 1].length + paragraph.length < 4000) parts[parts.length - 1] += `\n\n${paragraph}`
        else parts.push(paragraph)
      }
      void keepWords(file.name, parts.filter(part => part.trim()).map((part, i) => ({ place: `section=${i}`, text: part })))
    })
    return () => { cancelled = true }
  }, [file, readAs])

  // The Markdown is laid out once its text is in; highlights and the reader's typeface are put on it after.
  useEffect(() => {
    if (!isMarkdown || text === null) return
    const timer = setTimeout(() => setReady(true), 60)
    return () => clearTimeout(timer)
  }, [isMarkdown, text])

  const [editing, setEditing] = useState(false)
  const quote = () => {
    const selected = window.getSelection()?.toString().trim()
    if (selected) sendQuote({ text: selected, source: baseName(file.name) })
  }

  // The headings as an outline beside the text, as Typora and Obsidian show it: a click goes there, and the heading
  // being read is marked as the page scrolls.
  const [outlined, setOutlined] = useAsideOpen('md-outline', false)
  const [heads, setHeads] = useState<{ level: number; text: string; el: HTMLElement }[]>([])
  const [current, setCurrent] = useState(-1)
  useEffect(() => {
    const el = host.current
    if (!isMarkdown || !ready || !el) return
    setHeads([...el.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')].map(h => ({ level: Number(h.tagName[1]), text: h.textContent?.trim() ?? '', el: h })).filter(h => h.text))
  }, [isMarkdown, ready, text])
  useEffect(() => {
    const el = host.current
    if (!el || !heads.length || !outlined) return
    const look = () => {
      const top = el.getBoundingClientRect().top + 24
      let at = -1
      heads.forEach((h, i) => { if (h.el.getBoundingClientRect().top <= top) at = i })
      setCurrent(at)
    }
    look()
    el.addEventListener('scroll', look, { passive: true })
    return () => el.removeEventListener('scroll', look)
  }, [heads, outlined])
  const least = Math.min(...heads.map(h => h.level))
  // Read aloud from the words picked or the top of the view, the sentence lit as it is said (lib/readHere.ts).
  const voice = useReadHere(isMarkdown ? host : pre)
  // Compared with another file, line by line (viewers/DiffView.tsx).
  const [against, setAgainst] = useState<{ name: string; text: string } | null>(null)
  const compareWith = async () => {
    if (against) return setAgainst(null)
    const other = await pickFile()
    if (other) { setEditing(false); setAgainst({ name: other.name, text: await textOf(other) }) }
  }
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <span className="spacer" />
        {text !== null && !editing && <ReadAs form={form} text={text} onChoose={setReadAs} />}
        {!isHtml && <TextMenu />}
        {!isHtml && <HighlightsMenu marks={marks.marks} notebook={baseName(file.name)} onHighlight={colour => void marks.highlight(colour)} onGo={marks.go} onChange={marks.change} onRemove={marks.remove} />}
        {!isHtml && <Tool icon={TextQuote} label="Quote" hint="Copy the selected text into your notes" onClick={quote} />}
        {voice.speaking && <Tool quiet icon={voice.paused ? Play : Pause} label={voice.paused ? 'Resume reading' : 'Pause reading'} on={voice.paused} onClick={voice.paused ? voice.resume : voice.pause} />}
        {!isHtml && canSpeak && text !== null && !editing && !against && <Tool quiet icon={voice.speaking ? Square : Volume2} label={voice.speaking ? 'Stop reading' : 'Read aloud'} hint="Read aloud from the words picked, or from the top of the view" on={voice.speaking} onClick={voice.toggle} />}
        {isMarkdown && heads.length > 1 && <Tool quiet icon={ListTree} label="Outline" hint="The headings beside the text, to go to any of them" on={outlined} onClick={() => setOutlined(!outlined)} />}
        {text !== null && <Tool quiet icon={GitCompareArrows} label="Compare" hint="Compare it line by line with another file" on={!!against} onClick={() => void compareWith()} />}
        {text !== null && <Tool icon={PenLine} label="Edit" hint="Change the text, and save it" on={editing} onClick={() => { setAgainst(null); setEditing(!editing) }} />}
      </div>
      {against && text !== null && !editing && <div className="viewer-body diff-host"><DiffView older={against.text} newer={text} olderName={against.name} newerName={file.name} /></div>}
      {editing && text !== null && <Editor name={file.name} form={form} onForm={setForm} text={text} mono={!isMarkdown} preview={isMarkdown ? value => <MarkdownBody text={value} onLink={openLink} /> : undefined} onDone={next => { setText(next); setEditing(false) }} />}
      {editing || against ? null : isHtml
        ? <iframe className="viewer-body html-frame" sandbox="allow-same-origin" srcDoc={text ?? ''} title={file.name} />
        : isMarkdown
          ? <div className="viewer-body md-with-outline"><WithAside>
            <div ref={host} className="aside-main text-host markdown-host">{text !== null && <MarkdownBody text={text} onLink={openLink} />}</div>
            <Aside id="md-outline" title="Outline" open={outlined && heads.length > 1} onClose={() => setOutlined(false)}>
              <nav className="md-outline">{heads.map((h, i) => <button key={i} className={i === current ? 'on' : ''} style={{ paddingLeft: 8 + (h.level - least) * 14 }} onClick={() => h.el.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{h.text}</button>)}</nav>
            </Aside>
          </WithAside></div>
          : <pre ref={pre} className="viewer-body text-host plain-text">{text}</pre>}
    </div>
  )
}
