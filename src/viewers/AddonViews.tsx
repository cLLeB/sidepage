import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { artOf, MediaTransport } from './Transport'
import { Search, ArrowRightLeft, AudioWaveform, Box, Camera, Captions, LocateFixed, Ruler, Play, Music, RotateCw, Square, ChartLine, ClipboardList, TableProperties, Copy, DatabaseZap, Download, PenLine, PictureInPicture2, Repeat, FileText, Gauge, Rewind, FastForward, StickyNote, ZoomIn, ZoomOut , WandSparkles , SlidersHorizontal , Tags as TagsIcon , LayoutGrid } from 'lucide-react'
import DOMPurify from 'dompurify'
import { Menu, Tool } from '../ui'
import { Aside, Spill, WithAside, useAsideOpen } from './Aside'
import { SqlPane } from './SqlPane'
import { PivotCard } from './Pivot'
import { uiLocale } from '../lib/language'
import { MODEL_WRITES, type Measures } from '../lib/modelSave'
import { ChangeSheet, TagsSheet } from './RecordingSheets'
import { canTag, type Change, type Tags } from '../lib/recordingChange'
import { SheetTidyCard } from './SheetTidy'
import { Editor } from './Editor'
import { SOUND_JOBS, VIDEO_JOBS, type Job } from '../lib/media'
import MarkdownBody from './MarkdownBody'
import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { keepWords } from '../lib/library'
import { decodeText, encodeText, textOf, UTF8 } from '../lib/encoding'
import { many } from '../lib/counts'
import type { Tidy } from '../lib/sheetTidy'
import { baseName, extensionOf, pickFile, saveFileAs, sendClip, sendQuote, tellPlace } from '../lib/platform'
import { openLink } from '../lib/links'

// Files of kinds only some readers have (3D models, spreadsheets, LaTeX, sheet music, molecules, audiobooks, videos,
// notebooks, circuit boards), each shown by an established open-source viewer fetched the first time it is needed
// (lib/addons.ts), so the app itself stays small.

import { KINDS } from '../lib/kinds'
const VIDEO_EXTENSIONS = KINDS.video

const panelColour = () => getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() || '#ffffff'
const rgb = (css: string) => {
  const probe = document.createElement('canvas').getContext('2d')!
  probe.fillStyle = css
  const hex = probe.fillStyle as string
  const n = parseInt(hex.slice(1), 16)
  return hex.startsWith('#') ? [n >> 16 & 255, n >> 8 & 255, n & 255] : [255, 255, 255]
}
const isDark = () => { const [r, g, b] = rgb(panelColour()); return r * 0.3 + g * 0.59 + b * 0.11 < 128 }

// A viewer's frame: its bar of tools, a message while the add-on comes, the shown content.
function Frame({ bar, state, children }: { bar?: React.ReactNode; state: string; children: React.ReactNode }) {
  return (
    <div className="viewer addon-viewer">
      {bar && <div className="viewer-bar">{bar}</div>}
      <div className="viewer-body addon-body">
        {state && <div className="viewer-message">{state}</div>}
        {children}
      </div>
    </div>
  )
}

// What search, the guide and Ask AI read of the file.
const remember = (book: string, parts: string[]) => {
  const kept = parts.map((text, i) => ({ place: `section=${i}`, text })).filter(part => part.text.trim())
  if (kept.length) void keepWords(book, kept)
}

// ── 3D and CAD models: Online3DViewer (kovacsv/Online3DViewer, MIT) ──
type O3D = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export function ModelView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<O3D | null>(null)
  const [state, setState] = useState('Fetching the 3D viewer…')
  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null
    void addon<O3D>(fromNpm('online-3d-viewer@0.18.0')).then(OV => {
      if (gone || !host.current) return
      setState('Opening the model…')
      const [r, g, b] = rgb(panelColour())
      const made = new OV.EmbeddedViewer(host.current, {
        backgroundColor: new OV.RGBAColor(r, g, b, 255),
        defaultColor: new OV.RGBColor(isDark() ? 190 : 200, isDark() ? 195 : 200, isDark() ? 205 : 200),
        edgeSettings: new OV.EdgeSettings(false, new OV.RGBColor(0, 0, 0), 1),
        onModelLoaded: () => setState(''),
        onModelLoadFailed: () => setState('This model could not be opened. Some formats need their textures or companion files beside them.'),
      })
      viewer.current = made
      made.LoadModelFromFileList([file])
      watch = new ResizeObserver(() => made.Resize())
      watch.observe(host.current)
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true; watch?.disconnect(); viewer.current?.Destroy?.(); viewer.current = null }
  }, [file])
  const snap = () => {
    const inner = viewer.current?.GetViewer?.()
    const box = host.current?.getBoundingClientRect()
    if (!inner || !box) return
    const image = inner.GetImageAsDataUrl(Math.round(box.width * 2), Math.round(box.height * 2), false)
    sendClip({ image, source: baseName(file.name), book: file.name, place: '' })
  }
  const fit = () => { const inner = viewer.current?.GetViewer?.(); inner?.FitSphereToWindow?.(inner.GetBoundingSphere(() => true), true) }
  // The edges drawn as lines, as a CAD program shows a part; and the view saved as a picture.
  const [edges, setEdges] = useState(false)
  const toggleEdges = () => void addon<O3D>(fromNpm('online-3d-viewer@0.18.0')).then(OV => {
    viewer.current?.GetViewer?.().SetEdgeSettings?.(new OV.EdgeSettings(!edges, new OV.RGBColor(isDark() ? 220 : 30, isDark() ? 220 : 30, isDark() ? 220 : 30), 1))
    setEdges(!edges)
  })
  // The model itself in another format, and how big it is (lib/modelSave.ts).
  const [measures, setMeasures] = useState<Measures | null>(null)
  const measure = () => { const model = viewer.current?.GetModel?.(); if (model) void import('../lib/modelSave').then(({ measureModel }) => measureModel(model)).then(setMeasures, error => setState(addonProblem(error))) }
  const saveAs = (ext: Parameters<typeof import('../lib/modelSave').saveModel>[2]) => { const model = viewer.current?.GetModel?.(); if (model) void import('../lib/modelSave').then(({ saveModel }) => saveModel(model, file.name, ext)).catch(error => setSaveSaid(addonProblem(error))) }
  const [saveSaid, setSaveSaid] = useState('')
  const count = (n: number, digits = 2) => n.toLocaleString(uiLocale(), { maximumFractionDigits: n >= 100 ? 0 : digits })
  const savePicture = () => {
    const inner = viewer.current?.GetViewer?.(), box = host.current?.getBoundingClientRect()
    if (!inner || !box) return
    const data = inner.GetImageAsDataUrl(Math.round(box.width * 2), Math.round(box.height * 2), false) as string
    void fetch(data).then(r => r.arrayBuffer()).then(bytes => saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(bytes)))
  }
  return (
    <Frame state={state} bar={<>
      <Tool quiet icon={Gauge} label="Fit" hint="Fit the whole model in view" onClick={fit} />
      <Tool quiet icon={Box} label="Edges" hint="Draw the model's edges as lines" on={edges} onClick={toggleEdges} />
      {!state && <Tool quiet icon={Ruler} label="Measures" hint="How big the model is, and whether it is closed, as a printer needs" on={!!measures} onClick={() => measures ? setMeasures(null) : measure()} />}
      {!state && <Menu icon={Download} label="Save as" quiet>
        <div className="picture-menu">
          <button onClick={savePicture}><Camera size={16} />This view as a picture</button>
          {MODEL_WRITES.filter(w => w.ext !== extensionOf(file.name)).map(w => <button key={w.ext} onClick={() => saveAs(w.ext)}><Download size={16} />{w.name}</button>)}
          {saveSaid && <p className="menu-note" role="status">{saveSaid}</p>}
        </div>
      </Menu>}
      <Tool quiet icon={Camera} label="Picture into notes" hint="Put this view of the model into your notes" onClick={snap} />
    </>}>
      <div ref={host} className="addon-fill" />
      {measures && <dl className="model-measures">
        <div><dt>Size</dt><dd translate="no">{measures.size.map(n => count(n)).join(' × ')} {measures.unit}</dd></div>
        <div><dt>Triangles</dt><dd translate="no">{count(measures.triangles)}</dd></div>
        <div><dt>Surface</dt><dd translate="no">{measures.surface === null ? '—' : `${count(measures.surface)} ${measures.unit && `${measures.unit}²`}`}</dd></div>
        <div><dt>Volume</dt><dd translate={measures.volume === null ? undefined : 'no'}>{measures.volume === null ? 'None: it is not closed' : `${count(measures.volume)} ${measures.unit && `${measures.unit}³`}`}</dd></div>
        {!measures.unit && <p className="menu-note">The file does not say its unit. For 3D printing it is nearly always the millimetre.</p>}
      </dl>}
    </Frame>
  )
}

// A PRN file (Lotus 1-2-3, Excel "formatted text") lines its columns up with spaces. Its columns are cut where every
// line is blank at the same place, as a spreadsheet program imports it; numbers stay numbers.
function fixedWidth(XLSX: O3D, text: string) {
  const lines = text.replace(/\r/g, '').split('\n').filter(line => line.trim())
  const width = Math.max(0, ...lines.map(line => line.length))
  const blank = Array.from({ length: width }, (_, i) => lines.every(line => i >= line.length || line[i] === ' '))
  const cuts: [number, number][] = []
  for (let i = 0; i < width; i++) if (!blank[i] && (i === 0 || blank[i - 1])) { let end = i; while (end < width && !blank[end]) end++; cuts.push([i, end]) }
  const rows = lines.map(line => cuts.map(([a, b]) => { const cell = line.slice(a, b).trim(); return cell !== '' && !isNaN(Number(cell)) ? Number(cell) : cell }))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Sheet1')
  return book
}

// ── Spreadsheets: SheetJS (MIT/Apache-2.0) ──
// A sheet drawn as a spreadsheet program draws it: letters along the top, numbers down the side, and empty cells to
// the edges of the window, each cell knowing its address (data-a) for the formula bar.
function asGrid(XLSX: O3D, sheet: O3D): string {
  const table = new DOMParser().parseFromString(XLSX.utils.sheet_to_html(sheet, { header: '', footer: '' }), 'text/html').querySelector('table')
  if (!table) return ''
  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:A1')
  const rows = [...table.querySelectorAll('tr')]
  const used = range.e.c - range.s.c + 1
  const columns = Math.max(used, 14)
  const covered = new Map<number, number>()
  rows.forEach((row, r) => {
    let column = 0
    for (const cell of [...row.querySelectorAll('td')]) {
      while ((covered.get(column) ?? 0) > r) column++
      cell.setAttribute('data-a', XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + column }))
      const span = Number(cell.getAttribute('colspan') ?? 1)
      const down = Number(cell.getAttribute('rowspan') ?? 1)
      if (down > 1) for (let c = column; c < column + span; c++) covered.set(c, r + down)
      column += span
    }
    for (let c = used; c < columns; c++) row.insertAdjacentHTML('beforeend', `<td data-a="${XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c })}"></td>`)
    row.insertAdjacentHTML('afterbegin', `<th class="grid-number" contenteditable="false">${range.s.r + r + 1}</th>`)
  })
  const body = table.querySelector('tbody') ?? table
  for (let r = rows.length; r < Math.max(rows.length, 40); r++) {
    body.insertAdjacentHTML('beforeend', `<tr><th class="grid-number" contenteditable="false">${range.s.r + r + 1}</th>${Array.from({ length: columns }, (_, c) => `<td data-a="${XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c })}"></td>`).join('')}</tr>`)
  }
  body.insertAdjacentHTML('afterbegin', `<tr class="grid-letters" contenteditable="false"><th class="grid-corner"></th>${Array.from({ length: columns }, (_, c) => `<th>${XLSX.utils.encode_col(range.s.c + c)}</th>`).join('')}</tr>`)
  return table.outerHTML
}

