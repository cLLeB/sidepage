import { many } from '../lib/counts'
import { uiLocale } from '../lib/language'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Copy, Download, QrCode, ExternalLink, Eye, EyeOff, Layers, ListTree, Mail, Maximize, Minus, Music, PenLine, Phone, Play, Plus, Quote, Square, StickyNote, StretchHorizontal, Table2, TimerReset, Users } from 'lucide-react'
import { Tool } from '../ui'
import { Aside, Spill, WithAside, useAsideOpen } from './Aside'
import { Frame, sizeOf } from './MoreViews'
import { SortableTable } from './SqlPane'
import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { baseName, extensionOf, openOutside, saveFileAs, sendClip, sendQuote, tellPlace } from '../lib/platform'
import { textOf } from '../lib/encoding'
import { openLink } from '../lib/links'
import { moment, refit } from '../lib/subtitleTime'
import { currentTheme } from '../lib/theme'

// Files with a structure of their own (diagrams, drawings, MIDI, databases, contacts, calendars, subtitles,
// reference lists), each shown as its own app shows it, with the things people do with it there.

type Anything = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const dark = () => currentTheme() === 'dark'
const copy = (text: string) => void navigator.clipboard?.writeText(text)
const toDataUrl = (blob: Blob) => new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.readAsDataURL(blob) })

// An SVG drawing as a PNG picture, twice as sharp as shown.
async function svgToPng(svg: SVGElement, background = '#ffffff'): Promise<Blob> {
  const box = svg.getBoundingClientRect()
  const width = Math.max(1, box.width || Number(svg.getAttribute('width')) || 800), height = Math.max(1, box.height || Number(svg.getAttribute('height')) || 600)
  const clone = svg.cloneNode(true) as SVGElement
  clone.setAttribute('width', String(width)); clone.setAttribute('height', String(height))
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width * 2; canvas.height = height * 2
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise(resolve => canvas.toBlob(b => resolve(b!), 'image/png'))
}

// Zoom for a drawing: buttons, Ctrl and the wheel, and pinch.
function useZoom() {
  const [zoom, setZoom] = useState(1)
  const onWheel = (e: React.WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(z => Math.min(8, Math.max(0.1, z * Math.exp(-Math.max(-60, Math.min(60, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY)) * 0.01)))) } }
  const tools = <>
    <Tool quiet icon={Minus} label="Zoom out" onClick={() => setZoom(z => Math.max(0.1, z / 1.25))} />
    <button className="zoom-level" title="Back to the whole drawing" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
    <Tool quiet icon={Plus} label="Zoom in" onClick={() => setZoom(z => Math.min(8, z * 1.25))} />
  </>
  return { zoom, onWheel, tools }
}

// ── Diagrams: Mermaid (.mmd), Graphviz (.dot, .gv), draw.io and Excalidraw drawings ──
const ExcalidrawShow = lazy(() => import('@excalidraw/excalidraw').then(m => {
  void import('@excalidraw/excalidraw/index.css')
  // The drawing fitted and centred in its panel, and again as the panel settles, until the reader takes hold of it.
  function Show({ data }: { data: Anything }) {
    const box = useRef<HTMLDivElement>(null)
    const api = useRef<{ scrollToContent(target?: unknown, options?: { fitToContent?: boolean }): void } | null>(null)
    useEffect(() => {
      const el = box.current
      if (!el) return
      let held = false
      const hold = () => { held = true }
      el.addEventListener('pointerdown', hold, { once: true })
      el.addEventListener('wheel', hold, { once: true, passive: true })
      const room = new ResizeObserver(() => { if (!held) requestAnimationFrame(() => api.current?.scrollToContent(undefined, { fitToContent: true })) })
      room.observe(el)
      return () => room.disconnect()
    }, [])
    return <div ref={box} style={{ width: '100%', height: '100%' }}><m.Excalidraw viewModeEnabled zenModeEnabled theme={dark() ? 'dark' : 'light'}
      excalidrawAPI={made => { api.current = made as never }}
      initialData={{ elements: data.elements ?? [], appState: { ...(data.appState ?? {}), viewBackgroundColor: data.appState?.viewBackgroundColor ?? '#ffffff' }, scrollToContent: true, files: data.files ?? {} }} /></div>
  }
  return { default: Show }
}))

const WordDocument = lazy(() => import('./OfficeView'))

