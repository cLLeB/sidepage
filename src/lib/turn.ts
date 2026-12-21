import { addon, addonScript, fromNpm } from './addons'
import { baseName, extensionOf } from './platform'

// Formats that are another format underneath, or that become one Sidepage already shows well: each is turned into it here,
// on this device, and shown by the viewer made for that kind with all its tools (viewers/Turned.tsx). No viewer of its own,
// and whatever engine does the turning is fetched the first time it is needed.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const bytesOf = async (file: File) => new Uint8Array(await file.arrayBuffer())
const named = (file: File, ending: string, parts: BlobPart[], type = '') => new File(parts, `${baseName(file.name)}.${ending}`, { type })
const dataUrl = (bytes: Uint8Array, type: string) => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return `data:${type};base64,${btoa(text)}`
}
const pictureType = (name: string) => `image/${(name.split('.').pop() ?? '').toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml')}`
const zipOf = async (file: Blob) => (await import('jszip')).default.loadAsync(file)
// One line of a CSV.
const line = (values: unknown[]) => values.map(value => {
  const text = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v) : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}).join(',')
const page = (title: string, body: string) => `<!doctype html><meta charset="utf-8"><title>${escape(title)}</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:2rem 1.5rem 4rem;color:#1c1c1f}h1{font-size:1.6rem;letter-spacing:-.015em}h2{font-size:1.2rem;margin-top:2.4rem;letter-spacing:-.01em}img{max-width:100%;height:auto}small,.quiet{color:#62636b}hr{border:0;border-top:1px solid #e6e6ea;margin:2rem 0}.card{border:1px solid #e6e6ea;border-radius:12px;padding:14px 18px;margin:10px 0}.card div+div{margin-top:10px;padding-top:10px;border-top:1px solid #efeff2}</style>${body}`

// ── 3D: some forty older and game formats, by assimp (assimpjs, MIT; assimp, BSD-3-Clause), as glTF ──
let assimp: Promise<Any> | null = null
async function model(file: File): Promise<File> {
  assimp ??= addonScript(fromNpm('assimpjs@0.0.10', 'dist/assimpjs.js')).then(() => (window as Any).assimpjs({ locateFile: (name: string) => fromNpm('assimpjs@0.0.10', `dist/${name}`) }))
  assimp.catch(() => { assimp = null })
  const engine = await assimp
  const list = new engine.FileList()
  list.AddFile(file.name, await bytesOf(file))
  // What a model keeps in files beside it, where the computer lets them be read.
  const { besideIt } = await import('./disk')
  for (const ending of ['mtl', 'skin', 'md5anim']) { const found = await besideIt(file.name, ending).catch(() => null); if (found) list.AddFile(`${baseName(file.name)}.${ending}`, found) }
  const made = engine.ConvertFileList(list, 'glb2')
  if (!made.IsSuccess() || !made.FileCount()) throw new Error('This model could not be read. Some keep their shape in other files beside them.')
  return named(file, 'glb', [made.GetFile(0).GetContent().slice()])
}