export function SheetView({ file }: { file: File }) {
  // Excel's own fonts (Calibri, Cambria…), shared with every other office viewer (lib/officeFonts.ts).
  useEffect(() => { void import('../lib/officeFonts').then(m => m.installOfficeFonts()) }, [])
  const [state, setState] = useState('Fetching the spreadsheet reader…')
  const [names, setNames] = useState<string[]>([])
  const [shown, setShown] = useState(0)
  const [html, setHtml] = useState('')
  // Numbers '09 kept its sheets in a form no reader here knows: the preview it saved inside is shown instead.
  const [olderNumbers, setOlderNumbers] = useState(false)
  const book = useRef<O3D | null>(null)
  const written = useRef(UTF8)
  const lib = useRef<O3D | null>(null)
  useEffect(() => {
    let gone = false
    void addon<O3D>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs').then(async XLSX => {
      if (gone) return
      lib.current = XLSX
      const ext = extensionOf(file.name)
      // A table written as text by an older Excel keeps its accents, and is saved back the way it came (lib/encoding.ts).
      const plain = async () => { const { text, form } = decodeText(new Uint8Array(await file.arrayBuffer())); written.current = form; return text }
      const read = ext === 'csv' || ext === 'tsv'
        ? XLSX.read(await plain(), { type: 'string', FS: ext === 'tsv' ? '\t' : undefined })
        : ext === 'prn' ? fixedWidth(XLSX, await plain())
        : XLSX.read(await file.arrayBuffer(), { cellDates: true, sheetStubs: true })
      if (!read.SheetNames.length) throw new Error('This spreadsheet could not be read.')
      // A date an old program wrote badly (dBase, Lotus) is left empty rather than stopping the whole sheet.
      for (const name of read.SheetNames) for (const at of Object.keys(read.Sheets[name])) { const cell = read.Sheets[name][at]; if (at[0] !== '!' && cell?.v instanceof Date && Number.isNaN(cell.v.getTime())) Object.assign(cell, { t: 's', v: '', w: '' }) }
      // Stubs are asked for so that a formula saved without its answer is not dropped; other empty cells are.
      for (const name of read.SheetNames) for (const at of Object.keys(read.Sheets[name])) if (at[0] !== '!' && read.Sheets[name][at].t === 'z' && !read.Sheets[name][at].f) delete read.Sheets[name][at]
      const { calculate, unanswered } = await import('../lib/sheetMath')
      if (unanswered(read)) { setState('Working out the formulas…'); await calculate(XLSX, read).catch(() => { /* Offline: shown without them. */ }) }
      if (gone) return
      book.current = read
      setNames(read.SheetNames)
      setShown(0)
      setState('')
      remember(file.name, read.SheetNames.map((name: string) => `${name}\n${XLSX.utils.sheet_to_csv(read.Sheets[name])}`))
    }).catch(error => { if (/NUMBERS 09/.test(String(error))) setOlderNumbers(true); else setState(addonProblem(error)) })
    return () => { gone = true }
  }, [file])
  // How many times the sheet has been worked out again: each draws it anew.
  const [worked, setWorked] = useState(0)
  useEffect(() => {
    const XLSX = lib.current, read = book.current
    if (!XLSX || !read || !names[shown]) return
    setHtml(DOMPurify.sanitize(asGrid(XLSX, read.Sheets[names[shown]])))
    setPicked(null)
  }, [names, shown, worked])
  // As in any spreadsheet program, a cell is always chosen: the first one, until another is clicked.
  const wrote = useRef(new Map<string, string>())
  useEffect(() => {
    const cells = [...(sheetHost.current?.querySelectorAll<HTMLElement>('td[data-a]') ?? [])]
    wrote.current = new Map(cells.map(cell => [cell.dataset.a!, cell.textContent ?? '']))
    if (cells[0]) pick(cells[0])
  }, [html]) // eslint-disable-line react-hooks/exhaustive-deps
  // The cell last clicked, shown in the formula bar as a spreadsheet program does: its address, then its formula or
  // its value.
  const [picked, setPicked] = useState<{ address: string; content: string } | null>(null)
  const pick = (target: EventTarget) => {
    const cell = (target as HTMLElement).closest?.('td[data-a]') as HTMLElement | null
    const XLSX = lib.current, read = book.current
    if (!cell || !XLSX || !read) return
    sheetHost.current?.querySelectorAll('td.picked').forEach(other => other.classList.remove('picked'))
    cell.classList.add('picked')
    const address = cell.dataset.a!
    const held = read.Sheets[names[shown]]?.[address]
    setPicked({ address, content: held?.f ? `=${held.f}` : held?.w ?? (held?.v != null ? String(held.v) : cell.textContent ?? '') })
  }
  // A stretch of cells, as in Excel: dragged across, or from the chosen cell to one clicked with Shift, or moved with
  // the arrow keys (Shift to stretch); its sum, average and count at the foot; Ctrl+C copies it to paste as cells.
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  // Where a drag across the cells began, while it goes on.
  const dragging = useRef('')
  const [said, setSaid] = useState('')
  const bounds = (r: { from: string; to: string }) => {
    const XLSX = lib.current!
    const a = XLSX.utils.decode_cell(r.from), b = XLSX.utils.decode_cell(r.to)
    return { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) }
  }
  useEffect(() => {
    const host = sheetHost.current, XLSX = lib.current
    if (!host || !XLSX) return
    host.querySelectorAll('td.in-range').forEach(cell => cell.classList.remove('in-range'))
    if (!range || range.from === range.to) return
    const { r0, r1, c0, c1 } = bounds(range)
    for (const cell of host.querySelectorAll<HTMLElement>('td[data-a]')) {
      const { r, c } = XLSX.utils.decode_cell(cell.dataset.a!)
      if (r >= r0 && r <= r1 && c >= c0 && c <= c1) cell.classList.add('in-range')
    }
  }, [range, html]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setRange(null), [html])
  // Sorting and filtering from a column's letter, as Excel's AutoFilter does: A to Z, Z to A, or only the rows whose
  // value is ticked. Only the view changes (formulas and the file stay as they are); a first row of names stays on top.
  const [view, setView] = useState<{ sort?: { column: string; down: boolean }; only: Record<string, string[]> }>({ only: {} })
  const [columnMenu, setColumnMenu] = useState<{ column: string; x: number; y: number; values: string[]; wanted: string } | null>(null)
  useEffect(() => { setView({ only: {} }); setColumnMenu(null) }, [shown, names])
  const dataRows = () => {
    const host = sheetHost.current, XLSX = lib.current, read = book.current
    if (!host || !XLSX || !read) return null
    const ref = XLSX.utils.decode_range(read.Sheets[names[shown]]?.['!ref'] ?? 'A1:A1')
    const rows = [...host.querySelectorAll<HTMLTableRowElement>('tr:not(.grid-letters)')]
    const numberOf = (row: HTMLTableRowElement) => Number(row.querySelector('th.grid-number')?.textContent) - 1
    const inData = rows.filter(row => numberOf(row) <= ref.e.r)
    // A first row of words above a column of numbers or other words is the names of the columns.
    const first = inData[0]
    const header = inData.length > 1 && [...(first?.querySelectorAll('td') ?? [])].some(cell => cell.textContent?.trim()) && [...(first?.querySelectorAll('td') ?? [])].every(cell => !cell.textContent?.trim() || isNaN(Number(cell.textContent.trim().replace(/,/g, ''))))
    return { rows: header ? inData.slice(1) : inData, all: rows, numberOf, ref }
  }
  const valueIn = (row: HTMLTableRowElement, column: string, numberOf: (row: HTMLTableRowElement) => number) =>
    row.querySelector<HTMLElement>(`td[data-a="${column}${numberOf(row) + 1}"]`)?.textContent?.trim() ?? ''
  useEffect(() => {
    const found = dataRows()
    if (!found) return
    const { rows, numberOf, all, ref } = found
    const body = rows[0]?.parentElement
    if (!body) return
    const sorted = [...rows].sort((a, b) => numberOf(a) - numberOf(b))
    if (view.sort) {
      const { column, down } = view.sort
      const key = (row: HTMLTableRowElement) => { const text = valueIn(row, column, numberOf); const n = Number(text.replace(/[,\s%$€£]/g, '')); return { text, n: text && !isNaN(n) ? n : null } }
      sorted.sort((a, b) => {
        const x = key(a), y = key(b)
        // Empty cells go last either way, as in Excel.
        if (!x.text || !y.text) return !x.text && !y.text ? 0 : !x.text ? 1 : -1
        const by = x.n !== null && y.n !== null ? x.n - y.n : x.n !== null ? -1 : y.n !== null ? 1 : x.text.localeCompare(y.text, undefined, { numeric: true, sensitivity: 'base' })
        return down ? -by : by
      })
    }
    // The empty rows drawn below the data never move: the data goes back in above them.
    const anchor = all.find(row => numberOf(row) > ref.e.r) ?? null
    for (const row of sorted) body.insertBefore(row, anchor)
    for (const row of rows) row.hidden = Object.entries(view.only).some(([column, keep]) => !keep.includes(valueIn(row, column, numberOf)))
    const host = sheetHost.current
    host?.querySelectorAll('.grid-letters th[data-column]').forEach(th => {
      const column = (th as HTMLElement).dataset.column!
      th.classList.toggle('sorted', view.sort?.column === column)
      th.classList.toggle('down', !!view.sort?.down && view.sort?.column === column)
      th.classList.toggle('filtered', !!view.only[column])
    })
  }, [view, html]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    sheetHost.current?.querySelectorAll<HTMLElement>('.grid-letters th:not(.grid-corner)').forEach(th => { th.dataset.column = th.textContent ?? ''; th.title = 'Sort or filter by this column' })
  }, [html])
  // Worked out as the foot is drawn (after the sheet itself is known).
  const rowsShown = () => { if (!Object.keys(view.only).length) return null; const found = dataRows(); return found ? { shown: found.rows.filter(row => !Object.entries(view.only).some(([column, keep]) => !keep.includes(valueIn(row, column, found.numberOf)))).length, of: found.rows.length } : null }
  const openColumn = (th: HTMLElement) => {
    const found = dataRows()
    if (!found) return
    const column = th.dataset.column!
    const values = [...new Set(found.rows.map(row => valueIn(row, column, found.numberOf)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 1000)
    const box = th.getBoundingClientRect()
    setColumnMenu({ column, x: Math.min(box.left, innerWidth - 270), y: box.bottom + 4, values, wanted: '' })
  }
  const tally = (() => {
    const XLSX = lib.current, read = book.current
    if (!range || range.from === range.to || !XLSX || !read) return null
    const { r0, r1, c0, c1 } = bounds(range)
    const sheet = read.Sheets[names[shown]] ?? {}
    let count = 0, numbers = 0, sum = 0, least = Infinity, most = -Infinity
    for (let r = r0; r <= r1 && r - r0 < 5000; r++) for (let c = c0; c <= c1; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })]
      if (!cell || cell.v === '' || cell.v == null) continue
      count++
      if (typeof cell.v === 'number') { numbers++; sum += cell.v; least = Math.min(least, cell.v); most = Math.max(most, cell.v) }
    }
    const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 4 })
    return { address: `${XLSX.utils.encode_cell({ r: r0, c: c0 })}:${XLSX.utils.encode_cell({ r: r1, c: c1 })}`, size: `${r1 - r0 + 1}R × ${c1 - c0 + 1}C`, count,
      sums: numbers ? [`Average ${fmt(sum / numbers)}`, `Count ${count}`, `Sum ${fmt(sum)}`, ...(numbers > 1 ? [`Min ${fmt(least)}`, `Max ${fmt(most)}`] : [])] : [`Count ${count}`] }
  })()
  const cellAt = (address: string) => sheetHost.current?.querySelector<HTMLElement>(`td[data-a="${address}"]`)
  const press = (e: React.PointerEvent) => {
    const letter = (e.target as HTMLElement).closest?.('.grid-letters th[data-column]') as HTMLElement | null
    if (letter && e.button === 0) { e.preventDefault(); openColumn(letter); return }
    if (editingCells || e.button !== 0) return
    const cell = (e.target as HTMLElement).closest?.('td[data-a]') as HTMLElement | null
    if (!cell) return
    sheetHost.current?.focus({ preventScroll: true })
    if (e.shiftKey && picked) { e.preventDefault(); setRange({ from: range?.from ?? picked.address, to: cell.dataset.a! }); return }
    pick(cell)
    setRange({ from: cell.dataset.a!, to: cell.dataset.a! })
    dragging.current = cell.dataset.a!
    const up = () => { dragging.current = ''; removeEventListener('pointerup', up) }
    addEventListener('pointerup', up)
  }
  const over = (e: React.PointerEvent) => {
    if (!dragging.current || editingCells) return
    const cell = (e.target as HTMLElement).closest?.('td[data-a]') as HTMLElement | null
    if (cell) { e.preventDefault(); window.getSelection()?.removeAllRanges(); setRange({ from: dragging.current, to: cell.dataset.a! }) }
  }
  // Find and replace, as Excel's Ctrl+F and Ctrl+H: every cell holding the words lit, Enter going from one to the next,
  // and Replace all changing the cells that hold values (a formula is left as it is).
  const [finding, setFinding] = useState<{ find: string; replace: string; replacing: boolean; at: number } | null>(null)
  const matches = (() => {
    const XLSX = lib.current, read = book.current
    if (!finding?.find || !XLSX || !read) return []
    const sheet = read.Sheets[names[shown]] ?? {}
    const wanted = finding.find.toLowerCase()
    return Object.keys(sheet).filter(at => at[0] !== '!' && String(sheet[at]?.w ?? sheet[at]?.v ?? '').toLowerCase().includes(wanted))
      .sort((a, b) => { const x = XLSX.utils.decode_cell(a), y = XLSX.utils.decode_cell(b); return x.r - y.r || x.c - y.c })
  })()
  useEffect(() => {
    const host = sheetHost.current
    if (!host) return
    host.querySelectorAll('td.found').forEach(cell => cell.classList.remove('found'))
    for (const at of matches) cellAt(at)?.classList.add('found')
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const findNext = (back = false) => {
    if (!finding || !matches.length) return
    const at = (finding.at + (back ? -1 : 1) + matches.length) % matches.length
    const cell = cellAt(matches[at])
    if (cell) { pick(cell); setRange({ from: matches[at], to: matches[at] }); cell.scrollIntoView({ block: 'center', inline: 'nearest' }) }
    setFinding({ ...finding, at })
  }
  const replaceAll = async () => {
    const XLSX = lib.current, read = book.current
    if (!finding?.find || !XLSX || !read) return
    const sheet = read.Sheets[names[shown]] ?? {}
    const { typeInto, calculate } = await import('../lib/sheetMath')
    const pattern = new RegExp(finding.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    let changed = 0
    for (const at of matches) {
      const cell = sheet[at]
      if (!cell || cell.f) continue
      typeInto(XLSX, sheet, at, String(cell.w ?? cell.v ?? '').replace(pattern, () => finding.replace), ['csv', 'tsv'].includes(extensionOf(file.name)))
      changed++
    }
    if (changed && read.SheetNames.some((name: string) => Object.values(read.Sheets[name]).some(c => (c as O3D)?.f))) await calculate(XLSX, read).catch(() => {})
    setWorked(n => n + 1)
    setSaid(changed ? `Replaced in ${changed} ${changed === 1 ? 'cell' : 'cells'}: Save as keeps it` : 'Only formulas hold those words: they are left as they are'); setTimeout(() => setSaid(''), 4000)
  }
  const sheetKeys = (e: React.KeyboardEvent) => {
    const XLSX = lib.current, read = book.current
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h') && !editingCells) { e.preventDefault(); e.stopPropagation(); setFinding({ find: finding?.find ?? '', replace: finding?.replace ?? '', replacing: e.key.toLowerCase() === 'h', at: -1 }); return }
    if (editingCells || !XLSX || !read || !picked) return
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && e.key.toLowerCase() === 'c') {
      e.preventDefault()
      const { r0, r1, c0, c1 } = bounds(range ?? { from: picked.address, to: picked.address })
      const sheet = read.Sheets[names[shown]] ?? {}
      const rows: string[] = []
      for (let r = r0; r <= r1; r++) { const row: string[] = []; for (let c = c0; c <= c1; c++) { const cell = sheet[XLSX.utils.encode_cell({ r, c })]; row.push(String(cell?.w ?? cell?.v ?? '').replace(/[\t\n]/g, ' ')) } rows.push(row.join('\t')) }
      void navigator.clipboard?.writeText(rows.join('\n'))
      setSaid(`Copied ${range && range.from !== range.to ? tally?.size ?? '' : picked.address}: paste it into any spreadsheet`); setTimeout(() => setSaid(''), 2500)
      return
    }
    if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); const ref = XLSX.utils.decode_range(read.Sheets[names[shown]]?.['!ref'] ?? 'A1:A1'); setRange({ from: XLSX.utils.encode_cell(ref.s), to: XLSX.utils.encode_cell(ref.e) }); return }
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [e.shiftKey ? -1 : 1, 0], Tab: [0, e.shiftKey ? -1 : 1] }
    const move = step[e.key]
    if (!move) return
    e.preventDefault()
    const stretch = e.shiftKey && e.key.startsWith('Arrow')
    const from = XLSX.utils.decode_cell(stretch ? (range?.to ?? picked.address) : picked.address)
    const to = XLSX.utils.encode_cell({ r: Math.max(0, from.r + move[0]), c: Math.max(0, from.c + move[1]) })
    const cell = cellAt(to)
    if (!cell) return
    cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (stretch) setRange({ from: range?.from ?? picked.address, to })
    else { pick(cell); setRange({ from: to, to }) }
  }
  // The shown sheet into the notes as a table.
  const intoNotes = () => {
    const XLSX = lib.current, read = book.current
    if (!XLSX || !read) return
    const rows: string[][] = XLSX.utils.sheet_to_json(read.Sheets[names[shown]], { header: 1, raw: false, blankrows: false })
    if (!rows.length) return
    const width = Math.max(...rows.map(row => row.length))
    const cell = (value: unknown) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
    const line = (row: string[]) => `| ${Array.from({ length: width }, (_, i) => cell(row[i])).join(' | ')} |`
    const text = [line(rows[0]), `| ${Array(width).fill('---').join(' | ')} |`, ...rows.slice(1, 200).map(line)].join('\n')
    sendQuote({ text, source: baseName(file.name), table: true })
  }
  // A chart of the shown sheet (Vega-Lite): the first column along the bottom, each column of numbers as a line.
  const chartHost = useRef<HTMLDivElement>(null)
  const [charted, setCharted] = useState(false)
  const chart = async () => {
    const XLSX = lib.current, read = book.current
    if (!XLSX || !read) return
    const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(read.Sheets[names[shown]], { raw: true, defval: null })
    const keys = Object.keys(rows[0] ?? {})
    const numeric = keys.slice(1).filter(key => rows.some(row => typeof row[key] === 'number'))
    if (!keys.length || !numeric.length) { setState('This sheet has no column of numbers to chart.'); setTimeout(() => setState(''), 4000); return }
    const values = rows.slice(0, 500).flatMap(row => numeric.map(key => ({ x: row[keys[0]], series: key, y: row[key] })))
    const ordinal = rows.some(row => typeof row[keys[0]] !== 'number')
    setCharted(true)
    try {
      const { default: embed } = await addon<{ default: (el: HTMLElement, spec: unknown, options: Record<string, unknown>) => Promise<unknown> }>(fromNpm('vega-embed@7.5.0'))
      await embed(chartHost.current!, {
        width: 'container', height: 260, data: { values }, mark: { type: numeric.length === 1 && ordinal && rows.length <= 40 ? 'bar' : 'line', point: rows.length <= 60 },
        encoding: { x: { field: 'x', type: ordinal ? 'ordinal' : 'quantitative', title: keys[0] }, y: { field: 'y', type: 'quantitative', title: numeric.length === 1 ? numeric[0] : '' }, color: { field: 'series', type: 'nominal', title: '' } },
      }, { actions: { export: true, source: false, compiled: false, editor: false }, theme: isDark() ? 'dark' : undefined, renderer: 'svg' })
    } catch (error) { setState(addonProblem(error)) }
  }
  // The sheet summed up by one or two of its columns (viewers/Pivot.tsx).
  const [pivoting, setPivoting] = useState(false)
  const pivotOf = useMemo(() => {
    const XLSX = lib.current, sheet = pivoting ? book.current?.Sheets[names[shown]] : null
    if (!XLSX || !sheet) return null
    const all = (raw: boolean) => XLSX.utils.sheet_to_json(sheet, { header: 1, raw, blankrows: true, defval: '' })
    return { words: all(false) as string[][], values: all(true) as unknown[][] }
  }, [pivoting, names, shown, worked]) // eslint-disable-line react-hooks/exhaustive-deps
  // The sheet put in order (lib/sheetTidy.ts): each step can be taken back.
  const [tidying, setTidying] = useState(false)
  const [tidied, setTidied] = useState('')
  const before = useRef<{ name: string; sheet: O3D }[]>([])
  const tidyHeads = () => { const XLSX = lib.current, sheet = book.current?.Sheets[names[shown]]; if (!XLSX || !sheet) return ['A']; const ref = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:A1'); return Array.from({ length: ref.e.c + 1 }, (_, c) => { const col = XLSX.utils.encode_col(c), cell = sheet[`${col}1`], head = String(cell?.w ?? cell?.v ?? '').trim(); return head ? `${col} · ${head.slice(0, 40)}` : col }) }
  const tidy = async (how: Tidy, column: number, at: string) => {
    await keepEdits()
    const XLSX = lib.current, read = book.current, name = names[shown]
    if (!XLSX || !read) return
    const { tidySheet } = await import('../lib/sheetTidy')
    const old = read.Sheets[name], { sheet, changed } = tidySheet(XLSX, old, how, column, at)
    if (changed) { before.current.push({ name, sheet: old }); read.Sheets[name] = sheet; setWorked(n => n + 1) }
    setTidied(!changed ? 'Nothing here needed it.' : how === 'turn' ? 'Rows and columns turned.' : how === 'repeats' ? `${many(changed, 'row')} taken out.` : how === 'empty' ? `${changed} empty rows and columns taken out.` : how === 'split' ? `${many(changed, 'cell')} split.` : `${many(changed, 'cell')} changed.`)
  }
  const untidy = () => { const last = before.current.pop(); if (!last || !book.current) return; book.current.Sheets[last.name] = last.sheet; setTidied(''); setWorked(n => n + 1) }
  const chartIntoNotes = async () => {
    const svg = chartHost.current?.querySelector('svg')
    if (!svg) return
    const box = svg.getBoundingClientRect()
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = box.width * 2; canvas.height = box.height * 2
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = panelColour(); ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    sendClip({ image: canvas.toDataURL('image/png'), source: baseName(file.name), book: file.name, place: '' })
  }
  // Cells changed in place, as in a spreadsheet program: typed into, then kept in the workbook (and so in what is
  // saved, charted or asked in SQL).
  const sheetHost = useRef<HTMLDivElement>(null)
  const [editingCells, setEditingCells] = useState(false)
  // Only the cells that were changed are written: every other keeps its formula and its kind. Then whatever rests on them
  // is worked out again.
  const keepEdits = async () => {
    const XLSX = lib.current, read = book.current
    if (!XLSX || !read || !editingCells) return
    const changed = [...(sheetHost.current?.querySelectorAll<HTMLElement>('td[data-a]') ?? [])]
      .filter(cell => (cell.textContent ?? '') !== (wrote.current.get(cell.dataset.a!) ?? ''))
    if (!changed.length) return
    const { calculate, typeInto } = await import('../lib/sheetMath')
    const plainText = ['csv', 'tsv'].includes(extensionOf(file.name))
    for (const cell of changed) typeInto(XLSX, read.Sheets[names[shown]], cell.dataset.a!, cell.textContent ?? '', plainText)
    if (!plainText && read.SheetNames.some((name: string) => Object.values(read.Sheets[name]).some(cell => (cell as O3D)?.f))) {
      try { await calculate(XLSX, read) } catch (error) { setState(`The formulas could not be worked out. ${addonProblem(error)}`); setTimeout(() => setState(''), 5000) }
    }
    setWorked(n => n + 1)
  }
  // On a computer, a workbook Sidepage can write in its own kind is saved back into the file it came from.
  const [canSaveHere, setCanSaveHere] = useState(false)
  useEffect(() => { void import('../lib/disk').then(({ canSaveBack }) => setCanSaveHere(canSaveBack(file.name) && ['xlsx', 'xlsm', 'ods', 'csv', 'tsv', 'xls'].includes(extensionOf(file.name)))) }, [file])
  useEffect(() => { const host = sheetHost.current; if (host) host.contentEditable = editingCells ? 'true' : 'false' }, [editingCells, html])
  // SQL over the shown sheet (DuckDB), in a second surface kept away until asked for. A CSV is read where it lies.
  const [asking, setAsking] = useAsideOpen('sheet-sql', false)
  useEffect(() => { const show = () => setAsking(true); addEventListener('sidepage:sheet-sql', show); return () => removeEventListener('sidepage:sheet-sql', show) }) // eslint-disable-line react-hooks/exhaustive-deps
  const sheetCsv = asking && lib.current && book.current && names[shown] && !['csv', 'tsv'].includes(extensionOf(file.name))
    ? lib.current.utils.sheet_to_csv(book.current.Sheets[names[shown]]) as string : undefined
  const source = ['csv', 'tsv'].includes(extensionOf(file.name)) ? { name: file.name, file } : { name: `${baseName(file.name)} ${names[shown] ?? ''}.csv`, text: sheetCsv }
  if (olderNumbers) return <Suspense fallback={null}><IworkPreview file={file} /></Suspense>
  return (
    <Frame state={state} bar={<>
      <Tool quiet icon={ClipboardList} label="Into notes" hint="Put this sheet into your notes as a table" onClick={intoNotes} />
      <Tool quiet icon={ChartLine} label="Chart" hint="Chart this sheet's columns of numbers (Vega-Lite)" on={charted} onClick={() => charted ? setCharted(false) : void chart()} />
      {names.length > 0 && <Tool quiet icon={TableProperties} label="Pivot" hint="Sum this sheet up by one or two of its columns" on={pivoting} onClick={() => setPivoting(!pivoting)} />}
      {names.length > 0 && <Tool quiet icon={WandSparkles} label="Tidy up" hint="Repeated rows, empty rows, spaces, numbers kept as words, a column split in two" on={tidying} onClick={() => setTidying(!tidying)} />}
      {names.length > 0 && <Tool quiet icon={PenLine} label={editingCells ? 'Done editing' : 'Edit cells'} hint="Type into the cells; Save as keeps the changes" on={editingCells} onClick={() => void keepEdits().then(() => setEditingCells(!editingCells))} />}
      {names.length > 0 && <Menu icon={Download} label="Save as" hint="Save as Excel, OpenDocument or CSV" quiet>
        <div className="picture-menu">
          {canSaveHere && <button onClick={async () => {
            await keepEdits()
            const XLSX = lib.current, read = book.current, type = extensionOf(file.name)
            if (!XLSX || !read) return
            // A CSV keeps its own shape: plain text, no byte-order mark, a line break at the end, as it came.
            const bytes = type === 'csv' || type === 'tsv'
              ? encodeText(XLSX.utils.sheet_to_csv(read.Sheets[names[shown]], { FS: type === 'tsv' ? '\t' : ',' }) + '\n', written.current).bytes
              : new Uint8Array(XLSX.write(read, { bookType: type, type: 'array' }) as ArrayBuffer)
            void import('../lib/disk').then(({ saveBack }) => saveBack(file.name, bytes)).then(done => { setState(done ? 'Saved.' : 'Could not save it there.'); setTimeout(() => setState(''), 3000) }, error => setState(String(error)))
          }}><Download size={16} />Save into {file.name}</button>}
          {([['xlsx', 'Excel workbook (.xlsx)'], ['ods', 'OpenDocument (.ods)'], ['csv', 'This sheet as CSV'], ['html', 'This sheet as a web page']] as const).map(([type, name]) =>
            <button key={type} onClick={async () => {
              await keepEdits()
              const XLSX = lib.current, read = book.current
              if (!XLSX || !read) return
              const whole = type === 'xlsx' || type === 'ods'
              const out = whole ? read : { SheetNames: [names[shown]], Sheets: { [names[shown]]: read.Sheets[names[shown]] } }
              const bytes = XLSX.write(out, { bookType: type, type: 'array' }) as ArrayBuffer
              void saveFileAs(`${baseName(file.name)}${whole ? '' : ` ${names[shown]}`}.${type}`, new Uint8Array(bytes))
            }}><Download size={16} />{name}</button>)}
        </div>
      </Menu>}
      {names.length > 0 && <Tool quiet icon={Search} label="Find" hint="Find and replace in this sheet (Ctrl+F, Ctrl+H)" on={!!finding} onClick={() => setFinding(finding ? null : { find: '', replace: '', replacing: false, at: -1 })} />}
      {names.length > 0 && <Tool quiet icon={DatabaseZap} label="Ask with SQL" hint="Ask this sheet questions in SQL, answered on this device (DuckDB)" on={asking} onClick={() => setAsking(!asking)} />}
    </>}>
      <WithAside>
        <div className="aside-main">
          {charted && <div className="sheet-chart"><div ref={chartHost} /><button className="soft" onClick={() => void chartIntoNotes()}>Chart into my notes</button></div>}
          {pivotOf && <PivotCard key={shown} {...pivotOf} name={baseName(file.name)} />}
          {tidying && <SheetTidyCard heads={tidyHeads()} said={tidied} canUndo={before.current.length > 0} onDo={(how, column, at) => void tidy(how, column, at)} onUndo={untidy} />}
          {finding && <div className="sheet-find" onKeyDown={e => { if (e.key === 'Escape') { setFinding(null); sheetHost.current?.focus() } }}>
            <input autoFocus placeholder="Find in this sheet" value={finding.find} onChange={e => setFinding({ ...finding, find: e.target.value, at: -1 })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); findNext(e.shiftKey) } }} />
            {finding.replacing && <input placeholder="Replace with" value={finding.replace} onChange={e => setFinding({ ...finding, replace: e.target.value })} />}
            <small>{finding.find ? matches.length ? `${finding.at >= 0 ? finding.at + 1 : '–'} of ${matches.length}` : 'Not found' : ''}</small>
            <button onClick={() => findNext(true)} disabled={!matches.length}>Before</button>
            <button onClick={() => findNext()} disabled={!matches.length}>Next</button>
            {finding.replacing ? <button onClick={() => void replaceAll()} disabled={!matches.length}>Replace all</button> : <button onClick={() => setFinding({ ...finding, replacing: true })}>Replace…</button>}
            <button className="menu-x" aria-label="Close" onClick={() => setFinding(null)}>×</button>
          </div>}
          {names.length > 0 && <div className="sheet-formula" aria-live="polite"><b>{tally?.size ?? picked?.address ?? ''}</b><span>{tally ? tally.address : picked?.content ?? ''}</span></div>}
          <div ref={sheetHost} tabIndex={editingCells ? undefined : 0} className={editingCells ? 'sheet-host editing' : 'sheet-host'} onClick={e => { if (editingCells) pick(e.target) }}
            onPointerDown={press} onPointerOver={over} onKeyDown={sheetKeys} suppressContentEditableWarning dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        <Aside id="sheet-sql" title="Ask with SQL" open={asking && names.length > 0} onClose={() => setAsking(false)}>
          {(source.file || source.text !== undefined) && <SqlPane compact source={source} />}
        </Aside>
      </WithAside>
      {/* The sheets of the workbook, as tabs along the foot, where Excel, Numbers and Sheets keep them. */}
      {(() => { const hiddenRows = rowsShown(); return (tally || said || hiddenRows || view.sort) && <div className="sheet-sums" aria-live="polite">
        {said ? <span className="said">{said}</span> : (hiddenRows || view.sort) && <span className="said">
          {hiddenRows ? `${hiddenRows.shown} of ${hiddenRows.of} rows shown` : ''}{hiddenRows && view.sort ? ' · ' : ''}{view.sort ? `sorted by ${view.sort.column}, ${view.sort.down ? 'Z to A' : 'A to Z'}` : ''}
          <button className="link-button" onClick={() => setView({ only: {} })}>Show as it is</button>
        </span>}
        {tally?.sums.map(part => <span key={part}>{part}</span>)}
      </div> })()}
      {columnMenu && <>
        <div className="menu-backdrop" onClick={() => setColumnMenu(null)} />
        <div className="menu sheet-column-menu" role="menu" style={{ left: columnMenu.x, top: columnMenu.y }} onKeyDown={e => { if (e.key === 'Escape') setColumnMenu(null) }}>
          <button className="menu-item" onClick={() => { setView({ ...view, sort: { column: columnMenu.column, down: false } }); setColumnMenu(null) }}>Sort A to Z, smallest first</button>
          <button className="menu-item" onClick={() => { setView({ ...view, sort: { column: columnMenu.column, down: true } }); setColumnMenu(null) }}>Sort Z to A, largest first</button>
          {view.only[columnMenu.column] && <button className="menu-item" onClick={() => { const only = { ...view.only }; delete only[columnMenu.column]; setView({ ...view, only }); setColumnMenu(null) }}>Show every row again</button>}
          <hr />
          <input type="search" autoFocus placeholder={`Find in ${columnMenu.column}`} value={columnMenu.wanted} onChange={e => setColumnMenu({ ...columnMenu, wanted: e.target.value })} />
          <div className="sheet-column-values">
            {(() => {
              const kept = view.only[columnMenu.column] ?? columnMenu.values
              const list = columnMenu.values.filter(v => v.toLowerCase().includes(columnMenu.wanted.toLowerCase()))
              const set = (next: string[]) => { const only = { ...view.only }; if (next.length === columnMenu.values.length) delete only[columnMenu.column]; else only[columnMenu.column] = next; setView({ ...view, only }) }
              return <>
                <label className="menu-row"><input type="checkbox" checked={list.every(v => kept.includes(v))} onChange={e => set(e.target.checked ? [...new Set([...kept, ...list])] : kept.filter(v => !list.includes(v)))} /><span>{columnMenu.wanted ? 'All of these' : 'All'}</span></label>
                {list.slice(0, 300).map(v => <label key={v} className="menu-row"><input type="checkbox" checked={kept.includes(v)} onChange={e => set(e.target.checked ? [...kept, v] : kept.filter(k => k !== v))} /><span>{v || '(empty)'}</span></label>)}
              </>
            })()}
          </div>
        </div>
      </>}
      {names.length > 1 && <div className="sheet-tabs" role="tablist">{names.map((name, i) => <button key={name} role="tab" aria-selected={i === shown} className={i === shown ? 'on' : ''} onClick={() => void keepEdits().then(() => setShown(i))}>{name}</button>)}</div>}
    </Frame>
  )
}

