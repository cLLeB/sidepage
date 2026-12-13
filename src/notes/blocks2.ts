import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { currentTheme } from '../lib/theme'

// More blocks a note can draw from a few lines of text, each by an established project fetched on first use:
// charts (Vega-Lite), timing diagrams (WaveDrom), graphs (Graphviz), TikZ drawings (TikZJax), SQL over a table
// (sql.js, already in Sidepage), circuits you can run (Paul Falstad's CircuitJS) and documents set by Typst.

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const failed = (what: string, error: unknown) => `<p class="diagram-error">${what}: ${escape(addonProblem(error).split('\n')[0])}</p>`
const dark = () => currentTheme() === 'dark'

// ── Vega-Lite (vega/vega-lite, BSD-3): a chart from a JSON description, with its data inline ──
async function drawVega(text: string, holder: HTMLElement) {
  try {
    const spec = JSON.parse(text)
    const { default: embed } = await addon<{ default: (el: HTMLElement, spec: unknown, options: Record<string, unknown>) => Promise<unknown> }>(fromNpm('vega-embed@7.5.0'))
    holder.innerHTML = ''
    const box = document.createElement('div')
    holder.appendChild(box)
    await embed(box, { width: 460, height: 240, ...spec }, { actions: false, theme: dark() ? 'dark' : undefined, renderer: 'svg' })
  } catch (error) { holder.innerHTML = failed(error instanceof SyntaxError ? 'This chart is not valid JSON' : 'This chart could not be drawn', error) }
}

