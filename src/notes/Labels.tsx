import { useEffect, useMemo, useRef, useState } from 'react'
import { Table, Tags } from 'lucide-react'
import { drawSheet, fill, fits, onSheets, ownSheet, saveLabels, SHEETS, type Look } from '../lib/labels'
import { readPeople, type People } from '../lib/mailMerge'
import { pickFiles } from '../lib/pdfTools'
import { KINDS } from '../lib/kinds'
import { many } from '../lib/counts'
import { addonProblem } from '../lib/addons'
import { ToolSheet } from './ToolSheet'

// Sticky labels, name badges and cards (lib/labels.ts): one label's words, from a list or the same on them all.
export default function LabelsSheet({ onClose }: { onClose(): void }) {
  const [list, setList] = useState<{ name: string; people: People } | null>(null)
  const [words, setWords] = useState('')
  const [chosen, setChosen] = useState(SHEETS[0].id)
  const [own, setOwn] = useState({ across: 3, down: 8, w: 70, h: 37 })
  const [look, setLook] = useState<Look>({ size: 11, bold: true, middle: false, lines: false })
  const [copies, setCopies] = useState(0)
  const [skip, setSkip] = useState(0)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null), box = useRef<HTMLTextAreaElement>(null)
  const sheet = useMemo(() => chosen === 'own' ? ownSheet(own.across, own.down, own.w, own.h) : SHEETS.find(s => s.id === chosen)!, [chosen, own])
  const good = fits(sheet), each = sheet.across * sheet.down
  const labels = useMemo(() => !words.trim() ? [] : list ? list.people.rows.map(row => fill(words, row)).filter(Boolean) : Array<string>(copies || each).fill(words.trim()), [words, list, copies, each])
  const pages = useMemo(() => good && labels.length ? onSheets(labels, sheet, skip) : [], [good, labels, sheet, skip])
  useEffect(() => { const canvas = view.current; if (!canvas || !good) return; const drawn = drawSheet(pages[0] ?? [], sheet, look, 0.3, true); canvas.width = drawn.width; canvas.height = drawn.height; canvas.getContext('2d')!.drawImage(drawn, 0, 0) }, [pages, sheet, look, good])
  const work = async (job: () => Promise<string>) => { setBusy(true); setSaid(''); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pick = () => work(async () => {
    const [file] = await pickFiles([...KINDS.sheet], 'Table')
    if (!file) return ''
    const people = await readPeople(file)
    if (!people.rows.length) throw new Error('This list has no rows under its first one, which names the columns.')
    setList({ name: file.name, people })
    if (!/\{[^{}]+\}/.test(words)) setWords(people.heads.slice(0, 4).map(head => `{${head}}`).join('\n'))
    return ''
  })
  const put = (head: string) => { const at = box.current?.selectionStart ?? words.length; setWords(`${words.slice(0, at)}{${head}}${words.slice(box.current?.selectionEnd ?? at)}`); box.current?.focus() }
  const save = () => work(async () => { const sheets = await saveLabels(labels, sheet, look, skip, (done, total) => setSaid(`Drawing sheet ${done} of ${total}…`)); return `Saved ${many(sheets, 'sheet')}. Print them at their own size (100%), and try one on plain paper first.` })
  const number = (key: keyof typeof own, label: string) => <label>{label}<input type="number" min={1} step={key === 'w' || key === 'h' ? 0.1 : 1} value={own[key] || ''} onChange={e => setOwn({ ...own, [key]: Number(e.target.value) })} /></label>
  return (
    <ToolSheet wide name="Labels, badges and cards" note="Addresses, name badges, jars, books: a sheet to print, from a list or the same on every one." said={said} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy} onClick={() => void pick()}><Table size={16} aria-hidden /> <span translate={list ? 'no' : undefined}>{list?.name ?? 'Fill in from a list'}</span></button>
      <button className="primary" disabled={busy || !pages.length} onClick={() => void save()}><Tags size={16} aria-hidden /> Save the sheets</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <textarea ref={box} aria-label="What each label says" placeholder="What each label says" value={words} onChange={e => setWords(e.target.value)} />
          {list && <div className="merge-names" translate="no">{list.people.heads.map(head => <button key={head} onClick={() => put(head)}>{`{${head}}`}</button>)}</div>}
          <div className="tool-row"><label>Labels<select value={chosen} onChange={e => { setChosen(e.target.value); setSkip(0); if (e.target.value === 'cards') setLook({ ...look, lines: true, middle: true }) }}>{SHEETS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="own">Another size</option></select></label></div>
          {chosen === 'own' && <div className="tool-row">{number('across', 'Labels across')}{number('down', 'Labels down')}{number('w', 'Width (mm)')}{number('h', 'Height (mm)')}</div>}
          {!good && <p className="menu-note" role="alert">Labels of this size do not fit on an A4 sheet.</p>}
          <div className="tool-row">
            <label>Size of the letters<input type="number" min={5} max={72} value={look.size} onChange={e => setLook({ ...look, size: Math.min(72, Math.max(5, Number(e.target.value) || 11)) })} /></label>
            {!list && <label>How many<input type="number" min={1} max={2000} placeholder={String(each)} value={copies || ''} onChange={e => setCopies(Math.min(2000, Math.max(0, Number(e.target.value) || 0)))} /></label>}
            <label>Already used on the first sheet<input type="number" min={0} max={each - 1} value={skip} onChange={e => setSkip(Math.min(each - 1, Math.max(0, Number(e.target.value) || 0)))} /></label>
          </div>
          <div className="tool-checks">
            <label><input type="checkbox" checked={look.bold} onChange={e => setLook({ ...look, bold: e.target.checked })} /> First line in bold</label>
            <label><input type="checkbox" checked={look.middle} onChange={e => setLook({ ...look, middle: e.target.checked })} /> In the middle</label>
            <label><input type="checkbox" checked={look.lines} onChange={e => setLook({ ...look, lines: e.target.checked })} /> With lines to cut along</label>
          </div>
        </div>
        <div className="labels-view"><canvas ref={view} aria-hidden />{pages.length > 0 && <small>{`${many(labels.length, 'label')}, on ${many(pages.length, 'sheet')}`}</small>}</div>
      </div>
    </ToolSheet>
  )
}