// ── LaTeX: LaTeX.js (michael-brade/LaTeX.js, MIT) ──
export function TexView({ file }: { file: File }) {
  const [state, setState] = useState('Fetching the LaTeX reader…')
  const [page, setPage] = useState('')
  const [plain, setPlain] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => { void file.text().then(setSource) }, [file])
  // Typeset again whenever the source changes, as a LaTeX editor does after an edit.
  useEffect(() => {
    if (source === null) return
    let gone = false
    void (async () => {
      remember(file.name, source.split(/\\(?:chapter|section)\*?\{/).map(part => part.replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')))
      try {
        const latex = await addon<O3D>(fromNpm('latex.js@0.13.2'))
        if (gone) return
        const generator = new latex.HtmlGenerator({ hyphenate: false })
        const doc = latex.parse(source, { generator })
        setPage(doc.htmlDocument(fromNpm('latex.js@0.13.2', 'dist/')).documentElement.outerHTML)
        setPlain('')
        setState('')
      } catch (error) {
        if (gone) return
        setPage('')
        setPlain(source)
        setState(/fetch|import|network/i.test(String(error)) ? addonProblem(error) : `This LaTeX uses something the reader does not know yet (${String((error as Error)?.message ?? error).slice(0, 140)}). Its text is shown as written.`)
      }
    })()
    return () => { gone = true }
  }, [source, file.name])
  const picked = () => frame.current?.contentWindow?.getSelection()?.toString().trim() || window.getSelection()?.toString().trim()
  return (
    <Frame state={editing ? '' : state} bar={source !== null ? <>
      <span className="spacer" />
      <Tool quiet icon={Copy} label="Copy the source" hint="Copy the LaTeX as written" onClick={() => void navigator.clipboard?.writeText(source)} />
      <Tool quiet icon={StickyNote} label="Into notes" hint="The picked words (or the whole source) into your notes" onClick={() => sendQuote({ text: picked() || '```latex\n' + source.slice(0, 8000) + '\n```', source: baseName(file.name), book: file.name })} />
      <Tool icon={PenLine} label="Edit" hint="Change the LaTeX; it is typeset again when you are done" on={editing} onClick={() => setEditing(!editing)} />
    </> : undefined}>
      {editing && source !== null ? <Editor name={file.name} text={source} onDone={next => { setSource(next); setEditing(false) }} />
        : page ? <iframe ref={frame} className="addon-fill tex-page" title={file.name} sandbox="allow-same-origin" srcDoc={page} /> : plain && <pre className="tex-plain">{plain}</pre>}
    </Frame>
  )
}

// ── Sheet music: OpenSheetMusicDisplay (opensheetmusicdisplay/opensheetmusicdisplay, BSD-3) ──
export function MusicView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const osmd = useRef<O3D | null>(null)
  const [state, setState] = useState('Fetching the sheet music reader…')
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        await addonScript(fromNpm('opensheetmusicdisplay@3.0.0', 'build/opensheetmusicdisplay.min.js'))
        if (gone || !host.current) return
        const OSMD = (window as unknown as { opensheetmusicdisplay: O3D }).opensheetmusicdisplay
        const made = new OSMD.OpenSheetMusicDisplay(host.current, { autoResize: true, backend: 'svg', drawTitle: true, darkMode: isDark() })
        osmd.current = made
        // A compressed score (.mxl) is a zip: the reader takes its bytes as a string.
        const content = extensionOf(file.name) === 'mxl'
          ? Array.from(new Uint8Array(await file.arrayBuffer()), byte => String.fromCharCode(byte)).join('')
          : await file.text()
        await made.load(content)
        made.render()
        setState('')
        const sheet = made.Sheet
        remember(file.name, [[sheet?.TitleString, sheet?.ComposerString, ...(sheet?.Instruments ?? []).map((i: O3D) => i.Name)].filter(Boolean).join('\n')])
      } catch (error) { if (!gone) setState(addonProblem(error)) }
    })()
    return () => { gone = true; osmd.current?.clear?.() }
  }, [file])
  const zoom = (by: number) => { const made = osmd.current; if (!made) return; made.Zoom = Math.min(3, Math.max(0.3, made.Zoom * by)); made.render() }
  // The score played, a cursor going along it as a notation program's does: each note sounded by a soft voice made
  // here (Web Audio), at the score's own tempo or the one chosen.
  const [playing, setPlaying] = useState(false)
  const [tempo, setTempo] = useState(0)
  const stop = useRef<() => void>(() => {})
  useEffect(() => () => stop.current(), [])
  const play = () => {
    const made = osmd.current
    if (!made) return
    if (playing) { stop.current(); return }
    const bpm = tempo || made.Sheet?.DefaultStartTempoInBpm || 100
    if (!tempo) setTempo(Math.round(bpm))
    const whole = 4 * 60 / bpm
    const cursor = made.cursor
    cursor.reset(); cursor.show()
    const marks: number[] = [], notes: { at: number; length: number; midi: number }[] = []
    for (let guard = 0; !cursor.Iterator.EndReached && guard < 20000; guard++) {
      const at = cursor.Iterator.CurrentSourceTimestamp.RealValue * whole
      marks.push(at)
      for (const entry of cursor.Iterator.CurrentVoiceEntries ?? []) for (const note of entry.Notes ?? []) {
        if (!note.isRest?.() && note.halfTone !== undefined) notes.push({ at, length: note.Length.RealValue * whole, midi: note.halfTone + 12 })
      }
      cursor.next()
    }
    cursor.reset()
    const audio = new AudioContext()
    const start = audio.currentTime + 0.15
    const out = audio.createGain(); out.gain.value = 0.22; out.connect(audio.destination)
    for (const note of notes) {
      const osc = audio.createOscillator(), env = audio.createGain()
      osc.type = 'triangle'; osc.frequency.value = 440 * 2 ** ((note.midi - 69) / 12)
      const t = start + note.at, end = t + Math.max(0.08, note.length * 0.95)
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(1, t + 0.012); env.gain.exponentialRampToValueAtTime(0.25, t + Math.min(0.3, note.length)); env.gain.linearRampToValueAtTime(0, end)
      osc.connect(env); env.connect(out); osc.start(t); osc.stop(end + 0.02)
    }
    const timers = marks.slice(1).map(at => setTimeout(() => cursor.next(), (at + 0.15) * 1000))
    const last = notes.reduce((most, n) => Math.max(most, n.at + n.length), 0)
    timers.push(setTimeout(() => stop.current(), (last + 0.4) * 1000))
    stop.current = () => { timers.forEach(clearTimeout); void audio.close(); cursor.hide(); setPlaying(false); stop.current = () => {} }
    setPlaying(true)
  }
  return (
    <Frame state={state} bar={<>
      <Tool icon={playing ? Square : Play} label={playing ? 'Stop' : 'Play'} hint="Hear the score, a cursor following along" on={playing} onClick={play} />
      {tempo > 0 && <label className="sub-shift" title="Beats a minute"><input type="number" min={20} max={300} value={tempo} onChange={e => setTempo(+e.target.value)} aria-label="Tempo" /> bpm</label>}
      <span className="spacer" />
      <Tool quiet icon={ZoomOut} label="Smaller" onClick={() => zoom(1 / 1.2)} />
      <Tool quiet icon={ZoomIn} label="Larger" onClick={() => zoom(1.2)} />
    </>}>
      <div ref={host} className="music-host" />
    </Frame>
  )
}

