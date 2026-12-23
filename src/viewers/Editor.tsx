import { many } from '../lib/counts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Eye, ListOrdered, Save, Search } from 'lucide-react'
import { useSurface } from './Aside'
import { extensionOf, saveFileAs } from '../lib/platform'
import { languageOf } from '../lib/languages'
import { encodeText, ENCODINGS, UTF8, type TextForm } from '../lib/encoding'
import { changeLines, LINE_JOBS, type LineJob } from '../lib/lines'
import { CODINGS, recode, type Coding } from '../lib/codings'

// Plain text, Markdown, HTML and code edited in place, as a text editor does: the words as they are, the count of
// words and lines, and Ctrl+S to save (a copy, under the file's own name). The keys of VS Code: Enter keeps the
// line's indent, Tab and Shift+Tab indent and outdent the picked lines, Alt+↑ and Alt+↓ move them, Shift+Alt+↑ and
// Shift+Alt+↓ copy them, Ctrl+/ comments them in the file's own language, Ctrl+G goes to a line; find and replace
// (Ctrl+F, Ctrl+H) can match case, whole words or a pattern. Every change can be undone with Ctrl+Z.
// A Markdown file shows itself as it will look, beside the text on a computer or a tablet, in its place on a phone.
// form: how the file writes its letters and ends its lines; kept when it is saved, unless changed at the foot.
// unsaved: the text given differs from the file already (laid out again, say), so it says so until saved.
export function Editor({ name, text, onDone, mono = true, preview, unsaved, form = UTF8, onForm }: { name: string; text: string; form?: TextForm; onForm?(form: TextForm): void; onDone(text: string): void; mono?: boolean; preview?: (text: string) => ReactNode; unsaved?: boolean }) {
  const phone = useSurface() === 'sheet'
  const [showing, setShowing] = useState(false)
  const [value, setValue] = useState(text)
  const [saved, setSaved] = useState(!unsaved)
  const [lacking, setLacking] = useState<string[]>([])
  const [finding, setFinding] = useState(false)
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { area.current?.focus() }, [])
  // Saved back into the file it was opened from, on a computer; elsewhere (or for a file from an archive) as a copy.
  const save = async () => {
    const { bytes, lost } = encodeText(value, form)
    // Letters the old way of writing does not have would be lost: said before anything is written.
    if (lost.length) { setLacking(lost); return }
    setLacking([])
    const { saveBack } = await import('../lib/disk')
    if (!(await saveBack(name, bytes).catch(() => false))) await saveFileAs(name, bytes)
    setSaved(true)
  }
  // Changes are typed in as the browser types (so Ctrl+Z undoes them), then the picked part is put back.
  const put = (el: HTMLTextAreaElement, from: number, to: number, text: string, pickFrom: number, pickTo: number) => {
    el.focus()
    el.setSelectionRange(from, to)
    if (!document.execCommand('insertText', false, text)) { el.setRangeText(text, from, to, 'end'); setValue(el.value) }
    setSaved(false)
    el.setSelectionRange(pickFrom, pickTo)
  }
  // The whole lines the pick touches.
  const linesAt = (el: HTMLTextAreaElement) => {
    const { selectionStart: a, selectionEnd: z } = el
    const from = value.lastIndexOf('\n', a - 1) + 1
    let to = value.indexOf('\n', z > a && value[z - 1] === '\n' ? z - 1 : z)
    if (to < 0) to = value.length
    return { a, z, from, to, lines: value.slice(from, to).split('\n') }
  }
  // One step of indent as the file already has it: a tab, or the fewest spaces any line starts with (as VS Code finds it).
  const unit = (() => {
    const tabs = (value.match(/^\t/gm) ?? []).length
    const spaces = (value.match(/^ +(?=\S)/gm) ?? []).map(m => m.length)
    if (tabs > spaces.length) return '\t'
    const least = Math.min(...spaces.filter(n => n >= 2), 8)
    return ' '.repeat(least === 8 && !spaces.includes(8) ? 2 : least)
  })()
  const comment = commentFor(name)
  const [cased, setCased] = useState(false)
  const [whole, setWhole] = useState(false)
  const [pattern, setPattern] = useState(false)
  const matcher = (): RegExp | null => {
    if (!find) return null
    try {
      const body = pattern ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(whole ? `\\b(?:${body})\\b` : body, cased ? 'g' : 'gi')
    } catch { return null }
  }
  const found = (() => { const re = matcher(); return re ? [...value.matchAll(re)].filter(m => m[0].length).length : 0 })()
  const findNext = () => {
    const el = area.current
    const re = matcher()
    if (!el || !re) return
    const all = [...value.matchAll(re)].filter(m => m[0].length)
    const next = all.find(m => m.index! >= el.selectionEnd) ?? all[0]
    if (next) { el.focus(); el.setSelectionRange(next.index!, next.index! + next[0].length) }
  }
  const replaceAll = () => {
    const re = matcher(), el = area.current
    if (!re || !el) return
    const next = pattern ? value.replace(re, replace) : value.replace(re, () => replace)
    if (next !== value) put(el, 0, value.length, next, 0, 0)
  }
  const [going, setGoing] = useState(false)
  // The picked lines (or, with nothing picked, all of them) sorted, tidied or in another case, in one step to undo.
  const [lining, setLining] = useState(false)
  const reline = (job: LineJob) => {
    const el = area.current
    if (!el) return
    const { selectionStart: a, selectionEnd: z } = el
    const letters = job === 'upper' || job === 'lower' || job === 'title'
    const { from, to } = a === z ? { from: 0, to: value.length } : letters ? { from: a, to: z } : linesAt(el)
    const next = changeLines(value.slice(from, to), job)
    if (next !== value.slice(from, to)) put(el, from, to, next, a === z ? 0 : from, a === z ? 0 : from + next.length)
    else el.focus()
  }
  // What is picked (or all of it) written in Base64, for a web address, for HTML or for JSON, and back.
  const [unlike, setUnlike] = useState(false)
  const rewrite = (how: Coding) => {
    const el = area.current
    if (!el) return
    const { selectionStart: a, selectionEnd: z } = el, from = a === z ? 0 : a, to = a === z ? value.length : z
    const next = recode(value.slice(from, to), how)
    setUnlike(next === null)
    if (next !== null && next !== value.slice(from, to)) put(el, from, to, next, from, from + next.length)
  }
  const goTo = (line: number) => {
    const el = area.current
    if (!el) return
    const lines = value.split('\n')
    const n = Math.max(1, Math.min(lines.length, line))
    const at = lines.slice(0, n - 1).reduce((sum, l) => sum + l.length + 1, 0)
    el.focus()
    el.setSelectionRange(at, at + lines[n - 1].length)
    // Brought into view: the line's place in the box, from the height of one line.
    const height = parseFloat(getComputedStyle(el).lineHeight) || 20
    el.scrollTop = Math.max(0, (n - 4) * height)
    setGoing(false)
  }
  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const ctrl = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const act = (action: () => void) => { e.preventDefault(); e.stopPropagation(); action() }
    if (ctrl && key === 's') act(() => void save())
    else if (ctrl && (key === 'f' || key === 'h')) act(() => { setFinding(true); setGoing(false); const picked = value.slice(el.selectionStart, el.selectionEnd); if (picked && !picked.includes('\n')) setFind(picked) })
    else if (ctrl && key === 'g') act(() => { setGoing(true); setFinding(false) })
    else if (ctrl && (key === '/' || e.code === 'Slash') && comment) act(() => {
      const { a, z, from, to, lines } = linesAt(el)
      const [open, close] = comment
      const filled = lines.filter(l => l.trim())
      const on = filled.length > 0 && filled.every(l => l.trimStart().startsWith(open))
      const indent = Math.min(...filled.map(l => /^\s*/.exec(l)![0].length))
      const next = lines.map(l => {
        if (!l.trim()) return l
        if (on) { const i = l.indexOf(open); let rest = l.slice(i + open.length); if (rest.startsWith(' ')) rest = rest.slice(1); if (close && rest.trimEnd().endsWith(close)) rest = rest.trimEnd().slice(0, -close.length).trimEnd(); return l.slice(0, i) + rest }
        return `${l.slice(0, indent)}${open} ${l.slice(indent)}${close ? ` ${close}` : ''}`
      }).join('\n')
      const grew = next.length - (to - from)
      put(el, from, to, next, a === z ? Math.max(from, a + (on ? -(open.length + 1) : open.length + 1)) : from, a === z ? Math.max(from, a + (on ? -(open.length + 1) : open.length + 1)) : to + grew)
    })
    else if (e.altKey && !ctrl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) act(() => {
      const { a, z, from, to, lines } = linesAt(el)
      const up = e.key === 'ArrowUp'
      const block = lines.join('\n')
      if (e.shiftKey) {
        // A copy of the lines, above or below; the pick goes with the copy below.
        put(el, from, to, `${block}\n${block}`, up ? a : a + block.length + 1, up ? z : z + block.length + 1)
        return
      }
      if (up && from === 0) return
      if (!up && to >= value.length) return
      if (up) {
        const before = value.lastIndexOf('\n', from - 2) + 1
        const above = value.slice(before, from - 1)
        put(el, before, to, `${block}\n${above}`, a - above.length - 1, z - above.length - 1)
      } else {
        let after = value.indexOf('\n', to + 1)
        if (after < 0) after = value.length
        const below = value.slice(to + 1, after)
        put(el, from, after, `${below}\n${block}`, a + below.length + 1, z + below.length + 1)
      }
    })
    else if (e.key === 'Tab' && !ctrl) act(() => {
      const { a, z, from, to, lines } = linesAt(el)
      if (!e.shiftKey && a === z) { put(el, a, z, unit, a + unit.length, a + unit.length); return }
      const next = lines.map(l => e.shiftKey ? l.replace(unit === '\t' ? /^\t/ : new RegExp(`^ {1,${unit.length}}`), '') : (l ? unit + l : l))
      const firstShift = next[0].length - lines[0].length
      const text = next.join('\n')
      put(el, from, to, text, a === z ? Math.max(from, a + firstShift) : from, a === z ? Math.max(from, a + firstShift) : from + text.length)
    })
    else if (e.key === 'Enter' && !ctrl && !e.shiftKey && !e.altKey) {
      // The new line starts where the one before it did; one step further after an opening bracket or a colon.
      const a = el.selectionStart
      const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a)
      let indent = /^[ \t]*/.exec(line)![0]
      if (/[{[(:]\s*$/.test(line) && mono) indent += unit
      // A list in Markdown or a note carries on.
      const bullet = !mono ? /^(\s*)([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/.exec(line) : null
      if (!indent && !bullet) return
      act(() => {
        if (bullet && line.trim() === bullet[0].trim()) { put(el, a - line.length, a, '', a - line.length, a - line.length); return }
        const carry = bullet ? `${bullet[1]}${/\d/.test(bullet[2]) ? `${parseInt(bullet[2]) + 1}${bullet[2].slice(-1)}` : bullet[2]} ${bullet[3] ? '[ ] ' : ''}` : indent
        put(el, a, el.selectionEnd, `\n${carry}`, a + 1 + carry.length, a + 1 + carry.length)
      })
    }
    else if (e.key === 'Escape' && (finding || going || lining)) act(() => { setFinding(false); setGoing(false); setLining(false) })
  }
  const words = value.trim() ? value.trim().split(/\s+/).length : 0
  return (
    <div className="editor">
      <div className="editor-bar">
        <span className="editor-count">{`${many(words, 'word')} · ${many(value.split('\n').length, 'line')} · ${many(value.length, 'character')}${saved ? '' : ' · not saved'}`}</span>
        <span className="grow" />
        {preview && phone && <button className={showing ? 'on' : ''} onClick={() => setShowing(!showing)} title="See it as it will look"><Eye size={15} /> Preview</button>}
        {!(preview && phone && showing) && <button className={lining ? 'on' : ''} aria-expanded={lining} onClick={() => setLining(!lining)} title="Sort lines, remove repeats, tidy, change case"><ListOrdered size={15} /> Lines</button>}
        <button onClick={() => setFinding(!finding)} title="Find and replace (Ctrl+F)"><Search size={15} /> Find</button>
        <button onClick={() => void save()} title="Save (Ctrl+S)"><Save size={15} /> Save</button>
        <button className="primary" onClick={() => onDone(value)}><Check size={15} /> Done</button>
      </div>
      {finding && <div className="editor-find">
        <input autoFocus placeholder="Find" value={find} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') findNext(); if (e.key === 'Escape') setFinding(false) }} />
        <span className="editor-find-ways">
          <button className={cased ? 'on' : ''} aria-pressed={cased} title="Match case" onClick={() => setCased(!cased)}>Aa</button>
          <button className={whole ? 'on' : ''} aria-pressed={whole} title="Whole words only" onClick={() => setWhole(!whole)}><u>ab</u></button>
          <button className={pattern ? 'on' : ''} aria-pressed={pattern} title="A pattern (regular expression): $1 in the replacement puts back what a group found" onClick={() => setPattern(!pattern)}>.*</button>
        </span>
        <input placeholder="Replace with" value={replace} onChange={e => setReplace(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setFinding(false) }} />
        <button onClick={findNext}>Next</button><button onClick={replaceAll} disabled={!found}>Replace all</button>
        <small>{find ? (matcher() ? many(found, 'match', 'matches') : 'Not a pattern that can be read') : ''}</small>
      </div>}
      {lining && !(preview && phone && showing) && <div className="editor-find" role="group" aria-label="Lines">
        {/* The pick in the text is kept while a button is pressed. */}
        {LINE_JOBS.map(job => <button key={job.id} title={job.hint || undefined} onPointerDown={e => e.preventDefault()} onClick={() => reline(job.id)}>{job.name}</button>)}
        <select aria-label="Write it another way" value="" onChange={e => { if (e.target.value) rewrite(e.target.value as Coding) }}>
          <option value="">Write it another way…</option>
          {CODINGS.map(one => <option key={one.id} value={one.id}>{one.name}</option>)}
        </select>
        <small role="status">{unlike ? 'What is picked is not written that way.' : 'The picked lines, or all of them'}</small>
      </div>}
      {going && <form className="editor-find" onSubmit={e => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('line')); if (n) goTo(n) }}>
        <input autoFocus name="line" type="number" min={1} max={value.split('\n').length} placeholder={`Line (1 to ${value.split('\n').length})`} onKeyDown={e => { if (e.key === 'Escape') setGoing(false) }} />
        <button>Go</button>
      </form>}
      {lacking.length > 0 && <div className="editor-find" role="alert">
        <span>{`This way of writing has no ${lacking.slice(0, 6).join(' ')}${lacking.length > 6 ? ' …' : ''}`}</span>
        <button className="primary" onClick={() => { onForm?.({ ...form, encoding: 'utf-8' }); setLacking([]); setSaved(false) }}>Use UTF-8 instead</button>
      </div>}
      <div className={preview && !phone ? 'editor-split' : 'editor-one'}>
        {!(preview && phone && showing) && <textarea ref={area} className={mono ? 'editor-area mono' : 'editor-area'} value={value} spellCheck={!mono} onKeyDown={keys}
          onChange={e => { setValue(e.target.value); setSaved(false) }} aria-label={`Edit ${name}`} />}
        {preview && (!phone || showing) && <div className="editor-preview" aria-label="Preview">{preview(value)}</div>}
      </div>
      {onForm && <div className="editor-foot">
        <select aria-label="How its letters are written" title="How its letters are written: kept as the file has it unless you change it" value={form.encoding} onChange={e => { onForm({ ...form, encoding: e.target.value }); setLacking([]); setSaved(false) }}>{ENCODINGS.map(([id, called]) => <option key={id} value={id}>{called}</option>)}</select>
        <select aria-label="How its lines end" title="How its lines end: CRLF on Windows, LF on a Mac and Linux" value={form.crlf ? 'crlf' : 'lf'} onChange={e => { onForm({ ...form, crlf: e.target.value === 'crlf' }); setSaved(false) }}><option value="lf">LF</option><option value="crlf">CRLF</option></select>
      </div>}
    </div>
  )
}

