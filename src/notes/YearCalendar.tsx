import { useMemo, useState } from 'react'
import { CalendarPlus, Printer } from 'lucide-react'
import { linesOfIcs, readDays, yearDraw, type Year } from '../lib/yearCalendar'
import { paperHere, savePages, sizeOf } from '../lib/print'
import { pickFiles } from '../lib/pdfTools'
import { usePref } from '../lib/prefs'
import { plainProblem } from '../lib/problems'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

// A calendar to print (lib/yearCalendar.ts).
export default function YearCalendar({ onClose }: { onClose(): void }) {
  const now = new Date()
  const [year, setYear] = usePref<Year>('year-calendar', { year: now.getFullYear() + (now.getMonth() > 9 ? 1 : 0), way: 'months', first: 1, weeks: false, days: '' })
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const { days, wrong } = useMemo(() => readDays(year.days), [year.days]), good = year.year >= 1900 && year.year <= 2200
  const size = useMemo(() => sizeOf(paperHere(), year.way === 'months'), [year.way]), draw = useMemo(() => yearDraw(size, good ? year : { ...year, year: 2000 }, days), [size, year, days, good])
  const count = year.way === 'months' ? 12 : 1
  const save = async () => { setBusy(true); try { await savePages(`Calendar ${year.year}`, size, count, draw, setSaid); setSaid('Saved.') } catch (error) { setSaid(plainProblem(error)) } setBusy(false) }
  const bring = async () => { try { const [file] = await pickFiles(['ics', 'ical'], 'Calendar'); if (!file) return; const found = linesOfIcs(await file.text()); if (!found.length) throw new Error('There are no days in this calendar.'); setYear({ ...year, days: [year.days.trim(), ...found].filter(Boolean).join('\n') }); setSaid('') } catch (error) { setSaid(plainProblem(error)) } }
  return (
    <ToolSheet wide name="A calendar to print" note="A month on each page, or the whole year on one, with your own days in it." said={said || (wrong.length ? `Not read as a day: ${wrong[0]}` : '')} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy} onClick={() => void bring()}><CalendarPlus size={16} aria-hidden /> Days from a calendar file</button>
      <button className="primary" disabled={busy || !good} onClick={() => void save()}><Printer size={16} aria-hidden /> Save to print</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <div className="tool-row">
            <label>Year<input type="number" min={1900} max={2200} value={year.year || ''} onChange={e => setYear({ ...year, year: Number(e.target.value) })} /></label>
            <label>Kind<select value={year.way} onChange={e => setYear({ ...year, way: e.target.value as Year['way'] })}><option value="months">A month on each page</option><option value="year">The year on one page</option></select></label>
            <label>The week begins on<select value={year.first} onChange={e => setYear({ ...year, first: Number(e.target.value) as 0 | 1 })}><option value={1}>Monday</option><option value={0}>Sunday</option></select></label>
          </div>
          <label className="tool-words">Your own days, one on each line<textarea translate="no" rows={6} placeholder={'6 March Independence Day\n2027-05-14 Biology exam'} value={year.days} onChange={e => setYear({ ...year, days: e.target.value })} /></label>
          {year.way === 'months' && <div className="tool-checks"><label><input type="checkbox" checked={year.weeks} onChange={e => setYear({ ...year, weeks: e.target.checked })} /> With the numbers of the weeks</label></div>}
        </div>
        <PrintView size={size} count={count} draw={draw} />
      </div>
    </ToolSheet>
  )
}
