import { many } from '../lib/counts'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Braces, Copy, GitCompareArrows, ListTree, PenLine, Play, StickyNote, WrapText, X } from 'lucide-react'
import { Menu, Tool } from '../ui'
import { canCompact, canTidy } from '../lib/format'
import { hasSymbols, symbolsOf } from '../lib/symbols'
import { Aside, WithAside, useAsideOpen } from './Aside'
import { Editor } from './Editor'
import { ReadAs } from './ReadAs'
import { decodeText, encodingName, textOf, UTF8 } from '../lib/encoding'
import { keepWords } from '../lib/library'
import { baseName, pickFile, sendQuote } from '../lib/platform'
import { DiffView } from './DiffView'
import { languageOf, rulesFor } from '../lib/languages'
import { useTheme } from '../lib/theme'
import lightCode from 'highlight.js/styles/github.css?inline'
import darkCode from 'highlight.js/styles/github-dark.css?inline'

// Source code, configuration and plain text, shown as a code editor shows them: numbered lines, the language's
// syntax in colour, and only the lines in view drawn, so a file of a million lines opens as fast as one of ten.
// The colours are worked out off the page, in a worker, by highlight.js (BSD-3-Clause), whose rules for each language
// are fetched the first time a file in that language is opened.
// (Its CDN build: each file stands alone, where the npm package's own ES files reach for CommonJS ones.)
const HLJS = 'https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1/es/'
const WORKER = `
let hljs
onmessage = async ({ data: { id, text, language } }) => {
  try {
    hljs ??= (await import('${HLJS}core.min.js')).default
    if (!hljs.getLanguage(language)) hljs.registerLanguage(language, (await import('${HLJS}languages/' + language + '.min.js')).default)
    postMessage({ id, html: hljs.highlight(text, { language, ignoreIllegals: true }).value })
  } catch (error) { postMessage({ id, error: String(error) }) }
}`
let worker: Worker | null = null
let asked = 0
const waiting = new Map<number, (html: string | null) => void>()
function colour(text: string, language: string): Promise<string | null> {
  if (!worker) {
    worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })), { type: 'module' })
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.html ?? null); waiting.delete(data.id) }
  }
  const id = ++asked
  return new Promise(resolve => { waiting.set(id, resolve); worker!.postMessage({ id, text, language }) })
}

// Larger files are shown without colour (as code editors do), so opening them never waits.
const COLOUR_UP_TO = 2_000_000
const LINE = 20
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// The coloured page cut into lines, each closing the colours left open at its end and opening them again on the next.
function linesOf(html: string): string[] {
  const out: string[] = []
  const open: string[] = []
  let line = ''
  for (const [, start, end, newline, rest] of html.matchAll(/(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+|<)/g)) {
    if (start) { open.push(start); line += start }
    else if (end) { open.pop(); line += end }
    else if (newline) { out.push(line + '</span>'.repeat(open.length)); line = open.join('') }
    else line += rest
  }
  out.push(line + '</span>'.repeat(open.length))
  return out
}