// ── WaveDrom (wavedrom/wavedrom, MIT): digital timing diagrams ──
async function drawWave(text: string, holder: HTMLElement) {
  try {
    await addonScript(fromNpm('wavedrom@3.11.1', 'skins/default.js'))
    const wavedrom = await addon<{ renderWaveElement?: (index: number, source: unknown, output: HTMLElement, skins: unknown) => void; default?: { renderWaveElement: (index: number, source: unknown, output: HTMLElement, skins: unknown) => void } }>(fromNpm('wavedrom@3.11.1'))
    const render = wavedrom.renderWaveElement ?? wavedrom.default?.renderWaveElement
    // WaveJSON is relaxed JSON (keys without quotes): read it as a JavaScript object, with nothing else allowed in.
    const source = /^[\s{[]/.test(text) ? Function(`"use strict"; return (${text})`)() : JSON.parse(text)
    holder.innerHTML = ''
    const box = document.createElement('div')
    holder.appendChild(box)
    render!(Math.floor(Math.random() * 1e6), source, box, (window as unknown as { WaveSkin: unknown }).WaveSkin)
  } catch (error) { holder.innerHTML = failed('This timing diagram could not be drawn', error) }
}

// ── Graphviz (through viz-js, MIT): graphs written in the DOT language ──
async function drawDot(text: string, holder: HTMLElement) {
  try {
    const { instance } = await addon<{ instance: () => Promise<{ renderSVGElement(dot: string): SVGElement }> }>(fromNpm('@viz-js/viz@3.32.0'))
    const viz = await instance()
    const graph = /^\s*(strict\s+)?(di)?graph\b/.test(text) ? text : `digraph {\n${text}\n}`
    const svg = viz.renderSVGElement(graph)
    svg.removeAttribute('width'); svg.style.maxWidth = '100%'; svg.style.height = 'auto'
    if (dark()) svg.style.filter = 'invert(0.88) hue-rotate(180deg)'
    holder.replaceChildren(svg)
  } catch (error) { holder.innerHTML = failed('This graph has a mistake in it', error) }
}

// ── TikZ (TikZJax, GPL-3.0: TeX itself, run on this device): drawings as written in LaTeX ──
async function drawTikz(text: string, holder: HTMLElement) {
  try {
    if (!document.querySelector('link[data-tikzjax]')) {
      const style = document.createElement('link')
      style.rel = 'stylesheet'; style.href = 'https://tikzjax.com/v1/fonts.css'; style.dataset.tikzjax = ''
      document.head.appendChild(style)
    }
    await addonScript('https://tikzjax.com/v1/tikzjax.js')
    holder.innerHTML = '<p class="diagram-note">Typesetting with TeX…</p>'
    const script = document.createElement('script')
    script.type = 'text/tikz'
    script.textContent = /\\begin\{(tikzpicture|document)\}/.test(text) ? text : `\\begin{tikzpicture}\n${text}\n\\end{tikzpicture}`
    holder.appendChild(script)
    // TikZJax looks for new drawings as they are added to the page.
    document.dispatchEvent(new Event('tikzjax-load-finished'))
    if (dark()) holder.classList.add('tikz-dark')
  } catch (error) { holder.innerHTML = failed('This drawing could not be typeset', error) }
}

// ── SQL over a table written in the block (sql.js): the table first (header line, then rows), then the queries ──
async function drawSql(text: string, holder: HTMLElement) {
  try {
    const [table = '', ...rest] = text.split(/\n\s*\n/)
    const queries = rest.join('\n\n').split(/;\s*(?:\n|$)/).map(q => q.trim()).filter(Boolean)
    const rows = table.split('\n').map(line => line.trim()).filter(Boolean).map(line => line.split(/\s*[,;\t|]\s*/))
    const [head = [], ...data] = rows
    const initSqlJs = (await import('sql.js')).default
    const { default: wasm } = await import('sql.js/dist/sql-wasm-browser.wasm?url')
    const SQL = await initSqlJs({ locateFile: () => wasm })
    const db = new SQL.Database()
    const columns = head.map(name => `"${name.replace(/"/g, '')}"`)
    db.run(`CREATE TABLE t (${columns.join(', ')})`)
    for (const row of data) db.run(`INSERT INTO t VALUES (${columns.map(() => '?').join(', ')})`, head.map((_, i) => { const cell = row[i] ?? ''; return /^-?\d+(\.\d+)?$/.test(cell) ? Number(cell) : cell }))
    const out = (queries.length ? queries : ['SELECT * FROM t']).map(query => {
      const [result] = db.exec(query)
      if (!result) return `<p class="diagram-note">${escape(query)}: done.</p>`
      return `<table class="sql-result"><caption>${escape(query)}</caption><tr>${result.columns.map(c => `<th>${escape(c)}</th>`).join('')}</tr>${result.values.slice(0, 200).map(row => `<tr>${row.map(v => `<td>${escape(String(v ?? ''))}</td>`).join('')}</tr>`).join('')}</table>`
    })
    db.close()
    holder.innerHTML = out.join('')
  } catch (error) { holder.innerHTML = failed('This query has a mistake in it', error) }
}

// ── Circuits that run (CircuitJS, by Paul Falstad, GPL-2.0): the circuit's text as CircuitJS exports it ──
function drawCircuit(text: string, holder: HTMLElement) {
  const url = `https://www.falstad.com/circuit/circuitjs.html?hideSidebar=true&ctz=${encodeURIComponent(text.trim())}`
  const plain = /^\$\s/.test(text.trim())
  holder.innerHTML = plain
    ? `<iframe class="circuit-frame" title="Circuit" src="https://www.falstad.com/circuit/circuitjs.html?hideSidebar=true&cct=${encodeURIComponent(text.trim())}" loading="lazy"></iframe>`
    : `<iframe class="circuit-frame" title="Circuit" src="${escape(url)}" loading="lazy"></iframe>`
  return Promise.resolve()
}

// ── Typst (typst/typst through Myriad-Dreamin's typst.ts, Apache-2.0): the modern typesetter, run on this device ──
// A whole small document (headings, maths, tables, figures) as Typst writes it, set as a page as wide as the note.
const TYPST = '@myriaddreamin/typst.ts@0.7.0'
type Typst = { setCompilerInitOptions(o: Record<string, unknown>): void; setRendererInitOptions(o: Record<string, unknown>): void; svg(o: { mainContent: string }): Promise<string> }
let typstReady: Promise<Typst> | null = null
const loadTypst = () => (typstReady ??= (async () => {
  await addonScript(fromNpm(TYPST, 'dist/esm/contrib/all-in-one-lite.bundle.js'), true)
  const typst = (window as unknown as { $typst: Typst }).$typst
  typst.setCompilerInitOptions({ getModule: () => fromNpm('@myriaddreamin/typst-ts-web-compiler@0.7.0', 'pkg/typst_ts_web_compiler_bg.wasm') })
  typst.setRendererInitOptions({ getModule: () => fromNpm('@myriaddreamin/typst-ts-renderer@0.7.0', 'pkg/typst_ts_renderer_bg.wasm') })
  return typst
})().catch(error => { typstReady = null; throw error }))
// One document at a time: the compiler is shared.
let typstQueue = Promise.resolve()
function drawTypst(text: string, holder: HTMLElement) {
  holder.innerHTML = '<p class="diagram-note">Typesetting with Typst…</p>'
  const job = typstQueue.then(async () => {
    try {
      const typst = await loadTypst()
      const colour = dark() ? '#e8e8ea' : '#1f2024'
      // A page that grows with its content, in the note's colours, unless the text sets its own page.
      const page = /#set\s+page\b/.test(text) ? '' : `#set page(width: 16cm, height: auto, margin: 0.6cm, fill: none)\n#set text(fill: rgb("${colour}"), size: 11pt)\n`
      // Without typst.ts's script and text layer (for selecting text on a web page): its script is not valid XML,
      // and a picture cannot be selected anyway.
      const svg = (await typst.svg({ mainContent: `${page}${text}` }))
        .replace(/<script[\s\S]*?<\/script>/g, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/g, '')
      // Shown as a picture: the note's editor copies a block's drawing as HTML, which would lose the glyphs the SVG
      // draws its letters with (they are linked within it); a picture keeps them all inside.
      // It is drawn at twice the size, sharp on any screen, and stored as a PNG, as Python's figures are.
      const width = Number(svg.match(/data-width="([\d.]+)"/)?.[1] ?? 450), height = Number(svg.match(/data-height="([\d.]+)"/)?.[1] ?? 300)
      const image = new Image()
      image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      await image.decode().finally(() => URL.revokeObjectURL(image.src))
      const scale = 2.5
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale)
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      holder.innerHTML = `<img class="typst-page" alt="${escape(text.match(/^=+\s*(.+)$/m)?.[1] ?? 'Typeset with Typst').replace(/"/g, '&quot;')}" style="width:${Math.round(width * 1.25)}px" src="${canvas.toDataURL('image/png')}">`
    } catch (error) { holder.innerHTML = failed('This Typst has a mistake in it', error) }
  })
  typstQueue = job
  return job
}

export const BLOCKS_2: Record<string, (text: string, holder: HTMLElement) => Promise<void>> = {
  vega: drawVega, 'vega-lite': drawVega, wavedrom: drawWave, timing: drawWave, dot: drawDot, graphviz: drawDot, tikz: drawTikz,
  sql: drawSql, circuit: drawCircuit, typst: drawTypst, typ: drawTypst,
}

// Starting points offered in the Insert menu.
export const BLOCK_STARTS: Record<string, [string, string]> = {
  'Chart (Vega-Lite)': ['vega', JSON.stringify({ data: { values: [{ week: 1, hours: 4 }, { week: 2, hours: 6 }, { week: 3, hours: 5 }, { week: 4, hours: 8 }] }, mark: 'line', encoding: { x: { field: 'week', type: 'ordinal' }, y: { field: 'hours', type: 'quantitative' } } }, null, 1)],
  'Timing diagram (WaveDrom)': ['wavedrom', "{ signal: [\n  { name: 'clk', wave: 'p.....' },\n  { name: 'data', wave: 'x.34.x', data: ['A', 'B'] },\n  { name: 'ready', wave: '0.1..0' }\n] }"],
  'Graph (Graphviz)': ['dot', 'Idea -> Evidence\nIdea -> Example\nEvidence -> Conclusion\nExample -> Conclusion'],
  'Drawing in TikZ': ['tikz', '\\draw (0,0) circle (1);\n\\draw[->] (0,0) -- (1.2,0.8);\n\\node at (0,-1.4) {unit circle};'],
  'SQL over a table': ['sql', 'name, subject, mark\nAda, maths, 18\nAlan, maths, 15\nAda, physics, 16\n\nSELECT name, AVG(mark) AS average FROM t GROUP BY name;'],
  'Typeset with Typst': ['typst', '= Kinetic energy\nA body of mass $m$ moving at speed $v$ carries\n$ E_k = 1/2 m v^2 $\n\n#table(columns: 3, [*m (kg)*], [*v (m/s)*], [*E (J)*], [2], [3], [9], [1], [10], [50])'],
  'Circuit you can run (CircuitJS)': ['circuit', '$ 1 0.000005 10.20027730826997 50 5 50 5e-11\nv 128 320 128 128 0 0 40 5 0 0 0.5\nr 128 128 336 128 0 1000\nc 336 128 336 320 0 0.000009999999999999999 0 0.001\nw 128 320 336 320 0'],
}
