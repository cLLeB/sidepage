import { useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import { GAPS, paperDraw, type PaperLook, type Ruling } from '../lib/ruling'
import { paperHere, savePages, sizeOf, type Paper } from '../lib/print'
import { usePref } from '../lib/prefs'
import { plainProblem } from '../lib/problems'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

// Paper to print and write on (lib/ruling.ts).
export default function PaperSheet({ onClose }: { onClose(): void }) {
  const [look, setLook] = usePref<PaperLook>('paper-look', { ruling: 'lines', gap: 8, colour: '#a9bbd4', margin: true, heading: '' })
  const [paper, setPaper] = usePref<Paper>('paper-size', paperHere())
  const [wide, setWide] = useState(false)
  const [pages, setPages] = useState(1)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const size = useMemo(() => sizeOf(paper, wide), [paper, wide]), draw = useMemo(() => paperDraw(size, look), [size, look])
  const save = async () => { setBusy(true); try { await savePages(look.heading.trim() || 'Paper', size, pages, draw, setSaid); setSaid('Saved. Print it at its own size (100%).') } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  return (
    <ToolSheet wide name="Paper to print" note="Lines, squares, dots, staves and more, for writing by hand." said={said} busy={busy} onClose={onClose} actions={<button className="primary" disabled={busy} onClick={() => void save()}><Printer size={16} aria-hidden /> Save to print</button>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <div className="tool-row">
            <label>Kind<select value={look.ruling} onChange={e => { const ruling = e.target.value as Ruling; setLook({ ...look, ruling, gap: GAPS[ruling] }) }}>
              <option value="lines">Lines</option><option value="squares">Squares</option><option value="dots">Dots</option><option value="graph">Graph paper</option><option value="iso">Triangles, for drawing solids</option><option value="writing">For learning to write</option><option value="music">Music staves</option><option value="cornell">Cornell notes</option><option value="tasks">A list to tick off</option>
            </select></label>
            <label>Space between them (mm)<input type="number" min={1} max={40} step={0.5} value={look.gap || ''} onChange={e => setLook({ ...look, gap: Number(e.target.value) })} /></label>
          </div>
          <div className="tool-row">
            <label>Paper<select value={paper} onChange={e => setPaper(e.target.value as Paper)}><option value="a4">A4</option><option value="letter">US Letter</option></select></label>
            <label>Colour<input type="color" value={look.colour} onChange={e => setLook({ ...look, colour: e.target.value })} /></label>
            <label>How many pages<input type="number" min={1} max={50} value={pages} onChange={e => setPages(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} /></label>
          </div>
          <div className="tool-row"><label>Heading<input value={look.heading} onChange={e => setLook({ ...look, heading: e.target.value })} /></label></div>
          <div className="tool-checks">
            <label><input type="checkbox" checked={wide} onChange={e => setWide(e.target.checked)} /> On its side</label>
            {look.ruling === 'lines' && <label><input type="checkbox" checked={look.margin} onChange={e => setLook({ ...look, margin: e.target.checked })} /> With a margin line</label>}
          </div>
        </div>
        <PrintView size={size} count={1} draw={draw} />
      </div>
    </ToolSheet>
  )
}
