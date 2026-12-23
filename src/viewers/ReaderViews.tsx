import { many } from '../lib/counts'
import { uiLocale } from '../lib/language'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { PINCH_INSIDE } from '../lib/pinch'
import { Aperture, ArrowLeft, ArrowRight, Contrast, Copy, FileDown, House, KeyRound, ListTree, Lock, Maximize, Minus, Music, Pause, Play, Plus, RotateCcw, Square, StickyNote, Timer } from 'lucide-react'
import { Aside, WithAside, useAsideOpen } from './Aside'
import { Tool } from '../ui'
import { FactTools, GridTools } from './Takeaway'
import { Frame, sizeOf } from './MoreViews'
import { ArrayTable, showValue } from './SmallViews'
import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { baseName, extensionOf, saveFileAs, sendClip, sendQuote } from '../lib/platform'
import type { XpsPage } from '../lib/xps'

// Kinds of file read by an engine fetched the first time one is opened: Access databases, medical scans (DICOM),
// scientific data (HDF5, NetCDF), Guitar Pro and ABC scores, XPS documents, BPMN process maps, files locked with
// OpenPGP, and AutoCAD drawings (DWG).

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const openInSidepage = (file: File) => window.dispatchEvent(new CustomEvent('sidepage:open-file', { detail: file }))
const CodeView = lazy(() => import('./CodeView'))
const DxfView = lazy(() => import('./StructuredViews').then(m => ({ default: m.DxfView })))