// How a line is made a comment in the file's language: before it alone, or around it.
function commentFor(name: string): [string, string] | null {
  const language = languageOf(name) ?? (['md', 'markdown', 'html', 'htm'].includes(extensionOf(name)) ? 'xml' : 'plaintext')
  if (['python', 'ruby', 'bash', 'yaml', 'toml', 'r', 'perl', 'powershell', 'makefile', 'dockerfile', 'properties', 'cmake', 'nix', 'julia', 'elixir', 'crystal', 'coffeescript', 'nginx', 'apache', 'tcl', 'graphql', 'gdscript', 'hcl', 'awk', 'stan'].includes(language)) return ['#', '']
  if (['sql', 'pgsql', 'lua', 'haskell', 'elm', 'ada', 'vhdl', 'applescript', 'purescript'].includes(language)) return ['--', '']
  if (['latex', 'matlab', 'erlang', 'prolog', 'tex'].includes(language)) return ['%', '']
  if (['lisp', 'clojure', 'scheme', 'ini', 'x86asm', 'armasm', 'avrasm', 'mipsasm', 'autohotkey', 'autoit', 'nsis', 'dns', 'llvm'].includes(language)) return [';', '']
  if (['vbscript', 'vbnet', 'basic'].includes(language)) return ["'", '']
  if (language === 'vim') return ['"', '']
  if (language === 'dos') return ['REM', '']
  if (language === 'fortran') return ['!', '']
  if (['css'].includes(language)) return ['/*', '*/']
  if (['xml', 'markdown', 'handlebars'].includes(language)) return ['<!--', '-->']
  if (language === 'plaintext') return null
  return ['//', '']
}