// USD (what iPhones and Pixar's tools use) and X3D, read by three.js (MIT) and handed on as glTF too.
const THREE = (path: string) => `https://cdn.jsdelivr.net/npm/three@0.187.0${path}/+esm`
async function scene(file: File): Promise<File> {
  const ext = extensionOf(file.name)
  if (ext === 'vox' || ext === 'vtk') return grid(file, ext)
  const [loaders, { GLTFExporter }] = await Promise.all([
    addon<Any>(THREE(`/examples/jsm/loaders/${ext.startsWith('usd') ? 'USDLoader' : 'VRMLLoader'}.js`)), addon<Any>(THREE('/examples/jsm/exporters/GLTFExporter.js')),
  ])
  let made: Any
  if (loaders.USDLoader) { const bytes = await file.arrayBuffer(); made = new loaders.USDLoader().parse(new TextDecoder('latin1').decode(bytes.slice(0, 5)) === '#usda' ? new TextDecoder().decode(bytes) : bytes) }
  else made = new loaders.VRMLLoader().parse(asVrml(await file.text()), '')
  // Pictures in a USDZ are still being read when the model is handed over.
  const pictures = new Set<Any>()
  let shapes = 0
  made.traverse((part: Any) => { if (part.isMesh || part.isLine || part.isPoints) shapes++; for (const material of [part.material ?? []].flat()) for (const value of Object.values(material) as Any[]) if (value?.isTexture) pictures.add(value) })
  if (!shapes) throw new Error('This model could not be read. Some keep their shape in other files beside them.')
  for (let i = 0; i < 40 && [...pictures].some(p => !p.image?.width); i++) await new Promise(r => setTimeout(r, 100))
  made.traverse((part: Any) => { for (const material of [part.material ?? []].flat()) for (const [name, value] of Object.entries(material) as [string, Any][]) if (value?.isTexture && !value.image?.width) material[name] = null })
  return named(file, 'glb', [await new GLTFExporter().parseAsync(made, { binary: true, onlyVisible: false })])
}
// Voxels (MagicaVoxel) and simulation meshes (VTK), by three.js as well.
async function grid(file: File, ext: string): Promise<File> {
  const [T, loaders, { GLTFExporter }] = await Promise.all([addon<Any>(THREE('')), addon<Any>(THREE(`/examples/jsm/loaders/${ext === 'vox' ? 'VOXLoader' : 'VTKLoader'}.js`)), addon<Any>(THREE('/examples/jsm/exporters/GLTFExporter.js'))])
  const bytes = await file.arrayBuffer()
  const made = new T.Group()
  if (ext === 'vox') {
    const read = new loaders.VOXLoader().parse(bytes)
    if (read?.scene) made.add(read.scene)
    else for (const chunk of read?.chunks ?? read ?? []) made.add(loaders.buildMesh ? loaders.buildMesh(chunk) : new loaders.VOXMesh(chunk))
  } else {
    let shape: Any
    try { shape = new loaders.VTKLoader().parse(bytes) } catch { /* A grid or a cloud with no surface. */ }
    if (!shape?.attributes.position?.count) throw new Error('This mesh has no surface to show.')
    if (!shape.attributes.normal) shape.computeVertexNormals()
    const coloured = !!shape.attributes.color
    made.add(shape.index || !coloured ? new T.Mesh(shape, new T.MeshStandardMaterial({ color: coloured ? 0xffffff : 0xb8bcc6, vertexColors: coloured, side: T.DoubleSide, roughness: 0.8 })) : new T.Points(shape, new T.PointsMaterial({ vertexColors: true, size: 0.01 })))
  }
  if (!made.children.length) throw new Error('This model could not be read. Some keep their shape in other files beside them.')
  return named(file, 'glb', [await new GLTFExporter().parseAsync(made, { binary: true })])
}
// X3D is VRML written as XML (or the same words under a new first line): put back as the VRML it stands for, shapes only.
const ONE = new Set('translation rotation scale center scaleOrientation diffuseColor emissiveColor specularColor shininess transparency ambientIntensity size radius bottomRadius height solid ccw convex creaseAngle colorPerVertex normalPerVertex side top bottom beginCap endCap xDimension xSpacing zDimension zSpacing'.split(' '))
const MANY = new Set('coordIndex point vector texCoordIndex normalIndex colorIndex color crossSection spine'.split(' '))
const FIELD: Record<string, string> = { Appearance: 'appearance', Material: 'material', Coordinate: 'coord', Normal: 'normal', Color: 'color', TextureCoordinate: 'texCoord' }
const SHAPES = /^(Box|Sphere|Cone|Cylinder|IndexedFaceSet|IndexedLineSet|PointSet|ElevationGrid|Extrusion)$/
function asVrml(text: string): string {
  if (!/^\s*</.test(text)) return text.replace(/^#X3D.*/, '#VRML V2.0 utf8').replace(/^\s*(PROFILE|COMPONENT|META|UNIT)\b.*$/gm, '')
  const doc = new DOMParser().parseFromString(text.replace(/<!DOCTYPE[^>]*>/, ''), 'text/xml')
  const root = doc.getElementsByTagName('Scene')[0]
  if (!root) throw new Error('This X3D file holds no scene.')
  const node = (el: Element): string => {
    const kind = el.localName
    if (el.hasAttribute('USE')) return `USE ${el.getAttribute('USE')}`
    if (!/^(Group|Transform|Shape|Anchor|Switch|LOD)$/.test(kind) && !FIELD[kind] && !SHAPES.test(kind)) return ''
    const fields = [...el.attributes].flatMap(a => {
      const value = a.value.trim().replace(/\btrue\b/g, 'TRUE').replace(/\bfalse\b/g, 'FALSE')
      const many = MANY.has(a.name) || ((kind === 'ElevationGrid') && a.name === 'height') || (kind === 'Extrusion' && /^(scale|orientation)$/.test(a.name))
      return many ? [`${a.name} [ ${value} ]`] : ONE.has(a.name) ? [`${a.name} ${value}`] : []
    })
    const inside: string[] = []
    for (const child of el.children) {
      const made = node(child)
      if (!made) continue
      const field = child.getAttribute('containerField') ?? FIELD[child.localName] ?? (SHAPES.test(child.localName) ? 'geometry' : '')
      if (field && field !== 'children') fields.push(`${field} ${made}`); else inside.push(made)
    }
    if (inside.length) fields.push(`children [ ${inside.join('\n')} ]`)
    const name = kind === 'Anchor' || kind === 'Switch' || kind === 'LOD' ? 'Group' : kind
    return `${el.hasAttribute('DEF') ? `DEF ${el.getAttribute('DEF')} ` : ''}${name} { ${fields.join('\n')} }`
  }
  return `#VRML V2.0 utf8\n${[...root.children].map(node).filter(Boolean).join('\n')}\n`
}

// ── Statistics: SPSS, Stata, SAS and R, read by R itself (webR; haven), as a workbook with a sheet for each table ──
const WEBR = 'https://cdn.jsdelivr.net/npm/webr@0.6.1/dist/'
let webR: Promise<Any> | null = null
async function statistics(file: File): Promise<File> {
  webR ??= (async () => {
    const { WebR } = await import(/* @vite-ignore */ `${WEBR}webr.js`)
    const r = new WebR({ baseUrl: WEBR, serviceWorkerUrl: '' })
    await r.init()
    return r
  })()
  webR.catch(() => { webR = null })
  const r = await webR
  const ext = extensionOf(file.name)
  const readers: Record<string, string> = { sav: 'haven::read_sav', zsav: 'haven::read_sav', por: 'haven::read_por', dta: 'haven::read_dta', sas7bdat: 'haven::read_sas', xpt: 'haven::read_xpt', mat: 'R.matlab::readMat' }
  if (readers[ext]) await r.installPackages([ext === 'mat' ? 'R.matlab' : 'haven'], { quiet: true })
  await r.FS.writeFile('/tmp/data', await bytesOf(file))
  const read = ext === 'mat' ? 'unclass(R.matlab::readMat("/tmp/data"))' : readers[ext] ? `list(data = ${readers[ext]}("/tmp/data"))` : ext === 'rds' ? 'list(data = readRDS("/tmp/data"))' : '{ e <- new.env(); load("/tmp/data", e); as.list(e) }'
  // Each table as CSV; whatever else can be one (a matrix, a vector) is made one, and the rest is shown as R prints it.
  const shown = await r.evalR(`local({
    found <- ${read}
    flat <- function(x) tryCatch(if (is.data.frame(x)) x else if (is.matrix(x)) as.data.frame(x) else if (is.atomic(x)) data.frame(value = as.vector(x)) else as.data.frame(x), error = function(e) data.frame(value = capture.output(str(x))))
    plain <- function(c) {
      if (inherits(c, "haven_labelled")) { l <- attr(c, "labels"); v <- as.vector(unclass(c)); if (length(l)) { m <- match(v, l); ifelse(is.na(m), as.character(v), names(l)[m]) } else v }
      else if (inherits(c, c("Date", "POSIXt")) || is.factor(c)) as.character(c)
      else if (is.list(c)) vapply(c, function(i) paste(format(i), collapse = " "), "")
      else c
    }
    lapply(setNames(seq_along(found), names(found)), function(i) { d <- as.data.frame(lapply(flat(found[[i]]), plain), stringsAsFactors = FALSE); paste(capture.output(write.csv(head(d, 100000), row.names = FALSE, na = "")), collapse = "\\n") })
  })`)
  const { names, values } = await shown.toJs() as { names: string[] | null; values: { values: string[] }[] }
  if (!values.length) throw new Error('There is no table in this file.')
  const XLSX = await addon<Any>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const book = XLSX.utils.book_new()
  values.forEach((value, i) => {
    const name = (names?.[i] || `Table ${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 28)
    XLSX.utils.book_append_sheet(book, XLSX.read(value.values[0], { type: 'string' }).Sheets.Sheet1, name, true)
  })
  return named(file, 'xlsx', [XLSX.write(book, { bookType: 'xlsx', type: 'array' })])
}

// ── Columns of data: Arrow and Feather (apache-arrow, Apache-2.0) ──
async function columns(file: File): Promise<File> {
  const { tableFromIPC } = await addon<Any>(fromNpm('apache-arrow@21.1.0'))
  const table = tableFromIPC(await bytesOf(file))
  const heads = table.schema.fields.map((field: Any) => field.name as string) as string[]
  const lines = [line(heads)]
  for (let i = 0; i < Math.min(table.numRows, 100_000); i++) { const row = table.get(i); lines.push(line(heads.map(head => row[head]))) }
  return named(file, 'csv', [lines.join('\n')])
}

// ── Windows metafiles, drawn as they were recorded (rtf.js's EMFJS and WMFJS, MIT) ──
async function metafile(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  const view = new DataView(bytes.buffer)
  const emf = bytes.length > 44 && view.getUint32(0, true) === 1 && view.getUint32(40, true) === 0x464d4520
  let height = 600
  if (emf) { const w = view.getInt32(32, true) - view.getInt32(24, true), h = view.getInt32(36, true) - view.getInt32(28, true); if (w > 0 && h > 0) height = Math.round(800 * h / w) }
  else if (view.getUint32(0, true) === 0x9ac6cdd7) { const w = view.getInt16(10, true) - view.getInt16(6, true), h = view.getInt16(12, true) - view.getInt16(8, true); if (w && h) height = Math.round(800 * Math.abs(h / w)) }
  // One that only holds a bitmap (what Visio and screenshots leave) is shown as that bitmap.
  if (emf) {
    let best: { bmi: number; info: number; bits: number; size: number } | null = null, drawn = false
    for (let at = 0; at + 8 <= bytes.length;) {
      const type = view.getUint32(at, true), length = view.getUint32(at + 4, true)
      if (length < 8 || type === 14) break
      const from = type === 81 ? 48 : [76, 77, 78, 114, 116].includes(type) ? 84 : 0
      if (from && length > from + 16) {
        const [bmi, info, bits, size] = [0, 4, 8, 12].map(n => view.getUint32(at + from + n, true))
        if (size > (best?.size ?? 0) && bits + size <= length) best = { bmi: at + bmi, info, bits: at + bits, size }
      } else if ((type >= 2 && type <= 8) || [42, 43, 44, 45, 46, 47, 54, 55, 62, 63, 64, 83, 84].includes(type) || (type >= 85 && type <= 92)) drawn = true
      at += length
    }
    if (best && !drawn) {
      const head = new DataView(new ArrayBuffer(14))
      head.setUint16(0, 0x424d); head.setUint32(2, 14 + best.info + best.size, true); head.setUint32(10, 14 + best.info, true)
      return named(file, 'bmp', [head.buffer, bytes.slice(best.bmi, best.bmi + best.info), bytes.slice(best.bits, best.bits + best.size)])
    }
  }
  const kind = emf ? 'EMFJS' : 'WMFJS'
  await addonScript(fromNpm('rtf.js@3.0.9', `dist/${kind}.bundle.min.js`))
  const library = (window as Any)[kind]
  library.loggingEnabled?.(false)
  const svg = new library.Renderer(bytes.buffer).render({ width: '800px', height: `${height}px`, xExt: 800, yExt: height, mapMode: 8, wExt: 800, hExt: height }) as SVGElement
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return named(file, 'svg', [new XMLSerializer().serializeToString(svg)], 'image/svg+xml')
}

// ── A design kept in its maker's own format: the picture of itself it carries ──
async function preview(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const zip = await zipOf(file)
    const found = Object.values(zip.files).filter(entry => !entry.dir && /\.(png|jpe?g|emf|wmf)$/i.test(entry.name))
    const best = found.find(entry => /(^|\/)(preview|thumbnail|merged|render)[^/]*\.(png|jpe?g)$/i.test(entry.name)) ?? found.find(entry => /\.(png|jpe?g)$/i.test(entry.name)) ?? found[0]
    if (best) {
      const ending = best.name.split('.').pop()!.toLowerCase()
      const picture = named(file, ending, [await best.async('arraybuffer')])
      return /^(emf|wmf)$/.test(ending) ? metafile(picture) : picture
    }
  }
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 4)) === 'PDN3') {
    const thumb = new TextDecoder('latin1').decode(bytes.subarray(4, 400_000)).match(/<thumb png="([^"]+)"/)
    if (thumb) return named(file, 'png', [Uint8Array.from(atob(thumb[1]), c => c.charCodeAt(0))])
  }
  const text = () => new TextDecoder('latin1').decode(bytes)
  // Adobe's apps keep their pictures of a page as text, in the file's notes about itself (XMP).
  if (extensionOf(file.name).startsWith('ind')) {
    const kept = [...text().matchAll(/<(xmpGImg|xapGImg):image>([^<]+)</g)].map(m => m[2].replace(/&#x[aA];|\s/g, '')).filter(words => /^[A-Za-z0-9+/]+=*$/.test(words)).sort((a, b) => b.length - a.length)[0]
    if (kept) return named(file, 'jpg', [Uint8Array.from(atob(kept), c => c.charCodeAt(0))])
  }
  // SolidWorks, 3ds Max, Revit and others keep theirs as a stream of its own in a compound file, scattered over it.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    const CFB = await addon<Any>(fromNpm('cfb@1.2.2'))
    const streams = ((CFB.read ? CFB : CFB.default).read(bytes, { type: 'array' }).FileIndex as Any[]).filter(e => e.type === 2 && e.content?.length > 100).map(e => ({ name: String(e.name), data: new Uint8Array(e.content) }))
    for (const { data } of streams.sort((a, b) => Number(/preview/i.test(b.name)) - Number(/preview/i.test(a.name)))) {
      for (let i = 0; i < Math.min(data.length - 60, 4096); i++) {
        if (data[i] === 0x89 && data[i + 1] === 0x50 && data[i + 2] === 0x4e && data[i + 3] === 0x47) return named(file, 'png', [data.slice(i)])
        // A Windows bitmap without its file header, which is written back on.
        const v = new DataView(data.buffer, data.byteOffset + i)
        if (data[i] !== 0x28 || v.getUint32(0, true) !== 40) continue
        const wide = v.getInt32(4, true), high = Math.abs(v.getInt32(8, true)), bits = v.getUint16(14, true)
        if (wide < 16 || high < 16 || wide > 8000 || high > 8000 || v.getUint16(12, true) !== 1 || ![8, 24, 32].includes(bits)) continue
        const colours = bits === 8 ? (v.getUint32(32, true) || 256) * 4 : 0, size = 40 + colours + Math.ceil(wide * bits / 32) * 4 * high
        if (i + size > data.length + 8) continue
        const head = new DataView(new ArrayBuffer(14)); head.setUint16(0, 0x424d); head.setUint32(2, size + 14, true); head.setUint32(10, 54 + colours, true)
        return named(file, 'bmp', [head.buffer, data.slice(i, i + size)])
      }
    }
  }
  // The largest whole PNG or JPEG written anywhere in it.
  let best: [number, number, string] = [0, 0, '']
  const keep = (from: number, to: number, ending: string) => { if (to <= bytes.length && to - from > best[1] - best[0]) best = [from, to, ending] }
  for (let i = 0; i < bytes.length - 8; i++) {
    if (bytes[i] === 0x89 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x4e && bytes[i + 3] === 0x47) {
      for (let at = i + 8; at + 12 <= bytes.length;) {
        const length = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
        const last = bytes[at + 4] === 0x49 && bytes[at + 5] === 0x45 && bytes[at + 6] === 0x4e && bytes[at + 7] === 0x44
        at += length + 12
        if (last) { keep(i, at, 'png'); break }
      }
    } else if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      for (let at = i + 2; at < bytes.length - 1; at++) if (bytes[at] === 0xff && bytes[at + 1] === 0xd9) { keep(i, at + 2, 'jpg'); break }
    }
  }
  if (best[1] - best[0] < 400) throw new Error('This file holds no picture of itself to show.')
  return named(file, best[2], [bytes.slice(best[0], best[1])])
}

// ── MuseScore: the score itself, by MuseScore's own reader (webmscore, GPL), as MusicXML ──
async function museScore(file: File): Promise<File> {
  const m = await addon<Any>(fromNpm('webmscore@1.2.1', 'webmscore.cdn.mjs'))
  const WebMscore = m.default ?? m
  await WebMscore.ready
  const score = await WebMscore.load(extensionOf(file.name) === 'mscx' ? 'mscx' : 'mscz', await bytesOf(file))
  try { return named(file, 'musicxml', [await score.saveXml()]) } finally { score.destroy() }
}

// ── Embroidery (Brother, Tajima, Melco, Janome): the stitches drawn in their threads' colours ──
const THREADS = ['#1a1a1a', '#0f75ff', '#00934c', '#babdfe', '#ec0000', '#e4995a', '#cc48ab', '#fdc4fa', '#dd84cd', '#6bd38a', '#e4a945', '#ffbd42', '#ffe600', '#6cd900', '#c1a941', '#b5ad97']
async function stitches(file: File): Promise<File> {
  const b = await bytesOf(file), v = new DataView(b.buffer, b.byteOffset, b.byteLength), ext = extensionOf(file.name)
  // An .exp can also be a script for Expect: plain words, shown as the Tcl it is.
  if (ext === 'exp' && !b.subarray(0, 4096).some(n => n === 0 || n > 126 || (n < 32 && n !== 9 && n !== 10 && n !== 13))) return named(file, 'tcl', [b.slice()])
  const runs: { colour: string; parts: [number, number][][] }[] = []
  let x = 0, y = 0, part: [number, number][] = [], colour = 0
  let colours = THREADS.slice(1)
  const cut = () => { if (part.length > 1) runs[runs.length - 1].parts.push(part); part = [] }
  const change = () => { if (runs.length) cut(); runs.push({ colour: colours[colour++ % colours.length], parts: [] }) }
  const go = (dx: number, dy: number, sewn: boolean) => { if (!sewn) cut(); x += dx; y += dy; if (Math.abs(x) > 1e5 || Math.abs(y) > 1e5) throw new Error('This file looks damaged.'); part.push([x, y]) }
  change()
  const byte = (n: number) => n > 127 ? n - 256 : n
  if (ext === 'pes') {
    const pec = new TextDecoder('latin1').decode(b.subarray(0, 4)) === '#PES' ? v.getUint32(8, true) : 8
    const count = b[pec + 48] + 1
    if (count > 0 && count < 256) { const picked = [...b.subarray(pec + 49, pec + 49 + count)]; colours = picked.map(n => PEC[n] ?? THREADS[n % THREADS.length]); runs[0].colour = colours[0] }
    for (let at = pec + 528; at < b.length;) {
      const first = b[at]
      if (first === 0xff) break
      if (first === 0xfe && b[at + 1] === 0xb0) { change(); at += 3; continue }
      let sewn = true
      const step = () => {
        const n = b[at]
        if (n & 0x80) { if (n & 0x30) sewn = false; const whole = ((n & 0x0f) << 8) | b[at + 1]; at += 2; return whole > 2047 ? whole - 4096 : whole }
        at++; return n > 63 ? n - 128 : n
      }
      const dx = step(), dy = step()
      go(dx, dy, sewn)
    }
  } else if (ext === 'dst') {
    for (let at = 512; at + 2 < b.length; at += 3) {
      const [p, q, r] = b.subarray(at, at + 3), bit = (n: number, i: number) => (n >> i) & 1
      if ((r & 0xf3) === 0xf3) break
      const dx = bit(r, 2) * 81 - bit(r, 3) * 81 + bit(q, 2) * 27 - bit(q, 3) * 27 + bit(p, 2) * 9 - bit(p, 3) * 9 + bit(q, 0) * 3 - bit(q, 1) * 3 + bit(p, 0) - bit(p, 1)
      const dy = bit(r, 5) * 81 - bit(r, 4) * 81 + bit(q, 5) * 27 - bit(q, 4) * 27 + bit(p, 5) * 9 - bit(p, 4) * 9 + bit(q, 7) * 3 - bit(q, 6) * 3 + bit(p, 7) - bit(p, 6)
      if ((r & 0xc3) === 0xc3) { change(); x += dx; y -= dy } else go(dx, -dy, (r & 0x80) === 0)
    }
  } else {
    let at = ext === 'jef' ? v.getUint32(0, true) : 0
    while (at + 1 < b.length) {
      if (b[at] === 0x80) {
        const order = b[at + 1]
        if (ext === 'jef' && order === 0x10) break
        if (order === 0x01) { change(); if (ext === 'exp') { at += 4; continue } x += byte(b[at + 2]); y -= byte(b[at + 3]) } else if (order === 0x02 && ext === 'jef' || order === 0x04) go(byte(b[at + 2]), -byte(b[at + 3]), false)
        at += 4; continue
      }
      go(byte(b[at]), -byte(b[at + 1]), true); at += 2
    }
  }
  cut()
  const points = runs.flatMap(run => run.parts.flat())
  if (points.length < 2) throw new Error('There are no stitches in this file.')
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [px, py] of points) { left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py) }
  const wide = right - left + 40, high = bottom - top + 40
  const drawn = runs.map(run => `<g stroke="${run.colour}">${run.parts.map(list => `<polyline points="${list.map(p => p.join(',')).join(' ')}"/>`).join('')}</g>`).join('')
  return named(file, 'svg', [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left - 20} ${top - 20} ${wide} ${high}" width="${Math.max(400, wide)}" height="${Math.max(400, wide) * high / wide}"><rect x="${left - 20}" y="${top - 20}" width="${wide}" height="${high}" fill="#fbfaf7"/><g fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${drawn}</g></svg>`], 'image/svg+xml')
}
// Brother's own numbering of its threads.
const PEC: Record<number, string> = { 1: '#0e1f7c', 2: '#0a55a3', 3: '#008777', 4: '#4b6baf', 5: '#ed171f', 6: '#d15c00', 7: '#913697', 8: '#e49acb', 9: '#915fac', 10: '#9ed67d', 11: '#e8a900', 12: '#feba35', 13: '#ffff00', 14: '#70bc1f', 15: '#ba9800', 16: '#a8a8a8', 17: '#7d6f00', 18: '#ffffb3', 19: '#4f5556', 20: '#000000', 21: '#0b3d91', 22: '#770176', 23: '#293133', 24: '#2a1301', 25: '#f64a8a', 26: '#b27624', 27: '#fcbbc5', 28: '#fe370f', 29: '#f0f0f0', 30: '#6a1c8a', 31: '#a8ddc4', 32: '#2584bb', 33: '#feb343', 34: '#fff36b', 35: '#d0a660', 36: '#d15400', 37: '#66ba49', 38: '#134a46', 39: '#878787', 40: '#d8ccc6', 41: '#435607', 42: '#fdd9de', 43: '#f993bc', 44: '#003822', 45: '#b2afd4', 46: '#686ab0', 47: '#efe3b9', 48: '#f73866', 49: '#b54b64', 50: '#132b1a', 51: '#c70156', 52: '#fe9e32', 53: '#a8deeb', 54: '#00673e', 55: '#4e2990', 56: '#2f7e20', 57: '#ffcccc', 58: '#ffd911', 59: '#095ba6', 60: '#f0f970', 61: '#e3f35b', 62: '#ff9900', 63: '#fff08d', 64: '#ffc8c8' }

// ── Microsoft's older office programs, and WordPerfect: read by lib/office.ts, shown as Word files or drawings ──
async function olderOffice(file: File): Promise<File> {
  const office = await import('./office'), bytes = await bytesOf(file), ext = extensionOf(file.name)
  let blocks
  if (bytes[0] === 0xff && bytes[1] === 0x57 && bytes[2] === 0x50 && bytes[3] === 0x43) blocks = await office.wordPerfectBlocks(bytes)
  else {
    const streams = await office.openStreams(bytes)
    // WPS Office gives the same ending to what is a Word file.
    if (streams.get('WordDocument')) return named(file, 'doc', [bytes])
    blocks = ext === 'pub' ? office.publisherBlocks(streams) : office.worksBlocks(streams)
  }
  if (!blocks.some(block => block.kind !== 'text' || block.runs.length)) throw new Error('There are no words in this document.')
  return named(file, 'docx', [await office.asWord(blocks)])
}
async function olderVisio(file: File): Promise<File> {
  const [{ readVsdDrawing }, { visioDrawing }] = await Promise.all([addon<Any>(fromNpm('@christophervr/ole2@0.17.0', 'dist/vsd-reader.js')), import('./office')])
  let read: Any
  try { read = readVsdDrawing(await bytesOf(file)) } catch (error) { throw new Error(/version/.test(String(error)) ? 'This is from Visio 2002 or earlier, which is not read here.' : 'This file looks damaged, or isn’t the kind its name says.') }
  return named(file, 'svg', [visioDrawing(read.pages)], 'image/svg+xml')
}

// ── AI models: what is in one, by name, shape and kind (the numbers themselves stay where they are) ──
async function weights(file: File): Promise<File> {
  const head = new DataView(await file.slice(0, 8).arrayBuffer())
  if (extensionOf(file.name) === 'safetensors') {
    const size = Number(head.getBigUint64(0, true))
    if (!size || size > 200_000_000 || size > file.size) throw new Error('This file looks damaged.')
    const { __metadata__: about, ...parts } = JSON.parse(await file.slice(8, 8 + size).text()) as Record<string, Any>
    const numbers = Object.values(parts).reduce((sum: number, part: Any) => sum + part.shape.reduce((a: number, b: number) => a * b, 1), 0)
    return named(file, 'json', [JSON.stringify({ format: 'safetensors', parameters: numbers, about: about ?? {}, parts: Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, `${part.dtype} ${part.shape.join(' × ') || 'one number'}`])) }, null, 2)])
  }
  const { gguf } = await addon<Any>(fromNpm('@huggingface/gguf@0.4.6'))
  const url = URL.createObjectURL(file.slice(0, Math.min(file.size, 64 * 1048576)))
  try {
    const { metadata, tensorInfos } = await gguf(url, { fetch: async (_: string, how?: RequestInit) => {
      const range = (how?.headers as Headers | undefined)?.get?.('Range')?.match(/bytes=(\d+)-(\d+)/)
      return new Response(range ? file.slice(Number(range[1]), Number(range[2]) + 1) : file.slice(0, 64 * 1048576), { status: range ? 206 : 200 })
    } })
    const about = Object.fromEntries(Object.entries(metadata as Record<string, Any>).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : Array.isArray(v) && v.length > 20 ? `${v.length} entries` : v]))
    const numbers = (tensorInfos as Any[]).reduce((sum, part) => sum + part.shape.reduce((a: number, b: bigint) => a * Number(b), 1), 0)
    return named(file, 'json', [JSON.stringify({ format: 'GGUF', parameters: numbers, about, parts: Object.fromEntries((tensorInfos as Any[]).map(part => [part.name, part.shape.map(Number).join(' × ')])) }, (_, v) => typeof v === 'bigint' ? Number(v) : v, 2)])
  } finally { URL.revokeObjectURL(url) }
}