// ── Molecules and proteins: 3Dmol.js (3dmol/3Dmol.js, BSD-3) ──
export function MoleculeView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<O3D | null>(null)
  const [state, setState] = useState('Fetching the molecule viewer…')
  const [look, setLook] = useState<'cartoon' | 'stick' | 'sphere'>(() => extensionOf(file.name) === 'pdb' || extensionOf(file.name).endsWith('cif') ? 'cartoon' : 'stick')
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        await addonScript(fromNpm('3dmol@3.0.0', 'build/3Dmol-min.js'))
        if (gone || !host.current) return
        const $3Dmol = (window as unknown as { $3Dmol: O3D }).$3Dmol
        const made = $3Dmol.createViewer(host.current, { backgroundColor: panelColour() })
        const kind = extensionOf(file.name) === 'mmcif' ? 'cif' : extensionOf(file.name)
        made.addModel(await file.text(), kind)
        // Ribbons follow the backbone of a protein or of DNA: anything smaller is shown as sticks from the start.
        if (!gone && made.selectedAtoms({ atom: ['CA', 'P'] }).length < 4) setLook(now => now === 'cartoon' ? 'stick' : now)
        viewer.current = made
        setState('')
      } catch (error) { if (!gone) setState(addonProblem(error)) }
    })()
    return () => { gone = true; viewer.current?.clear?.() }
  }, [file])
  useEffect(() => {
    const made = viewer.current
    if (!made) return
    made.setStyle({}, look === 'cartoon' ? { cartoon: { color: 'spectrum' } } : look === 'sphere' ? { sphere: {} } : { stick: {} })
    made.zoomTo()
    made.render()
  }, [look, state])
  const [spinning, setSpinning] = useState(false)
  const snap = () => { const made = viewer.current; if (made) sendClip({ image: made.pngURI(), source: baseName(file.name), book: file.name, place: '' }) }
  return (
    <Frame state={state} bar={<>
      <div className="bar-switch">{(['cartoon', 'stick', 'sphere'] as const).map(kind => <button key={kind} className={kind === look ? 'on' : ''} onClick={() => setLook(kind)}>{kind === 'cartoon' ? 'Ribbons' : kind === 'stick' ? 'Sticks' : 'Spheres'}</button>)}</div>
      <Tool quiet icon={RotateCw} label="Spin" hint="Turn the molecule slowly round" on={spinning} onClick={() => { viewer.current?.spin(spinning ? false : 'y'); setSpinning(!spinning) }} />
      <Tool quiet icon={Camera} label="Picture into notes" onClick={snap} />
      <Tool quiet icon={Download} label="Save as a picture" onClick={() => { const made = viewer.current; if (made) void fetch(made.pngURI()).then(r => r.arrayBuffer()).then(bytes => saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(bytes))) }} />
    </>}>
      <div ref={host} className="addon-fill" style={{ position: 'relative' }} />
    </Frame>
  )
}