export function DiagramView({ file }: { file: File }) {
  const ext = extensionOf(file.name)
  const [state, setState] = useState('Drawing the diagram…')
  const [svg, setSvg] = useState('')
  const [source, setSource] = useState('')
  const [excalidraw, setExcalidraw] = useState<Anything | null>(null)
  const [showSource, setShowSource] = useState(false)
  const [wordTemplate, setWordTemplate] = useState(false)
  const [drawioReady, setDrawioReady] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const drawio = useRef<HTMLDivElement>(null)
  // draw.io's own viewer, for its zoom: the diagram is fitted and centred in its panel, and again whenever the panel
  // changes size, until the reader zooms it.
  type Graph = { fit(border?: number): void; center(): void; zoomIn(): void; zoomOut(): void; view: { scale: number } }
  const drawioGraph = useRef<Graph | null>(null)
  const drawioZoomed = useRef(false)
  const fitDrawio = () => { const graph = drawioGraph.current; if (!graph) return; graph.fit(24); if (graph.view.scale > 1.5) graph.zoomOut(); graph.center() }
  useEffect(() => {
    const el = drawio.current
    if (!el) return
    const room = new ResizeObserver(() => { if (!drawioZoomed.current) fitDrawio() })
    room.observe(el)
    return () => room.disconnect()
  }, [])
  const { zoom, onWheel, tools } = useZoom()
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
        // A .dot can be a Word 97 to 2003 template rather than a Graphviz graph: then it is shown as the document it is.
        if (ext === 'dot' && head[0] === 0xd0 && head[1] === 0xcf) { setWordTemplate(true); return }
        const text = await file.text()
        if (gone) return
        setSource(text)
        if (ext === 'excalidraw') { setExcalidraw(JSON.parse(text)); setState(''); return }
        if (ext === 'drawio' || ext === 'dio') {
          await addonScript('https://viewer.diagrams.net/js/viewer-static.min.js')
          if (gone || !drawio.current) return
          const holder = document.createElement('div')
          holder.className = 'mxgraph'
          // The diagram fills its panel, fitted and centred, as a whiteboard opens; Sidepage's own zoom sits in a
          // corner of it (below), not draw.io's bar.
          holder.setAttribute('data-mxgraph', JSON.stringify({ xml: text, nav: true, resize: false, toolbar: '', highlight: '#4e5058', 'dark-mode': dark() ? 'dark' : 'light' }))
          drawio.current.replaceChildren(holder)
          ;(window as unknown as { GraphViewer: { createViewerForElement(el: HTMLElement, done: (viewer: { graph: Graph }) => void): void } })
            .GraphViewer.createViewerForElement(holder, viewer => { drawioGraph.current = viewer.graph; drawioZoomed.current = false; fitDrawio(); setDrawioReady(true) })
          setState(''); return
        }
        if (ext === 'dot' || ext === 'gv') {
          const { instance } = await addon<{ instance: () => Promise<{ renderSVGElement(dot: string): SVGElement }> }>(fromNpm('@viz-js/viz@3.32.0'))
          const drawn = (await instance()).renderSVGElement(text)
          if (!gone) { setSvg(drawn.outerHTML); setState('') }
          return
        }
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark() ? 'dark' : 'neutral', fontFamily: 'inherit' })
        const drawn = await mermaid.render(`sidepage-diagram-${Date.now()}`, text)
        if (!gone) { setSvg(drawn.svg); setState('') }
      } catch (error) { if (!gone) { setShowSource(true); setState(`This diagram could not be drawn. ${addonProblem(error)}`) } }
    })()
    return () => { gone = true }
  }, [file, ext])
  const svgNow = () => host.current?.querySelector('svg') ?? drawio.current?.querySelector('svg') ?? null
  const picture = async () => { const s = svgNow(); return s ? svgToPng(s as SVGElement) : null }
  const toNotes = async () => { const png = await picture(); if (png) sendClip({ image: await toDataUrl(png), source: baseName(file.name), book: file.name, place: '' }) }
  const savePng = async () => { const png = await picture(); if (png) await saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(await png.arrayBuffer())) }
  const saveSvg = () => { const s = svgNow(); if (s) void saveFileAs(`${baseName(file.name)}.svg`, new TextEncoder().encode(new XMLSerializer().serializeToString(s))) }
  // An Excalidraw drawing can be carried on in Sidepage's own canvas.
  const editInCanvas = () => window.dispatchEvent(new CustomEvent('sidepage:canvas-import', { detail: { name: baseName(file.name), data: source } }))
  if (wordTemplate) return <Suspense fallback={null}><WordDocument file={file} /></Suspense>
  const kind = ext === 'excalidraw' ? 'Excalidraw' : ext === 'drawio' || ext === 'dio' ? 'draw.io' : ext === 'dot' || ext === 'gv' ? 'Graphviz' : 'Mermaid'
  return (
    <Frame state={state} bar={<>
      <span className="file-facts"><PenLine size={15} /><b>{baseName(file.name)}</b><span>{kind}</span></span>
      <span className="grow" />
      {svg && tools}
      {(svg || drawio.current) && !excalidraw && <>
        <Tool quiet icon={StickyNote} label="Picture into notes" onClick={() => void toNotes()} />
        <Tool quiet icon={Download} label="Save as PNG" onClick={() => void savePng()} />
        {svg && <Tool quiet icon={Copy} label="Save as SVG" hint="Save the drawing as an SVG, to scale to any size" onClick={saveSvg} />}
      </>}
      {excalidraw && <Tool icon={PenLine} label="Edit in Canvas" hint="Carry on drawing in Sidepage's canvas" onClick={editInCanvas} />}
      {ext !== 'excalidraw' && <Tool quiet icon={ListTree} label="Source" hint="The text the diagram is drawn from" on={showSource} onClick={() => setShowSource(!showSource)} />}
    </>}>
      <WithAside>
        <div className="aside-main diagram-stage" onWheel={onWheel}>
          {svg && <div ref={host} className="diagram-svg" style={{ transform: `scale(${zoom})` }} dangerouslySetInnerHTML={{ __html: svg }} />}
          <div ref={drawio} className="diagram-drawio" />
          {drawioReady && <div className="canvas-zoom" role="group" aria-label="Zoom">
            <button aria-label="Zoom out" title="Zoom out" onClick={() => { drawioZoomed.current = true; drawioGraph.current?.zoomOut() }}><Minus size={16} /></button>
            <button aria-label="Fit to the panel" title="Fit" onClick={() => { drawioZoomed.current = false; fitDrawio() }}><Maximize size={15} /></button>
            <button aria-label="Zoom in" title="Zoom in" onClick={() => { drawioZoomed.current = true; drawioGraph.current?.zoomIn() }}><Plus size={16} /></button>
          </div>}
          {excalidraw && <Suspense fallback={null}><div className="diagram-excalidraw"><ExcalidrawShow data={excalidraw} /></div></Suspense>}
        </div>
        <Aside id="diagram-source" title="Source" open={showSource} onClose={() => setShowSource(false)} actions={<button className="aside-close" title="Copy" aria-label="Copy" onClick={() => copy(source)}><Copy size={15} /></button>}>
          <pre className="any-text diagram-source">{source}</pre>
        </Aside>
      </WithAside>
    </Frame>
  )
}