// ── Projects kept as squeezed XML (Premiere Pro, Ableton Live), and formulas of their own (OpenDocument) ──
async function squeezedProject(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(bytes)
  if (!/^\uFEFF?\s*</.test(text)) throw new Error('This file looks damaged.')
  return named(file, 'xml', [text])
}
async function formula(file: File): Promise<File> {
  const content = await (await zipOf(file)).file('content.xml')?.async('string')
  const math = content?.match(/<(?:\w+:)?math\b[\s\S]*<\/(?:\w+:)?math>/)?.[0]
  if (!math) throw new Error('This file looks damaged.')
  const plain = new XMLSerializer().serializeToString(new DOMParser().parseFromString(content!, 'text/xml').documentElement).replace(/<(\/?)(?:\w+):/g, '<$1').replace(/\sxmlns(?::\w+)?="[^"]*"/g, '')
  return named(file, 'html', [page(baseName(file.name), `<div style="font-size:2rem;text-align:center;padding:3rem 0">${plain.replace('<math', '<math display="block"')}</div>`)])
}
// A live photo: the still picture in it.
async function livePhoto(file: File): Promise<File> {
  const zip = await zipOf(file)
  const still = Object.values(zip.files).find(entry => /\.(heic|heif|jpe?g)$/i.test(entry.name))
  if (!still) throw new Error('This file holds no picture of itself to show.')
  return named(file, still.name.split('.').pop()!.toLowerCase(), [await still.async('arraybuffer')])
}