// ── Audiobooks, lectures, podcasts and videos: chapters by music-metadata (Borewit/music-metadata, MIT), words by
// Whisper (already in Sidepage), notes stamped with the moment ──
const clock = (seconds: number) => {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`
}
const toVtt = (srt: string) => `WEBVTT\n\n${srt.replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2')}`
type Chapter = { title: string; from: number }
// An .mts can be a video from a camera (AVCHD) or a TypeScript module: the camera's is a transport stream, its
// packets starting with the sync byte 0x47.
const IworkPreview = lazy(() => import('./SmallViews').then(m => ({ default: m.IworkView })))
const GuitarScore = lazy(() => import('./ReaderViews').then(m => ({ default: m.GuitarProView })))
const TypeScriptModule = lazy(() => import('./CodeView'))
export function MediaView({ file }: { file: File }) {
  const [code, setCode] = useState(false)
  useEffect(() => {
    if (extensionOf(file.name) !== 'mts' || !file.size) return
    void file.slice(0, 8).arrayBuffer().then(buffer => { const b = new Uint8Array(buffer); if (b[0] !== 0x47 && b[4] !== 0x47) setCode(true) })
  }, [file])
  if (code) return <Suspense fallback={null}><TypeScriptModule file={file} /></Suspense>
  return <Recording file={file} />
}

function Recording({ file }: { file: File }) {
  const video = VIDEO_EXTENSIONS.includes(extensionOf(file.name))
  const player = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const [url, setUrl] = useState('')
  const [cover, setCover] = useState('')
  const [title, setTitle] = useState(baseName(file.name))
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [subs, setSubs] = useState('')
  // The same subtitles as they are written, to be put into a copy of the video.
  const subsText = useRef('')
  const [speed, setSpeed] = useState(1)
  const [busy, setBusy] = useState('')
  const placeKey = `sidepage:media-at:${file.name}`
  // What the player could not play is made playable on this device (lib/media.ts): rewrapped first, which is quick,
  // then made again if that is not enough. Each step is tried once.
  const tried = useRef<'player' | 'copy' | 'encode'>('player')
  const made = useRef('')
  useEffect(() => { tried.current = 'player'; return () => { if (made.current) URL.revokeObjectURL(made.current); made.current = '' } }, [file])
  const unplayable = async () => {
    const next = tried.current === 'player' ? (video ? 'copy' : 'encode') : tried.current === 'copy' ? 'encode' : null
    if (!next) { setBusy('This recording could not be played, even made again.'); return }
    tried.current = next
    try {
      const disk = await import('../lib/disk')
      const size = disk.sizeOnDisk(file)
      if (size > 1.5 * 1024 ** 3) { setBusy('The player cannot play this recording, and it is too large to make playable here.'); return }
      const source = disk.onDisk(file) ? new Blob([await disk.sourceOf(file).read(0, size) as BlobPart]) : file
      const { makePlayable } = await import('../lib/media')
      const blob = await makePlayable(source, file.name, video, next, setBusy)
      if (made.current) URL.revokeObjectURL(made.current)
      made.current = URL.createObjectURL(blob)
      setUrl(made.current)
      setBusy('')
    } catch (error) {
      // Pictures and sound that cannot go into an MP4 as they are (an old codec) are made again instead.
      if (next === 'copy') return void unplayable()
      setBusy(addonProblem(error))
    }
  }
  // An old film can play its sound and no picture (MPEG-4 ASP, MPEG-2, H.263…): the player says nothing is wrong, so it
  // is looked at once it is ready, and made again. Should that fail, what does play is kept.
  const pictured = async (el: HTMLVideoElement) => {
    if (!video || el.videoWidth || tried.current === 'encode') return
    await unplayable()
  }
  useEffect(() => {
    // A recording on the computer is streamed from where it lies (a film of many gigabytes plays at once).
    let made = '', gone = false
    void import('../lib/disk').then(async ({ streamOf }) => {
      const streamed = await streamOf(file).catch(() => null)
      if (gone) return
      if (streamed) setUrl(streamed)
      else { made = URL.createObjectURL(file); setUrl(made) }
    })
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [file])
  // Title, cover and chapters of an audiobook or podcast.
  useEffect(() => {
    if (video) return
    let gone = false, made = ''
    void addon<O3D>(fromNpm('music-metadata@13.4.0')).then(async mm => {
      // A recording left on the disk is read once for its title, cover and chapters (an audiobook keeps them at
      // either end), unless it is too large for that.
      const disk = await import('../lib/disk')
      const whole = disk.sizeOnDisk(file)
      const tagged = disk.onDisk(file) ? (whole < 700 * 1048576 ? new Blob([await disk.sourceOf(file).read(0, whole) as BlobPart]) : null) : file
      if (!tagged) return
      const found = await mm.parseBlob(tagged, { includeChapters: true, duration: false })
      if (gone) return
      if (found.common?.title) setTitle([found.common.title, found.common.artist].filter(Boolean).join(', '))
      const c = found.common ?? {}
      setKnown({ title: c.title ?? '', artist: c.artist ?? '', album: c.album ?? '', year: String(c.year ?? ''), track: c.trackNumber ? `${c.trackNumber}${c.trackTotal ? `/${c.trackTotal}` : ''}` : '', genre: (c.genres ?? []).join('; ') })
      const picture = found.common?.picture?.[0]
      if (picture) { made = URL.createObjectURL(new Blob([picture.data], { type: picture.format })); setCover(made) }
      const rate = found.format?.sampleRate || 1
      setChapters((found.format?.chapters ?? []).map((c: O3D) => ({ title: c.title, from: c.start != null ? c.start / 1000 : (c.sampleOffset ?? 0) / rate })))
    }).catch(() => {})
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [file, video])
  // Where you stopped is kept, and the place is told to the notes (and a linked device).
  useEffect(() => {
    const el = player.current
    if (!el || !url) return
    const back = Number(localStorage.getItem(placeKey) || 0)
    const start = () => { if (back > 5 && back < el.duration - 5) el.currentTime = back }
    el.addEventListener('loadedmetadata', start, { once: true })
    let last = 0
    const tick = () => {
      if (Math.abs(el.currentTime - last) < 5) return
      last = el.currentTime
      localStorage.setItem(placeKey, String(Math.floor(el.currentTime)))
      tellPlace({ book: file.name, place: `time=${Math.floor(el.currentTime)}` })
    }
    el.addEventListener('timeupdate', tick)
    return () => { el.removeEventListener('timeupdate', tick); el.removeEventListener('loadedmetadata', start) }
  }, [url, file, placeKey])
  useEffect(() => { if (player.current) player.current.playbackRate = speed }, [speed])
  const by = (seconds: number) => { const el = player.current; if (el) el.currentTime = Math.max(0, el.currentTime + seconds) }
  const noteHere = () => {
    const el = player.current
    if (!el) return
    const chapter = [...chapters].reverse().find(c => c.from <= el.currentTime)
    sendQuote({ text: `${clock(el.currentTime)}${chapter ? `, ${chapter.title}` : ''}: `, source: baseName(file.name), book: file.name, place: `time=${Math.floor(el.currentTime)}` })
  }
  const addSubtitles = async () => {
    const picked = await pickFile()
    if (!picked) return
    const text = await textOf(picked)
    subsText.current = /^WEBVTT/.test(text) ? text : toVtt(text)
    setSubs(URL.createObjectURL(new Blob([/^WEBVTT/.test(text) ? text : toVtt(text)], { type: 'text/vtt' })))
    remember(file.name, [text.replace(/^\d+\s*$|[\d:.,]+ --> [\d:.,]+/gm, '')])
  }
  // The words spoken, written out on this device by Whisper, into the notes with their moments.
  const writeOut = async () => {
    setBusy('Writing out the words…')
    try {
      const { writeOut: spoken } = await import('../lib/transcribe')
      const lines = await spoken(file, 'en', step => setBusy(step))
      const text = lines.map(line => `${clock(line.from)} ${line.text.trim()}`).join('\n')
      remember(file.name, [lines.map(line => line.text).join(' ')])
      if (text) sendQuote({ text, source: baseName(file.name), book: file.name })
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)); setTimeout(() => setBusy(''), 6000) }
  }
  // Subtitles lying beside a film with its name (film.srt, film.vtt) come on by themselves, as VLC finds them.
  useEffect(() => {
    if (!video) return
    let gone = false
    void import('../lib/disk').then(async ({ besideIt }) => {
      for (const ending of ['srt', 'vtt']) {
        const bytes = await besideIt(file.name, ending)
        if (gone || !bytes) continue
        const { text } = decodeText(bytes)
        subsText.current = /^\uFEFF?WEBVTT/.test(text) ? text : toVtt(text)
        setSubs(URL.createObjectURL(new Blob([/^\uFEFF?WEBVTT/.test(text) ? text : toVtt(text)], { type: 'text/vtt' })))
        return
      }
    })
    return () => { gone = true }
  }, [file, video])
  // The keys of YouTube and VLC, while the recording is the panel in front and nothing is being typed: Space or K to
  // play and pause, J and L ten seconds, the arrows five seconds and the volume, M quiet, F full screen, C the
  // subtitles, G and H the subtitles earlier or later, comma and full stop a frame, < and > the speed, 0 to 9 a
  // tenth of the way. What a key did is shown for a moment in the middle.
  const host = useRef<HTMLDivElement>(null)
  const [flash, setFlash] = useState('')
  const flashTimer = useRef(0)
  const shift = useRef(0)
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const el = player.current, box = host.current
      if (!el || !box || e.ctrlKey || e.metaKey || e.altKey || !box.offsetParent) return
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      const group = box.closest('.dv-groupview')
      if (group && !group.classList.contains('dv-active-group')) return
      if (target && target !== document.body && !box.closest('.dv-groupview')?.contains(target)) return
      const say = (text: string) => { setFlash(text); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(''), 800) }
      const seek = (by: number) => { el.currentTime = Math.max(0, Math.min(el.duration || Infinity, el.currentTime + by)); say(`${by > 0 ? '+' : '−'}${Math.abs(by)} s`) }
      const key = e.key
      const act = (action: () => void) => { e.preventDefault(); e.stopPropagation(); action() }
      if (key === ' ' || key === 'k' || key === 'K') act(() => { if (el.paused) { void el.play(); say('Play') } else { el.pause(); say('Pause') } })
      else if (key === 'j' || key === 'J') act(() => seek(-10))
      else if (key === 'l' || key === 'L') act(() => seek(10))
      else if (key === 'ArrowLeft') act(() => seek(-5))
      else if (key === 'ArrowRight') act(() => seek(5))
      else if (key === 'ArrowUp' || key === 'ArrowDown') act(() => { el.muted = false; el.volume = Math.max(0, Math.min(1, Math.round((el.volume + (key === 'ArrowUp' ? 0.1 : -0.1)) * 10) / 10)); say(`Volume ${Math.round(el.volume * 100)}%`) })
      else if (key === 'm' || key === 'M') act(() => { el.muted = !el.muted; say(el.muted ? 'Quiet' : 'Sound on') })
      else if ((key === 'f' || key === 'F') && video) act(() => { if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.() })
      else if ((key === 'c' || key === 'C') && video && el.textTracks.length) act(() => { const track = el.textTracks[0]; track.mode = track.mode === 'showing' ? 'hidden' : 'showing'; say(track.mode === 'showing' ? 'Subtitles on' : 'Subtitles off') })
      else if ((key === 'g' || key === 'G' || key === 'h' || key === 'H') && video && el.textTracks.length) act(() => {
        const by = key.toLowerCase() === 'h' ? 0.1 : -0.1
        for (const cue of [...(el.textTracks[0].cues ?? [])]) { cue.startTime = Math.max(0, cue.startTime + by); cue.endTime = Math.max(0, cue.endTime + by) }
        shift.current = Math.round((shift.current + by) * 10) / 10
        say(shift.current ? `Subtitles ${Math.abs(shift.current).toFixed(1)} s ${shift.current > 0 ? 'later' : 'earlier'}` : 'Subtitles on time')
      })
      else if ((key === ',' || key === '.') && video) act(() => { el.pause(); el.currentTime = Math.max(0, el.currentTime + (key === '.' ? 1 / 30 : -1 / 30)); say(key === '.' ? 'Next frame' : 'Frame before') })
      else if (key === '>' || key === '<') act(() => { const steps = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]; const i = steps.findIndex(s => s >= speed - 0.001); const next = steps[Math.max(0, Math.min(steps.length - 1, (i < 0 ? 3 : i) + (key === '>' ? 1 : -1)))]; setSpeed(next); say(`${next}×`) })
      else if (/^[0-9]$/.test(key) && el.duration) act(() => { el.currentTime = (el.duration * Number(key)) / 10; say(`${Number(key) * 10}%`) })
      else if (key === 'Home') act(() => { el.currentTime = 0; say('Start') })
      else if (key === 'End' && el.duration) act(() => { el.currentTime = el.duration - 0.1; say('End') })
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [video, speed])
  useEffect(() => { shift.current = 0 }, [subs])
  const Player = video ? 'video' : 'audio'
  // What a player does besides playing: go round again, repeat a stretch (A to B), stop after a while (for falling
  // asleep to an audiobook), float a video over other windows, and take the frame on screen.
  const [loop, setLoop] = useState(false)
  const [ab, setAb] = useState<{ a?: number; b?: number }>({})
  const [sleep, setSleep] = useState(0)
  useEffect(() => { if (player.current) player.current.loop = loop }, [loop, url])
  useEffect(() => {
    const el = player.current
    if (!el || ab.a === undefined || ab.b === undefined) return
    const watch = () => { if (el.currentTime >= ab.b! || el.currentTime < ab.a! - 0.5) el.currentTime = ab.a! }
    el.addEventListener('timeupdate', watch)
    return () => el.removeEventListener('timeupdate', watch)
  }, [ab, url])
  useEffect(() => { if (sleep <= 0) return; const t = setTimeout(() => { player.current?.pause(); setSleep(0) }, sleep * 60000); return () => clearTimeout(t) }, [sleep])
  // Or at the end of the chapter playing now, as Audible and Apple Books offer (-1).
  useEffect(() => {
    const el = player.current
    if (sleep !== -1 || !el) return
    const from = el.currentTime
    const next = chapters.find(c => c.from > from + 0.5)
    const end = next ? next.from : Infinity
    const watch = () => { if (el.currentTime >= end - 0.25) { el.pause(); setSleep(0) } }
    const ended = () => setSleep(0)
    el.addEventListener('timeupdate', watch)
    el.addEventListener('ended', ended)
    return () => { el.removeEventListener('timeupdate', watch); el.removeEventListener('ended', ended) }
  }, [sleep, chapters])
  const frame = () => {
    const el = player.current as HTMLVideoElement | null
    if (!el?.videoWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = el.videoWidth; canvas.height = el.videoHeight
    canvas.getContext('2d')!.drawImage(el, 0, 0)
    return canvas
  }
  const frameToNotes = () => { const c = frame(); if (c) sendClip({ image: c.toDataURL('image/jpeg', 0.9), source: `${title} · ${clock(player.current?.currentTime ?? 0)}`, book: file.name, place: '' }) }
  const saveFrame = () => { const c = frame(); if (c) c.toBlob(b => { if (b) void b.arrayBuffer().then(bytes => saveFileAs(`${title} ${clock(player.current?.currentTime ?? 0).replace(/:/g, '.')}.png`, new Uint8Array(bytes))) }, 'image/png') }
  const now = () => player.current?.currentTime ?? 0
  const convertTo = async (job: Job, whole = false) => {
    try {
      const disk = await import('../lib/disk')
      const size = disk.sizeOnDisk(file)
      if (size > 1.5 * 1024 ** 3) { setBusy('This recording is too large to convert here.'); return }
      const source = disk.onDisk(file) ? new Blob([await disk.sourceOf(file).read(0, size) as BlobPart]) : file
      const { convert } = await import('../lib/media')
      await convert(source, file.name, job, !whole && ab.a !== undefined && ab.b !== undefined ? { from: ab.a, to: ab.b } : {}, setBusy)
      setBusy('Saved.'); setTimeout(() => setBusy(''), 3000)
    } catch (error) { setBusy(addonProblem(error)) }
  }
  // Louder, faster, turned, muted, faded (lib/recordingChange.ts).
  const [changing, setChanging] = useState(false)
  const changeTo = (change: Change) => { const whole = player.current?.duration ?? 0, long = ab.a !== undefined && ab.b !== undefined ? ab.b - ab.a : whole; void import('../lib/recordingChange').then(({ changeJob }) => convertTo(changeJob(video, change, long, [player.current?.videoWidth || 1280, player.current?.videoHeight || 720]))) }
  const subtitled = async (drawn: boolean) => { try { await convertTo(await (await import('../lib/recordingChange')).subtitleJob(subsText.current, drawn)) } catch (error) { setBusy(addonProblem(error)); setTimeout(() => setBusy(''), 6000) } }
  // Its title, artist, album and cover, as they are in the file, to change in a copy.
  const [tagging, setTagging] = useState(false)
  const [known, setKnown] = useState<Partial<Tags>>({})
  const saveTags = (tags: Tags, picture: Uint8Array | null) => void import('../lib/recordingChange').then(({ tagJob }) => convertTo(tagJob(file.name, tags, picture), true))
  const saveFrames = async () => {
    try {
      const { framesSheet } = await import('../lib/recordingChange'), { pictureBytes } = await import('../lib/pictures')
      await saveFileAs(`${baseName(file.name)} (moments).jpg`, await pictureBytes(await framesSheet(url, file.name, (done, total) => setBusy(`Taking moment ${done} of ${total}…`)), 'jpeg'))
      setBusy('Saved.'); setTimeout(() => setBusy(''), 3000)
    } catch (error) { setBusy(addonProblem(error)); setTimeout(() => setBusy(''), 6000) }
  }
  // The sound as a waveform (wavesurfer.js, BSD-3-Clause), following the player: drag across it to mark a stretch,
  // then keep that stretch as a sound file of its own or note it with its times. Kept to files a device can hold
  // whole, as the waveform is drawn from the whole sound.
  const [wave, setWave] = useState(false)
  // …and its pitches as colours over time, low ones at the bottom, as Audacity's and Sonic Visualiser's spectrogram.
  const [pitches, setPitches] = useState(false)
  const [stretch, setStretch] = useState<{ start: number; end: number } | null>(null)
  const waveHost = useRef<HTMLDivElement>(null)
  const surfer = useRef<O3D | null>(null)
  useEffect(() => {
    if (!wave || !waveHost.current || !player.current) return
    let gone = false
    void Promise.all([addon<O3D>(fromNpm('wavesurfer.js@8.1.2', 'dist/wavesurfer.esm.js')), addon<O3D>(fromNpm('wavesurfer.js@8.1.2', 'dist/plugins/regions.esm.js')), pitches ? addon<O3D>(fromNpm('wavesurfer.js@8.1.2', 'dist/plugins/spectrogram.esm.js')) : null]).then(([W, R, S]) => {
      if (gone || !waveHost.current) return
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#4e5058'
      const regions = R.default.create()
      const made = W.default.create({ container: waveHost.current, media: player.current, height: 72, ...(S ? { sampleRate: 16000 } : {}), waveColor: isDark() ? '#5c6068' : '#c4c8d0', progressColor: accent, cursorColor: accent, barWidth: 2, barGap: 1, barRadius: 2, plugins: [regions, ...(S ? [S.default.create({ height: 190, labels: true, labelsBackground: 'rgba(0, 0, 0, 0.35)', labelsColor: '#fff', labelsHzColor: '#fff', scale: 'mel', frequencyMax: 8000, splitChannels: false })] : [])] })
      regions.enableDragSelection({ color: 'rgba(120, 140, 255, 0.22)' })
      regions.on('region-created', (region: O3D) => { for (const other of regions.getRegions()) if (other !== region) other.remove(); setStretch({ start: region.start, end: region.end }) })
      regions.on('region-updated', (region: O3D) => setStretch({ start: region.start, end: region.end }))
      surfer.current = made
    }).catch(error => setBusy(addonProblem(error)))
    return () => { gone = true; surfer.current?.destroy(); surfer.current = null; setStretch(null) }
  }, [wave, pitches, url]) // eslint-disable-line react-hooks/exhaustive-deps
  const saveStretch = () => {
    const sound = surfer.current?.getDecodedData() as AudioBuffer | undefined
    if (!sound || !stretch) return
    const from = Math.floor(stretch.start * sound.sampleRate), to = Math.floor(stretch.end * sound.sampleRate)
    const channels = Math.min(2, sound.numberOfChannels), frames = to - from
    const wav = new DataView(new ArrayBuffer(44 + frames * channels * 2))
    const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)))
    text(0, 'RIFF'); wav.setUint32(4, 36 + frames * channels * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, channels, true)
    wav.setUint32(24, sound.sampleRate, true); wav.setUint32(28, sound.sampleRate * channels * 2, true); wav.setUint16(32, channels * 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, frames * channels * 2, true)
    const data = [...Array(channels)].map((_, c) => sound.getChannelData(c))
    for (let i = 0, at = 44; i < frames; i++) for (let c = 0; c < channels; c++, at += 2) wav.setInt16(at, Math.max(-1, Math.min(1, data[c][from + i])) * 0x7fff, true)
    void saveFileAs(`${title} ${clock(stretch.start).replace(/:/g, '.')}–${clock(stretch.end).replace(/:/g, '.')}.wav`, new Uint8Array(wav.buffer))
  }
  return (
    <Frame state={busy} bar={<>
      {video && <Tool quiet icon={Rewind} label="Back 15 s" onClick={() => by(-15)} />}
      {video && <Tool quiet icon={FastForward} label="On 15 s" onClick={() => by(15)} />}
      <select className="media-speed" value={speed} onChange={e => setSpeed(Number(e.target.value))} aria-label="Speed">
        {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(s => <option key={s} value={s}>{s}×</option>)}
      </select>
      <Tool quiet icon={StickyNote} label="Note at this moment" hint="Start a note stamped with this moment" onClick={noteHere} />
      <Spill>
        {video &&  <Tool quiet icon={Captions} label="Subtitles" hint="Add subtitles from a .srt or .vtt file (C shows and hides them, G and H move them earlier or later)" onClick={() => void addSubtitles()} />}
        <Tool quiet icon={FileText} label="Write out the words" hint="Write out what is said, on this device, into your notes" onClick={() => void writeOut()} />
        {!video && (file.size || Infinity) < 60 * 1048576 && <Tool quiet icon={AudioWaveform} label="Waveform" hint="See the sound, and mark a stretch of it to keep" on={wave} onClick={() => setWave(!wave)} />}
      </Spill>
      <Menu icon={ArrowRightLeft} label="Convert and cut" hint="Another format, the sound alone, smaller, a GIF, or only the stretch from A to B" quiet>
        <div className="picture-menu">
          <p className="menu-note">{ab.a !== undefined && ab.b !== undefined ? `Only ${clock(ab.a)} to ${clock(ab.b)} (A to B)` : 'The whole recording. Set A and B (in Repeat) to cut a stretch.'}</p>
          {(video ? VIDEO_JOBS : SOUND_JOBS).map(job => <button key={job.id} onClick={() => void convertTo(job)}><Download size={16} />{job.name}</button>)}
          <button onClick={() => setChanging(true)}><SlidersHorizontal size={16} />Louder, faster, turned, faded…</button>
          {video && subs && <>
            <button title="Any player can show or hide them" onClick={() => void subtitled(false)}><Captions size={16} />With its subtitles, to turn on and off</button>
            <button title="For WhatsApp, Instagram and others that show no subtitles" onClick={() => void subtitled(true)}><Captions size={16} />With its subtitles drawn on the picture</button>
          </>}
          {!video && canTag(file.name) && <button onClick={() => setTagging(true)}><TagsIcon size={16} />Title, artist and cover…</button>}
          <p className="menu-note">Made on this device by FFmpeg, fetched once (about 30 MB).</p>
        </div>
      </Menu>
      <Menu icon={Repeat} label="Repeat, sleep and more" quiet on={loop || ab.a !== undefined || !!sleep}>
        <div className="picture-menu">
          <button className="stay" onClick={() => setLoop(!loop)}><Repeat size={16} />{loop ? 'Stop going round' : 'Go round again at the end'}</button>
          <div className="picture-menu-row">
            <button className={ab.a !== undefined ? 'stay on' : 'stay'} onClick={() => setAb({ a: now() })}>A {ab.a !== undefined ? clock(ab.a) : ''}</button>
            <button className={ab.b !== undefined ? 'stay on' : 'stay'} disabled={ab.a === undefined} onClick={() => setAb({ ...ab, b: Math.max(now(), (ab.a ?? 0) + 1) })}>B {ab.b !== undefined ? clock(ab.b) : ''}</button>
          </div>
          {ab.a !== undefined && <button className="stay picture-reset" onClick={() => setAb({})}>Stop repeating A to B</button>}
          <p className="menu-note">Set A and B to play that stretch over and over.</p>
          <label className="picture-slider"><span>Sleep</span><select value={sleep} onChange={e => setSleep(+e.target.value)}>
            {[0, 5, 15, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m ? `Stop in ${m} min` : 'Off'}</option>)}
            <option value={-1}>{chapters.length ? 'At the end of this chapter' : 'At the end'}</option></select><small /></label>
          {video && <>
            <hr />
            {'pictureInPictureEnabled' in document && <button onClick={() => void (player.current as HTMLVideoElement | null)?.requestPictureInPicture?.()}><PictureInPicture2 size={16} />Float over other windows</button>}
            <button onClick={frameToNotes}><Camera size={16} />This frame into notes</button>
            <button onClick={() => void saveFrames()}><LayoutGrid size={16} />Moments of it on one picture</button>
            <button onClick={saveFrame}><Download size={16} />Save this frame as a picture</button>
          </>}
        </div>
      </Menu>
    </>}>
      {changing && <ChangeSheet video={video} busy={busy} stretch={ab.a !== undefined && ab.b !== undefined ? `Only ${clock(ab.a)} to ${clock(ab.b)} (A to B)` : ''} onSave={changeTo} onClose={() => setChanging(false)} />}
      {tagging && <TagsSheet name={file.name} found={known} cover={cover} busy={busy} onSave={saveTags} onClose={() => setTagging(false)} />}
      <div ref={host} className={video ? 'media-host video' : 'media-host audio'}>
        {flash && <div className="media-flash" role="status">{flash}</div>}
        {!video && (cover ? <img className="media-cover" src={cover} alt="" /> : <div className="media-cover blank" style={artOf(title)}><Music size={64} strokeWidth={1.5} aria-hidden /></div>)}
        {!video && <h2 className="media-title">{title}</h2>}
        {url && <Player ref={player} src={url} controls={video} preload="metadata" playsInline onError={() => void unplayable()} onLoadedMetadata={e => void pictured(e.currentTarget as HTMLVideoElement)}>
          {subs && <track kind="subtitles" src={subs} default label="Subtitles" />}
        </Player>}
        {url && !video && <MediaTransport media={player} ready={!!url} />}
        {wave && <div className="media-wave"><div ref={waveHost} />
          {stretch ? <div className="device-ai-row">
            <span className="viewer-pos">{clock(stretch.start)} – {clock(stretch.end)}</span>
            <button className="soft" onClick={() => { if (player.current) { player.current.currentTime = stretch.start; void player.current.play() } }}>Play it</button>
            <button className="soft" onClick={saveStretch}>Keep as a sound file</button>
            <button className="primary" onClick={() => sendQuote({ text: `${clock(stretch.start)} – ${clock(stretch.end)}`, source: title, book: file.name, place: `t=${Math.floor(stretch.start)}` })}>Into notes</button>
          </div> : <p className="menu-note">Drag across the waveform to mark a stretch.</p>}
          <label className="wave-pitches"><input type="checkbox" checked={pitches} onChange={e => setPitches(e.target.checked)} /> Its pitches as colours</label>
        </div>}
        {chapters.length > 0 && <ol className="media-chapters">
          {chapters.map((c, i) => <li key={i}><button onClick={() => { if (player.current) { player.current.currentTime = c.from; void player.current.play() } }}><span>{c.title}</span><span>{clock(c.from)}</span></button></li>)}
        </ol>}
      </div>
    </Frame>
  )
}