// ── CAD drawings: DXF by dxf-viewer (vagran/dxf-viewer, MPL-2.0) on three.js, with its layers ──
export function DxfView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<Anything | null>(null)
  const [state, setState] = useState('Fetching the drawing viewer…')
  const [layers, setLayers] = useState<{ name: string; colour: string; shown: boolean }[]>([])
  const [open, setOpen] = useAsideOpen('dxf', false)
  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null
    const url = URL.createObjectURL(file)
    void (async () => {
      try {
        const [{ DxfViewer }, three] = await Promise.all([addon<Anything>(fromNpm('dxf-viewer@1.0.51')), addon<Anything>(fromNpm('three@0.186.0'))])
        if (gone || !host.current) return
        setState('Opening the drawing…')
        const made = new DxfViewer(host.current, { autoResize: true, colorCorrection: true, clearColor: new three.Color(dark() ? '#1e1f22' : '#ffffff'), antialias: true })
        viewer.current = made
        await made.Load({ url, fonts: ['https://cdn.jsdelivr.net/npm/@fontsource/roboto@5.2.5/files/roboto-latin-400-normal.woff'] })
        if (gone) return
        setLayers([...made.GetLayers()].map((l: Anything) => ({ name: l.name, colour: `#${(l.color as number).toString(16).padStart(6, '0')}`, shown: true })))
        setState('')
        // The whole drawing in view: now, and again when a tab that was hidden is first shown.
        const whole = () => { const b = made.GetBounds(), o = made.GetOrigin(); if (b && o) made.FitView(b.minX - o.x, b.maxX - o.x, b.minY - o.y, b.maxY - o.y) }
        requestAnimationFrame(whole)
        // And whenever its room changes (a hidden tab shown, the panel settling), until the reader moves the drawing.
        let held = false
        const hold = () => { held = true }
        host.current?.addEventListener('pointerdown', hold, { once: true })
        host.current?.addEventListener('wheel', hold, { once: true, passive: true })
        watch = new ResizeObserver(() => { if ((host.current?.clientWidth ?? 0) && !held) requestAnimationFrame(whole) })
        if (host.current) watch.observe(host.current)
      } catch (error) { if (!gone) setState(`This drawing could not be opened. ${addonProblem(error)}`) }
    })()
    return () => { gone = true; watch?.disconnect(); URL.revokeObjectURL(url); viewer.current?.Destroy?.(); viewer.current = null }
  }, [file])
  const toggle = (name: string) => setLayers(list => list.map(l => { if (l.name !== name) return l; viewer.current?.ShowLayer(name, !l.shown); return { ...l, shown: !l.shown } }))
  const fit = () => { const v = viewer.current; const b = v?.GetBounds(); const o = v?.GetOrigin(); if (v && b && o) v.FitView(b.minX - o.x, b.maxX - o.x, b.minY - o.y, b.maxY - o.y) }
  const snap = () => { const canvas = viewer.current?.GetCanvas?.() as HTMLCanvasElement | undefined; viewer.current?.Render?.(); if (canvas) sendClip({ image: canvas.toDataURL('image/png'), source: baseName(file.name), book: file.name, place: '' }) }
  return (
    <Frame state={state} bar={<>
      <span className="file-facts"><Square size={15} /><b>{baseName(file.name)}</b>{layers.length > 0 && <span>{many(layers.length, 'layer')}</span>}</span>
      <span className="grow" />
      <Tool quiet icon={Maximize} label="Fit" hint="The whole drawing in view" onClick={fit} />
      <Tool quiet icon={StickyNote} label="Picture into notes" onClick={snap} />
      {layers.length > 0 && <Tool quiet icon={Layers} label="Layers" on={open} onClick={() => setOpen(!open)} />}
    </>}>
      <WithAside>
        <div ref={host} className="aside-main dxf-host" />
        <Aside id="dxf" title="Layers" open={open} onClose={() => setOpen(false)}>
          <ul className="aside-list">{layers.map(l => <li key={l.name}><button onClick={() => toggle(l.name)}>
            <i className="layer-dot" style={{ background: l.colour }} /><span className="row-main" style={{ opacity: l.shown ? 1 : 0.45 }}>{l.name}</span>{l.shown ? <Eye size={15} /> : <EyeOff size={15} />}</button></li>)}</ul>
        </Aside>
      </WithAside>
    </Frame>
  )
}

// ── MIDI: played with a piano, its notes drawn as they sound (html-midi-player, BSD-2-Clause, on Magenta.js, Apache-2.0) ──
export function MidiView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState('Fetching the player…')
  const [kind, setKind] = useState<'piano-roll' | 'staff' | 'waterfall'>('piano-roll')
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  useEffect(() => {
    let gone = false
    void addonScript('https://cdn.jsdelivr.net/combine/npm/tone@14.7.58,npm/@magenta/music@1.23.1/es6/core.js,npm/focus-visible@5,npm/html-midi-player@1.5.0').then(() => {
      if (gone || !host.current) return
      const id = `midi-${Math.random().toString(36).slice(2)}`
      host.current.innerHTML = `<midi-player src="${url}" sound-font visualizer="#${id}"></midi-player><div class="midi-roll"><midi-visualizer type="${kind}" id="${id}" src="${url}"></midi-visualizer></div>`
      setState('')
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true }
  }, [url, kind])
  return (
    <Frame state={state} bar={<>
      <span className="file-facts"><Music size={15} /><b>{baseName(file.name)}</b><span>MIDI · {sizeOf(file.size)}</span></span>
      <span className="grow" />
      <span className="map-bases">{(['piano-roll', 'staff', 'waterfall'] as const).map(name =>
        <button key={name} className={kind === name ? 'on' : ''} aria-pressed={kind === name} onClick={() => setKind(name)}>{name === 'piano-roll' ? 'Piano roll' : name === 'staff' ? 'Score' : 'Falling notes'}</button>)}</span>
    </>}>
      <div ref={host} className="midi-host" />
    </Frame>
  )
}