const ValueTree = lazy(() => import('./SmallViews').then(m => ({ default: m.ValueTree })))
const TREE_LANGUAGES = ['json', 'yaml', 'xml']
export default function CodeView({ file }: { file: File }) {
  const [text, setText] = useState<string | null>(null)
  // The way its letters are written, found in the file or chosen when some come out wrong (lib/encoding.ts).
  const [form, setForm] = useState(UTF8)
  const [readAs, setReadAs] = useState<string | undefined>(undefined)
  const [coloured, setColoured] = useState<string[] | null>(null)
  const [editing, setEditing] = useState(false)
  // Laid out again (VS Code's Format Document) or squeezed small: shown in the editor, to look over and save.
  const [reshaped, setReshaped] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  // The output pane of Run (below).
  const [running, setRunning] = useState(false)
  const output = useRef<HTMLDivElement>(null)
  // Compared with another file, line by line, as WinMerge and VS Code show it (viewers/DiffView.tsx).
  const [against, setAgainst] = useState<{ name: string; text: string } | null>(null)
  const compareWith = async () => {
    if (against) return setAgainst(null)
    const other = await pickFile()
    if (other) setAgainst({ name: other.name, text: await textOf(other) })
  }
  const [tree, setTree] = useState(false)
  const [wrap, setWrap] = useState(() => localStorage.getItem('sidepage:code-wrap') === '1')
  const language = languageOf(file.name) ?? 'plaintext'
  // The outline: the file's functions, classes and sections beside it, as VS Code's Outline shows them.
  const [outlined, setOutlined] = useAsideOpen('code-outline', false)
  const [lit, setLit] = useState(0)
  const symbols = useMemo(() => (outlined && text !== null ? symbolsOf(text, language) : []), [outlined, text, language])
  // The colours of GitHub's code, light or dark with Sidepage's theme.
  const theme = useTheme()
  useEffect(() => {
    let style = document.querySelector<HTMLStyleElement>('style[data-code-look]')
    if (!style) { style = document.createElement('style'); style.dataset.codeLook = ''; document.head.appendChild(style) }
    style.textContent = theme === 'dark' ? darkCode : lightCode
  }, [theme])
  useEffect(() => {
    let gone = false
    setColoured(null)
    void file.arrayBuffer().then(bytes => {
      if (gone) return
      const { text: content, form } = decodeText(new Uint8Array(bytes), readAs)
      setForm(form)
      setText(content.replace(/\r\n/g, '\n'))
      // Its words are kept for search and Ask AI, in pieces (a long log only up to its first two million letters).
      const parts: { place: string; text: string }[] = []
      for (let i = 0; i < Math.min(content.length, 2_000_000); i += 4000) parts.push({ place: `section=${parts.length}`, text: content.slice(i, i + 4000) })
      if (parts.length) void keepWords(file.name, parts)
    })
    return () => { gone = true }
  }, [file, readAs])
  useEffect(() => {
    if (text === null || language === 'plaintext' || text.length > COLOUR_UP_TO) return
    let gone = false
    void colour(text, rulesFor(language)).then(html => { if (!gone && html !== null) setColoured(linesOf(html)) })
    return () => { gone = true }
  }, [text, language])
  const plain = useMemo(() => (text === null ? [] : text.split('\n')), [text])

  // Only the lines in view (and a screen's worth either side) are drawn.
  const scroller = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 800 })
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let frame = 0
    const look = () => { frame = 0; setView({ top: el.scrollTop, height: el.clientHeight }) }
    const soon = () => { if (!frame) frame = requestAnimationFrame(look) }
    el.addEventListener('scroll', soon, { passive: true })
    const sized = new ResizeObserver(soon)
    sized.observe(el)
    look()
    return () => { el.removeEventListener('scroll', soon); sized.disconnect(); cancelAnimationFrame(frame) }
  }, [text, editing])

  if (text === null) return <div className="viewer code-viewer"><div className="viewer-message">Opening…</div></div>
  const count = plain.length
  // Wrapped lines have no fixed height, so a long file is not wrapped (it would have to be drawn whole).
  const wrapping = wrap && count <= 5000
  const first = wrapping ? 0 : Math.max(0, Math.floor(view.top / LINE) - 40)
  const last = wrapping ? count : Math.min(count, Math.ceil((view.top + view.height) / LINE) + 40)
  const digits = String(count).length
  const rows: React.ReactNode[] = []
  for (let i = first; i < last; i++) {
    rows.push(<div className={i + 1 === lit ? 'code-line lit' : 'code-line'} key={i}><span className="code-no" aria-hidden>{i + 1}</span><span className="code-text" dangerouslySetInnerHTML={{ __html: coloured?.[i] ?? escape(plain[i]) }} /></div>)
  }
  const pick = () => window.getSelection()?.toString().trim()
  const goToLine = (line: number) => {
    const el = scroller.current
    if (!el) return
    if (wrapping) el.querySelectorAll<HTMLElement>('.code-line')[line - 1]?.scrollIntoView({ block: 'center' })
    else el.scrollTop = Math.max(0, (line - 4) * LINE)
    setLit(line)
    setTimeout(() => setLit(now => (now === line ? 0 : now)), 1600)
  }
  const reshape = async (how: 'tidy' | 'compact') => {
    setBusy(how === 'tidy' ? 'Laying it out…' : 'Squeezing it…')
    try {
      const format = await import('../lib/format')
      const next = how === 'tidy' ? await format.tidy(text, file.name, language) : format.compact(text, file.name, language)
      if (next === text) setBusy('It is laid out that way already.')
      else { setReshaped(next); setEditing(true); setTree(false); setBusy('') }
    } catch (error) {
      const said = String((error as Error)?.message ?? error).split('\n')[0]
      const at = /\((\d+):(\d+)\)\s*$/.exec(said)
      setBusy(at ? `It could not be laid out: ${said.replace(at[0], '').trim().replace(/\.$/, '').toLowerCase()} on line ${at[1]}.` : said)
    }
    setTimeout(() => setBusy(now => (now.startsWith('Laying') || now.startsWith('Squeezing') ? now : '')), 6000)
  }
  const tidyable = canTidy(file.name, language), squeezable = canCompact(file.name, language)
  // Run, as VS Code's Run button runs a file: Python (Pyodide), R (webR) and JavaScript (in a worker of its own,
  // stopped after ten seconds), on this device, the output and any plot in a pane below.
  const runnable = ['python', 'r', 'javascript'].includes(language)
  const run = async () => {
    setRunning(true)
    await new Promise(requestAnimationFrame)
    const out = output.current
    if (!out) return
    out.textContent = 'Running…'
    try {
      const { runCode } = await import('../notes/blocks')
      await runCode(language, text, out)
    } catch (error) { out.innerHTML = ''; const said = document.createElement('span'); said.className = 'run-error'; said.textContent = String((error as Error)?.message ?? error); out.append(said) }
  }
  return (
    <div className="viewer code-viewer">
      <div className="viewer-bar">
        <span className="viewer-pos">{`${many(count, 'line')} · ${language === 'plaintext' ? 'text' : language}${text.length > COLOUR_UP_TO && language !== 'plaintext' ? ' (too long to colour)' : ''}${form.encoding !== 'utf-8' ? ` · ${encodingName(form.encoding)}` : ''}`}</span>
        {busy && <span className="viewer-pos">{busy}</span>}
        <span className="spacer" />
        {!editing && <ReadAs form={form} text={text} onChoose={setReadAs} />}
        <Tool quiet icon={WrapText} label={wrap ? 'One line each' : 'Wrap lines'} on={wrap} onClick={() => { localStorage.setItem('sidepage:code-wrap', wrap ? '0' : '1'); setWrap(!wrap) }} />
        <Tool quiet icon={Copy} label="Copy" hint="Copy the picked lines, or all of it" onClick={() => void navigator.clipboard?.writeText(pick() || text)} />
        <Tool quiet icon={StickyNote} label="Into notes" hint="The picked lines into your notes, as code" onClick={() => sendQuote({ text: '```' + language + '\n' + (pick() || text.slice(0, 6000)) + '\n```', source: baseName(file.name), book: file.name })} />
        {hasSymbols(language) && !TREE_LANGUAGES.includes(language) && <Tool quiet icon={ListTree} label="Outline" hint="Its functions, classes and sections beside it, to go to any of them" on={outlined} onClick={() => setOutlined(!outlined)} />}
        {TREE_LANGUAGES.includes(language) && <Tool icon={ListTree} label="Tree" hint="Fold and unfold it as a tree; find a key or value; copy a path" on={tree} onClick={() => { setTree(!tree); setEditing(false) }} />}
        {tidyable && !squeezable && <Tool quiet icon={Braces} label="Format" hint="Lay it out tidily, as VS Code's Format Document does (Prettier)" onClick={() => void reshape('tidy')} />}
        {squeezable && <Menu quiet icon={Braces} label="Format" hint="Lay it out tidily, or squeeze it onto one line">
          {close => <div className="picture-menu">
            {tidyable && <button onClick={() => { close(); void reshape('tidy') }}>Lay out tidily</button>}
            <button onClick={() => { close(); void reshape('compact') }}>Squeeze onto one line</button>
            <p className="menu-note">Shown in the editor to look over; nothing changes until it is saved.</p>
          </div>}
        </Menu>}
        {runnable && !editing && <Tool icon={Play} label="Run" hint={`Run this ${language === 'r' ? 'R' : language === 'python' ? 'Python' : 'JavaScript'} on this device, its output below`} onClick={() => void run()} />}
        <Tool quiet icon={GitCompareArrows} label="Compare" hint="Compare it line by line with another file" on={!!against} onClick={() => void compareWith()} />
        <Tool icon={PenLine} label="Edit" hint="Change it, and save it" on={editing} onClick={() => { setEditing(!editing); setTree(false); setReshaped(null); setAgainst(null) }} />
      </div>
      {against && !editing ? <DiffView older={against.text} newer={text} olderName={against.name} newerName={file.name} />
        : tree && !editing ? <div className="code-tree"><Suspense fallback={null}><ValueTree text={text} language={language} /></Suspense></div>
        : editing ? <Editor key={reshaped ?? ''} name={file.name} form={form} onForm={setForm} text={reshaped ?? text} unsaved={reshaped !== null} onDone={next => { setText(next); setEditing(false); setReshaped(null) }} />
        : <div className="code-outlined"><WithAside>
          <div ref={scroller} className={wrapping ? 'aside-main code-scroll wrap hljs' : 'aside-main code-scroll hljs'} style={{ ['--code-digits' as string]: digits }}>
            <div className="code-sheet" style={wrapping ? undefined : { height: count * LINE }}>
              <div className="code-lines" style={wrapping ? undefined : { transform: `translateY(${first * LINE}px)` }}>{rows}</div>
            </div>
          </div>
          <Aside id="code-outline" title="Outline" open={outlined && hasSymbols(language)} onClose={() => setOutlined(false)}>
            {symbols.length ? <nav className="md-outline code-symbols">{symbols.map(sym => <button key={sym.line} className={`symbol-${sym.kind}`} style={{ paddingLeft: 8 + sym.depth * 14 }} title={`Line ${sym.line}`} onClick={() => goToLine(sym.line)}><i aria-hidden>{sym.kind === 'class' ? 'C' : sym.kind === 'method' ? 'm' : sym.kind === 'function' ? 'ƒ' : sym.kind === 'type' ? 'T' : sym.kind === 'table' ? '▦' : '§'}</i>{sym.name}</button>)}</nav>
              : <p className="aside-note">Nothing named found in this file.</p>}
          </Aside>
        </WithAside></div>}
      {running && <div className="code-run">
        <div className="code-run-head"><b>Output</b><span className="spacer" /><button className="tool" aria-label="Run again" title="Run again" onClick={() => void run()}><Play size={14} aria-hidden /></button><button className="tool" aria-label="Close the output" title="Close" onClick={() => setRunning(false)}><X size={14} aria-hidden /></button></div>
        <div ref={output} className="code-run-out run-out" />
      </div>}
    </div>
  )
}