// Heavy work (turning a document or drawing into another form) in a worker of its own, so the app stays free.
function inWorker(source: string, input: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const worker = new Worker(url, { type: 'module' })
    const done = () => { worker.terminate(); URL.revokeObjectURL(url) }
    worker.onmessage = (e: MessageEvent<{ out?: Uint8Array; error?: string }>) => { done(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.out!) }
    worker.onerror = e => { done(); reject(new Error(e.message || 'The converter stopped.')) }
    worker.postMessage(input, [input.buffer])
  })
}
// The engine is fetched inside the handler: one that waits for its WebAssembly as it loads would miss the message.
const workerSource = (module: string, body: string) => `onmessage = async e => {
  try { const engine = await import('${module}'); const input = e.data; const out = await (async () => { ${body} })(); postMessage({ out }, [out.buffer]) }
  catch (error) { postMessage({ error: String(error?.message ?? error) }) }
}`
// A file whose bytes are read once it opens.
function useLoaded<T>(file: File, read: (file: File) => Promise<T>, opening: string) {
  const [found, setFound] = useState<T | null>(null)
  const [state, setState] = useState(opening)
  useEffect(() => {
    let gone = false
    setFound(null); setState(opening)
    read(file).then(r => { if (!gone) { setFound(r); setState('') } }).catch(error => { if (!gone) setState(addonProblem(error)) })
    return () => { gone = true }
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  return [found, state, setState] as const
}

// ── Access databases (.mdb, .accdb): every table, as Access shows it (mdb-reader, MIT) ──
type Db = { names: string[]; table(name: string): { heads: string[]; rows: unknown[][] } }
async function openDb(file: File, password?: string): Promise<Db> {
  const [{ default: MDBReader }, { Buffer }] = await Promise.all([addon<Any>(fromNpm('mdb-reader@3.2.2')), addon<Any>(fromNpm('buffer@6.0.3'))])
  const reader = new MDBReader(Buffer.from(await file.arrayBuffer()), password ? { password } : undefined)
  return {
    names: reader.getTableNames() as string[],
    table(name) {
      const t = reader.getTable(name)
      const heads = t.getColumnNames() as string[]
      return { heads, rows: (t.getData() as Record<string, unknown>[]).map(row => heads.map(h => row[h])) }
    },
  }
}
const csvCell = (v: unknown) => { const s = v instanceof Date ? v.toISOString() : showValue(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function AccessView({ file }: { file: File }) {
  const [db, setDb] = useState<Db | null>(null)
  const [state, setState] = useState('Opening the database…')
  const [locked, setLocked] = useState(false)
  const [password, setPassword] = useState('')
  const [chosen, setChosen] = useState('')
  const [table, setTable] = useState<{ heads: string[]; rows: unknown[][] } | null>(null)
  const open = async (pw?: string) => {
    try {
      const made = await openDb(file, pw)
      setDb(made); setLocked(false); setState(made.names.length ? '' : 'This database has no tables.')
      setChosen(made.names[0] ?? '')
    } catch (error) {
      if (/password|encrypt/i.test(String(error))) { setLocked(true); setState(pw ? 'That password does not open it.' : '') } else setState(`This database could not be opened. ${addonProblem(error)}`)
    }
  }
  useEffect(() => { setDb(null); setTable(null); void open() }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (db && chosen) { try { setTable(db.table(chosen)) } catch (error) { setState(addonProblem(error)) } } }, [db, chosen])
  const saveCsv = () => table && void saveFileAs(`${baseName(file.name)} ${chosen}.csv`, new TextEncoder().encode([table.heads, ...table.rows].map(r => r.map(csvCell).join(',')).join('\r\n')))
  if (locked) return (
    <Frame state={state}>
      <form className="unlock" onSubmit={e => { e.preventDefault(); if (password) void open(password) }}>
        <Lock size={28} strokeWidth={1.5} />
        <p><b>{baseName(file.name)}</b> is locked with a password.</p>
        <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" aria-label="Password" />
        <button type="submit" disabled={!password}>Open</button>
      </form>
    </Frame>
  )
  return (
    <Frame state={state} bar={db && <>
      <select className="small-pick" value={chosen} onChange={e => setChosen(e.target.value)} aria-label="Table">{db.names.map(n => <option key={n}>{n}</option>)}</select>
      {table && <span className="file-facts"><span>{`${many(table.rows.length, 'row')} · ${many(table.heads.length, 'field')}`}</span></span>}
      <span className="grow" />
      {table && <GridTools saved file={file} name={chosen} heads={table.heads} rows={table.rows.length} cell={(r, c) => showValue(table.rows[r][c])} />}
      <Tool quiet icon={FileDown} label="Save as CSV" hint="Save this table as a CSV file, for any spreadsheet" onClick={saveCsv} />
    </>}>
      {table && <ArrayTable heads={table.heads} rows={table.rows.length} cell={(r, c) => showValue(table.rows[r][c])} index={false} />}
    </Frame>
  )
}

// ── Medical scans (DICOM): the picture with window and level, as a radiology viewer shows it (dicom-parser, MIT) ──
type Scan = {
  rows: number; columns: number; frames: number; rgb: boolean; inverted: boolean
  pixels(frame: number): Promise<ArrayLike<number> | ImageBitmap>
  center: number; width: number; low: number; high: number
  facts: Record<string, string>
}
const PRESETS: Record<string, [number, number]> = { Brain: [40, 80], 'Soft tissue': [50, 400], Lung: [-600, 1500], Bone: [400, 1800], Liver: [60, 160] }
async function readScan(file: File): Promise<Scan> {
  const m = await addon<Any>(fromNpm('dicom-parser@1.8.21'))
  const dp = m.default ?? m
  const bytes = new Uint8Array(await file.arrayBuffer())
  let ds: Any
  try { ds = dp.parseDicom(bytes) } catch { ds = dp.parseDicom(bytes, { TransferSyntaxUID: '1.2.840.10008.1.2' }) }
  const pixel = ds.elements.x7fe00010
  if (!pixel) throw new Error('This DICOM file holds no picture (a report or a list, perhaps).')
  const rows = ds.uint16('x00280010'), columns = ds.uint16('x00280011')
  const bits = ds.uint16('x00280100') ?? 16, signed = ds.uint16('x00280103') === 1, samples = ds.uint16('x00280002') ?? 1
  const frames = parseInt(ds.string('x00280008') ?? '1', 10) || 1
  const slope = ds.floatString('x00281053') ?? 1, intercept = ds.floatString('x00281052') ?? 0
  const photometric = (ds.string('x00280004') ?? 'MONOCHROME2').trim()
  const syntax = ds.string('x00020010') ?? '1.2.840.10008.1.2'
  const each = rows * columns * samples
  let pixels: Scan['pixels']
  if (pixel.encapsulatedPixelData) {
    if (!['1.2.840.10008.1.2.4.50', '1.2.840.10008.1.2.4.51', '1.2.840.10008.1.2.4.57', '1.2.840.10008.1.2.4.70'].includes(syntax) || bits > 8)
      throw new Error('This scan is compressed in a way Sidepage cannot show yet.')
    pixels = async frame => {
      const data = frames > 1 || pixel.fragments.length === 1 ? dp.readEncapsulatedImageFrame(ds, pixel, frame) : dp.readEncapsulatedPixelDataFromFragments(ds, pixel, 0, pixel.fragments.length)
      return createImageBitmap(new Blob([Uint8Array.from(data as Uint8Array)], { type: 'image/jpeg' }))
    }
  } else {
    const at = pixel.dataOffset, buffer = bytes.buffer.slice(bytes.byteOffset + at, bytes.byteOffset + at + pixel.length)
    const all = bits === 8 ? new Uint8Array(buffer) : bits === 32 ? (signed ? new Int32Array(buffer) : new Uint32Array(buffer)) : signed ? new Int16Array(buffer.slice(0, buffer.byteLength & ~1)) : new Uint16Array(buffer.slice(0, buffer.byteLength & ~1))
    pixels = async frame => all.subarray(frame * each, (frame + 1) * each)
  }
  // The range of values, for "Full range" and when the file names no window.
  let low = Infinity, high = -Infinity
  const first = await pixels(0)
  if (!(first instanceof ImageBitmap)) {
    for (let i = 0; i < first.length; i += Math.max(1, samples)) { const v = first[i] * slope + intercept; if (v < low) low = v; if (v > high) high = v }
  } else { low = 0; high = 255 }
  const centers = (ds.string('x00281050') ?? '').split('\\').map(Number), widths = (ds.string('x00281051') ?? '').split('\\').map(Number)
  const center = Number.isFinite(centers[0]) && ds.string('x00281050') ? centers[0] : (low + high) / 2
  const width = Number.isFinite(widths[0]) && widths[0] > 0 ? widths[0] : Math.max(1, high - low)
  const date = (s?: string) => s && /^\d{8}$/.test(s.trim()) ? new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)).toLocaleDateString(uiLocale()) : (s ?? '')
  return {
    rows, columns, frames, rgb: samples === 3, inverted: photometric === 'MONOCHROME1', low, high, center, width,
    pixels,
    facts: {
      patient: (ds.string('x00100010') ?? '').replace(/\^+/g, ' ').trim(), id: ds.string('x00100020') ?? '', born: date(ds.string('x00100030')),
      date: date(ds.string('x00080020')), study: ds.string('x00081030') ?? '', series: ds.string('x0008103e') ?? '', modality: ds.string('x00080060') ?? '',
      place: ds.string('x00080080') ?? '', spacing: ds.string('x00280030') ?? '', slope: String(slope), intercept: String(intercept),
    },
  }
}
export function DicomView({ file }: { file: File }) {
  const [scan, state] = useLoaded(file, readScan, 'Opening the scan…')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState(0)
  const [win, setWin] = useState<[number, number] | null>(null)
  const [invert, setInvert] = useState(false)
  const [preset, setPreset] = useState('As saved')
  const raw = useRef<ArrayLike<number> | ImageBitmap | null>(null)
  const [ready, setReady] = useState(0)
  useEffect(() => { if (scan) { setWin([scan.center, scan.width]); setFrame(0); setPreset('As saved') } }, [scan])
  useEffect(() => {
    if (!scan) return
    let gone = false
    void scan.pixels(frame).then(p => { if (!gone) { raw.current = p; setReady(n => n + 1) } })
    return () => { gone = true }
  }, [scan, frame])
  // Drawn again only when the window, the frame or the inversion changes.
  useEffect(() => {
    const c = canvas.current, p = raw.current
    if (!scan || !c || !p || !win) return
    c.width = scan.columns; c.height = scan.rows
    const g = c.getContext('2d')!
    if (p instanceof ImageBitmap) { g.filter = (scan.inverted !== invert) ? 'invert(1)' : 'none'; g.drawImage(p, 0, 0); return }
    const out = g.createImageData(scan.columns, scan.rows), d = out.data
    const slope = Number(scan.facts.slope), intercept = Number(scan.facts.intercept)
    const [center, width] = win, flip = scan.inverted !== invert
    const lo = center - 0.5 - (width - 1) / 2, span = Math.max(1, width - 1)
    for (let i = 0, j = 0; j < d.length; j += 4) {
      if (scan.rgb) { d[j] = p[i++]; d[j + 1] = p[i++]; d[j + 2] = p[i++]; if (flip) { d[j] = 255 - d[j]; d[j + 1] = 255 - d[j + 1]; d[j + 2] = 255 - d[j + 2] } }
      else {
        let v = ((p[i++] * slope + intercept - lo) / span) * 255
        v = v < 0 ? 0 : v > 255 ? 255 : v
        if (flip) v = 255 - v
        d[j] = d[j + 1] = d[j + 2] = v
      }
      d[j + 3] = 255
    }
    g.putImageData(out, 0, 0)
  }, [scan, win, invert, ready])
  // Dragging on the picture changes the window, as in every radiology viewer: across for width, up and down for level.
  const drag = useRef<{ x: number; y: number; win: [number, number] } | null>(null)
  const down = (e: React.PointerEvent) => { if (!win) return; drag.current = { x: e.clientX, y: e.clientY, win }; (e.target as Element).setPointerCapture(e.pointerId) }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !scan) return
    const step = Math.max(1, (scan.high - scan.low) / 400)
    setWin([d.win[0] + (e.clientY - d.y) * step, Math.max(1, d.win[1] + (e.clientX - d.x) * step)])
    setPreset('')
  }
  const choose = (name: string) => {
    if (!scan) return
    setPreset(name)
    setWin(name === 'As saved' ? [scan.center, scan.width] : name === 'Full range' ? [(scan.low + scan.high) / 2, Math.max(1, scan.high - scan.low)] : PRESETS[name])
  }
  const savePicture = () => canvas.current?.toBlob(b => b && void b.arrayBuffer().then(a => saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(a))), 'image/png')
  const f = scan?.facts
  return (
    <Frame state={state} bar={scan && <>
      <select className="small-pick" value={preset} onChange={e => choose(e.target.value)} aria-label="Window">
        {preset === '' && <option value="">Your own</option>}
        <option>As saved</option><option>Full range</option>
        {f?.modality === 'CT' && Object.keys(PRESETS).map(p => <option key={p}>{p}</option>)}
      </select>
      <Tool quiet icon={Contrast} label="Invert" on={invert} onClick={() => setInvert(!invert)} />
      <Tool quiet icon={RotateCcw} label="Back as saved" onClick={() => { choose('As saved'); setInvert(false) }} />
      <span className="grow" />
      <Tool quiet icon={FileDown} label="Save as picture" onClick={savePicture} />
    </>}>
      {scan && (
        <div className="dicom">
          <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} aria-label="The scan: drag across for width, up and down for level" />
          <div className="dicom-corner top-left">{f?.patient && <b>{f.patient}</b>}{f?.id && <span>{f.id}</span>}{f?.born && <span>Born {f.born}</span>}</div>
          <div className="dicom-corner top-right">{f?.place && <span>{f.place}</span>}{f?.study && <span>{f.study}</span>}{f?.series && <span>{f.series}</span>}{f?.date && <span>{f.date}</span>}</div>
          <div className="dicom-corner bottom-left">{win && <span>W {Math.round(win[1])} L {Math.round(win[0])}</span>}<span>{f?.modality} {scan.columns} × {scan.rows}</span></div>
          {scan.frames > 1 && (
            <label className="dicom-frames">
              <span>{frame + 1} / {scan.frames}</span>
              <input type="range" min={0} max={scan.frames - 1} value={frame} onChange={e => setFrame(Number(e.target.value))} aria-label="Frame" />
            </label>
          )}
        </div>
      )}
    </Frame>
  )
}

