import { useMemo, useState } from 'react'
import { Printer, Shuffle } from 'lucide-react'
import { makeSearch, searchDraw, type Hard } from '../lib/wordSearch'
import { paperHere, savePages, sizeOf } from '../lib/print'
import { usePref } from '../lib/prefs'
import { plainProblem } from '../lib/problems'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

const size = sizeOf(paperHere())
// A word search to print (lib/wordSearch.ts).
export default function WordSearch({ onClose }: { onClose(): void }) {
  const [text, setText] = usePref('word-search-words', '')
  const [title, setTitle] = usePref('word-search-title', '')
  const [hard, setHard] = usePref<Hard>('word-search-hard', 'slanted')
  const [mix, setMix] = useState(0)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const words = useMemo(() => text.split(/[\n,;]/).map(w => w.trim()).filter(Boolean).slice(0, 60), [text])
  const search = useMemo(() => words.length ? makeSearch(words, hard) : null, [words, hard, mix]) // eslint-disable-line react-hooks/exhaustive-deps
  const draw = useMemo(() => search?.hidden.length ? searchDraw(paperHere(), search, title) : null, [search, title])
  const save = async () => { setBusy(true); try { await savePages(title.trim() || 'Word search', size, 2, draw!); setSaid('Saved, with where the words are on the second page.') } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  return (
    <ToolSheet wide name="Word search" note="Your words hidden in a square of letters, to print." said={search?.left.length ? `No room was found for: ${search.left.join(', ')}` : said} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy || !draw} onClick={() => setMix(mix + 1)}><Shuffle size={16} aria-hidden /> Hide them again</button>
      <button className="primary" disabled={busy || !draw} onClick={() => void save()}><Printer size={16} aria-hidden /> Save to print</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <label className="tool-words">Words, one on each line<textarea translate="no" rows={9} value={text} onChange={e => { setText(e.target.value); setSaid('') }} /></label>
          <div className="tool-row"><label>Title<input value={title} onChange={e => setTitle(e.target.value)} /></label>
            <label>How they are hidden<select value={hard} onChange={e => setHard(e.target.value as Hard)}><option value="easy">Across and down</option><option value="slanted">Slanting too</option><option value="backwards">Backwards too</option></select></label></div>
        </div>
        {draw && <PrintView size={size} count={2} draw={draw} />}
      </div>
    </ToolSheet>
  )
}