// ── Jupyter notebooks: cells shown with Sidepage's Markdown and code look ──
type Cell = { cell_type: string; source: string | string[]; outputs?: { output_type: string; text?: string | string[]; data?: Record<string, string | string[]> }[] }
export function NotebookView({ file }: { file: File }) {
  const [cells, setCells] = useState<Cell[]>([])
  const [language, setLanguage] = useState('python')
  const [state, setState] = useState('Opening the notebook…')
  useEffect(() => {
    void file.text().then(text => {
      try {
        const notebook = JSON.parse(text)
        const all: Cell[] = notebook.cells ?? notebook.worksheets?.[0]?.cells ?? []
        setCells(all)
        setLanguage(notebook.metadata?.language_info?.name ?? notebook.metadata?.kernelspec?.language ?? 'python')
        setState('')
        remember(file.name, all.map(cell => join(cell.source)))
      } catch { setState('This notebook could not be read.') }
    })
  }, [file])
  const join = (value: string | string[] | undefined) => Array.isArray(value) ? value.join('') : value ?? ''
  // Run as in Jupyter: each code cell on this device, in one Python (Pyodide) shared by every cell, so what one
  // cell defines the next can use; or all of them from the top. New output takes the place of the saved one.
  const outs = useRef<(HTMLDivElement | null)[]>([])
  const [ran, setRan] = useState<Set<number>>(new Set())
  const [running, setRunning] = useState(-1)
  const lang = language.toLowerCase()
  const runCell = async (i: number) => {
    const out = outs.current[i]
    if (!out) return
    setRan(r => new Set(r).add(i)); setRunning(i)
    out.hidden = false
    try { const { runCode } = await import('../notes/blocks'); await runCode(lang, join(cells[i].source), out) }
    catch (error) { out.innerHTML = `<pre class="run-error">${String((error as Error)?.message ?? error).replace(/</g, '&lt;')}</pre>` }
    setRunning(-1)
  }
  const runAll = async () => { for (const [i, cell] of cells.entries()) if (cell.cell_type === 'code') await runCell(i) }
  const script = () => cells.map(cell => cell.cell_type === 'code' ? join(cell.source) : join(cell.source).split('\n').map(line => `# ${line}`).join('\n')).join('\n\n')
  const markdown = () => cells.map(cell => cell.cell_type === 'code' ? '```' + language + '\n' + join(cell.source) + '\n```' : join(cell.source)).join('\n\n')
  const runnable = ['python', 'r', 'javascript', 'js'].includes(lang)
  return (
    <Frame state={state} bar={cells.length ? <>
      <span className="viewer-pos">{cells.filter(c => c.cell_type === 'code').length} code cells · {language}</span>
      <span className="spacer" />
      {runnable && <Tool icon={Play} label="Run all" hint="Run every code cell from the top, on this device" on={running >= 0} onClick={() => void runAll()} />}
      <Menu icon={Download} label="Save as" quiet>
        <div className="picture-menu">
          <button onClick={() => void saveFileAs(`${baseName(file.name)}.${lang === 'r' ? 'R' : lang.startsWith('j') ? 'js' : 'py'}`, new TextEncoder().encode(script() + '\n'))}><Download size={16} />A script of its code</button>
          <button onClick={() => void saveFileAs(`${baseName(file.name)}.md`, new TextEncoder().encode(markdown() + '\n'))}><Download size={16} />Markdown</button>
          <button onClick={() => sendQuote({ text: markdown().slice(0, 20000), source: baseName(file.name), book: file.name })}><StickyNote size={16} />Into my notes</button>
        </div>
      </Menu>
    </> : undefined}>
      <div className="notebook-host">
        {cells.map((cell, i) => (
          <div key={i} className={`notebook-cell ${cell.cell_type}`}>
            {cell.cell_type === 'code' && <div className="cell-tools">
              {runnable && <button className={running === i ? 'on' : ''} title="Run this cell" aria-label="Run this cell" onClick={() => void runCell(i)}><Play size={13} /></button>}
              <button title="Copy this cell's code" aria-label="Copy this cell's code" onClick={() => void navigator.clipboard?.writeText(join(cell.source))}><Copy size={13} /></button>
            </div>}
            {cell.cell_type === 'markdown'
              ? <MarkdownBody text={join(cell.source)} onLink={openLink} />
              : <MarkdownBody text={'```' + language + '\n' + join(cell.source) + '\n```'} onLink={openLink} />}
            {cell.cell_type === 'code' && <div ref={el => { outs.current[i] = el }} className="notebook-out run-out" hidden />}
            {!ran.has(i) && (cell.outputs ?? []).map((out, j) => {
              const data = out.data ?? {}
              if (data['image/png']) return <img key={j} className="notebook-out" src={`data:image/png;base64,${join(data['image/png']).replace(/\s/g, '')}`} alt="" />
              if (data['image/svg+xml']) return <div key={j} className="notebook-out" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(join(data['image/svg+xml'])) }} />
              if (data['text/html']) return <div key={j} className="notebook-out" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(join(data['text/html'])) }} />
              const text = join(out.text) || join(data['text/plain'])
              return text ? <pre key={j} className="notebook-out">{text}</pre> : null
            })}
          </div>
        ))}
      </div>
    </Frame>
  )
}

