import { useEffect, useState } from 'react'
import { SpellCheck, X } from 'lucide-react'
import type { Crepe } from '@milkdown/crepe'
import { editorViewCtx } from '@milkdown/kit/core'
import { TextSelection } from '@milkdown/kit/prose/state'
import { webFetch } from '../lib/net'
import { usePref } from '../lib/prefs'
import { addon, fromNpm } from '../lib/addons'

// Spelling and grammar, by LanguageTool (open source; its free public service): the note's text is sent, the
// mistakes come back with suggestions, and a suggestion tapped is put in its place in the note. The language is
// told from the text itself, so French notes are checked in French.
type Issue = { message: string; from: number; to: number; found: string; fixes: string[]; kind: string }

// On this device, with no internet: spelling by nspell (wooorm/nspell, MIT) with the Hunspell dictionaries of
// wooorm/dictionaries (English, French), and for English, style hints by write-good (btford/write-good, MIT).
type Speller = { correct(word: string): boolean; suggest(word: string): string[] }
const spellers = new Map<string, Promise<Speller>>()
const spellerFor = (language: 'en' | 'fr') => {
  let found = spellers.get(language)
  if (!found) {
    found = (async () => {
      const dictionary = language === 'fr' ? 'dictionary-fr@3.0.0' : 'dictionary-en@4.0.0'
      const [{ default: nspell }, aff, dic] = await Promise.all([
        addon<{ default: (aff: string, dic: string) => Speller }>(fromNpm('nspell@2.1.5')),
        fetch(fromNpm(dictionary, 'index.aff')).then(r => r.text()), fetch(fromNpm(dictionary, 'index.dic')).then(r => r.text()),
      ])
      return nspell(aff, dic)
    })()
    found.catch(() => spellers.delete(language))
    spellers.set(language, found)
  }
  return found
}
async function checkHere(text: string, at: number[]): Promise<{ language: string; issues: Issue[] }> {
  const { franc } = await addon<{ franc(text: string): string }>(fromNpm('franc-min@6.2.0'))
  const language = franc(text) === 'fra' ? 'fr' : 'en'
  const spell = await spellerFor(language)
  const issues: Issue[] = []
  for (const match of text.matchAll(/\p{L}[\p{L}'’-]*\p{L}|\p{L}/gu)) {
    const word = match[0].replace(/’/g, "'")
    if (word.length < 2 || /\d/.test(word) || spell.correct(word) || spell.correct(word.toLowerCase())) continue
    const from = at[match.index!], last = at[match.index! + match[0].length - 1]
    if (from < 0 || last < 0) continue
    issues.push({ message: language === 'fr' ? 'Mot inconnu du dictionnaire' : 'Not in the dictionary', from, to: last + 1, found: match[0], fixes: issues.length < 80 ? spell.suggest(word).slice(0, 4) : [], kind: 'misspelling' })
    if (issues.length >= 150) break
  }
  if (language === 'en') {
    // write-good's helper libraries assign to an undeclared "match", which a module (strict code) only allows when
    // such a global exists: it is made first. Spelling stands even if the hints fail.
    ;(globalThis as Record<string, unknown>).match ??= null
    const { default: writeGood } = await addon<{ default: (text: string, options?: Record<string, boolean>) => { index: number; offset: number; reason: string }[] }>(fromNpm('write-good@1.0.8'))
    let hints: { index: number; offset: number; reason: string }[] = []
    try { hints = writeGood(text) } catch { hints = [] }
    for (const hint of hints) {
      const from = at[hint.index], last = at[hint.index + hint.offset - 1]
      if (from >= 0 && last >= 0) issues.push({ message: hint.reason.replace(/^"[^"]*" /, ''), from, to: last + 1, found: text.slice(hint.index, hint.index + hint.offset), fixes: [], kind: 'style' })
    }
  }
  return { language: language === 'fr' ? 'French, on this device' : 'English, on this device', issues: issues.sort((a, b) => a.from - b.from) }
}

// The note's text with, for each letter, where it stands in the editor's document.
function textOf(crepe: Crepe) {
  let text = ''
  const at: number[] = []
  crepe.editor.action(ctx => {
    const { doc } = ctx.get(editorViewCtx).state
    doc.descendants((node, pos) => {
      if (node.isText && node.text) { for (let i = 0; i < node.text.length; i++) { text += node.text[i]; at.push(pos + i) } }
      else if (node.isBlock && text && !text.endsWith('\n')) { text += '\n'; at.push(-1) }
    })
  })
  return { text, at }
}

export function Proofread({ crepe, onClose }: { crepe: Crepe | null; onClose(): void }) {
  const [issues, setIssues] = useState<Issue[] | 'checking' | 'failed' | null>(null)
  const [language, setLanguage] = useState('')
  const [where, setWhere] = usePref<'online' | 'device'>('proofread-where', 'online')
  const check = async (here = where === 'device') => {
    if (!crepe) return
    setIssues('checking')
    const { text, at } = textOf(crepe)
    if (here) {
      try { const found = await checkHere(text, at); setLanguage(found.language); setIssues(found.issues) } catch { setIssues('failed') }
      return
    }
    try {
      const body = new URLSearchParams({ text: text.slice(0, 20000), language: 'auto' })
      const answer = await webFetch('https://api.languagetool.org/v2/check', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      const found = await answer.json() as { language?: { name: string }; matches: { message: string; offset: number; length: number; replacements: { value: string }[]; rule: { issueType: string } }[] }
      setLanguage(found.language?.name ?? '')
      setIssues(found.matches.filter(match => at[match.offset] >= 0 && at[match.offset + match.length - 1] >= 0).map(match => ({
        message: match.message,
        from: at[match.offset], to: at[match.offset + match.length - 1] + 1,
        found: text.slice(match.offset, match.offset + match.length),
        fixes: match.replacements.slice(0, 4).map(fix => fix.value),
        kind: match.rule.issueType,
      })))
    } catch {
      setIssues('failed')
    }
  }
  // Put a suggestion in place, and move the later issues along by the change in length.
  const fix = (issue: Issue, by: string) => {
    if (!crepe || !Array.isArray(issues)) return
    crepe.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      if (view.state.doc.textBetween(issue.from, issue.to) !== issue.found) return
      view.dispatch(view.state.tr.insertText(by, issue.from, issue.to))
    })
    const shift = by.length - (issue.to - issue.from)
    setIssues(issues.filter(other => other !== issue).map(other => (other.from > issue.from ? { ...other, from: other.from + shift, to: other.to + shift } : other)))
  }
  const show = (issue: Issue) => crepe?.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, issue.from, issue.to)).scrollIntoView())
    view.focus()
  })
  useEffect(() => { void check() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="proofread">
      <div className="proofread-head">
        <SpellCheck size={16} aria-hidden />
        <strong>Spelling and grammar</strong>
        {language && <span className="viewer-pos">{language}</span>}
        <span className="spacer" />
        <select className="proofread-where" value={where} onChange={e => { const next = e.target.value as 'online' | 'device'; setWhere(next); void check(next === 'device') }} aria-label="Where to check">
          <option value="online">Online (LanguageTool)</option>
          <option value="device">On this device</option>
        </select>
        <button className="tool quiet" aria-label="Check again" title="Check again" onClick={() => void check()}>↻</button>
        <button className="tool quiet" aria-label="Close spelling and grammar" onClick={onClose}><X size={16} aria-hidden /></button>
      </div>
      {issues === 'checking' && <p className="menu-note">Checking the note…</p>}
      {issues === 'failed' && (where === 'online'
        ? <p className="menu-note">The checker is on the internet, and it cannot be reached just now. <button className="chip" onClick={() => { setWhere('device'); void check(true) }}>Check on this device</button></p>
        : <p className="menu-note">The dictionary is fetched the first time, and needs the internet for that.</p>)}
      {Array.isArray(issues) && issues.length === 0 && <p className="menu-note">No mistakes found.</p>}
      {Array.isArray(issues) && issues.map((issue, i) => (
        <div key={i} className={`issue ${issue.kind}`}>
          <button className="issue-found" onClick={() => show(issue)}>{issue.found}</button>
          <span className="issue-message">{issue.message}</span>
          <span className="issue-fixes">{issue.fixes.map(by => <button key={by} className="chip" onClick={() => fix(issue, by)}>{by || '(remove)'}</button>)}</span>
        </div>
      ))}
      <p className="menu-note small">{where === 'online' ? 'Checked by LanguageTool, a free online service: the note’s text is sent there.' : 'Checked on this device with Hunspell dictionaries (English, French); nothing is sent anywhere. Style hints for English by write-good.'}</p>
    </div>
  )
}
