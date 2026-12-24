import { useEffect, useMemo, useState } from 'react'
import { FileCheck2, Shuffle } from 'lucide-react'
import { makeVersions, pairLine, readPairs, testPages, type Test } from '../lib/testPaper'
import { allCards, type Flashcard } from '../lib/review'
import { paperHere, savePages } from '../lib/print'
import { getPref, usePref } from '../lib/prefs'
import { baseName } from '../lib/platform'
import { many } from '../lib/counts'
import { plainProblem } from '../lib/problems'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

// A test to print (lib/testPaper.ts), from one's flashcards or from questions typed or pasted in.
export default function TestPaper({ onClose }: { onClose(): void }) {
  const [text, setText] = usePref('test-paper-text', '')
  const [test, setTest] = usePref<Test>('test-paper', { title: '', how: 'choose', many: 20, versions: 1, turned: false, answers: true })
  const [cards, setCards] = useState<Flashcard[]>([])
  const [mix, setMix] = useState(0)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  // Only cards that are words on both sides: no pictures, nor those Anki draws.
  useEffect(() => { let gone = false; void allCards().then(all => { if (!gone) setCards(all.filter(card => card.front.trim() && card.back.trim() && !card.picture && !card.html)) }, () => {}); return () => { gone = true } }, [])
  const books = useMemo(() => [...new Set(cards.map(card => card.book))], [cards]), pairs = useMemo(() => readPairs(text), [text])
  const fill = (book: string) => { const lines = [...new Set(cards.filter(card => book === '*' || card.book === book).map(card => pairLine({ ask: card.front, answer: card.back })))]; setText(lines.join('\n')); if (!getPref<Test>('test-paper', test).title && book !== '*') setTest({ ...test, title: baseName(book) }) }
  const versions = useMemo(() => pairs.length ? makeVersions(pairs, test) : [], [pairs, test.how, test.many, test.versions, test.turned, mix]) // eslint-disable-line react-hooks/exhaustive-deps
  const { size, count, draw } = useMemo(() => testPages(paperHere(), test, versions), [test, versions])
  const save = async () => { setBusy(true); try { await savePages(test.title.trim() || 'Test', size, count, draw, setSaid); setSaid(`Saved ${many(count, 'page')}.`) } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  return (
    <ToolSheet wide name="A test to print" note="From your flashcards, or from questions typed here, with the answers on a page of their own." said={said || (pairs.length ? many(pairs.length, 'question') : '')} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy || !pairs.length} onClick={() => setMix(mix + 1)}><Shuffle size={16} aria-hidden /> Mix them again</button>
      <button className="primary" disabled={busy || !pairs.length} onClick={() => void save()}><FileCheck2 size={16} aria-hidden /> Save to print</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          {books.length > 0 && <div className="tool-row"><label>Take my flashcards of<select value="" onChange={e => fill(e.target.value)}><option value="" disabled>Choose a book</option>{books.length > 1 && <option value="*">All of them</option>}{books.map(book => <option key={book} value={book} translate="no">{baseName(book)}</option>)}</select></label></div>}
          <label className="tool-words">Questions and answers, one on each line<textarea translate="no" rows={7} placeholder={'Capital of Ghana = Accra\nH₂O = Water'} value={text} onChange={e => setText(e.target.value)} /></label>
          <div className="tool-row"><label>Title<input value={test.title} onChange={e => setTest({ ...test, title: e.target.value })} /></label></div>
          <div className="tool-row">
            <label>Kind<select value={test.how} onChange={e => setTest({ ...test, how: e.target.value as Test['how'] })}><option value="choose">A choice of four</option><option value="write">Written answers</option><option value="match">Two columns to match</option></select></label>
            <label>How many questions<input type="number" min={1} max={300} value={test.many || ''} onChange={e => setTest({ ...test, many: Math.min(300, Number(e.target.value)) })} /></label>
            <label>Versions<input type="number" min={1} max={6} value={test.versions || ''} onChange={e => setTest({ ...test, versions: Math.min(6, Number(e.target.value)) })} /></label>
          </div>
          <div className="tool-checks">
            <label><input type="checkbox" checked={test.turned} onChange={e => setTest({ ...test, turned: e.target.checked })} /> Ask for the question from the answer</label>
            <label><input type="checkbox" checked={test.answers} onChange={e => setTest({ ...test, answers: e.target.checked })} /> With the answers at the end</label>
          </div>
        </div>
        {pairs.length > 0 && <PrintView size={size} count={count} draw={draw} />}
      </div>
    </ToolSheet>
  )
}