// A MIDI file wrapped the Windows way (RIFF) holds the plain one inside.
async function plainMidi(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  for (let i = 0; i < Math.min(bytes.length - 4, 4096); i++) if (bytes[i] === 0x4d && bytes[i + 1] === 0x54 && bytes[i + 2] === 0x68 && bytes[i + 3] === 0x64) return named(file, 'mid', [bytes.slice(i)])
  throw new Error('This MIDI file looks damaged.')
}

// ── InDesign's open form: its stories, in order, as a page to read; and GeoGebra: what a construction is made of ──
async function stories(file: File): Promise<File> {
  const zip = await zipOf(file)
  const listed = (await zip.file('designmap.xml')?.async('string') ?? '').match(/Stories\/[^"]+\.xml/g) ?? []
  const names = [...new Set([...listed, ...Object.keys(zip.files).filter(n => n.startsWith('Stories/') && n.endsWith('.xml'))])]
  const body: string[] = []
  for (const name of names) {
    const doc = new DOMParser().parseFromString(await zip.file(name)?.async('string') ?? '<a/>', 'text/xml')
    for (const range of doc.getElementsByTagName('ParagraphStyleRange')) {
      const tag = /head|title/i.test(range.getAttribute('AppliedParagraphStyle') ?? '') ? 'h2' : 'p'
      const words = [...range.querySelectorAll('Content, Br')].map(n => n.localName === 'Br' ? '\n' : n.textContent ?? '').join('')
      body.push(...words.split('\n').filter(w => w.trim()).map(w => `<${tag}>${escape(w)}</${tag}>`))
    }
  }
  if (!body.length) return preview(file)
  return named(file, 'html', [page(baseName(file.name), body.join('\n'))])
}
async function construction(file: File): Promise<File> {
  const zip = await zipOf(file)
  if (Object.keys(zip.files).some(n => /thumbnail\.png$/i.test(n))) return preview(file)
  const doc = new DOMParser().parseFromString(await zip.file('geogebra.xml')?.async('string') ?? '<a/>', 'text/xml')
  const said = new Map([...doc.getElementsByTagName('expression')].map(e => [e.getAttribute('label'), e.getAttribute('exp')]))
  const rows = [...doc.getElementsByTagName('element')].map(e => { const label = e.getAttribute('label') ?? '', at = e.querySelector('coords'); return `<tr><td>${escape(label)}</td><td>${escape(e.getAttribute('type') ?? '')}</td><td>${escape(said.get(label) ?? (at ? ['x', 'y', 'z'].map(k => at.getAttribute(k)).filter(Boolean).join(', ') : ''))}</td></tr>` })
  if (!rows.length) throw new Error('This file holds no picture of itself to show.')
  return named(file, 'html', [page(baseName(file.name), `<table><tr><th>Name</th><th>Kind</th><th>Is</th></tr>${rows.join('')}</table>`)])
}

// ── OpenOffice 1 files: the same documents under older names for things ──
async function openOffice(file: File, ending: 'odt' | 'ods' | 'odp' | 'odg'): Promise<File> {
  const zip = await zipOf(file)
  const kind = { odt: 'text', ods: 'spreadsheet', odp: 'presentation', odg: 'drawing' }[ending]
  for (const name of ['content.xml', 'styles.xml', 'meta.xml', 'settings.xml']) {
    const entry = zip.file(name)
    if (!entry) continue
    const xml = (await entry.async('string')).replace(/<!DOCTYPE[^>]*>/, '')
      .replace(/http:\/\/openoffice\.org\/2000\/(\w+)/g, 'urn:oasis:names:tc:opendocument:xmlns:$1:1.0')
      .replace('http://www.w3.org/1999/XSL/Format', 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0').replace('http://www.w3.org/2000/svg', 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0')
      .replace(/<(\/?)text:(?:un)?ordered-list\b/g, '<$1text:list').replace(/style:page-master\b/g, 'style:page-layout').replace(/style:page-master-name=/g, 'style:page-layout-name=').replace(/style:family="graphics"/g, 'style:family="graphic"')
      .replace(/<(\/?)style:properties\b/g, '<$1style:text-properties').replace(/table:value=/g, 'office:value=').replace(/table:(value-type|date-value|string-value|boolean-value|time-value|currency)=/g, 'office:$1=')
      .replace(/<office:body([^>]*)>/, `<office:body$1><office:${kind}>`).replace('</office:body>', `</office:${kind}></office:body>`)
    zip.file(name, xml)
  }
  zip.file('mimetype', `application/vnd.oasis.opendocument.${ending === 'odg' ? 'graphics' : kind}`)
  return named(file, ending, [await zip.generateAsync({ type: 'arraybuffer' })])
}
// An OpenDocument text written as one plain XML file, put back into its usual parts.
async function flatText(file: File): Promise<File> {
  const { default: JSZip } = await import('jszip')
  const xml = await file.text()
  const zip = new JSZip()
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text')
  for (const part of ['content', 'styles']) zip.file(`${part}.xml`, xml.replace(/<office:document(?=[\s>])/, `<office:document-${part}`).replace(/<\/office:document>/, `</office:document-${part}>`))
  const entry = (path: string, type: string) => `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${type}"/>`
  zip.file('META-INF/manifest.xml', `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">${entry('/', 'application/vnd.oasis.opendocument.text')}${entry('content.xml', 'text/xml')}${entry('styles.xml', 'text/xml')}</manifest:manifest>`)
  return named(file, 'odt', [await zip.generateAsync({ type: 'arraybuffer' })])
}

// ── Notes, pages and cards from other apps ──
async function evernote(file: File): Promise<File> {
  const doc = new DOMParser().parseFromString(await file.text(), 'text/xml')
  const { md5 } = await addon<Any>(fromNpm('js-md5@0.8.3'))
  const notes = [...doc.querySelectorAll('note')].map(note => {
    const files = new Map<string, string>()
    note.querySelectorAll('resource').forEach(resource => {
      const data = resource.querySelector('data')?.textContent?.replace(/\s+/g, '')
      if (data) files.set(md5(Uint8Array.from(atob(data), c => c.charCodeAt(0))), `data:${resource.querySelector('mime')?.textContent ?? ''};base64,${data}`)
    })
    const body = (note.querySelector('content')?.textContent ?? '').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<\/?en-note[^>]*>/g, '')
      .replace(/<en-todo([^>]*)\/?>(?:<\/en-todo>)?/g, (_, how) => `<input type="checkbox" disabled${/checked="true"/.test(how) ? ' checked' : ''}> `)
      .replace(/<en-media[^>]*hash="([0-9a-f]+)"[^>]*\/?>(?:<\/en-media>)?/g, (_, hash) => { const url = files.get(hash); return url?.startsWith('data:image') ? `<img src="${url}">` : '<small>(an attached file)</small>' })
    const made = note.querySelector('created')?.textContent?.replace(/^(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3') ?? ''
    const tags = [...note.querySelectorAll('tag')].map(tag => tag.textContent).join(', ')
    return `<h2>${escape(note.querySelector('title')?.textContent ?? 'Note')}</h2><small>${escape([made, tags].filter(Boolean).join(' · '))}</small>${body}`
  })
  if (!notes.length) throw new Error('There are no notes in this file.')
  return named(file, 'html', [page(baseName(file.name), notes.join('<hr>'))])
}
async function webArchive(file: File): Promise<File> {
  const { readPlist } = await import('../viewers/SmallViews')
  const get = (from: Any, key: string) => from instanceof Map ? from.get(key) : from?.[key]
  const saved = readPlist(await bytesOf(file)) as Any
  const main = get(saved, 'WebMainResource')
  const data = get(main, 'WebResourceData')
  if (!data) throw new Error('There is no page in this archive.')
  let html = new TextDecoder(get(main, 'WebResourceTextEncodingName') || 'utf-8').decode(data as Uint8Array)
  const base = String(get(main, 'WebResourceURL') ?? '')
  for (const part of (get(saved, 'WebSubresources') ?? []) as Any[]) {
    const url = String(get(part, 'WebResourceURL') ?? ''), type = String(get(part, 'WebResourceMIMEType') ?? '')
    if (!url || !/^(image|text\/css|font)/.test(type)) continue
    const held = dataUrl(get(part, 'WebResourceData') as Uint8Array, type)
    let short = ''
    try { const a = new URL(url); if (a.origin === new URL(base).origin) short = a.pathname + a.search } catch { /* not a web address */ }
    for (const name of [url, url.replace(/&/g, '&amp;'), url.replace(/^https?:/, ''), short]) if (name) html = html.split(`"${name}"`).join(`"${held}"`)
  }
  return named(file, 'html', [html])
}
async function ankiDeck(file: File): Promise<File> {
  const zip = await zipOf(file)
  const newest = zip.file('collection.anki21b')
  const held = newest ?? zip.file('collection.anki21') ?? zip.file('collection.anki2')
  if (!held) throw new Error('There are no cards in this file.')
  let bytes = await held.async('uint8array')
  if (newest) bytes = (await addon<Any>(fromNpm('fzstd@0.1.1'))).decompress(bytes)
  const [{ default: initSqlJs }, { default: wasmUrl }, { default: DOMPurify }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url'), import('dompurify')])
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const db = new SQL.Database(bytes)
  const rows = (db.exec('select flds from notes limit 5000')[0]?.values ?? []) as [string][]
  db.close()
  let media: Record<string, string> = {}
  try { media = JSON.parse(await zip.file('media')!.async('string')) } catch { /* A newer deck lists its media another way: its words are shown. */ }
  const pictures = new Map<string, string>()
  for (const [number, name] of Object.entries(media).slice(0, 400)) { const found = /\.(png|jpe?g|gif|webp|svg)$/i.test(name) && zip.file(number); if (found) pictures.set(name, dataUrl(await found.async('uint8array'), pictureType(name))) }
  const side = (text: string) => DOMPurify.sanitize(text.replace(/\[sound:[^\]]*\]/g, '').replace(/src="([^"]+)"/g, (whole, name) => { const url = pictures.get(decodeURIComponent(name)); return url ? `src="${url}"` : whole }))
  const cards = rows.map(([fields]) => `<div class="card">${fields.split('\u001f').filter(part => part.trim()).map(part => `<div>${side(part)}</div>`).join('')}</div>`)
  return named(file, 'html', [page(baseName(file.name), `<h1>${escape(baseName(file.name))}</h1><p class="quiet">${rows.length.toLocaleString()} ${rows.length === 1 ? 'note' : 'notes'} from Anki</p>${cards.join('')}`)])
}
// A book or page zipped with its pictures (calibre's HTMLZ and TXTZ).
async function zippedText(file: File): Promise<File> {
  const zip = await zipOf(file)
  const entry = zip.file(/(^|\/)index\.(html?|txt|text|md)$/i)[0] ?? zip.file(/\.(html?|txt|text|md)$/i)[0]
  if (!entry) throw new Error('There is no text in this file.')
  let text = await entry.async('string')
  if (!/\.html?$/i.test(entry.name)) return named(file, 'txt', [text])
  for (const part of zip.file(/\.(png|jpe?g|gif|css)$/i)) {
    const name = part.name.split('/').pop()!
    const url = dataUrl(await part.async('uint8array'), /css$/i.test(name) ? 'text/css' : pictureType(name))
    text = text.replace(new RegExp(`(src|href)="(?:[^"]*/)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g'), `$1="${url}"`)
  }
  return named(file, 'html', [text])
}
// Hangul's word processor (hwp.js, Apache-2.0), and its newer files, which are XML in a zip.
async function hangul(file: File): Promise<File> {
  const lines: string[] = []
  if (extensionOf(file.name) === 'hwpx') {
    const zip = await zipOf(file)
    for (const part of zip.file(/Contents\/section\d+\.xml$/i).sort((a, b) => a.name.localeCompare(b.name))) {
      const doc = new DOMParser().parseFromString(await part.async('string'), 'text/xml')
      for (const p of doc.getElementsByTagNameNS('*', 'p')) lines.push(`<p>${escape([...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join(''))}</p>`)
    }
  } else {
    const hwp = await addon<Any>(fromNpm('hwp.js@0.0.3'))
    const parse = hwp.parse ?? hwp.default?.parse
    if (!parse) throw new Error('The Hangul reader could not be loaded.')
    const doc = parse(await bytesOf(file), { type: 'array' })
    const words = (paragraph: Any): string => (paragraph.content ?? []).filter((c: Any) => typeof c.value === 'string').map((c: Any) => c.value).join('')
    for (const section of doc.sections) for (const paragraph of section.content) {
      const text = words(paragraph)
      if (text.trim()) lines.push(`<p>${escape(text)}</p>`)
      for (const control of paragraph.controls ?? []) for (const row of control.content ?? []) if (Array.isArray(row)) lines.push(`<table border="1" cellpadding="6" style="border-collapse:collapse"><tr>${row.map((cell: Any) => `<td>${(cell.items ?? []).map(words).map(escape).join('<br>')}</td>`).join('')}</tr></table>`)
    }
  }
  if (!lines.length) throw new Error('There are no words in this document.')
  return named(file, 'html', [page(baseName(file.name), lines.join(''))])
}

// ── Where someone went: sports watches (fit-file-parser, MIT), gliders (IGC), OpenStreetMap (osmtogeojson, MIT) ──
const track = (file: File, name: string, points: number[][], about: Record<string, unknown> = {}) => named(file, 'geojson', [JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name, ...about }, geometry: { type: 'LineString', coordinates: points } }] })])
async function sport(file: File): Promise<File> {
  const bytes = await file.arrayBuffer()
  const m = await addon<Any>(fromNpm('fit-file-parser@1.21.0'))
  const Parser = m.default?.default ?? m.default ?? m
  const data = await new Promise<Any>((resolve, reject) => new Parser({ force: true, speedUnit: 'km/h', lengthUnit: 'm', mode: 'list' }).parse(bytes, (error: unknown, found: Any) => error ? reject(new Error(String(error))) : resolve(found)))
  const records = (data.records ?? []) as Any[]
  const points = records.filter(r => r.position_lat && r.position_long).map(r => [r.position_long, r.position_lat, r.enhanced_altitude ?? r.altitude ?? 0])
  if (points.length > 1) return track(file, baseName(file.name), points, { sport: data.sessions?.[0]?.sport ?? '' })
  // An activity indoors has no way to draw: its figures, moment by moment.
  const rows = records.length ? records : Object.entries(data).flatMap(([kind, list]) => Array.isArray(list) ? list.map(entry => ({ kind, ...entry })) : [])
  if (!rows.length) throw new Error('There is no activity in this file.')
  const heads = [...new Set(rows.flatMap(row => Object.keys(row)))].slice(0, 40)
  return named(file, 'csv', [[line(heads), ...rows.slice(0, 50_000).map(row => line(heads.map(head => row[head])))].join('\n')])
}
async function glider(file: File): Promise<File> {
  const text = await file.text()
  const points = [...text.matchAll(/^B\d{6}(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])[AV](-?\d{4,5})(\d{5})/gm)].map(([, d, m, ns, D, M, ew, , height]) => [(+D + +M / 60000) * (ew === 'W' ? -1 : 1), (+d + +m / 60000) * (ns === 'S' ? -1 : 1), +height])
  if (points.length < 2) throw new Error('There is no flight in this file.')
  return track(file, text.match(/^HFGIDGLIDERID:?\s*(.+)$/m)?.[1]?.trim() || baseName(file.name), points)
}
async function streetMap(file: File): Promise<File> {
  const m = await addon<Any>(fromNpm('osmtogeojson@3.0.0-beta.5'))
  return named(file, 'geojson', [JSON.stringify((m.default ?? m)(new DOMParser().parseFromString(await file.text(), 'text/xml')))])
}

// ── Programs for the web, as the text they can be written in (wabt, Apache-2.0) ──
async function webAssembly(file: File): Promise<File> {
  const m = await addon<Any>(fromNpm('wabt@1.0.37'))
  const read = (await (m.default ?? m)()).readWasm(await bytesOf(file), { readDebugNames: true })
  read.generateNames()
  read.applyNames()
  return named(file, 'wat', [read.toText({ foldExprs: false, inlineExport: true })])
}

// A Google document kept on the computer is only the way to it.
async function googleLink(file: File): Promise<File> {
  const held = JSON.parse(await file.text()) as { url?: string; doc_id?: string }
  const kind = ({ gdoc: 'document', gsheet: 'spreadsheets', gslides: 'presentation', gdraw: 'drawings', gform: 'forms' } as Record<string, string>)[extensionOf(file.name)]
  const url = held.url ?? (held.doc_id ? `https://docs.google.com/${kind}/d/${held.doc_id}` : '')
  return named(file, 'url', [`[InternetShortcut]\r\nURL=${url}\r\n`])
}

// Apple Mail writes how long the message is first, and a property list after it.
async function appleMail(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  const first = bytes.indexOf(10)
  const length = parseInt(new TextDecoder().decode(bytes.subarray(0, first)).trim()) || bytes.length
  return named(file, 'eml', [bytes.slice(first + 1, first + 1 + length)])
}
// A web font for old Internet Explorer: a plain font behind a header.
async function oldWebFont(file: File): Promise<File> {
  const bytes = await bytesOf(file)
  const view = new DataView(bytes.buffer)
  if (view.getUint32(12, true) & 0x10000004) throw new Error('This font is packed in a way only Internet Explorer reads.')
  return named(file, 'ttf', [bytes.slice(bytes.length - view.getUint32(4, true))])
}
// The same format under another name.
const renamed = (ending: string) => async (file: File) => named(file, ending, [file], file.type)

const TURNS: [string[], (file: File) => Promise<File>][] = [
  [['ac', 'acc', 'ase', 'b3d', 'blend', 'bvh', 'cob', 'csm', 'hmp', 'iqm', 'lwo', 'lws', 'lxo', 'md2', 'md3', 'md5mesh', 'mdc', 'mdl', 'ms3d', 'ndo', 'nff', 'ogex', 'pmx', 'q3o', 'q3s', 'sib', 'smd', 'x', 'xgl', 'zae', 'zgl'], model],
  [['usda', 'usdc', 'usdz', 'usd', 'x3d', 'x3dv', 'vox', 'vtk'], scene],
  [['wpd', 'wp', 'wp5', 'wp6', 'wps', 'pub'], olderOffice], [['vsd', 'vss'], olderVisio],
  [['mscz', 'mscx'], museScore], [['pes', 'dst', 'exp', 'jef'], stitches], [['safetensors', 'gguf'], weights], [['prproj', 'als'], squeezedProject], [['odf'], formula], [['livp'], livePhoto],
  [['sav', 'zsav', 'por', 'dta', 'sas7bdat', 'xpt', 'rds', 'rdata', 'rda', 'mat'], statistics],
  [['arrow', 'feather', 'ipc'], columns],
  [['emf', 'wmf'], metafile],
  [['fig', 'xd', 'afdesign', 'afphoto', 'afpub', 'cdr', 'indd', 'indt', 'skp', 'pdn', 'sldprt', 'sldasm', 'slddrw', 'max', 'ipt', 'iam', 'idw', 'ipn', 'rvt', 'rfa', 'thmx', 'vsdx', 'vssx', 'vstx', 'vsdm'], preview],
  [['sxw', 'stw'], file => openOffice(file, 'odt')], [['sxc', 'stc'], file => openOffice(file, 'ods')], [['sxi', 'sti'], file => openOffice(file, 'odp')], [['sxd', 'std'], file => openOffice(file, 'odg')],
  [['idml'], stories], [['ggb'], construction], [['fodt'], flatText], [['enex'], evernote], [['webarchive'], webArchive], [['apkg', 'colpkg'], ankiDeck], [['htmlz', 'txtz'], zippedText], [['hwp', 'hwpx'], hangul],
  [['fit'], sport], [['igc'], glider], [['osm'], streetMap], [['wasm'], webAssembly], [['gdoc', 'gsheet', 'gslides', 'gdraw', 'gform'], googleLink],
  [['emlx'], appleMail], [['oft'], renamed('msg')], [['eot'], oldWebFont], [['vrm'], renamed('glb')], [['vrml'], renamed('wrl')], [['kepub', 'ibooks'], renamed('epub')],
  [['dwfx'], renamed('xps')], [['rmi', 'smf'], plainMidi], [['ots'], renamed('ods')],
]
// Endings that two kinds share: what such a file begins with says which it is. One that is not what its turner reads goes
// on as the other: a COBOL program, a page of Markdown, a build script, an Aseprite drawing, a picture of the sky.
const SHARED: Record<string, [begins: RegExp, otherwise: string]> = {
  // XFig drawings and Inventor parts' namesakes are plain text: shown as text.
  fig: [/^fig-kiwi/, 'text'], ipt: [/^\xd0\xcf\x11\xe0/, 'text'],
  cob: [/^Caligari/, 'cbl'], mdc: [/^IDPC/, 'md'], ac: [/^AC3D/, 'text'], x: [/^xof /, 'text'], mdl: [/^(ID|MDL)/, 'text'], smd: [/^\s*(\/\/|version)/, 'text'], bvh: [/^\s*HIERARCHY/, 'text'], als: [/^(\x1f\x8b|\s*(\xef\xbb\xbf)?<)/, 'text'],
}
async function shared(file: File): Promise<File | null> {
  const ext = extensionOf(file.name), head = new Uint8Array(await file.slice(0, 512).arrayBuffer()), begins = new TextDecoder('latin1').decode(head)
  if (ext === 'ase' && head[4] === 0xe0 && head[5] === 0xa5) return named(file, 'aseprite', [file])
  if (ext === 'fit' && begins.startsWith('SIMPLE')) return named(file, 'fits', [file])
  // Digitrakker's music modules share .mdl with Quake's models: they go to the music player, which knows them by their bytes.
  if (ext === 'mdl' && begins.startsWith('DMDL')) return named(file, 'it', [file])
  const [own, otherwise] = SHARED[ext] ?? []
  const plain = !head.some(n => n === 0 || (n < 32 && ![9, 10, 12, 13, 27].includes(n)))
  return own && otherwise && plain && !own.test(begins) ? named(file, otherwise, [file]) : null
}
export async function turn(file: File): Promise<File> {
  const found = TURNS.find(([endings]) => endings.includes(extensionOf(file.name)))
  if (!found) throw new Error('This kind of file is not known.')
  return await shared(file) ?? found[1](file)
}