// ── KiCad schematics and boards: KiCanvas (theacodes/kicanvas, MIT), from kicanvas.org ──
export function KicadView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState('Fetching the KiCad viewer…')
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        await addonScript('https://kicanvas.org/kicanvas/kicanvas.js', true)
        await customElements.whenDefined('kicanvas-embed')
        if (gone || !host.current) return
        const text = await file.text()
        remember(file.name, [text.match(/\(property "(?:Value|Reference)" "[^"]*"/g)?.map(s => s.split('"')[3]).join(' ') ?? ''])
        const embed = document.createElement('kicanvas-embed')
        embed.setAttribute('controls', 'full')
        embed.setAttribute('theme', isDark() ? 'kicad' : 'witchhazel')
        const source = document.createElement('kicanvas-source')
        source.setAttribute('name', file.name)
        source.textContent = text
        embed.appendChild(source)
        host.current.replaceChildren(embed)
        setState('')
      } catch (error) { if (!gone) setState(addonProblem(error)) }
    })()
    return () => { gone = true }
  }, [file])
  return <Frame state={state}><div ref={host} className="addon-fill kicad-host" /></Frame>
}

// ── Gerber and drill files: tracespace (tracespace/tracespace, MIT) ──
export function GerberView({ file }: { file: File }) {
  const [svg, setSvg] = useState('')
  const [state, setState] = useState('Fetching the Gerber viewer…')
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const tracespace = await addon<O3D>(fromNpm('@tracespace/core@5.0.0-alpha.0'))
        const read = await tracespace.read([file])
        const plotted = tracespace.plot(read)
        const rendered = tracespace.renderLayers(plotted)
        const first = Object.keys(rendered.rendersById ?? {})[0]
        if (gone) return
        if (!first) { setState('No drawing was found in this file.'); return }
        setSvg(DOMPurify.sanitize(tracespace.stringifySvg(rendered.rendersById[first]), { USE_PROFILES: { svg: true } }))
        setState('')
      } catch (error) { if (!gone) setState(addonProblem(error)) }
    })()
    return () => { gone = true }
  }, [file])
  // Zoomed like a board viewer, and kept as a drawing (SVG) or put into the notes as a picture.
  const [zoom, setZoom] = useState(1)
  const board = useRef<HTMLDivElement>(null)
  const asPicture = async () => {
    const el = board.current?.querySelector('svg')
    if (!el) return ''
    const box = el.getBoundingClientRect()
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(el))}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, box.width * 2); canvas.height = Math.max(1, box.height * 2)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  }
  return <Frame state={state} bar={svg ? <>
    <span className="spacer" />
    <Tool quiet icon={ZoomOut} label="Smaller" onClick={() => setZoom(z => Math.max(0.2, z / 1.25))} />
    <Tool quiet icon={ZoomIn} label="Larger" onClick={() => setZoom(z => Math.min(10, z * 1.25))} />
    <Tool quiet icon={StickyNote} label="Picture into notes" onClick={() => void asPicture().then(image => { if (image) sendClip({ image, source: baseName(file.name), book: file.name, place: '' }) })} />
    <Tool quiet icon={Download} label="Save as SVG" onClick={() => void saveFileAs(`${baseName(file.name)}.svg`, new TextEncoder().encode(svg))} />
  </> : undefined}>
    <div ref={board} className="gerber-host" style={{ zoom }} dangerouslySetInnerHTML={{ __html: svg }} />
  </Frame>
}


// ── Maps: GPX, KML/KMZ, TCX, GeoJSON and TopoJSON on OpenStreetMap (Leaflet), read with togeojson (placemark/togeojson,
// BSD-2-Clause) and topojson-client (ISC). Routes get their length, climb and time, and a drawing of their height. ──
type Geo = { type: string; features?: Geo[]; geometry?: Geo | null; properties?: Record<string, unknown> | null; coordinates?: unknown; geometries?: Geo[] }
type Place = { name: string; kind: string; feature: Geo; metres: number; climb: number; heights: number[]; seconds: number }
const TILES = {
  streets: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap contributors', maxZoom: 19 },
  terrain: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap contributors, SRTM · style © OpenTopoMap (CC-BY-SA)', maxZoom: 17 },
} as const
// Every line of points in a geometry (a point counts as a line of one).
const linesOf = (geometry: Geo | null | undefined): number[][][] => {
  if (!geometry) return []
  const c = geometry.coordinates as never
  switch (geometry.type) {
    case 'Point': return [[c]]
    case 'MultiPoint': case 'LineString': return [c]
    case 'MultiLineString': case 'Polygon': return c
    case 'MultiPolygon': return (c as number[][][][]).flat()
    case 'GeometryCollection': return (geometry.geometries ?? []).flatMap(linesOf)
    default: return []
  }
}
const metresBetween = ([lon1, lat1]: number[], [lon2, lat2]: number[]) => {
  const rad = Math.PI / 180, a = Math.sin((lat2 - lat1) * rad / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(a))
}
const KIND_NAMES: Record<string, string> = { Point: 'Place', MultiPoint: 'Places', LineString: 'Route', MultiLineString: 'Route', Polygon: 'Area', MultiPolygon: 'Area', GeometryCollection: 'Group' }
function placeOf(feature: Geo, i: number): Place {
  const props = feature.properties ?? {}
  const type = feature.geometry?.type ?? ''
  const lines = type.includes('Line') ? linesOf(feature.geometry) : []
  let metres = 0, climb = 0
  const heights: number[] = []
  for (const line of lines) line.forEach((point, j) => {
    if (j) {
      metres += metresBetween(line[j - 1], point)
      const rise = (point[2] ?? 0) - (line[j - 1][2] ?? 0)
      if (point[2] !== undefined && line[j - 1][2] !== undefined && rise > 0) climb += rise
    }
    if (point[2] !== undefined) heights.push(point[2])
  })
  const times = (props.coordinateProperties as { times?: unknown } | undefined)?.times
  const stamps = (Array.isArray(times) ? times.flat(2) : []).map(time => Date.parse(String(time))).filter(Number.isFinite)
  const seconds = stamps.length > 1 ? (Math.max(...stamps) - Math.min(...stamps)) / 1000 : 0
  const named = props.name ?? props.title ?? props.NAME ?? props.Name
  return { name: named ? String(named) : `${KIND_NAMES[type] ?? 'Shape'} ${i + 1}`, kind: KIND_NAMES[type] ?? 'Shape', feature, metres, climb, heights, seconds }
}
const distance = (metres: number) => metres >= 1000 ? `${(metres / 1000).toFixed(metres >= 100000 ? 0 : 1)} km` : `${Math.round(metres)} m`
const duration = (seconds: number) => { const h = Math.floor(seconds / 3600), m = Math.round(seconds % 3600 / 60); return h ? `${h} h ${m} min` : `${m} min` }
const about = (place: Place) => [place.metres ? distance(place.metres) : '', place.climb >= 1 ? `↑ ${Math.round(place.climb)} m` : '', place.seconds ? duration(place.seconds) : ''].filter(Boolean).join(' · ')

