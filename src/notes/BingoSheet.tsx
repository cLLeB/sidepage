import { useMemo, useState } from 'react'
import { Printer, Shuffle } from 'lucide-react'
import { bingoDraw, callList, dealt, EACH, needed, type Bingo } from '../lib/bingo'
import { paperHere, savePages, sizeOf } from '../lib/print'
import { usePref } from '../lib/prefs'
import { plainProblem } from '../lib/problems'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

const size = sizeOf(paperHere())
// Bingo cards to print (lib/bingo.ts).
export default function BingoSheet({ onClose }: { onClose(): void }) {
  const [text, setText] = usePref('bingo-words', '')
  const [bingo, setBingo] = usePref<Bingo>('bingo', { title: '', what: 'words', side: 5, free: true, cards: 20 })
  const [mix, setMix] = useState(0)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const words = useMemo(() => [...new Set(text.split(/[\n,;]/).map(w => w.trim()).filter(Boolean))], [text]), need = needed(bingo), enough = bingo.what === 'numbers' || words.length >= need
  const cards = useMemo(() => enough ? dealt(words, bingo) : [], [enough, words, bingo.what, bingo.side, bingo.free, bingo.cards, mix]) // eslint-disable-line react-hooks/exhaustive-deps
  const calls = useMemo(() => callList(words, bingo), [words, bingo.what, bingo.side, mix]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = Math.ceil(cards.length / EACH) + 1, draw = useMemo(() => bingoDraw(paperHere(), bingo, cards, calls), [bingo, cards, calls])
  const save = async () => { setBusy(true); try { await savePages(bingo.title.trim() || 'Bingo', size, count, draw, setSaid); setSaid('Saved: two cards on each page, and the list to call on the last.') } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  return (
    <ToolSheet wide name="Bingo cards" note="From your own words or the numbers, no two alike, with a list to call." busy={busy} onClose={onClose}
      said={!enough ? `This size needs at least ${need} words; there are ${words.length}.` : cards.length < bingo.cards ? `Only ${cards.length} cards that differ can be made from these words.` : said} actions={<>
        <button className="soft" disabled={busy || !cards.length} onClick={() => setMix(mix + 1)}><Shuffle size={16} aria-hidden /> Mix them again</button>
        <button className="primary" disabled={busy || !cards.length} onClick={() => void save()}><Printer size={16} aria-hidden /> Save to print</button>
      </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <div className="tool-row">
            <label>Made from<select value={bingo.what} onChange={e => setBingo({ ...bingo, what: e.target.value as Bingo['what'] })}><option value="words">My words</option><option value="numbers">Numbers</option></select></label>
            <label>Size<select value={bingo.side} onChange={e => setBingo({ ...bingo, side: Number(e.target.value) as Bingo['side'] })}><option value={3}>3 × 3</option><option value={4}>4 × 4</option><option value={5}>5 × 5</option></select></label>
            <label>How many cards<input type="number" min={1} max={200} value={bingo.cards || ''} onChange={e => setBingo({ ...bingo, cards: Math.min(200, Number(e.target.value)) })} /></label>
          </div>
          {bingo.what === 'words' && <label className="tool-words">Words, one on each line<textarea translate="no" rows={8} value={text} onChange={e => { setText(e.target.value); setSaid('') }} /></label>}
          <div className="tool-row"><label>Title<input value={bingo.title} placeholder="BINGO" onChange={e => setBingo({ ...bingo, title: e.target.value })} /></label></div>
          {bingo.side !== 4 && <div className="tool-checks"><label><input type="checkbox" checked={bingo.free} onChange={e => setBingo({ ...bingo, free: e.target.checked })} /> The middle one is free</label></div>}
        </div>
        {cards.length > 0 && <PrintView size={size} count={count} draw={draw} />}
      </div>
    </ToolSheet>
  )
}