// ── SQLite databases: tables to browse, sort and search, and SQL over them (sql.js, MIT) ──
type Db = { exec(sql: string): { columns: string[]; values: unknown[][] }[]; export(): Uint8Array; close(): void }
export function SqliteView({ file }: { file: File }) {
  const db = useRef<Db | null>(null)
  const [state, setState] = useState('Opening the database…')
  const [tables, setTables] = useState<{ name: string; kind: string; rows: number }[]>([])
  const [table, setTable] = useState('')
  const [sql, setSql] = useState('')
  const [result, setResult] = useState<import('./SqlPane').Result | null>(null)
  const [changed, setChanged] = useState(false)
  const [open, setOpen] = useAsideOpen('sqlite', true)
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')])
        const SQL = await initSqlJs({ locateFile: () => wasmUrl })
        const opened = new SQL.Database(new Uint8Array(await file.arrayBuffer())) as unknown as Db
        if (gone) return opened.close()
        db.current = opened
        const found = (opened.exec("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name")[0]?.values ?? [])
          .map(([name, kind]) => ({ name: String(name), kind: String(kind), rows: Number(opened.exec(`SELECT count(*) FROM "${String(name).replace(/"/g, '""')}"`)[0]?.values[0][0] ?? 0) }))
        setTables(found)
        setState(found.length ? '' : 'This database has no tables.')
        if (found[0]) show(found[0].name)
      } catch (error) { if (!gone) setState(`This database could not be opened. ${addonProblem(error)}`) }
    })()
    return () => { gone = true; db.current?.close(); db.current = null }
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  const run = (text: string) => {
    if (!db.current) return
    setSql(text)
    const started = performance.now()
    try {
      const out = db.current.exec(text)
      const last = out[out.length - 1]
      setResult({ columns: last?.columns ?? [], rows: (last?.values ?? []).slice(0, 2000), total: last?.values.length ?? 0, ms: performance.now() - started })
      if (/^\s*(insert|update|delete|create|drop|alter|replace)/i.test(text)) setChanged(true)
      setState('')
    } catch (error) { setState(String((error as Error).message ?? error)) }
  }
  const show = (name: string) => { setTable(name); run(`SELECT * FROM "${name.replace(/"/g, '""')}" LIMIT 500`) }
  const saveDb = () => { if (db.current) void saveFileAs(`${baseName(file.name)} (changed).${extensionOf(file.name)}`, db.current.export()) }
  return (
    <Frame state={tables.length ? '' : state} bar={<>
      <span className="file-facts"><Table2 size={15} /><b>{baseName(file.name)}</b><span>{`${many(tables.length, 'table')} · ${sizeOf(file.size)}`}</span></span>
      <span className="grow" />
      {changed && <Tool icon={Download} label="Save changes" hint="Save the database with your changes, as a copy" onClick={saveDb} />}
      <Tool quiet icon={ListTree} label="Tables" on={open} onClick={() => setOpen(!open)} />
    </>}>
      {tables.length > 0 && <WithAside>
        <div className="aside-main">
          <div className="sql-pane">
            <div className="sql-ask">
              <textarea value={sql} spellCheck={false} rows={2} aria-label="SQL" onChange={e => setSql(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(sql) } }} />
              <button className="sql-run" title="Run (Ctrl+Enter)" aria-label="Run" onClick={() => run(sql)}><Play size={16} /></button>
            </div>
            <div className="sql-facts">{state ? <span>{state}</span> : result && <span>{(result.total ?? 0).toLocaleString()} rows · {Math.max(1, Math.round(result.ms))} ms</span>}<span className="grow" />
              {result && <button onClick={() => sendQuote({ text: [`| ${result.columns.join(' | ')} |`, `| ${result.columns.map(() => '---').join(' | ')} |`, ...result.rows.slice(0, 100).map(r => `| ${r.map(v => String(v ?? '').replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n'), source: `${baseName(file.name)} · ${table}`, table: true })}><StickyNote size={14} /> Notes</button>}
            </div>
            {result && <SortableTable result={result} />}
          </div>
        </div>
        <Aside id="sqlite" start title="Tables" open={open} onClose={() => setOpen(false)}>
          <ul className="aside-list">{tables.map(t => <li key={t.name}><button className={t.name === table ? 'on' : ''} onClick={() => show(t.name)}>
            <Table2 size={15} /><span className="row-main">{t.name}</span><small>{t.kind === 'view' ? 'view' : t.rows.toLocaleString()}</small></button></li>)}</ul>
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Contacts: vCard files (.vcf) as an address book ──
type Contact = { name: string; org: string; title: string; phones: [string, string][]; emails: [string, string][]; addresses: string[]; urls: string[]; birthday: string; note: string; photo: string; raw: string }
const unfold = (text: string) => text.replace(/\r?\n[ \t]/g, '')
const qp = (text: string) => { try { return decodeURIComponent(text.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, '%$1')) } catch { return text } }
function parseVcf(text: string): Contact[] {
  return unfold(text).split(/BEGIN:VCARD/i).slice(1).map(card => {
    const raw = 'BEGIN:VCARD' + card.split(/END:VCARD/i)[0] + 'END:VCARD'
    const c: Contact = { name: '', org: '', title: '', phones: [], emails: [], addresses: [], urls: [], birthday: '', note: '', photo: '', raw }
    for (const line of raw.split(/\r?\n/)) {
      const at = line.indexOf(':')
      if (at < 0) continue
      const [key, ...params] = line.slice(0, at).split(';')
      let value = line.slice(at + 1)
      if (params.some(p => /QUOTED-PRINTABLE/i.test(p))) value = qp(value)
      value = value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
      const type = (params.find(p => /^TYPE=/i.test(p))?.slice(5) ?? params.find(p => !p.includes('='))) ?? ''
      const label = type.split(',')[0].toLowerCase().replace('cell', 'mobile').replace('pref', '') || ''
      switch (key.toUpperCase().replace(/^ITEM\d+\./, '')) {
        case 'FN': c.name = value; break
        case 'N': if (!c.name) c.name = value.split(';').slice(0, 2).reverse().join(' ').trim(); break
        case 'ORG': c.org = value.replace(/;/g, ' ').trim(); break
        case 'TITLE': c.title = value; break
        case 'TEL': c.phones.push([label, value]); break
        case 'EMAIL': c.emails.push([label, value]); break
        case 'ADR': c.addresses.push(value.split(';').filter(Boolean).join(', ')); break
        case 'URL': c.urls.push(value); break
        case 'BDAY': c.birthday = value; break
        case 'NOTE': c.note = value; break
        case 'PHOTO': c.photo = value.startsWith('data:') || value.startsWith('http') ? value : `data:image/${/PNG/i.test(type) ? 'png' : 'jpeg'};base64,${value}`; break
      }
    }
    if (!c.name) c.name = c.emails[0]?.[1] ?? c.phones[0]?.[1] ?? 'No name'
    return c
  })
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
// Contacts as a CSV that Google Contacts and Outlook both take in, with their own column names.
function contactsCsv(contacts: Contact[]) {
  const cell = (v: string) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  const most = (pick: (c: Contact) => unknown[]) => Math.max(1, ...contacts.map(c => pick(c).length))
  const phones = Math.min(4, most(c => c.phones)), emails = Math.min(3, most(c => c.emails))
  const head = ['Name', 'Organization 1 - Name', 'Organization 1 - Title', ...Array.from({ length: phones }, (_, i) => [`Phone ${i + 1} - Type`, `Phone ${i + 1} - Value`]).flat(), ...Array.from({ length: emails }, (_, i) => [`E-mail ${i + 1} - Type`, `E-mail ${i + 1} - Value`]).flat(), 'Address 1 - Formatted', 'Website 1 - Value', 'Birthday', 'Notes']
  const rows = contacts.map(c => [c.name, c.org, c.title, ...Array.from({ length: phones }, (_, i) => [c.phones[i]?.[0] ?? '', c.phones[i]?.[1] ?? '']).flat(), ...Array.from({ length: emails }, (_, i) => [c.emails[i]?.[0] ?? '', c.emails[i]?.[1] ?? '']).flat(), c.addresses[0] ?? '', c.urls[0] ?? '', c.birthday, c.note])
  return [head, ...rows].map(row => row.map(v => cell(String(v ?? ''))).join(',')).join('\r\n') + '\r\n'
}
// A contact as a QR code a phone's camera turns into a new contact (its vCard, without the photo, which would not fit).
function ContactQr({ contact }: { contact: Contact }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    const card = contact.raw.split(/\r?\n/).filter(line => !/^PHOTO/i.test(line)).join('\n')
    void addon<{ toCanvas(el: HTMLCanvasElement, text: string, options: Record<string, unknown>): Promise<void> }>(fromNpm('qrcode@1.5.4'))
      .then(qr => qr.toCanvas(canvas.current!, card, { width: 220, margin: 2, errorCorrectionLevel: 'L' })).catch(error => setProblem(addonProblem(error)))
  }, [contact])
  return <div className="contact-qr">{problem ? <p className="aside-note">{problem}</p> : <canvas ref={canvas} />}<p className="aside-note">Point a phone's camera at it to add {contact.name.split(' ')[0]} to its contacts.</p></div>
}
export function ContactsView({ file }: { file: File }) {
  const [qr, setQr] = useState(false)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Contact | null>(null)
  useEffect(() => { void textOf(file).then(text => { const found = parseVcf(text).sort((a, b) => a.name.localeCompare(b.name)); setContacts(found); setChosen(found.length === 1 ? found[0] : null) }) }, [file])
  const shown = query.trim() ? contacts.filter(c => [c.name, c.org, ...c.emails.map(e => e[1]), ...c.phones.map(p => p[1])].join(' ').toLowerCase().includes(query.toLowerCase())) : contacts
  const asText = (c: Contact) => [c.name, [c.title, c.org].filter(Boolean).join(', '), ...c.phones.map(([l, v]) => `${l || 'phone'}: ${v}`), ...c.emails.map(([l, v]) => `${l || 'email'}: ${v}`), ...c.addresses, c.birthday && `Birthday: ${c.birthday}`, c.note].filter(Boolean).join('\n')
  const card = chosen && (
    <div className="contact-card">
      <div className="contact-face">{chosen.photo ? <img src={chosen.photo} alt="" /> : <span>{initials(chosen.name)}</span>}</div>
      <h2>{chosen.name}</h2>
      {(chosen.title || chosen.org) && <p className="aside-note">{[chosen.title, chosen.org].filter(Boolean).join(' · ')}</p>}
      <div className="contact-actions">
        {chosen.phones[0] && <a href={`tel:${chosen.phones[0][1].replace(/\s/g, '')}`}><Phone size={16} />Call</a>}
        {chosen.emails[0] && <a href={`mailto:${chosen.emails[0][1]}`}><Mail size={16} />Email</a>}
        <button onClick={() => copy(asText(chosen))}><Copy size={16} />Copy</button>
        <button onClick={() => sendQuote({ text: asText(chosen), source: chosen.name })}><StickyNote size={16} />Notes</button>
        <button onClick={() => void saveFileAs(`${chosen.name}.vcf`, new TextEncoder().encode(chosen.raw + '\r\n'))}><Download size={16} />Save</button>
        <button className={qr ? 'on' : ''} onClick={() => setQr(!qr)}><QrCode size={16} />QR code</button>
      </div>
      {qr && <ContactQr contact={chosen} />}
      <dl className="facts-list">
        {chosen.phones.map(([l, v], i) => <div key={'p' + i}><dt>{l || 'phone'}</dt><dd><a href={`tel:${v.replace(/\s/g, '')}`}>{v}</a></dd></div>)}
        {chosen.emails.map(([l, v], i) => <div key={'e' + i}><dt>{l || 'email'}</dt><dd><a href={`mailto:${v}`}>{v}</a></dd></div>)}
        {chosen.addresses.map((v, i) => <div key={'a' + i}><dt>address</dt><dd>{v}</dd></div>)}
        {chosen.urls.map((v, i) => <div key={'u' + i}><dt>web</dt><dd><a href={v} onClick={e => { e.preventDefault(); openLink(v) }}>{v}</a></dd></div>)}
        {chosen.birthday && <div><dt>birthday</dt><dd>{chosen.birthday}</dd></div>}
        {chosen.note && <div><dt>note</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{chosen.note}</dd></div>}
      </dl>
    </div>
  )
  return (
    <Frame state={contacts.length ? '' : 'Reading the contacts…'} bar={<>
      <span className="file-facts"><Users size={15} /><b>{baseName(file.name)}</b><span>{many(contacts.length, 'contact')}</span></span>
      <span className="grow" />
      <Tool quiet icon={Copy} label="Copy all" hint="Copy every contact as text" onClick={() => copy(contacts.map(asText).join('\n\n'))} />
      <Tool quiet icon={Download} label="Save as CSV" hint="Every contact as a spreadsheet that Google Contacts and Outlook take in" onClick={() => void saveFileAs(`${baseName(file.name)}.csv`, new TextEncoder().encode('\ufeff' + contactsCsv(contacts)))} />
    </>}>
      {contacts.length === 1 ? <div className="aside-main contact-single">{card}</div> : contacts.length > 1 && <WithAside>
        <div className="aside-main contacts-main">
          <input className="aside-search contacts-search" placeholder="Search contacts" value={query} onChange={e => setQuery(e.target.value)} />
          <ul className="contacts-grid">{shown.map((c, i) => <li key={i}><button className={c === chosen ? 'on' : ''} onClick={() => setChosen(c)}>
            <span className="contact-avatar">{c.photo ? <img src={c.photo} alt="" /> : initials(c.name)}</span><span className="row-main"><b>{c.name}</b><small>{c.org || c.emails[0]?.[1] || c.phones[0]?.[1]}</small></span></button></li>)}</ul>
        </div>
        <Aside id="contact" title={chosen?.name ?? 'Contact'} open={!!chosen} onClose={() => setChosen(null)}>{card}</Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Calendars: iCalendar files (.ics) as an agenda and a month ──
type Happening = { title: string; start: Date; end?: Date; allDay: boolean; where: string; about: string; repeats: string; raw: string }
// A time as iCalendar writes it: in UTC when it ends with Z, otherwise as the clock reads where it happens.
const icsDate = (value: string) => {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/)
  if (!m) return null
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m
  return z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) : new Date(+y, +mo - 1, +d, +h, +mi, +s)
}
function parseIcs(text: string): Happening[] {
  const out: Happening[] = []
  for (const block of unfold(text).split(/BEGIN:VEVENT/i).slice(1)) {
    const body = block.split(/END:VEVENT/i)[0]
    const field = (name: string) => { const m = body.match(new RegExp(`^${name}((?:;[^:\\r\\n]*)?):(.*)$`, 'mi')); return m ? { params: m[1], value: m[2].trim().replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1') } : null }
    const start = field('DTSTART')
    const when = start && icsDate(start.value)
    if (!when) continue
    const end = field('DTEND')
    const rule = field('RRULE')?.value ?? ''
    out.push({ title: field('SUMMARY')?.value || '(no title)', start: when, end: end ? icsDate(end.value) ?? undefined : undefined, allDay: !start.value.includes('T'),
      where: field('LOCATION')?.value ?? '', about: field('DESCRIPTION')?.value ?? '', repeats: rule ? `Repeats ${(rule.match(/FREQ=(\w+)/)?.[1] ?? '').toLowerCase()}` : '', raw: `BEGIN:VEVENT${body}END:VEVENT` })
  }
  return out.sort((a, b) => +a.start - +b.start)
}
// An event put into Google Calendar or Outlook on the web through their own "add an event" pages, filled in.
function onlineCalendar(where: 'google' | 'outlook', e: Happening) {
  const end = e.end ?? new Date(+e.start + (e.allDay ? 86_400_000 : 3_600_000))
  if (where === 'google') {
    const at = (d: Date) => e.allDay ? `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` : d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${at(e.start)}/${at(end)}`, details: e.about, location: e.where })}`
  }
  const at = (d: Date) => e.allDay ? d.toLocaleDateString('en-CA') : d.toISOString()
  return `https://outlook.live.com/calendar/0/deeplink/compose?${new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: e.title, startdt: at(e.start), enddt: at(end), body: e.about, location: e.where, ...(e.allDay ? { allday: 'true' } : {}) })}`
}
export function CalendarView({ file }: { file: File }) {
  const [events, setEvents] = useState<Happening[]>([])
  const [mode, setMode] = useState<'agenda' | 'month'>('agenda')
  const [month, setMonth] = useState(() => new Date())
  const [chosen, setChosen] = useState<Happening | null>(null)
  const [query, setQuery] = useState('')
  useEffect(() => { void textOf(file).then(text => { const found = parseIcs(text); setEvents(found); const next = found.find(e => +e.start >= Date.now()) ?? found[found.length - 1]; if (next) setMonth(new Date(next.start)) }) }, [file])
  const day = (d: Date) => d.toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time = (e: Happening) => e.allDay ? 'All day' : `${e.start.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' })}${e.end ? `–${e.end.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' })}` : ''}`
  const shown = query.trim() ? events.filter(e => `${e.title} ${e.where} ${e.about}`.toLowerCase().includes(query.toLowerCase())) : events
  const days = new Map<string, Happening[]>()
  for (const e of shown) { const key = e.start.toDateString(); days.set(key, [...(days.get(key) ?? []), e]) }
  const asText = (e: Happening) => [e.title, `${day(e.start)}, ${time(e)}`, e.where, e.repeats, e.about].filter(Boolean).join('\n')
  const saveOne = (e: Happening) => void saveFileAs(`${e.title.replace(/[\\/:*?"<>|]+/g, ' ')}.ics`, new TextEncoder().encode(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Sidepage//EN\r\n${e.raw.replace(/\r?\n/g, '\r\n')}\r\nEND:VCALENDAR\r\n`))
  // The month: six weeks of days, each with its events.
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const startAt = new Date(first); startAt.setDate(1 - ((first.getDay() + 6) % 7))
  const grid = Array.from({ length: 42 }, (_, i) => { const d = new Date(startAt); d.setDate(startAt.getDate() + i); return d })
  const today = new Date().toDateString()
  return (
    <Frame state={events.length ? '' : 'Reading the calendar…'} bar={<>
      <span className="file-facts"><CalendarDays size={15} /><b>{baseName(file.name)}</b><span>{many(events.length, 'event')}</span></span>
      <span className="grow" />
      <span className="map-bases">{(['agenda', 'month'] as const).map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'agenda' ? 'Agenda' : 'Month'}</button>)}</span>
    </>}>
      {events.length > 0 && <WithAside>
        <div className="aside-main calendar-main">
          {mode === 'agenda' ? <>
            <input className="aside-search calendar-search" placeholder="Search events" value={query} onChange={e => setQuery(e.target.value)} />
            {[...days.entries()].map(([key, list]) => <section key={key} className={key === today ? 'agenda-day today' : 'agenda-day'}>
              <h4>{day(list[0].start)}</h4>
              {list.map((e, i) => <button key={i} className="agenda-event" onClick={() => setChosen(e)}><time>{time(e)}</time><span><b>{e.title}</b>{e.where && <small>{e.where}</small>}</span></button>)}
            </section>)}
          </> : <div className="month">
            <div className="month-head"><button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
              <h3>{month.toLocaleDateString(uiLocale(), { month: 'long', year: 'numeric' })}</h3>
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></div>
            <div className="month-grid">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(n => <b key={n}>{n}</b>)}
              {grid.map(d => <div key={d.toDateString()} className={[d.getMonth() !== month.getMonth() && 'other', d.toDateString() === today && 'today'].filter(Boolean).join(' ')}>
                <span>{d.getDate()}</span>{(days.get(d.toDateString()) ?? []).slice(0, 3).map((e, i) => <button key={i} onClick={() => setChosen(e)}>{e.title}</button>)}
              </div>)}</div>
          </div>}
        </div>
        <Aside id="event" title={chosen?.title ?? 'Event'} open={!!chosen} onClose={() => setChosen(null)}>
          {chosen && <div className="facts-card">
            <dl className="facts-list">
              <div><dt>When</dt><dd>{day(chosen.start)}<br />{time(chosen)}</dd></div>
              {chosen.where && <div><dt>Where</dt><dd>{chosen.where}</dd></div>}
              {chosen.repeats && <div><dt>Repeats</dt><dd>{chosen.repeats.replace('Repeats ', '')}</dd></div>}
              {chosen.about && <div><dt>About</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{chosen.about}</dd></div>}
            </dl>
            <div className="facts-actions">
              <button className="primary" onClick={() => saveOne(chosen)}><CalendarDays size={15} /> Add to my calendar</button>
              <button onClick={() => void openOutside(onlineCalendar('google', chosen))}><ExternalLink size={15} /> Google Calendar</button>
              <button onClick={() => void openOutside(onlineCalendar('outlook', chosen))}><ExternalLink size={15} /> Outlook Calendar</button>
              <button onClick={() => sendQuote({ text: asText(chosen), source: baseName(file.name) })}><StickyNote size={15} /> Into notes</button>
              <button onClick={() => copy(asText(chosen))}><Copy size={15} /> Copy</button>
            </div>
          </div>}
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Subtitles: .srt, .vtt, .ass, .sbv as a transcript to read, search, shift in time and save ──
type Cue = { start: number; end: number; text: string }
const toSeconds = (t: string) => { const p = t.trim().replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] }
const stamp = (s: number, comma = true) => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${sec.toFixed(3).padStart(6, '0').replace('.', comma ? ',' : '.')}` }
function parseCues(text: string, ext: string): Cue[] {
  if (ext === 'ass' || ext === 'ssa') return text.split(/\r?\n/).filter(l => /^Dialogue:/i.test(l)).map(l => { const p = l.slice(9).split(','); return { start: toSeconds(p[1]), end: toSeconds(p[2]), text: p.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n') } })
  if (ext === 'sbv') return text.split(/\r?\n\r?\n/).map(b => { const [times, ...rest] = b.trim().split(/\r?\n/); const [a, z] = (times ?? '').split(','); return { start: toSeconds(a ?? '0'), end: toSeconds(z ?? '0'), text: rest.join('\n') } }).filter(c => c.text)
  // Words of songs: the moment each line is sung, until the next.
  if (ext === 'lrc') {
    const found = text.split(/\r?\n/).flatMap(l => { const words = l.replace(/\[[^\]]*\]|<[\d:.]+>/g, '').trim(); return [...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)].map(([, m, sec]) => ({ start: +m * 60 + Number(sec.replace(':', '.')), end: 0, text: words })) }).sort((a, b) => a.start - b.start)
    return found.map((c, i) => ({ ...c, end: found[i + 1]?.start ?? c.start + 5 })).filter(c => c.text)
  }
  // MicroDVD counts frames (its first line may say how many a second); other .sub files are timed like the rest.
  if (ext === 'sub' && /^\{\d+\}/.test(text.trim())) {
    const rate = Number(text.match(/^\{1\}\{1\}([\d.]+)/)?.[1]) || 23.976
    return [...text.matchAll(/^\{(\d+)\}\{(\d+)\}(.+)$/gm)].filter(([, a, , words]) => !(a === '1' && /^[\d.]+$/.test(words.trim()))).map(([, a, z, words]) => ({ start: +a / rate, end: +z / rate, text: words.replace(/\{[^}]*\}/g, '').replace(/\|/g, '\n').trim() }))
  }
  if (ext === 'ttml' || ext === 'dfxp') {
    const doc = new DOMParser().parseFromString(text, 'text/xml')
    const time = (t: string | null) => !t ? 0 : /^[\d.]+(h|m|s|ms)$/.test(t) ? parseFloat(t) * (t.endsWith('ms') ? 0.001 : t.endsWith('h') ? 3600 : t.endsWith('m') ? 60 : 1) : toSeconds(t)
    return [...doc.getElementsByTagNameNS('*', 'p')].map(p => { p.querySelectorAll('br').forEach(br => br.replaceWith('\n')); const start = time(p.getAttribute('begin')); return { start, end: time(p.getAttribute('end')) || start + time(p.getAttribute('dur')), text: (p.textContent ?? '').replace(/[ \t]+/g, ' ').trim() } }).filter(c => c.text)
  }
  if (ext === 'smi' || ext === 'sami') {
    const found = text.split(/<SYNC\s+Start\s*=\s*"?/i).slice(1).map(part => ({ start: parseInt(part) / 1000, end: 0, text: (new DOMParser().parseFromString(part.slice(part.indexOf('>') + 1).replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent ?? '').replace(/\u00a0/g, ' ').trim() }))
    return found.map((c, i) => ({ ...c, end: found[i + 1]?.start ?? c.start + 4 })).filter(c => c.text)
  }
  return text.replace(/\r/g, '').split(/\n\n+/).map(block => {
    const lines = block.split('\n'); const at = lines.findIndex(l => l.includes('-->'))
    if (at < 0) return null
    const [a, z] = lines[at].split('-->')
    return { start: toSeconds(a), end: toSeconds(z.trim().split(' ')[0]), text: lines.slice(at + 1).join('\n').replace(/<[^>]+>/g, '') }
  }).filter((c): c is Cue => !!c && !!c.text.trim())
}
export function SubtitleView({ file }: { file: File }) {
  const ext = extensionOf(file.name)
  const [cues, setCues] = useState<Cue[]>([])
  const [query, setQuery] = useState('')
  const [shift, setShift] = useState(0)
  // Two lines and when they are truly heard, for subtitles that drift from the film (lib/subtitleTime.ts).
  const [points, setPoints] = useState<{ line: number; heard: string }[] | null>(null)
  useEffect(() => { setPoints(null); void textOf(file).then(text => setCues(parseCues(text, ext))) }, [file, ext])
  const heardAt = (line: number) => { const s = Math.max(0, Math.round((cues[line].start + shift) * 10) / 10), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${String(Math.floor(s % 3600 / 60)).padStart(h ? 2 : 1, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}` }
  const fitted = points && cues.length > 1 ? refit({ was: cues[points[0].line].start, is: moment(points[0].heard) }, { was: cues[points[1].line].start, is: moment(points[1].heard) }) : null
  const timed = (time: number) => fitted ? fitted(time) : Math.max(0, time + shift)
  const shown = query.trim() ? cues.filter(c => c.text.toLowerCase().includes(query.toLowerCase())) : cues
  const short = (s: number) => stamp(Math.max(0, s)).slice(s >= 3600 ? 0 : 3, -4)
  const save = (as: 'srt' | 'vtt' | 'txt') => {
    const moved = cues.map(c => ({ ...c, start: timed(c.start), end: timed(c.end) }))
    const text = as === 'txt' ? moved.map(c => c.text).join('\n') + '\n'
      : as === 'vtt' ? 'WEBVTT\n\n' + moved.map(c => `${stamp(c.start, false)} --> ${stamp(c.end, false)}\n${c.text}`).join('\n\n') + '\n'
        : moved.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}`).join('\n\n') + '\n'
    void saveFileAs(`${baseName(file.name)}${fitted ? ' (retimed)' : shift ? ' (shifted)' : ''}.${as}`, new TextEncoder().encode(text))
  }
  return (
    <Frame state={cues.length ? '' : 'Reading the subtitles…'} bar={<>
      <span className="file-facts"><Quote size={15} /><b>{baseName(file.name)}</b><span>{`${many(cues.length, 'line')}${cues.length ? ` · ${short(cues[cues.length - 1].end)}` : ''}`}</span></span>
      <span className="grow" />
      <Spill>
      <label className="sub-shift" title="Move every line earlier or later, for a video they run ahead of or behind"><TimerReset size={15} /><input type="number" step={0.1} value={shift} disabled={!!points} onChange={e => setShift(+e.target.value)} aria-label="Shift in seconds" /> s</label>
      {cues.length > 1 && <Tool quiet icon={StretchHorizontal} label="Fix drift" hint="For subtitles that start right and end up early or late: say when two lines are heard" on={!!points}
        onClick={() => setPoints(points ? null : [0, cues.length - 1].map(line => ({ line, heard: heardAt(line) })))} />}
      <Tool quiet icon={StickyNote} label="Into notes" hint="The words, without times, into your notes" onClick={() => sendQuote({ text: shown.map(c => c.text.replace(/\n/g, ' ')).join(' '), source: baseName(file.name) })} />
      <span className="menu-anchor"><select className="sub-save" value="" aria-label="Save as" onChange={e => { if (e.target.value) save(e.target.value as 'srt'); e.target.value = '' }}>
        <option value="">Save as…</option><option value="srt">SubRip (.srt)</option><option value="vtt">WebVTT (.vtt)</option><option value="txt">Plain text</option></select></span>
      </Spill>
    </>}>
      <div className="subs">
        {points && <div className="sub-points" role="group" aria-label="Fix drift">
          <p>Choose a line near the start and one near the end, and type when each is really heard in the film. Every line between is moved to fit.</p>
          {points.map((point, i) => <div key={i}>
            <select translate="no" aria-label={i ? 'A line near the end' : 'A line near the start'} value={point.line} onChange={e => { const line = +e.target.value; setPoints(points.map((one, n) => n === i ? { line, heard: heardAt(line) } : one)) }}>
              {cues.map((cue, n) => <option key={n} value={n}>{`${short(cue.start)}  ${cue.text.replace(/\n/g, ' ').slice(0, 60)}`}</option>)}
            </select>
            <label>is heard at <input value={point.heard} inputMode="text" aria-invalid={!Number.isFinite(moment(point.heard))} onChange={e => setPoints(points.map((one, n) => n === i ? { ...one, heard: e.target.value } : one))} /></label>
          </div>)}
          <small role="status">{fitted ? 'The times below are the new ones. Save as keeps them.' : 'Two different lines, the later one heard later, with times such as 1:02:03.5'}</small>
        </div>}
        <input className="aside-search subs-search" placeholder="Search what is said" value={query} onChange={e => setQuery(e.target.value)} />
        {shown.map((c, i) => <p key={i} className="cue"><time>{short(timed(c.start))}</time><span>{c.text}</span></p>)}
      </div>
    </Frame>
  )
}

// ── Reference lists: BibTeX and RIS in any citation style (citation-js, MIT, with the CSL styles) ──
const STYLES: Record<string, string> = { apa: 'APA', 'modern-language-association': 'MLA', 'chicago-author-date': 'Chicago', ieee: 'IEEE', 'harvard-cite-them-right': 'Harvard', vancouver: 'Vancouver', nature: 'Nature' }
type Citer = { default: { async(input: string): Promise<{ data: Anything[]; format(kind: string, options: Record<string, unknown>): string }> }; plugins: { config: { get(name: string): { styles?: { add(n: string, x: string): void; has(n: string): boolean }; templates?: { add(n: string, x: string): void; has(n: string): boolean } } } } }
// EndNote's and PubMed's lists say the same things under other marks: they are read as RIS.
function asRis(text: string, ext: string): string {
  if (ext !== 'enw' && ext !== 'nbib') return text
  const marks: Record<string, string> = ext === 'enw'
    ? { '%A': 'AU', '%T': 'TI', '%J': 'JO', '%B': 'T2', '%D': 'PY', '%V': 'VL', '%N': 'IS', '%P': 'SP', '%I': 'PB', '%C': 'CY', '%R': 'DO', '%U': 'UR', '%X': 'AB', '%K': 'KW', '%E': 'ED', '%@': 'SN' }
    : { FAU: 'AU', TI: 'TI', JT: 'JO', DP: 'PY', VI: 'VL', IP: 'IS', PG: 'SP', AB: 'AB', LID: 'DO', IS: 'SN' }
  const entries = text.replace(/\r/g, '').replace(/\n {6}/g, ' ').trim().split(/\n\s*\n/)
  return entries.map(entry => {
    const out: string[] = []
    let type = 'JOUR'
    for (const row of entry.split('\n')) {
      const [, mark, value] = (ext === 'enw' ? row.match(/^(%\S)\s+(.*)$/) : row.match(/^([A-Z]+)\s*- (.*)$/)) ?? []
      if (!mark) continue
      if (mark === '%0') { type = /book section/i.test(value) ? 'CHAP' : /book/i.test(value) ? 'BOOK' : /conference/i.test(value) ? 'CONF' : /thesis/i.test(value) ? 'THES' : /web/i.test(value) ? 'ELEC' : /report/i.test(value) ? 'RPRT' : 'JOUR'; continue }
      const name = marks[mark]
      if (!name) continue
      if (name === 'SP') { const [from, to] = value.split(/-+/); out.push(`SP  - ${from}`); if (to) out.push(`EP  - ${to}`) }
      else if (name === 'PY') out.push(`PY  - ${value.match(/\d{4}/)?.[0] ?? value}`)
      else if (name === 'DO') { if (ext === 'enw' || /\[doi\]/.test(value)) out.push(`DO  - ${value.replace(/\s*\[doi\]/, '')}`) }
      else out.push(`${name}  - ${value}`)
    }
    return `TY  - ${type}\n${out.join('\n')}\nER  - \n`
  }).join('\n')
}
export function ReferencesView({ file }: { file: File }) {
  const [state, setState] = useState('Reading the references…')
  const [items, setItems] = useState<{ text: string; doi?: string; url?: string; year?: string }[]>([])
  const [style, setStyle] = useState('apa')
  const [query, setQuery] = useState('')
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const { default: Cite, plugins } = await addon<Citer>(fromNpm('citation-js@0.9.0'))
        const csl = plugins.config.get('@csl'); const styles = (csl.styles ?? csl.templates)!
        if (!styles.has(style)) styles.add(style, await (await fetch(`https://raw.githubusercontent.com/citation-style-language/styles/master/${style}.csl`)).text())
        const cite = await Cite.async(asRis(await textOf(file), extensionOf(file.name)))
        const out = await Promise.all(cite.data.map(async (entry: Anything) => {
          const one = await Cite.async([entry] as unknown as string)
          return { text: one.format('bibliography', { format: 'text', template: style, lang: 'en-GB' }).trim(), doi: entry.DOI, url: entry.URL, year: String(entry.issued?.['date-parts']?.[0]?.[0] ?? '') }
        }))
        if (!gone) { setItems(out); setState(out.length ? '' : 'No references were found in this file.') }
      } catch (error) { if (!gone) setState(`These references could not be read. ${addonProblem(error)}`) }
    })()
    return () => { gone = true }
  }, [file, style])
  useEffect(() => { tellPlace({ book: file.name, place: '' }) }, [file])
  const shown = query.trim() ? items.filter(i => i.text.toLowerCase().includes(query.toLowerCase())) : items
  return (
    <Frame state={items.length ? '' : state} bar={<>
      <span className="file-facts"><Quote size={15} /><b>{baseName(file.name)}</b><span>{many(items.length, 'reference')}</span></span>
      <span className="grow" />
      <select value={style} onChange={e => setStyle(e.target.value)} aria-label="Citation style">{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <Tool quiet icon={Copy} label="Copy all" onClick={() => copy(shown.map(i => i.text).join('\n\n'))} />
      <Tool quiet icon={StickyNote} label="Into notes" onClick={() => sendQuote({ text: shown.map(i => i.text).join('\n\n'), source: baseName(file.name) })} />
    </>}>
      <div className="refs">
        <input className="aside-search" placeholder="Search references" value={query} onChange={e => setQuery(e.target.value)} />
        <ol>{shown.map((item, i) => <li key={i}><p>{item.text}</p><span className="ref-actions">
          {(item.doi || item.url) && <button onClick={() => openLink(item.doi ? `https://doi.org/${item.doi}` : item.url!)}>Open</button>}
          <button onClick={() => copy(item.text)}>Copy</button>
          <button onClick={() => sendQuote({ text: item.text, source: baseName(file.name) })}>Notes</button></span></li>)}</ol>
      </div>
    </Frame>
  )
}