// A Guitar Pro 6 score shares the .gpx ending with GPS tracks: it is known by its first bytes.
const GUITAR_PRO = 'A Guitar Pro score'
async function readMap(file: File): Promise<Geo> {
  const ext = extensionOf(file.name)
  if (ext === 'geojson') return JSON.parse(await file.text()) as Geo
  if (ext === 'gpx' && /^BCF[SZ]/.test(await file.slice(0, 4).text())) throw new Error(GUITAR_PRO)
  if (ext === 'shp') {
    // Shapefiles (shpjs, MIT), with the names and fields (.dbf) and the projection (.prj) kept beside them on the computer.
    const shp = await addon<O3D>(fromNpm('shpjs@6.2.0'))
    const { besideIt } = await import('../lib/disk')
    const [table, projection] = await Promise.all([besideIt(file.name, 'dbf'), besideIt(file.name, 'prj')])
    const shapes = shp.parseShp(await file.arrayBuffer(), projection ? new TextDecoder().decode(projection) : undefined) as unknown[]
    const fields = table ? shp.parseDbf(table.buffer, (await besideIt(file.name, 'cpg')) ?? undefined) as Record<string, unknown>[] : []
    return { type: 'FeatureCollection', features: shapes.map((geometry, i) => ({ type: 'Feature', geometry, properties: fields[i] ?? {} })) } as Geo
  }
  if (ext === 'topojson') {
    const topology = JSON.parse(await file.text()) as { objects: Record<string, unknown> }
    const topojson = await addon<O3D>(fromNpm('topojson-client@3.1.0'))
    return { type: 'FeatureCollection', features: Object.values(topology.objects).flatMap(object => { const made = topojson.feature(topology, object) as Geo; return made.features ?? [made] }) }
  }
  let xml = ''
  if (ext === 'kmz') {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(file)
    const inside = zip.file('doc.kml') ?? zip.file(/\.kml$/i)[0]
    if (!inside) throw new Error('This KMZ has no KML inside it.')
    xml = await inside.async('string')
  } else xml = await file.text()
  const parsed = new DOMParser().parseFromString(xml, 'text/xml')
  if (parsed.querySelector('parsererror')) throw new Error('This file is not well-formed XML.')
  const togeojson = await addon<O3D>(fromNpm('@tmcw/togeojson@7.1.4'))
  return togeojson[ext === 'gpx' ? 'gpx' : ext === 'tcx' ? 'tcx' : 'kml'](parsed) as Geo
}

// The height along a route, as a small drawing.
function Profile({ heights }: { heights: number[] }) {
  if (heights.length < 2) return null
  const step = Math.max(1, Math.floor(heights.length / 400)), shown = heights.filter((_, i) => i % step === 0)
  const low = Math.min(...shown), high = Math.max(...shown), span = high - low || 1
  const points = shown.map((h, i) => `${((i / (shown.length - 1)) * 300).toFixed(1)},${(58 - ((h - low) / span) * 54).toFixed(1)}`).join(' ')
  return (
    <figure className="map-profile">
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Height along the route"><polygon points={`0,60 ${points} 300,60`} /><polyline points={points} /></svg>
      <figcaption>{`Height from ${Math.round(low)} m to ${Math.round(high)} m`}</figcaption>
    </figure>
  )
}

type Shown = import('leaflet').GeoJSON
const HIDDEN_KEYS = ['name', 'coordinateProperties', 'styleUrl', 'styleHash', 'styleMapHash', 'stroke', 'stroke-width', 'stroke-opacity', 'fill', 'fill-opacity', 'icon', '_gpxType']
export function MapView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<import('leaflet').Map | null>(null)
  const tiles = useRef<import('leaflet').TileLayer | null>(null)
  const layers = useRef(new Map<Place, Shown>())
  const [state, setState] = useState('Opening the map…')
  const [places, setPlaces] = useState<Place[]>([])
  const [chosen, setChosen] = useState<Place | null>(null)
  const [base, setBase] = useState<keyof typeof TILES>('streets')
  const [guitar, setGuitar] = useState(false)
  useEffect(() => {
    let gone = false
    const shown = layers.current
    void (async () => {
      try {
        const [L, geo] = await Promise.all([import('leaflet'), readMap(file), import('leaflet/dist/leaflet.css')])
        if (gone || !host.current) return
        const features = (geo.type === 'FeatureCollection' ? geo.features ?? [] : geo.type === 'Feature' ? [geo] : [{ type: 'Feature', geometry: geo, properties: {} }])
          .filter(feature => feature.geometry)
        if (!features.length) { setState('No places, routes or areas were found in this file.'); return }
        const found = features.map(placeOf)
        const made = L.map(host.current, { zoomControl: true, preferCanvas: true })
        map.current = made
        tiles.current = L.tileLayer(TILES.streets.url, TILES.streets).addTo(made)
        const accent = '#2f6fed'
        const all = L.featureGroup().addTo(made)
        for (const place of found) {
          const layer = L.geoJSON(place.feature as never, {
            style: { color: accent, weight: 4, opacity: 0.85, fillOpacity: 0.15 },
            pointToLayer: (_, at) => L.circleMarker(at, { radius: 6, color: accent, weight: 2, fillOpacity: 0.6 }),
          })
          layer.bindTooltip(place.name).on('click', () => setChosen(place)).addTo(all)
          shown.set(place, layer)
        }
        const fitAll = () => made.fitBounds(all.getBounds().pad(0.1), { maxZoom: found.every(place => place.kind.startsWith('Place')) ? 13 : 16 })
        fitAll()
        // The map's room changes as it settles (the panel about a place opens beside it): until the reader moves the
        // map, everything stays framed in what room it has.
        let moved = false
        const touch = () => { moved = true }
        host.current.addEventListener('pointerdown', touch, { once: true })
        host.current.addEventListener('wheel', touch, { once: true, passive: true })
        const room = new ResizeObserver(() => { made.invalidateSize(); if (!moved) fitAll() })
        room.observe(host.current)
        made.on('unload', () => room.disconnect())
        setPlaces(found)
        setChosen(found.length === 1 ? found[0] : null)
        setState('')
        remember(file.name, found.map(place => [place.name, place.feature.properties?.description ?? place.feature.properties?.desc ?? ''].join('\n')))
      } catch (error) { if (!gone) { if ((error as Error)?.message === GUITAR_PRO) setGuitar(true); else setState(error instanceof SyntaxError ? 'This file is not well-formed GeoJSON.' : addonProblem(error)) } }
    })()
    return () => { gone = true; map.current?.remove(); map.current = null; shown.clear() }
  }, [file])
  useEffect(() => {
    void import('leaflet').then(L => {
      if (!map.current) return
      tiles.current?.remove()
      tiles.current = L.tileLayer(TILES[base].url, TILES[base]).addTo(map.current)
    })
  }, [base])
  const go = (place: Place) => {
    setChosen(place)
    const bounds = layers.current.get(place)?.getBounds()
    if (bounds?.isValid()) map.current?.fitBounds(bounds.pad(0.15), { maxZoom: place.kind.startsWith('Place') ? 13 : 16 })
  }
  // What a map app offers: where I am, how far it is between points tapped on the map, and the shapes saved again
  // as GeoJSON or GPX for another app or a GPS.
  const [measuring, setMeasuring] = useState(false)
  const [measured, setMeasured] = useState(0)
  useEffect(() => {
    const m = map.current
    if (!m || !measuring) return
    let line: import('leaflet').Polyline | null = null
    const points: [number, number][] = []
    const tap = (e: import('leaflet').LeafletMouseEvent) => void import('leaflet').then(L => {
      points.push([e.latlng.lat, e.latlng.lng])
      line?.remove()
      line = L.polyline(points, { color: '#e5484d', weight: 3, dashArray: '6 6' }).addTo(m)
      setMeasured(points.reduce((sum, p, i) => i ? sum + metresBetween([points[i - 1][1], points[i - 1][0]], [p[1], p[0]]) : 0, 0))
    })
    m.on('click', tap)
    m.getContainer().style.cursor = 'crosshair'
    return () => { m.off('click', tap); line?.remove(); m.getContainer().style.cursor = ''; setMeasured(0) }
  }, [measuring])
  const locate = () => void import('leaflet').then(L => {
    const m = map.current
    if (!m) return
    m.once('locationfound', (e: import('leaflet').LocationEvent) => { L.circleMarker(e.latlng, { radius: 7, color: '#fff', weight: 2, fillColor: '#2f7cf6', fillOpacity: 1 }).addTo(m); L.circle(e.latlng, { radius: e.accuracy, weight: 0, fillOpacity: 0.12 }).addTo(m) })
    m.once('locationerror', () => setState('Your place could not be found: the device did not allow it, or does not know.'))
    m.locate({ setView: true, maxZoom: 15 })
  })
  const saveGeoJson = () => void saveFileAs(`${baseName(file.name)}.geojson`, new TextEncoder().encode(JSON.stringify({ type: 'FeatureCollection', features: places.map(p => p.feature) }, null, 1)))
  const saveGpx = () => {
    const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    const pt = (tag: string, p: number[]) => `<${tag} lat="${p[1]}" lon="${p[0]}">${p[2] !== undefined ? `<ele>${p[2]}</ele>` : ''}</${tag}>`
    const body = places.map(place => {
      const geometry = place.feature.geometry
      if (geometry?.type === 'Point') return `<wpt lat="${(geometry.coordinates as number[])[1]}" lon="${(geometry.coordinates as number[])[0]}"><name>${esc(place.name)}</name></wpt>`
      const lines = linesOf(geometry).filter(line => line.length > 1)
      return lines.length ? `<trk><name>${esc(place.name)}</name>${lines.map(line => `<trkseg>${line.map(p => pt('trkpt', p)).join('')}</trkseg>`).join('')}</trk>` : ''
    }).join('\n')
    void saveFileAs(`${baseName(file.name)}.gpx`, new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Sidepage" xmlns="http://www.topografix.com/GPX/1/1">\n${body}\n</gpx>\n`))
  }
  const saveKml = () => {
    const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    const run = (points: number[][]) => `<coordinates>${points.map(p => p.slice(0, 3).join(',')).join(' ')}</coordinates>`
    const shape = (g: Geo | null | undefined): string => {
      const c = g?.coordinates as never
      switch (g?.type) {
        case 'Point': return `<Point>${run([c])}</Point>`
        case 'LineString': return `<LineString>${run(c)}</LineString>`
        case 'Polygon': return `<Polygon>${(c as number[][][]).map((ring, i) => i ? `<innerBoundaryIs><LinearRing>${run(ring)}</LinearRing></innerBoundaryIs>` : `<outerBoundaryIs><LinearRing>${run(ring)}</LinearRing></outerBoundaryIs>`).join('')}</Polygon>`
        case 'MultiPoint': case 'MultiLineString': case 'MultiPolygon': return `<MultiGeometry>${(c as unknown[]).map(one => shape({ type: g.type.slice(5), coordinates: one })).join('')}</MultiGeometry>`
        case 'GeometryCollection': return `<MultiGeometry>${(g.geometries ?? []).map(shape).join('')}</MultiGeometry>`
        default: return ''
      }
    }
    const body = places.map(place => { const said = place.feature.properties?.description ?? place.feature.properties?.desc; return `<Placemark><name>${esc(place.name)}</name>${typeof said === 'string' ? `<description>${esc(said)}</description>` : ''}${shape(place.feature.geometry)}</Placemark>` }).join('\n')
    void saveFileAs(`${baseName(file.name)}.kml`, new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(baseName(file.name))}</name>\n${body}\n</Document></kml>\n`))
  }
  const details = chosen ? Object.entries(chosen.feature.properties ?? {})
    .filter(([key, value]) => !HIDDEN_KEYS.includes(key) && value !== null && value !== '' && typeof value !== 'object').slice(0, 12) : []
  const total = places.reduce((sum, place) => sum + place.metres, 0)
  if (guitar) return <Suspense fallback={null}><GuitarScore file={file} /></Suspense>
  return (
    <Frame state={state} bar={<>
      <span className="viewer-pos">{places.length ? `${places.length} ${places.length === 1 ? 'shape' : 'shapes'}${total ? ` · ${distance(total)}` : ''}` : ''}</span>
      {places.length > 0 && <span className="map-bases">{(Object.keys(TILES) as (keyof typeof TILES)[]).map(name =>
        <button key={name} className={base === name ? 'on' : ''} aria-pressed={base === name} onClick={() => setBase(name)}>{name === 'streets' ? 'Streets' : 'Terrain'}</button>)}</span>}
      {places.length > 0 && <>
        <Tool quiet icon={LocateFixed} label="Where I am" onClick={locate} />
        <Tool quiet icon={Ruler} label={measuring ? (measured ? distance(measured) : 'Tap the map') : 'Measure'} hint="Tap points on the map to measure the distance along them" on={measuring} onClick={() => setMeasuring(!measuring)} />
        <Menu icon={Download} label="Save as" quiet>
          <div className="picture-menu">
            <button onClick={saveGpx}><Download size={16} />GPX, for a GPS or a fitness app</button>
            <button onClick={saveKml}><Download size={16} />KML, for Google Earth and My Maps</button>
            <button onClick={saveGeoJson}><Download size={16} />GeoJSON</button>
          </div>
        </Menu>
      </>}
      {chosen && <Tool icon={StickyNote} label="Put in notes" onClick={() => sendQuote({ text: `${chosen.name}${about(chosen) ? ` (${about(chosen)})` : ''}`, source: baseName(file.name), book: file.name })} />}
    </>}>
      <div className="map-view">
        <div ref={host} className="map-host" />
        {places.length > 0 && <aside className="map-side">
          {chosen && <section className="map-chosen">
            <h4>{chosen.name}</h4>
            {about(chosen) && <p className="menu-note">{about(chosen)}</p>}
            <Profile heights={chosen.heights} />
            {details.length > 0 && <dl>{details.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value).replace(/<[^>]*>/g, ' ').slice(0, 300)}</dd></div>)}</dl>}
          </section>}
          {places.length > 1 && <ol className="map-list">{places.slice(0, 500).map((place, i) =>
            <li key={i}><button className={place === chosen ? 'on' : ''} onClick={() => go(place)}><span>{place.name}</span><small>{[place.kind, about(place)].filter(Boolean).join(' · ')}</small></button></li>)}</ol>}
        </aside>}
      </div>
    </Frame>
  )
}
