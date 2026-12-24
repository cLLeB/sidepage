import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, RotateCcw, SkipForward } from 'lucide-react'
import { stretchesOf } from '../lib/insight'
import { baseName, placeNow } from '../lib/platform'
import { usePref } from '../lib/prefs'
import { ToolSheet } from './ToolSheet'

// Learn to type on what you are reading, as TypeLit and Keybr do it: a few lines of the book at a time, each letter marked as
// it is typed. Signs no keyboard has are asked for as the plain ones.
const plain = (text: string) => text.normalize('NFC').replace(/[‘’ʼ′]/g, "'").replace(/[“”«»„″]/g, '"').replace(/[–—−‐‑]/g, '-').replace(/…/g, '...').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/­/g, '').replace(/[^\S\n]+/g, ' ').replace(/\s+/g, ' ').trim()
const EXAMPLE = 'The river rose slowly in the night, and by the morning the lower road was under water. Nobody was surprised. It had done so every year since the bridge was built, and the children took the long way round to school, along the wall of the old market, where the bread was still warm.'
// Pieces of about this many letters, ending where a sentence does when one ends near there.
export function pieces(text: string, about = 260): string[] {
  const out: string[] = []
  let rest = plain(text)
  while (rest.length > about * 1.4) { const near = rest.slice(0, Math.round(about * 1.35)), ends = [...near.matchAll(/[.!?]["')]?\s/g)].map(m => m.index + m[0].length), cut = ends.filter(e => e > about * 0.5).at(-1) ?? near.lastIndexOf(' ') + 1; const at = cut > 0 ? cut : near.length; out.push(rest.slice(0, at).trim()); rest = rest.slice(at).trim() }
  return rest ? [...out, rest] : out
}
export default function TypeBook({ onClose }: { onClose(): void }) {
  const [text, setText] = useState({ name: '', pieces: pieces(EXAMPLE) })
  const [at, setAt] = useState(0)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState(0)
  const [began, setBegan] = useState(0)
  const [done, setDone] = useState<{ wpm: number; right: number } | null>(null)
  const [best, setBest] = usePref('type-best', 0)
  const [said, setSaid] = useState('')
  const box = useRef<HTMLTextAreaElement>(null), here = useRef<HTMLSpanElement>(null)
  const piece = text.pieces[at] ?? '', letters = useMemo(() => [...piece], [piece]), mine = [...typed]
  const again = () => { setTyped(''); setWrong(0); setBegan(0); setDone(null); box.current?.focus() }
  const load = async () => {
    const place = placeNow()
    if (!place) { setSaid('Open a book, and this will use the page you are on.'); return }
    try {
      const all = await stretchesOf(place.book), from = Math.max(0, all.findIndex(s => s.place === place.place)), words = all.slice(from, from + 40).map(s => s.text).join(' ')
      if (words.trim().length < 40) throw new Error()
      setText({ name: baseName(place.book), pieces: pieces(words) }); setAt(0); again(); setSaid('')
    } catch { setSaid('No words could be read on this page.') }
  }
  useEffect(() => { if (placeNow()) void load(); box.current?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { here.current?.scrollIntoView({ block: 'nearest' }) }, [typed])
  const type = (value: string) => {
    if (done) return
    const next = [...plain(value.replace(/\n/g, ' ')) + (/\s$/.test(value) ? ' ' : '')].slice(0, letters.length), start = began || Date.now()
    if (!began && next.length) setBegan(start)
    let missed = wrong
    if (next.length > mine.length) for (let i = mine.length; i < next.length; i++) if (next[i] !== letters[i]) missed++
    setWrong(missed); setTyped(next.join(''))
    if (next.length === letters.length && next.at(-1) === letters.at(-1)) {
      // A word is five letters, as every typing test counts them.
      const minutes = Math.max((Date.now() - start) / 6e4, 1 / 600), right = next.filter((l, i) => l === letters[i]).length, wpm = Math.round(right / 5 / minutes)
      setDone({ wpm, right: Math.max(0, Math.floor((letters.length - missed) / letters.length * 100)) })
      if (wpm > best) setBest(wpm)
    }
  }
  const next = () => { setAt((at + 1) % text.pieces.length); again() }
  return (
    <ToolSheet wide name="Type the book" note={text.name ? <>Typing <span translate="no">{text.name}</span></> : 'Learn to type on the pages you read.'} said={said} onClose={onClose} actions={<>
      <button className="soft" onClick={() => void load()}><BookOpen size={16} aria-hidden /> From the page I am on</button>
      <button className="soft" onClick={again}><RotateCcw size={16} aria-hidden /> Begin again</button>
      <button className="primary" onClick={next}><SkipForward size={16} aria-hidden /> Next lines</button>
    </>}>
      <div className="type-page" translate="no" onClick={() => box.current?.focus()}>
        {letters.map((letter, i) => <span key={i} ref={i === mine.length ? here : undefined} className={i < mine.length ? mine[i] === letter ? 'right' : 'wrong' : i === mine.length ? 'here' : ''}>{i < mine.length && mine[i] !== letter && letter === ' ' ? '·' : letter}</span>)}
        <textarea ref={box} aria-label="Type here" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} value={typed} onChange={e => type(e.target.value)} onPaste={e => e.preventDefault()} onKeyDown={e => { if (done && e.key === 'Enter') { e.preventDefault(); next() } }} />
      </div>
      {done ? <p className="type-done" role="status"><b>{`${done.wpm} words a minute`}</b> <span>{`${done.right} % right`}</span> <small>{`Best: ${Math.max(best, done.wpm)}`}</small></p> : <p className="menu-note">{began ? `${wrong} wrong` : 'Begin typing: the time starts with your first letter.'}</p>}
    </ToolSheet>
  )
}