// ── Scientific data (HDF5, and NetCDF from climate and ocean models): a tree of groups and arrays, as HDFView shows it ──
type DataNode = { name: string; path: string; children?: DataNode[]; shape?: number[]; type?: string; attrs: [string, string][]; read?: () => { values: ArrayLike<unknown>; shape: number[]; cut: boolean } }
const LIMIT = 2_000_000
const product = (shape: number[]) => shape.reduce((a, n) => a * n, 1)
async function readHdf(file: File): Promise<{ root: DataNode; close(): void }> {
  if (file.size > 1024 ** 3) throw new Error('Data files over 1 GB are not opened here yet.')
  const h5 = await addon<Any>(fromNpm('h5wasm@0.11.1', 'dist/esm/hdf5_hl.js'))
  const Module = await h5.ready
  const path = `/${Date.now()}-${Math.random().toString(36).slice(2)}.h5`
  Module.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()))
  const f = new h5.File(path, 'r')
  const attrsOf = (obj: Any): [string, string][] => { try { return Object.entries(obj.attrs ?? {}).map(([k, a]) => [k, showValue((a as Any).value)]) } catch { return [] } }
  const build = (obj: Any, name: string, at: string): DataNode => {
    if (obj instanceof h5.Group) return { name, path: at || '/', attrs: attrsOf(obj), children: (obj.keys() as string[]).map(k => { try { return build(obj.get(k), k, `${at}/${k}`) } catch { return { name: k, path: `${at}/${k}`, attrs: [] } } }) }
    if (obj instanceof h5.Dataset) {
      const shape = (obj.shape ?? []) as number[]
      return {
        name, path: at, shape, type: typeof obj.dtype === 'string' ? obj.dtype : JSON.stringify(obj.dtype), attrs: attrsOf(obj),
        read: () => {
          if (product(shape) <= LIMIT || !shape.length) { const v = obj.value; return { values: (v && typeof v === 'object' && 'length' in v) ? v : [v], shape, cut: false } }
          const keep = Math.max(1, Math.floor(LIMIT / product(shape.slice(1))))
          return { values: obj.slice([[0, keep]]), shape: [keep, ...shape.slice(1)], cut: true }
        },
      }
    }
    return { name, path: at, attrs: [], type: 'Link' }
  }
  return { root: build(f, baseName(file.name), ''), close: () => { try { f.close(); Module.FS.unlink(path) } catch { /* already gone */ } } }
}
async function readNetcdf(file: File): Promise<{ root: DataNode; close(): void }> {
  const { NetCDFReader } = await addon<Any>(fromNpm('netcdfjs@4.0.0'))
  const r = new NetCDFReader(await file.arrayBuffer())
  const dims = r.dimensions as { name: string; size: number }[]
  const records = r.recordDimension?.length ?? 0
  const children: DataNode[] = (r.variables as Any[]).map(v => {
    const shape = (v.dimensions as number[]).map(i => dims[i].size || records)
    return {
      name: v.name, path: `/${v.name}`, shape, type: v.type, attrs: (v.attributes as Any[]).map(a => [a.name, showValue(a.value)] as [string, string]),
      read: () => { const data = r.getDataVariable(v.name); const flat = Array.isArray(data) ? data.flat(Infinity) : [data]; return { values: flat, shape, cut: false } },
    }
  })
  const attrs: [string, string][] = [...(r.globalAttributes as Any[]).map(a => [a.name, showValue(a.value)] as [string, string]), ['Dimensions', dims.map(d => `${d.name} ${d.size || `${records} (grows)`}`).join(', ')]]
  return { root: { name: baseName(file.name), path: '/', attrs, children }, close: () => {} }
}
function TreeItem({ node, depth, chosen, onChoose }: { node: DataNode; depth: number; chosen: DataNode | null; onChoose(n: DataNode): void }) {
  const [open, setOpen] = useState(depth < 1)
  return (
    <>
      <button className={`data-node${chosen === node ? ' on' : ''}`} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => { onChoose(node); if (node.children) setOpen(!open || chosen !== node) }}>
        <span className="data-node-mark">{node.children ? (open ? '▾' : '▸') : '·'}</span>
        <span className="data-node-name">{node.name}</span>
        {node.shape && <span className="data-node-shape">{node.shape.length ? node.shape.join('×') : '1'}</span>}
      </button>
      {open && node.children?.map(child => <TreeItem key={child.path} node={child} depth={depth + 1} chosen={chosen} onChoose={onChoose} />)}
    </>
  )
}
export function DataTreeView({ file }: { file: File }) {
  const [kind, setKind] = useState<'hdf' | 'cdf' | 'text' | null>(null)
  const [data, setData] = useState<{ root: DataNode; close(): void } | null>(null)
  const [chosen, setChosen] = useState<DataNode | null>(null)
  const [state, setState] = useState('Opening the data…')
  useEffect(() => {
    let gone = false, made: { close(): void } | null = null
    void (async () => {
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
      const found = head[0] === 0x89 && head[1] === 0x48 && head[2] === 0x44 && head[3] === 0x46 ? 'hdf' : head[0] === 0x43 && head[1] === 0x44 && head[2] === 0x46 ? 'cdf' : extensionOf(file.name) === 'nc' ? 'text' : 'hdf'
      if (gone) return
      setKind(found)
      if (found === 'text') return
      // HDF4, the older kind (NASA's satellite files keep it), is not HDF5: no reader here knows it yet.
      if (head[0] === 0x0e && head[1] === 0x03 && head[2] === 0x13 && head[3] === 0x01) throw new Error('This is an HDF4 file, the older kind. Only HDF5 and NetCDF are read here.')
      const opened = await (found === 'hdf' ? readHdf(file) : readNetcdf(file))
      if (gone) { opened.close(); return }
      made = opened
      setData(opened); setChosen(opened.root.children?.find(c => c.read) ?? opened.root); setState('')
    })().catch(error => { if (!gone) setState(`This data could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made?.close() }
  }, [file])
  const [values, setValues] = useState<ReturnType<NonNullable<DataNode['read']>> | null>(null)
  useEffect(() => { setValues(null); if (chosen?.read) { try { setValues(chosen.read()) } catch (error) { setState(addonProblem(error)) } } }, [chosen])
  // G-code (for machines that cut and print) also ends in .nc.
  if (kind === 'text') return <Suspense fallback={null}><CodeView file={file} /></Suspense>
  const rows = values ? (values.shape.length ? values.shape[0] : 1) : 0
  const columns = values ? Math.max(1, Math.round(product(values.shape) / Math.max(1, rows))) : 0
  return (
    <Frame state={state} bar={data && <>
      <span className="file-facts"><b>{baseName(file.name)}</b><span>{kind === 'hdf' ? 'HDF5' : 'NetCDF'} · {sizeOf(file.size)}</span></span>
      <span className="grow" />
      {values ? <GridTools file={file} name={chosen?.path} heads={Array.from({ length: columns }, (_, c) => String(c))} rows={rows} cell={(r, c) => showValue(values.values[r * columns + c])} /> : <FactTools file={file} />}
    </>}>
      {data && (
        <div className="data-tree">
          <nav className="data-nodes" aria-label="Groups and arrays"><TreeItem node={data.root} depth={0} chosen={chosen} onChoose={setChosen} /></nav>
          <section className="data-detail">
            {chosen && (
              <dl className="small-facts">
                <div><dt>Path</dt><dd><code>{chosen.path}</code></dd></div>
                {chosen.shape && <div><dt>Shape</dt><dd>{chosen.shape.length ? chosen.shape.join(' × ') : 'One value'}</dd></div>}
                {chosen.type && <div><dt>Type</dt><dd>{chosen.type}</dd></div>}
                {chosen.children && <div><dt>Holds</dt><dd>{many(chosen.children.length, 'item')}</dd></div>}
                {chosen.attrs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
            {values && (
              <div className="data-values">
                <ArrayTable heads={Array.from({ length: columns }, (_, c) => String(c))} rows={rows} cell={(r, c) => showValue(values.values[r * columns + c])} />
                {values.cut && <p className="small-note">The first {rows} rows are shown.</p>}
              </div>
            )}
          </section>
        </div>
      )}
    </Frame>
  )
}

// ── Guitar Pro scores (.gp, .gp3, .gp4, .gp5, .gpx): notation and tab with playback (alphaTab, MPL-2.0) ──
const ALPHATAB = fromNpm('@coderline/alphatab@1.9.0', 'dist/')
export function GuitarProView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const api = useRef<Any>(null)
  const [state, setState] = useState('Fetching the score viewer…')
  const [score, setScore] = useState<{ title: string; artist: string; tracks: { index: number; name: string }[]; tempo: number } | null>(null)
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [metronome, setMetronome] = useState(false)
  useEffect(() => {
    let gone = false
    void (async () => {
      const at = await addon<Any>(`${ALPHATAB}alphaTab.mjs`)
      if (gone || !host.current) return
      const s = new at.Settings()
      s.core.fontDirectory = `${ALPHATAB}font/`
      s.core.scriptFile = `${ALPHATAB}alphaTab.mjs`
      s.player.enablePlayer = true
      s.player.soundFont = `${ALPHATAB}soundfont/sonivox.sf2`
      s.player.scrollElement = scroller.current
      const made = new at.AlphaTabApi(host.current, s)
      api.current = made
      setState('Opening the score…')
      made.error.on((e: Any) => { if (!gone) setState(`This score could not be opened. ${addonProblem(e?.error ?? e)}`) })
      made.scoreLoaded.on((sc: Any) => { if (!gone) setScore({ title: sc.title, artist: sc.artist, tempo: sc.tempo, tracks: sc.tracks.map((t: Any) => ({ index: t.index, name: t.name || `Track ${t.index + 1}` })) }) })
      made.renderFinished.on(() => { if (!gone) setState('') })
      made.playerReady.on(() => { if (!gone) setReady(true) })
      made.playerStateChanged.on((e: Any) => { if (!gone) setPlaying(e.state === 1) })
      made.load(await file.arrayBuffer())
    })().catch(error => { if (!gone) setState(`This score could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; api.current?.destroy(); api.current = null }
  }, [file])
  const chooseTrack = (index: number) => { setTrack(index); const a = api.current; if (a?.score) a.renderTracks([a.score.tracks[index]]) }
  useEffect(() => { if (api.current) api.current.playbackSpeed = speed }, [speed])
  useEffect(() => { if (api.current) api.current.metronomeVolume = metronome ? 1 : 0 }, [metronome])
  return (
    <Frame state={state} bar={score && <>
      <Tool icon={playing ? Pause : Play} label={playing ? 'Pause' : 'Play'} disabled={!ready} hint={ready ? undefined : 'The sounds are still coming'} onClick={() => api.current?.playPause()} />
      <Tool quiet icon={Square} label="Stop" disabled={!ready} onClick={() => api.current?.stop()} />
      {score.tracks.length > 1 && <select className="small-pick" value={track} onChange={e => chooseTrack(Number(e.target.value))} aria-label="Track">{score.tracks.map(t => <option key={t.index} value={t.index}>{t.name}</option>)}</select>}
      <select className="small-pick" value={speed} onChange={e => setSpeed(Number(e.target.value))} aria-label="Speed">{[0.5, 0.75, 1, 1.25, 1.5].map(v => <option key={v} value={v}>{v === 1 ? 'Speed' : `${v * 100}%`}</option>)}</select>
      <Tool quiet icon={Timer} label="Metronome" on={metronome} onClick={() => setMetronome(!metronome)} />
      <span className="grow" />
      <span className="file-facts"><span>{[score.title, score.artist].filter(Boolean).join(' · ')}</span></span>
    </>}>
      <div ref={scroller} className="score-paper"><div ref={host} /></div>
    </Frame>
  )
}

// ── ABC music notation: the tune engraved, played, transposed and saved as MIDI (abcjs, MIT) ──
export function AbcView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const [text, state, setState] = useLoaded(file, f => f.text(), 'Opening the tune…')
  const [abcjs, setAbcjs] = useState<Any>(null)
  const [tune, setTune] = useState(0)
  const [shift, setShift] = useState(0)
  const [playing, setPlaying] = useState(false)
  const playback = useRef<{ synth: Any; timing: Any } | null>(null)
  const visual = useRef<Any>(null)
  const tunes = text ? text.split(/(?=^X:)/m).filter(t => /^X:/m.test(t)) : []
  const titles = tunes.map((t, i) => t.match(/^T:(.*)$/m)?.[1]?.trim() || `Tune ${i + 1}`)
  useEffect(() => { void addon<Any>(fromNpm('abcjs@6.7.3')).then(m => setAbcjs(m.default ?? m)).catch(error => setState(addonProblem(error))) }, [setState])
  const stop = () => {
    playback.current?.synth.stop(); playback.current?.timing.stop(); playback.current = null; setPlaying(false)
    host.current?.querySelectorAll('.abc-playing').forEach(el => el.classList.remove('abc-playing'))
  }
  useEffect(() => {
    if (!abcjs || !host.current || !tunes.length) return
    stop()
    visual.current = abcjs.renderAbc(host.current, tunes[tune] ?? tunes[0], { responsive: 'resize', add_classes: true, visualTranspose: shift, paddingtop: 16, paddingbottom: 16 })[0]
  }, [abcjs, text, tune, shift]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps
  const play = async () => {
    if (playing) { stop(); return }
    if (!abcjs.synth.supportsAudio()) { setState('This device cannot play sound here.'); return }
    setPlaying(true)
    try {
      const synth = new abcjs.synth.CreateSynth()
      await synth.init({ visualObj: visual.current })
      await synth.prime()
      let last: Element[] = []
      const timing = new abcjs.TimingCallbacks(visual.current, {
        eventCallback: (ev: Any) => {
          last.forEach(el => el.classList.remove('abc-playing'))
          if (!ev) { stop(); return }
          last = (ev.elements ?? []).flat()
          last.forEach(el => el.classList.add('abc-playing'))
        },
      })
      playback.current = { synth, timing }
      synth.start(); timing.start()
    } catch (error) { setPlaying(false); setState(addonProblem(error)) }
  }
  const saveMidi = () => {
    const midi = abcjs.synth.getMidiFile(tunes[tune], { midiOutputType: 'binary', midiTranspose: shift })[0] as Uint8Array
    void saveFileAs(`${titles[tune] || baseName(file.name)}.mid`, Uint8Array.from(midi))
  }
  return (
    <Frame state={state} bar={abcjs && tunes.length > 0 && <>
      <Tool icon={playing ? Square : Play} label={playing ? 'Stop' : 'Play'} onClick={() => void play()} />
      {tunes.length > 1 && <select className="small-pick" value={tune} onChange={e => setTune(Number(e.target.value))} aria-label="Tune">{titles.map((t, i) => <option key={i} value={i}>{t}</option>)}</select>}
      <span className="abc-shift">
        <Tool quiet icon={Minus} label="Down a semitone" onClick={() => setShift(shift - 1)} />
        <span title="Transposed by">{shift > 0 ? `+${shift}` : shift}</span>
        <Tool quiet icon={Plus} label="Up a semitone" onClick={() => setShift(shift + 1)} />
      </span>
      <span className="grow" />
      <Tool quiet icon={Music} label="Save as MIDI" onClick={saveMidi} />
    </>}>
      {text !== null && !tunes.length && <pre className="any-text">{text}</pre>}
      <div className="score-paper abc-paper"><div ref={host} /></div>
    </Frame>
  )
}

// ── XPS documents (.xps, .oxps): every page as it was laid out, drawn as it scrolls into view (lib/xps.ts) ──
function XpsPageView({ page, zoom }: { page: XpsPage; zoom: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [svg, setSvg] = useState('')
  useEffect(() => {
    const el = box.current
    if (!el) return
    let gone = false
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      watch.disconnect()
      void page.render().then(s => { if (!gone) setSvg(s) })
    }, { rootMargin: '600px 0px' })
    watch.observe(el)
    return () => { gone = true; watch.disconnect() }
  }, [page])
  // At 1, the page fits the width it has (never more than half again its own size); larger and smaller from there.
  return <div ref={box} className="xps-page" style={{ width: `calc(min(100%, ${Math.round(page.width * 1.5)}px) * ${zoom})`, aspectRatio: `${page.width} / ${page.height}` }} dangerouslySetInnerHTML={{ __html: svg }} />
}
export function XpsView({ file }: { file: File }) {
  const [doc, setDoc] = useState<{ pages: XpsPage[]; close(): void } | null>(null)
  const [state, setState] = useState('Opening the document…')
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    let gone = false, made: { close(): void } | null = null
    setZoom(1)
    void import('../lib/xps').then(m => m.openXps(file)).then(d => {
      if (gone) { d.close(); return }
      made = d; setDoc(d); setState(d.pages.length ? '' : 'This document has no pages.')
    }).catch(error => { if (!gone) setState(`This document could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made?.close() }
  }, [file])
  const words = async () => (await Promise.all((doc?.pages ?? []).map(p => p.text()))).join('\n\n').trim()
  return (
    <Frame state={state} bar={doc && <>
      <span className="file-facts"><b>{baseName(file.name)}</b><span>{many(doc.pages.length, 'page')}</span></span>
      <span className="grow" />
      <Tool quiet icon={Copy} label="Copy the words" onClick={() => void words().then(text => navigator.clipboard?.writeText(text))} />
      <Tool quiet icon={StickyNote} label="Into notes" hint="The words of the document, into your notes" onClick={() => void words().then(text => text && sendQuote({ text, source: baseName(file.name), book: file.name }))} />
      {zoom !== 1 && <Tool quiet icon={Maximize} label="Fit" onClick={() => setZoom(1)} />}
      <Tool quiet icon={Minus} label="Smaller" onClick={() => setZoom(z => Math.max(0.2, z / 1.2))} />
      <Tool quiet icon={Plus} label="Larger" onClick={() => setZoom(z => Math.min(5, z * 1.2))} />
    </>}>
      <div className="xps-pages">{doc?.pages.map((p, i) => <XpsPageView key={i} page={p} zoom={zoom} />)}</div>
    </Frame>
  )
}

// ── AutoCAD drawings (.dwg): made into DXF on the device (LibreDWG, GPL), then shown by the drawing viewer ──
const LIBREDWG = fromNpm('@mlightcad/libredwg-web@0.9.12', 'wasm/libredwg-web.js')
export function DwgView({ file }: { file: File }) {
  const [dxf, state] = useLoaded(file, async f => {
    const out = await inWorker(workerSource(LIBREDWG, `
      const made = await engine.default()
      made.FS.writeFile('in.dwg', input)
      const code = made.dwg_write_dxf('in.dwg', 'out.dxf')
      let dxf = null
      try { dxf = made.FS.readFile('out.dxf') } catch {}
      if (!dxf || !dxf.length) throw new Error(code ? 'This drawing could not be read (it may be from a newer AutoCAD, or damaged).' : 'This drawing is empty.')
      return dxf`), new Uint8Array(await f.arrayBuffer()))
    return new File([out as BlobPart], f.name)
  }, 'Opening the drawing…')
  if (dxf) return <Suspense fallback={null}><DxfView file={dxf} /></Suspense>
  return <Frame state={state}><span /></Frame>
}

// ── BPMN process maps: the diagram, to pan, zoom and save as a picture (bpmn-js, bpmn.io licence) ──
const BPMN = 'bpmn-js@18.33.1'
export function BpmnView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Any>(null)
  const [state, setState] = useState('Fetching the process viewer…')
  useEffect(() => {
    let gone = false
    void (async () => {
      for (const sheet of ['dist/assets/diagram-js.css', 'dist/assets/bpmn-js.css']) {
        const href = fromNpm(BPMN, sheet)
        if (!document.querySelector(`link[href="${href}"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }))
      }
      await addonScript(fromNpm(BPMN, 'dist/bpmn-navigated-viewer.production.min.js'))
      if (gone || !host.current) return
      const made = new (window as Any).BpmnJS({ container: host.current })
      viewer.current = made
      await made.importXML(await file.text())
      if (gone) return
      made.get('canvas').zoom('fit-viewport', 'auto')
      setState('')
    })().catch(error => { if (!gone) setState(`This process map could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; viewer.current?.destroy(); viewer.current = null }
  }, [file])
  const toNotes = async () => {
    const { svg } = await viewer.current.saveSVG()
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await image.decode()
    const canvas = document.createElement('canvas'), scale = Math.min(3, 2400 / Math.max(image.width, image.height, 1))
    canvas.width = image.width * scale; canvas.height = image.height * scale
    const draw = canvas.getContext('2d')!
    draw.fillStyle = '#fff'; draw.fillRect(0, 0, canvas.width, canvas.height); draw.drawImage(image, 0, 0, canvas.width, canvas.height)
    sendClip({ image: canvas.toDataURL('image/png'), source: baseName(file.name), book: file.name, place: '' })
  }
  const saveSvg = async () => { const { svg } = await viewer.current.saveSVG(); void saveFileAs(`${baseName(file.name)}.svg`, new TextEncoder().encode(svg)) }
  return (
    <Frame state={state} bar={!state && <>
      <Tool quiet icon={Maximize} label="Fit" onClick={() => viewer.current?.get('canvas').zoom('fit-viewport', 'auto')} />
      <span className="grow" />
      <Tool quiet icon={StickyNote} label="Picture into notes" onClick={() => void toNotes()} />
      <Tool quiet icon={FileDown} label="Save as picture" hint="Save the diagram as an SVG picture" onClick={() => void saveSvg()} />
    </>}>
      <div ref={host} className="bpmn-host" />
    </Frame>
  )
}

// ── Files locked with OpenPGP (.gpg, .pgp): unlocked with a password or a private key; keys shown for what they are (OpenPGP.js, LGPL) ──
type PgpFound = { kind: 'keys'; keys: { users: string[]; fingerprint: string; created: Date; algorithm: string; secret: boolean; expires: string }[] } | { kind: 'message'; message: Any; toKeys: boolean }
async function readPgp(file: File): Promise<PgpFound> {
  const pgp = await addon<Any>(fromNpm('openpgp@6.3.3', 'dist/openpgp.min.mjs'))
  const bytes = new Uint8Array(await file.arrayBuffer())
  const armored = new TextDecoder().decode(bytes.subarray(0, 40)).includes('-----BEGIN PGP')
  const text = armored ? new TextDecoder().decode(bytes) : ''
  if (!armored || /BEGIN PGP (PUBLIC|PRIVATE) KEY/.test(text)) {
    try {
      const keys: Any[] = await pgp.readKeys(armored ? { armoredKeys: text } : { binaryKeys: bytes })
      return {
        kind: 'keys', keys: await Promise.all(keys.map(async k => {
          const expiry = await k.getExpirationTime().catch(() => null)
          const info = k.getAlgorithmInfo()
          return { users: k.getUserIDs(), fingerprint: k.getFingerprint().toUpperCase(), created: k.getCreationTime(), secret: k.isPrivate(),
            algorithm: `${info.algorithm}${info.bits ? ` ${info.bits}` : info.curve ? ` (${info.curve})` : ''}`, expires: expiry instanceof Date ? expiry.toLocaleDateString(uiLocale()) : 'Never' }
        })),
      }
    } catch { /* not keys: a message */ }
  }
  const message = await pgp.readMessage(armored ? { armoredMessage: text } : { binaryMessage: bytes })
  return { kind: 'message', message, toKeys: message.getEncryptionKeyIDs().length > 0 }
}
export function PgpView({ file }: { file: File }) {
  const [found, state, setState] = useLoaded(file, readPgp, 'Opening…')
  const [password, setPassword] = useState('')
  const [keyFile, setKeyFile] = useState<File | null>(null)
  const unlock = async () => {
    if (!found || found.kind !== 'message') return
    setState('Unlocking…')
    try {
      const pgp = await addon<Any>(fromNpm('openpgp@6.3.3', 'dist/openpgp.min.mjs'))
      let options: Any = { message: found.message, format: 'binary', passwords: [password] }
      if (found.toKeys) {
        if (!keyFile) { setState('Choose the private key this file was locked for.'); return }
        const keyBytes = new Uint8Array(await keyFile.arrayBuffer())
        const keyText = new TextDecoder().decode(keyBytes)
        let privateKey = await pgp.readPrivateKey(keyText.includes('-----BEGIN PGP') ? { armoredKey: keyText } : { binaryKey: keyBytes })
        if (!privateKey.isDecrypted()) privateKey = await pgp.decryptKey({ privateKey, passphrase: password })
        options = { message: found.message, format: 'binary', decryptionKeys: privateKey }
      }
      const { data, filename } = await pgp.decrypt(options)
      // The name it was locked under, kept inside it; otherwise its own name without the ending.
      const name = (typeof filename === 'string' && filename.trim() && !/[\\/]/.test(filename) ? filename.trim() : '') || file.name.replace(/\.(gpg|pgp)$/i, '')
      openInSidepage(new File([data as BlobPart], name))
      setState('Unlocked: it opens in a tab of its own. Nothing unlocked is kept.')
    } catch (error) { setState(/passphrase|decrypt|session key|password|Incorrect key/i.test(String(error)) ? (found.toKeys ? 'That key or its password does not open it.' : 'That password does not open it.') : addonProblem(error)) }
  }
  if (found?.kind === 'keys') return (
    <Frame state={state}>
      <div className="any-file small-sheet">
        {found.keys.map(k => (
          <div key={k.fingerprint} className="pgp-key">
            <div className="any-card"><div className="any-icon"><KeyRound size={22} /></div><div><h3>{k.users[0] || 'A key with no name'}</h3><p>{k.secret ? 'Private key' : 'Public key'} · {k.algorithm}</p></div></div>
            <dl className="small-facts">
              {k.users.slice(1).map(u => <div key={u}><dt>Also</dt><dd>{u}</dd></div>)}
              <div><dt>Fingerprint</dt><dd><code>{k.fingerprint.replace(/(.{4})/g, '$1 ').trim()}</code> <button className="pgp-copy" onClick={() => void navigator.clipboard?.writeText(k.fingerprint)} title="Copy"><Copy size={14} /></button></dd></div>
              <div><dt>Made</dt><dd>{k.created.toLocaleDateString(uiLocale())}</dd></div>
              <div><dt>Ends</dt><dd>{k.expires}</dd></div>
            </dl>
          </div>
        ))}
      </div>
    </Frame>
  )
  return (
    <Frame state={state}>
      {found?.kind === 'message' && (
        <form className="unlock" onSubmit={e => { e.preventDefault(); void unlock() }}>
          <Lock size={28} strokeWidth={1.5} />
          <p><b>{file.name.replace(/\.(gpg|pgp)$/i, '')}</b> is locked {found.toKeys ? 'for someone’s key' : 'with a password'}.</p>
          {found.toKeys && <label className="pgp-pick"><KeyRound size={15} /> {keyFile ? keyFile.name : 'Choose the private key'}<input type="file" hidden onChange={e => setKeyFile(e.target.files?.[0] ?? null)} /></label>}
          <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} placeholder={found.toKeys ? 'The key’s password, if it has one' : 'Password'} aria-label="Password" />
          <button type="submit" disabled={!found.toKeys && !password}>Unlock</button>
        </form>
      )}
    </Frame>
  )
}


// ── Help files (.chm): contents beside the page, as Windows Help shows them, read by 7-Zip (lib/sevenzip.ts) ──
type Topic = { name: string; local: string; children: Topic[] }
function readSitemap(html: string): Topic[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const list = (ul: Element): Topic[] => [...ul.children].flatMap(li => {
    if (li.tagName !== 'LI') return li.tagName === 'UL' ? list(li) : []
    const object = li.querySelector(':scope > object')
    const param = (n: string) => object?.querySelector(`param[name="${n}" i]`)?.getAttribute('value') ?? ''
    const nested = li.querySelector(':scope > ul') ?? (li.nextElementSibling?.tagName === 'UL' ? li.nextElementSibling : null)
    return [{ name: param('Name') || 'Untitled', local: param('Local'), children: nested ? list(nested) : [] }]
  })
  const top = doc.body.querySelector('ul')
  return top ? list(top) : []
}
const PICTURE_TYPES: Record<string, string> = { gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon' }
const CLICKS = `<style>body { padding: 14px 22px 40px !important; box-sizing: border-box; } @media (max-width: 600px) { * { white-space: normal !important; } pre, pre * { white-space: pre-wrap !important; } }</style><script>document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href'); if (h.startsWith('#')) return; e.preventDefault(); parent.postMessage({ chmLink: h }, '*') })<\/script>`
function ChmTopic({ topic, depth, current, go }: { topic: Topic; depth: number; current: string; go(local: string): void }) {
  const [open, setOpen] = useState(depth < 1)
  return (
    <>
      <button className={`data-node${current && topic.local && current.toLowerCase() === topic.local.toLowerCase().replace(/^\//, '') ? ' on' : ''}`} style={{ paddingLeft: 10 + depth * 14 }}
        onClick={() => { if (topic.local) go(topic.local); if (topic.children.length) setOpen(!open) }}>
        <span className="data-node-mark">{topic.children.length ? (open ? '▾' : '▸') : '·'}</span>
        <span className="data-node-name">{topic.name}</span>
      </button>
      {open && topic.children.map((t, i) => <ChmTopic key={i} topic={t} depth={depth + 1} current={current} go={go} />)}
    </>
  )
}
export function ChmView({ file }: { file: File }) {
  const [help, setHelp] = useState<{ files: Map<string, Uint8Array>; topics: Topic[]; home: string } | null>(null)
  const [state, setState] = useState('Opening the help file…')
  const [page, setPage] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useAsideOpen('chm', true)
  const frame = useRef<HTMLIFrameElement>(null)
  const urls = useRef(new Map<string, string>())
  useEffect(() => {
    let gone = false
    void (async () => {
      const { openSeven } = await import('../lib/sevenzip')
      const seven = await openSeven(file)
      try {
        const all = await seven.extract()
        const files = new Map([...all].filter(([p]) => !/^[#$]/.test(p.split('/').pop() ?? '')).map(([p, b]) => [p.toLowerCase(), b]))
        const hhc = [...files.keys()].find(p => p.endsWith('.hhc'))
        const topics = hhc ? readSitemap(new TextDecoder('windows-1252').decode(files.get(hhc))) : []
        const pages = [...files.keys()].filter(p => /\.html?$/.test(p)).sort()
        const firstTopic = (ts: Topic[]): string => { for (const t of ts) { if (t.local) return t.local; const inner = firstTopic(t.children); if (inner) return inner } return '' }
        const home = firstTopic(topics) || pages.find(p => /(^|\/)(index|default|main|welcome)\.html?$/.test(p)) || pages[0] || ''
        if (gone) return
        setHelp({ files, topics: topics.length ? topics : pages.map(p => ({ name: p, local: p, children: [] })), home })
        setState(home ? '' : 'This help file has no pages.')
      } finally { seven.close() }
    })().catch(error => { if (!gone) setState(`This help file could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; urls.current.clear() }
  }, [file])
  // A path inside the help file, from a link on a page (relative, or written as ms-its:…::/path).
  const resolve = (from: string, href: string) => {
    const bare = decodeURIComponent(href.replace(/^.*::/, '').split('#')[0])
    if (bare.startsWith('/')) return bare.slice(1).toLowerCase()
    const parts = from.split('/').slice(0, -1)
    for (const p of bare.split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p) }
    return parts.join('/').toLowerCase()
  }
  const urlOf = (path: string, type: string) => {
    let u = urls.current.get(path)
    // Written into the page itself: the page is shown sealed off from Sidepage, and cannot reach a link made outside it.
    const bytes = u ? undefined : help?.files.get(path)
    if (bytes) {
      let text = ''
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
      u = `data:${type || PICTURE_TYPES[path.split('.').pop() ?? ''] || 'application/octet-stream'};base64,${btoa(text)}`
      urls.current.set(path, u)
    }
    return u
  }
  const pageHtml = (path: string) => {
    const bytes = help?.files.get(path)
    if (!bytes) return '<p style="font:14px system-ui;color:#666;padding:24px">This page is not in the help file.</p>'
    let html = new TextDecoder(/charset=["']?utf-8/i.test(new TextDecoder('latin1').decode(bytes.subarray(0, 1024))) ? 'utf-8' : 'windows-1252').decode(bytes)
    html = html.replace(/<script\b[\s\S]*?<\/script>/gi, '')
    html = html.replace(/(\s(?:src|background)\s*=\s*)(["']?)([^"' >]+)\2/gi, (m, a, _q, u) => /^[a-z]+:/i.test(u) && !/^(ms-its|mk):/i.test(u) ? m : `${a}"${urlOf(resolve(path, u), /\.svg$/i.test(u) ? 'image/svg+xml' : '') ?? u}"`)
    html = html.replace(/(<link\b[^>]*href\s*=\s*)(["']?)([^"' >]+)\2/gi, (m, a, _q, u) => {
      const css = resolve(path, u), bytesCss = help?.files.get(css)
      if (!bytesCss) return m
      const text = new TextDecoder('windows-1252').decode(bytesCss).replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (mm, inner) => { const got = urlOf(resolve(css, inner), ''); return got ? `url("${got}")` : mm })
      return `${a}"data:text/css;charset=utf-8,${encodeURIComponent(text)}"`
    })
    return html.replace(/<\/body>/i, `${CLICKS}</body>`).concat(/<\/body>/i.test(html) ? '' : CLICKS)
  }
  useEffect(() => { if (help && !page) setPage(resolve('', help.home)) }, [help]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const take = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data?.chmLink !== 'string') return
      const href: string = e.data.chmLink
      if (/^https?:/i.test(href)) { window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: href })); return }
      setPage(resolve(page, href))
    }
    addEventListener('message', take)
    return () => removeEventListener('message', take)
  }, [page]) // eslint-disable-line react-hooks/exhaustive-deps
  // Back and forward through the pages read, as a help window has them.
  const walk = useRef({ pages: [] as string[], at: -1 })
  const been = walk.current
  if (page && been.pages[been.at] !== page) { been.pages = [...been.pages.slice(0, been.at + 1), page]; been.at = been.pages.length - 1 }
  const step = (by: number) => { const to = been.pages[been.at + by]; if (to) { been.at += by; setPage(to) } }
  // Every page's words, read once the first time something is searched.
  const texts = useRef<Map<string, string> | null>(null)
  const found = (() => {
    if (!help || query.trim().length < 2) return null
    if (!texts.current) texts.current = new Map([...help.files].filter(([p]) => /\.html?$/.test(p)).map(([p, b]) => {
      const html = new TextDecoder('windows-1252').decode(b)
      return [p, `${html.match(/<title>([^<]*)/i)?.[1] ?? p}\u0000${html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ')}`]
    }))
    const q = query.trim().toLowerCase()
    return [...texts.current].filter(([, t]) => t.toLowerCase().includes(q)).slice(0, 200).map(([p, t]) => ({ path: p, title: t.split('\u0000')[0].trim() || p }))
  })()
  return (
    <Frame state={state} bar={help && <>
      <span className="file-facts"><b>{baseName(file.name)}</b><span>Help</span></span>
      <span className="grow" />
      <Tool quiet icon={ArrowLeft} label="Back" disabled={walk.current.at < 1} onClick={() => step(-1)} />
      <Tool quiet icon={ArrowRight} label="Forward" disabled={walk.current.at >= walk.current.pages.length - 1} onClick={() => step(1)} />
      <Tool quiet icon={House} label="Home" onClick={() => setPage(resolve('', help.home))} />
      <Tool quiet icon={ListTree} label="Contents" on={open} onClick={() => setOpen(!open)} />
    </>}>
      {help && <WithAside>
        <div className="aside-main">{/* A frame of its own for each page, made once the page is there: one made empty and filled a moment later could stay blank. */}
          {page && <iframe key={page} ref={frame} className="small-page" title={baseName(file.name)} sandbox="allow-scripts allow-popups" srcDoc={pageHtml(page) + PINCH_INSIDE} />}</div>
        <Aside id="chm" start title="Contents" open={open} onClose={() => setOpen(false)}>
          <input className="chm-search" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the help" aria-label="Search the help" />
          <nav className="chm-topics">
            {found
              ? (found.length ? found.map(f => <button key={f.path} className={`data-node${f.path === page ? ' on' : ''}`} onClick={() => setPage(f.path)}><span className="data-node-name">{f.title}</span></button>) : <p className="small-note">Nothing found.</p>)
              : help.topics.map((t, i) => <ChmTopic key={i} topic={t} depth={0} current={page} go={local => setPage(resolve('', local))} />)}
          </nav>
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Camera RAW developed on the device (LibRaw, LGPL/CDDL, through libraw-wasm, ISC): light, white balance, highlights
// and noise, then every picture tool on the result ──
const LIBRAW = fromNpm('libraw-wasm@1.6.0', 'dist/worker.js')
function libraw() {
  // The library's worker is started here, from this page, as a worker from another site may not be.
  const url = URL.createObjectURL(new Blob([`import('${LIBRAW}').then(() => postMessage({ ready: true }))`], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module' })
  const waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>()
  let next = 0
  const ready = new Promise<void>(resolve => {
    worker.onmessage = ({ data }) => {
      if (data?.ready) { resolve(); return }
      const w = waiting.get(data?.id)
      if (w) { waiting.delete(data.id); if (data.error) w.no(new Error(data.error)); else w.ok(data.out) }
    }
  })
  const call = async <T,>(fn: string, ...args: unknown[]) => { await ready; return new Promise<T>((ok, no) => { const id = next++; waiting.set(id, { ok: ok as (v: unknown) => void, no }); worker.postMessage({ id, fn, args }) }) }
  return { call, close: () => { worker.terminate(); URL.revokeObjectURL(url) } }
}
type Develop = { ev: number; wb: 'camera' | 'auto' | 'neutral'; highlights: 0 | 2 | 5; noise: 0 | 100 | 300; auto: boolean }
const AS_SHOT: Develop = { ev: 0, wb: 'camera', highlights: 0, noise: 0, auto: true }
async function developed(file: File, d: Develop, full: boolean) {
  const raw = libraw()
  try {
    await raw.call('open', new Uint8Array(await file.arrayBuffer()), {
      halfSize: !full, useCameraWb: d.wb === 'camera', useAutoWb: d.wb === 'auto', bright: 2 ** d.ev, highlight: d.highlights,
      threshold: d.noise, noAutoBright: !d.auto, userQual: full ? 3 : 0, outputBps: 8,
    })
    const meta = await raw.call<Record<string, unknown>>('metadata')
    const img = await raw.call<{ width: number; height: number; colors: number; data: Uint8Array }>('imageData')
    const rgba = new Uint8ClampedArray(img.width * img.height * 4)
    for (let i = 0, j = 0; j < rgba.length; j += 4) { rgba[j] = img.data[i]; rgba[j + 1] = img.data[i + 1]; rgba[j + 2] = img.data[i + 2]; rgba[j + 3] = 255; i += img.colors }
    const canvas = new OffscreenCanvas(img.width, img.height)
    canvas.getContext('2d')!.putImageData(new ImageData(rgba, img.width, img.height), 0, 0)
    return { blob: await canvas.convertToBlob({ type: full ? 'image/png' : 'image/jpeg', quality: 0.92 }), meta }
  } finally { raw.close() }
}
const FullPicture = lazy(() => import('./ImageView'))
export function RawView({ file, preview }: { file: File; preview: File | null }) {
  const [shown, setShown] = useState<File | null>(preview)
  const [open, setOpen] = useAsideOpen('raw', false)
  const [d, setD] = useState<Develop>(AS_SHOT)
  const [busy, setBusy] = useState('')
  const [facts, setFacts] = useState<[string, string][]>([])
  const [isDeveloped, setDeveloped] = useState(false)
  const run = async (next: Develop) => {
    setD(next); setBusy('Developing…')
    try {
      const { blob, meta } = await developed(file, next, false)
      setShown(new File([blob], file.name, { type: blob.type })); setDeveloped(true); setBusy('')
      const m = meta as Record<string, number | string>
      setFacts([['Camera', `${m.camera_make ?? ''} ${m.camera_model ?? ''}`.trim()], ['Lens', m.focal_len ? `${Number(Number(m.focal_len).toFixed(1))} mm, f/${Number(m.aperture).toFixed(1)}` : ''],
        ['Exposure', m.shutter ? `${Number(m.shutter) < 0.3 ? `1/${Math.round(1 / Number(m.shutter))}` : +Number(m.shutter).toFixed(1)} s, ISO ${m.iso_speed}` : ''], ['Size', `${m.width} × ${m.height}`]].filter(([, v]) => v) as [string, string][])
    } catch (error) { setBusy(`This RAW file could not be developed. ${addonProblem(error)}`) }
  }
  // With no preview kept in the file, it is developed as it was shot straight away.
  useEffect(() => { if (!preview) void run(AS_SHOT) }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && !isDeveloped && !busy) void run(d) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const saveFull = async () => {
    setBusy('Developing at full size…')
    try { const { blob } = await developed(file, d, true); await saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(await blob.arrayBuffer())); setBusy('') } catch (error) { setBusy(addonProblem(error)) }
  }
  return (
    <WithAside>
      <div className="aside-main raw-main">
        {shown ? <Suspense fallback={null}><FullPicture file={shown} original={file} extra={<Tool icon={Aperture} label="Develop" hint="Develop the RAW file: light, white balance, highlights, noise" on={open} onClick={() => setOpen(!open)} />} /></Suspense>
          : <Frame state={busy || 'Developing…'}><span /></Frame>}
      </div>
      <Aside id="raw" title="Develop" open={open} onClose={() => setOpen(false)}>
        <div className="raw-develop">
          {busy && <p className="small-note">{busy}</p>}
          <label>Exposure <output>{d.ev > 0 ? `+${d.ev}` : d.ev} EV</output>
            <input type="range" min={-2} max={3} step={0.5} value={d.ev} onChange={e => setD({ ...d, ev: Number(e.target.value) })} onPointerUp={() => void run(d)} onKeyUp={() => void run(d)} /></label>
          <label>White balance
            <select className="small-pick" value={d.wb} onChange={e => void run({ ...d, wb: e.target.value as Develop['wb'] })}><option value="camera">As shot</option><option value="auto">Auto</option><option value="neutral">Neutral</option></select></label>
          <label>Bright parts
            <select className="small-pick" value={d.highlights} onChange={e => void run({ ...d, highlights: Number(e.target.value) as Develop['highlights'] })}><option value={0}>Cut off</option><option value={2}>Blend</option><option value={5}>Rebuild</option></select></label>
          <label>Noise
            <select className="small-pick" value={d.noise} onChange={e => void run({ ...d, noise: Number(e.target.value) as Develop['noise'] })}><option value={0}>Keep</option><option value={100}>Less</option><option value={300}>Much less</option></select></label>
          <label className="raw-check"><input type="checkbox" checked={d.auto} onChange={e => void run({ ...d, auto: e.target.checked })} /> Brighten to fit</label>
          <div className="small-actions">
            <button onClick={() => void run(AS_SHOT)}><RotateCcw size={15} /> As shot</button>
            <button className="primary" onClick={() => void saveFull()}><FileDown size={15} /> Save full size</button>
          </div>
          {facts.length > 0 && <dl className="small-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {preview && isDeveloped && <button className="raw-back" onClick={() => { setShown(preview); setDeveloped(false) }}>Show the camera’s own picture</button>}
        </div>
      </Aside>
    </WithAside>
  )
}

// ── Certificates and keys (.pem, .crt, .cer, .der, .p7b, .csr): who they are for, who vouches for them, when they end,
// and their fingerprints, as the system's certificate window shows them (@peculiar/x509, MIT) ──
type CertFacts = { title: string; kind: string; rows: [string, string][]; pem: string; ends?: Date }
async function readCerts(file: File): Promise<CertFacts[]> {
  // The library needs Reflect's metadata in place before it loads (reflect-metadata, Apache-2.0).
  await addon(fromNpm('reflect-metadata@0.2.2'))
  const x509 = await addon<Any>(fromNpm('@peculiar/x509@3.1.0'))
  const bytes = new Uint8Array(await file.arrayBuffer())
  const text = new TextDecoder().decode(bytes)
  const hex = async (data: ArrayBuffer, algo: string) => [...new Uint8Array(await crypto.subtle.digest(algo, data))].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
  const nameOf = (dn: string) => dn.match(/CN=([^,]+)/)?.[1] ?? dn
  const extensionRows = (exts: Any[]): [string, string][] => exts.flatMap((e: Any) => {
    if (e instanceof x509.SubjectAlternativeNameExtension) return [['Also for', e.names.items.map((n: Any) => n.value).join(', ')] as [string, string]]
    if (e instanceof x509.BasicConstraintsExtension) return [['Can vouch for others', e.ca ? 'Yes (an authority)' : 'No'] as [string, string]]
    if (e instanceof x509.ExtendedKeyUsageExtension) return [['Used for', e.usages.map((u: string) => ({ '1.3.6.1.5.5.7.3.1': 'websites', '1.3.6.1.5.5.7.3.2': 'signing in', '1.3.6.1.5.5.7.3.3': 'signing code', '1.3.6.1.5.5.7.3.4': 'email', '1.3.6.1.5.5.7.3.8': 'time stamps' } as Record<string, string>)[u] ?? u).join(', ')] as [string, string]]
    return []
  })
  const one = async (cert: Any): Promise<CertFacts> => {
    const now = new Date()
    const ends: Date = cert.notAfter
    const state = now > ends ? 'Ended' : now < cert.notBefore ? 'Not yet in force' : `In force for ${Math.ceil((ends.getTime() - now.getTime()) / 86400000)} more days`
    const self = cert.subject === cert.issuer
    return {
      title: nameOf(cert.subject), kind: self ? 'Certificate (vouches for itself)' : 'Certificate', ends, pem: cert.toString('pem'),
      rows: [['For', cert.subject], ['Vouched for by', self ? 'Itself' : cert.issuer], ['From', cert.notBefore.toLocaleString(uiLocale())], ['Until', ends.toLocaleString(uiLocale())], ['Now', state],
        ...extensionRows(cert.extensions), ['Key', `${cert.publicKey.algorithm.name}${cert.publicKey.algorithm.modulusLength ? ` ${cert.publicKey.algorithm.modulusLength}` : cert.publicKey.algorithm.namedCurve ? ` ${cert.publicKey.algorithm.namedCurve}` : ''}`],
        ['Signed with', cert.signatureAlgorithm?.name ? `${cert.signatureAlgorithm.name}${cert.signatureAlgorithm.hash?.name ? ` (${cert.signatureAlgorithm.hash.name})` : ''}` : ''], ['Serial number', cert.serialNumber],
        ['SHA-256 fingerprint', await hex(cert.rawData, 'SHA-256')], ['SHA-1 fingerprint', await hex(cert.rawData, 'SHA-1')]],
    }
  }
  const blocks = [...text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----[\s\S]+?-----END \1-----/g)]
  const out: CertFacts[] = []
  const parts: { label: string; der?: Uint8Array; pem?: string }[] = blocks.length ? blocks.map(b => ({ label: b[1], pem: b[0] })) : [{ label: '', der: bytes }]
  for (const part of parts) {
    const data = part.pem ?? part.der!
    try {
      if (/CERTIFICATE REQUEST/.test(part.label) || extensionOf(file.name) === 'csr') {
        const req = new x509.Pkcs10CertificateRequest(data)
        out.push({ title: nameOf(req.subject), kind: 'Request for a certificate', pem: req.toString('pem'), rows: [['For', req.subject], ...extensionRows(req.extensions), ['Key', req.publicKey.algorithm.name], ['SHA-256 fingerprint', await hex(req.rawData, 'SHA-256')]] })
      } else if (/PKCS7/.test(part.label) || ['p7b', 'p7c', 'p7', 'p7s'].includes(extensionOf(file.name))) {
        for (const cert of new x509.X509Certificates(data)) out.push(await one(cert))
      } else if (/X509 CRL/.test(part.label) || extensionOf(file.name) === 'crl') {
        // An authority's list of the certificates it has taken back.
        const list = new x509.X509Crl(data)
        const gone = (list.entries ?? []) as Any[]
        out.push({ title: `${gone.length.toLocaleString()} taken back`, kind: 'List of certificates no longer trusted', pem: list.toString('pem'), rows: [['By', list.issuer], ['From', list.thisUpdate?.toLocaleString(uiLocale()) ?? ''], ['Next list', list.nextUpdate?.toLocaleString(uiLocale()) ?? ''],
          ...gone.slice(0, 500).map((entry: Any) => [`Serial ${entry.serialNumber}`, entry.revocationDate?.toLocaleDateString(uiLocale()) ?? ''] as [string, string])] })
      } else if (/PRIVATE KEY/.test(part.label)) {
        out.push({ title: 'A private key', kind: /ENCRYPTED/.test(part.label) ? 'Private key, locked with a password' : 'Private key', pem: '', rows: [['Keep it secret', 'Anyone with this key can act as its owner. Sidepage shows only what it is.']] })
      } else if (/PUBLIC KEY/.test(part.label)) {
        out.push({ title: 'A public key', kind: 'Public key', pem: part.pem ?? '', rows: [] })
      } else out.push(await one(new x509.X509Certificate(data)))
    } catch { /* a part that is not a certificate */ }
  }
  if (!out.length) throw new Error('No certificate was found in this file.')
  return out
}
export function CertificateView({ file }: { file: File }) {
  const [certs, state] = useLoaded(file, readCerts, 'Opening…')
  const [shown, setShown] = useState(0)
  const c = certs?.[shown]
  return (
    <Frame state={state} bar={certs && <>
      {certs.length > 1 ? <select className="small-pick" value={shown} onChange={e => setShown(Number(e.target.value))} aria-label="Certificate">{certs.map((x, i) => <option key={i} value={i}>{i + 1}. {x.title}</option>)}</select> : <span className="file-facts"><b>{baseName(file.name)}</b></span>}
      <span className="grow" />
      {c && <FactTools file={file} />}
      {c?.pem && <Tool quiet icon={Copy} label="Copy as PEM" onClick={() => void navigator.clipboard?.writeText(c.pem)} />}
    </>}>
      {c && (
        <div className="any-file small-sheet">
          <div className="any-card"><div className={`any-icon cert-seal${c.ends && c.ends < new Date() ? ' ended' : ''}`}><KeyRound size={22} /></div><div><h3>{c.title}</h3><p>{c.kind}{certs!.length > 1 ? ` · ${shown + 1} of ${certs!.length} in this file` : ''}</p></div></div>
          <dl className="small-facts">{c.rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{/fingerprint|Serial/.test(k) ? <code>{v}</code> : v}</dd></div>)}</dl>
        </div>
      )}
    </Frame>
  )
}
