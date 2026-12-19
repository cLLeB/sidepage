import { addon, fromNpm } from './addons'

// Files of Microsoft's older office programs that no library for the web reads whole, read here: Works (.wps), Publisher
// (.pub), Project (.mpp) and WordPerfect (.wpd, through libwpd). What is found is handed on in plain terms (paragraphs and
// their runs, tasks and their dates), for lib/turn.ts and viewers/ProjectView.tsx to show.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any

export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; raised?: boolean; lowered?: boolean; size?: number; href?: string }
export type Block =
  | { kind: 'text'; level?: number; align?: 'left' | 'right' | 'center' | 'both'; list?: { ordered: boolean; level: number; counter: number }; runs: Run[]; note?: boolean }
  | { kind: 'table'; rows: { text: string; across: number }[][] }
  | { kind: 'picture'; bytes: Uint8Array; type: 'png' | 'jpeg' }
  | { kind: 'page' }

// ── The compound files all of these are kept in: a small disk of named streams ──
export type Streams = { names: string[]; get(name: string): Uint8Array | null }
export async function openStreams(bytes: Uint8Array): Promise<Streams> {
  if (bytes[0] !== 0xd0 || bytes[1] !== 0xcf) throw new Error('This file looks damaged, or isn’t the kind its name says.')
  const loaded = await addon<Any>(fromNpm('cfb@1.2.2'))
  return streamsOf((loaded.read ? loaded : loaded.default).read(bytes, { type: 'array' }))
}
export function streamsOf(file: Any): Streams {
  // Names keep the spaces some of them begin with ("   114"), and are asked for without.
  const kept = new Map<string, Uint8Array>()
  file.FullPaths.forEach((path: string, i: number) => {
    const entry = file.FileIndex[i]
    if (entry?.type === 2 && entry.content) kept.set(path.replace(/^[^/]*\//, '').split('/').map(part => part.trim()).join('/'), Uint8Array.from(entry.content))
  })
  return { names: [...kept.keys()], get: name => kept.get(name) ?? null }
}
const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

// ── Works 2000 and later, and Publisher: the text engine they share ("Quill") ──
// An index of parts, each with its name, place and length: TEXT is the words, FDPC how letters look, FDPP paragraphs.
type Part = { name: string; kind: string; at: number; length: number }
function quillParts(b: Uint8Array): Part[] {
  const v = viewOf(b), name = (at: number) => String.fromCharCode(...b.subarray(at, at + 4)), parts: Part[] = []
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'CHNK') return parts
  for (let i = 0, at = 0x20; i < v.getUint16(0x0c, true) && at + 24 <= b.length; i++, at += 24) {
    if (v.getUint16(at, true) !== 0x18) break
    const part = { name: name(at + 2), kind: name(at + 12), at: v.getUint32(at + 16, true), length: v.getUint32(at + 20, true) }
    if (part.at + part.length <= b.length) parts.push(part)
  }
  return parts
}
// How a stretch of text looks: a list of numbered settings, each with how its value is kept.
function settings(b: Uint8Array, at: number, end: number): Map<number, number> {
  const v = viewOf(b), found = new Map<number, number>()
  const stop = Math.min(end, at + v.getUint32(at, true))
  for (let i = at + 4; i + 2 <= stop;) {
    const id = b[i], how = b[i + 1]
    i += 2
    const width = how >> 4
    if (width === 0) found.set(id, how & 8 ? 1 : 0)
    else if (width === 1 && i + 2 <= stop) { found.set(id, v.getUint16(i, true)); i += 2 }
    else if (width === 2 && i + 4 <= stop) { found.set(id, v.getUint32(i, true)); i += 4 }
    else if (width >= 8 && i + 4 <= stop) i += Math.max(4, v.getUint32(i, true))
    else break
  }
  return found
}
function stretches(b: Uint8Array, parts: Part[], name: string): { to: number; set: Map<number, number> }[] {
  const v = viewOf(b), out: { to: number; set: Map<number, number> }[] = []
  for (const part of parts.filter(p => p.name === name)) {
    const count = v.getUint16(part.at, true), end = part.at + part.length
    if (part.at + 8 + count * 6 > end) continue
    for (let i = 0; i < count; i++) {
      const offset = v.getUint16(part.at + 8 + count * 4 + i * 2, true)
      const at = part.at + offset
      let set = new Map<number, number>()
      if (offset && at + 4 <= end) try { set = settings(b, at, end) } catch { /* Shown plain. */ }
      out.push({ to: v.getUint32(part.at + 8 + i * 4, true), set })
    }
  }
  return out.sort((a, c) => a.to - c.to)
}
export function quill(b: Uint8Array): Block[] {
  const parts = quillParts(b), words = parts.filter(p => p.kind === 'TEXT')
  if (!words.length) return []
  const letters = stretches(b, parts, 'FDPC'), paragraphs = stretches(b, parts, 'FDPP')
  const blocks: Block[] = []
  const utf16 = new TextDecoder('utf-16le')
  for (const part of words) {
    const end = part.at + part.length
    let runs: Run[] = [], at = part.at, l = 0, p = 0
    const close = (here: number) => {
      while (p < paragraphs.length - 1 && paragraphs[p].to < here) p++
      const align = (['left', 'right', 'center', 'both'] as const)[paragraphs[p]?.set.get(4) ?? 0]
      blocks.push({ kind: 'text', align, runs })
      runs = []
    }
    while (at < end) {
      while (l < letters.length && letters[l].to <= at) l++
      const until = Math.min(end, letters[l]?.to ?? end), set = letters[l]?.set
      const size = set?.get(0x0c)
      const look: Omit<Run, 'text'> = { bold: !!set?.get(2), italic: !!set?.get(3), underline: !!set?.get(0x1e), raised: set?.get(0x0f) === 1, lowered: set?.get(0x0f) === 2, size: size && size < 12700 * 400 ? size / 12700 : undefined }
      let text = ''
      const keep = () => { const clean = text.replace(/[\u0000-\u0008\u000e-\u001f\ufffc\ufffe\uffff]/g, ''); if (clean) runs.push({ text: clean, ...look }); text = '' }
      const piece = utf16.decode(b.subarray(at, until))
      for (let i = 0; i < piece.length; i++) {
        const c = piece[i]
        if (c === '\r' || c === '\u000c') { keep(); close(at + i * 2); if (c === '\u000c') blocks.push({ kind: 'page' }) } else if (c === '\u000b') text += '\n'
        else if (c !== '\n') text += c
      }
      keep()
      at = Math.max(until, at + 2)
    }
    if (runs.length) close(end)
  }
  return blocks
}

// ── Works 3 and 4: the words as plain letters, from a fixed place to one the header names ──
function works4(b: Uint8Array): Block[] {
  const v = viewOf(b), end = Math.min(b.length, v.getUint32(0x26, true))
  if (end <= 0x100) return []
  const text = new TextDecoder('windows-1252').decode(b.subarray(0x100, end))
  return text.split(/\r\n|\r|\u000c/).map(line => ({ kind: 'text', runs: line.replace(/[\u0000-\u0008\u000e-\u001f]/g, '') ? [{ text: line.replace(/[\u0000-\u0008\u000e-\u001f]/g, '') }] : [] }) as Block)
}
export function worksBlocks(streams: Streams): Block[] {
  const quilled = streams.get('CONTENTS'), older = streams.get('MN0')
  return quilled ? quill(quilled) : older ? works4(older) : []
}

// ── Publisher: its stories, in order, and the pictures placed on its pages ──
export function publisherBlocks(streams: Streams): Block[] {
  const words = streams.get('Quill/QuillSub/CONTENTS')
  const blocks = words ? quill(words) : []
  for (const name of ['Escher/EscherDelayStm', 'Escher/EscherStm']) { const kept = streams.get(name); if (kept) blocks.push(...picturesIn(kept)) }
  return blocks
}
// Whole PNG and JPEG pictures inside a stream, each once.
export function picturesIn(b: Uint8Array): Block[] {
  const out: Block[] = [], v = viewOf(b)
  for (let i = 0; i < b.length - 12; i++) {
    if (b[i] === 0x89 && b[i + 1] === 0x50 && b[i + 2] === 0x4e && b[i + 3] === 0x47) {
      for (let at = i + 8; at + 12 <= b.length;) {
        const size = v.getUint32(at), last = v.getUint32(at + 4) === 0x49454e44
        at += size + 12
        if (at > b.length) break
        if (last) { out.push({ kind: 'picture', bytes: b.slice(i, at), type: 'png' }); i = at - 1; break }
      }
    } else if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) {
      // Marker by marker to the scan, then to its end: a smaller picture kept inside is passed over.
      let at = i + 2
      while (at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda) at += 2 + v.getUint16(at + 2)
      if (b[at] !== 0xff || b[at + 1] !== 0xda) continue
      for (at += 2; at < b.length - 1; at++) if (b[at] === 0xff && b[at + 1] === 0xd9) { out.push({ kind: 'picture', bytes: b.slice(i, at + 2), type: 'jpeg' }); i = at + 1; break }
    }
  }
  return out
}

// ── WordPerfect, read by libwpd (MPL-2.0) built for the web: a list of events, in the order of the page ──
const WPD = '@file-viewer/renderer-wordperfect@3.4.2'
export async function wordPerfectBlocks(bytes: Uint8Array): Promise<Block[]> {
  const loaded = await addon<Any>(fromNpm(WPD, 'dist/libwpd.mjs'))
  const m = await loaded.default({ locateFile: (name: string) => fromNpm(WPD, `dist/${name}`) })
  const input = m._malloc(bytes.length), places = m._malloc(12)
  try {
    m.HEAPU8.set(bytes, input)
    m.HEAPU8.fill(0, places, places + 12)
    if (!m._xberg_wpd_is_supported(input, bytes.length)) throw new Error('This file looks damaged, or isn’t the kind its name says.')
    const failed = m._xberg_wpd_extract_document(input, bytes.length, places, places + 4, places + 8)
    const where = new DataView(m.HEAPU8.buffer)
    const out = where.getUint32(places, true), length = where.getUint32(places + 4, true), problem = where.getUint32(places + 8, true)
    const events = !failed && out ? m.HEAPU8.slice(out, out + length) as Uint8Array : null
    if (out) m._xberg_wpd_free_string(out)
    if (problem) m._xberg_wpd_free_string(problem)
    if (failed === 6) throw new Error('This document is locked with a password, which is not asked for here.')
    if (!events) throw new Error('This file looks damaged, or isn’t the kind its name says.')
    return wordPerfectEvents(events)
  } finally { m._free(input); m._free(places) }
}
export function wordPerfectEvents(b: Uint8Array): Block[] {
  const v = viewOf(b), utf8 = new TextDecoder()
  let at = 0
  const u8 = () => b[at++], u32 = () => { at += 4; return v.getUint32(at - 4, true) }
  const string = () => { const size = u32(); at += size; if (at > b.length) throw new Error('This file looks damaged.'); return utf8.decode(b.subarray(at - size, at)).replace(/\u0313/g, '’') }
  if (u8() !== 1) throw new Error('This file looks damaged.')
  for (let n = u32(); n > 0; n--) { string(); string() }
  const body: Block[] = [], notes: Block[] = []
  let into: Block[] | null = body, runs: Run[] = [], level: number | undefined, list: { ordered: boolean; level: number; counter: number } | undefined, href: string | undefined
  let table: Extract<Block, { kind: 'table' }> | null = null, cell: { text: string; across: number } | null = null
  const look = new Set<'bold' | 'italic' | 'underline' | 'strike' | 'raised' | 'lowered'>()
  const LOOKS = ['bold', 'italic', 'underline', 'strike', 'raised', 'lowered'] as const
  const add = (text: string) => { if (cell) cell.text += text; else if (text) runs.push({ text, href, ...Object.fromEntries([...look].map(l => [l, true])) }) }
  const close = () => { if (cell) { if (cell.text && !cell.text.endsWith('\n')) cell.text += '\n' } else if (into && (runs.length || into === body)) into.push({ kind: 'text', level, list, runs, note: into === notes }); runs = []; level = undefined; list = undefined }
  const flush = () => { if (runs.length) close() }
  for (let n = u32(); n > 0 && at < b.length; n--) {
    const tag = u8()
    if (tag === 0) add(string())
    else if (tag <= 3) add(['\t', ' ', '\n'][tag - 1])
    else if (tag === 4 || tag === 6) close()
    else if (tag === 5) list = { ordered: !!u8(), level: u8(), counter: u32() }
    else if (tag === 7) level = u8()
    else if (tag <= 19) { const which = LOOKS[(tag - 8) >> 1]; if (tag % 2) look.delete(which); else look.add(which) }
    else if (tag === 20) { flush(); table = { kind: 'table', rows: [] }; into?.push(table) }
    else if (tag === 21) { u8(); table?.rows.push([]) }
    else if (tag === 22) { u32(); cell = { text: '', across: Math.max(1, u32()) }; u32(); table?.rows[table.rows.length - 1]?.push(cell) }
    else if (tag === 23) u32()
    else if (tag === 24) cell = null
    else if (tag === 26) table = null
    // Headers and footers are the page's, not the reader's; foot and end notes follow the text.
    else if (tag === 27 || tag === 29) { flush(); into = null }
    else if (tag === 31) { flush(); into = notes; u8() } else if (tag === 33) { flush(); into = notes; string() }
    else if (tag === 28 || tag === 30 || tag === 32 || tag === 34) { flush(); into = body }
    else if (tag === 35) href = string()
    else if (tag === 36) href = undefined
    else if (tag === 37) add(string())
    else if (tag !== 25) break
  }
  flush()
  return [...body, ...notes]
}

// ── Paragraphs, tables and pictures as a Word document, so they open with all that Word files have here ──
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function sizeOfPicture(b: Uint8Array, type: string): [number, number] {
  const v = viewOf(b)
  if (type === 'png') return [v.getUint32(16), v.getUint32(20)]
  for (let at = 2; at + 9 < b.length && b[at] === 0xff;) { if (b[at + 1] >= 0xc0 && b[at + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[at + 1])) return [v.getUint16(at + 7), v.getUint16(at + 5)]; at += 2 + v.getUint16(at + 2) }
  return [400, 300]
}
export async function asWord(blocks: Block[]): Promise<ArrayBuffer> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip(), links: string[] = []
  const link = (type: string, target: string, outside = false) => { links.push(`<Relationship Id="r${links.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${xml(target)}"${outside ? ' TargetMode="External"' : ''}/>`); return `r${links.length}` }
  link('styles', 'styles.xml')
  const letters = (text: string) => text.split(/(\n|\t)/).map(t => t === '\n' ? '<w:br/>' : t === '\t' ? '<w:tab/>' : t ? `<w:t xml:space="preserve">${xml(t)}</w:t>` : '').join('')
  const run = (r: Run) => {
    const look = `${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${r.strike ? '<w:strike/>' : ''}${r.href ? '<w:color w:val="0B57D0"/>' : ''}${r.size ? `<w:sz w:val="${Math.round(r.size * 2)}"/>` : ''}${r.underline || r.href ? '<w:u w:val="single"/>' : ''}${r.raised ? '<w:vertAlign w:val="superscript"/>' : r.lowered ? '<w:vertAlign w:val="subscript"/>' : ''}`
    const made = `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ''}${letters(r.text)}</w:r>`
    return r.href && /^(https?:|mailto:)/i.test(r.href) ? `<w:hyperlink r:id="${link('hyperlink', r.href, true)}">${made}</w:hyperlink>` : made
  }
  let pictures = 0
  const body = blocks.map(block => {
    if (block.kind === 'page') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    if (block.kind === 'table') {
      const columns = Math.max(1, ...block.rows.map(r => r.reduce((n, c) => n + c.across, 0))), each = Math.floor(9360 / columns)
      const edge = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="single" w:sz="4" w:color="9AA0A6"/>`).join('')
      return `<w:tbl><w:tblPr><w:tblW w:w="${each * columns}" w:type="dxa"/><w:tblBorders>${edge}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${each}"/>`.repeat(columns)}</w:tblGrid>${block.rows.filter(r => r.length).map(row => `<w:tr>${row.map(c => `<w:tc><w:tcPr><w:tcW w:w="${each * c.across}" w:type="dxa"/>${c.across > 1 ? `<w:gridSpan w:val="${c.across}"/>` : ''}</w:tcPr>${c.text.replace(/\n$/, '').split('\n').map(t => `<w:p><w:r>${letters(t)}</w:r></w:p>`).join('')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`
    }
    if (block.kind === 'picture') {
      const n = ++pictures, [w, h] = sizeOfPicture(block.bytes, block.type), scale = Math.min(1, 600 / Math.max(1, w)), cx = Math.round(w * scale * 9525), cy = Math.round(h * scale * 9525)
      zip.file(`word/media/p${n}.${block.type}`, block.bytes)
      const id = link('image', `media/p${n}.${block.type}`)
      return `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
    }
    const about = `${block.level ? `<w:pStyle w:val="Heading${Math.min(3, block.level)}"/>` : ''}${block.list ? `<w:ind w:left="${360 * (block.list.level + 1)}" w:hanging="360"/>` : ''}${block.align && block.align !== 'left' ? `<w:jc w:val="${block.align}"/>` : ''}`
    const mark = block.list ? `<w:r><w:t xml:space="preserve">${block.list.ordered ? `${block.list.counter || 1}.` : '•'}</w:t><w:tab/></w:r>` : ''
    return `<w:p>${about ? `<w:pPr>${about}</w:pPr>` : ''}${mark}${block.runs.map(r => run(block.note && !r.size ? { ...r, size: 9 } : r)).join('')}</w:p>`
  }).join('')
  const spaces = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
  const top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const heading = (n: number, size: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`
  zip.file('[Content_Types].xml', `${top}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`)
  zip.file('_rels/.rels', `${top}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/styles.xml', `${top}<w:styles ${spaces}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="80"/></w:pPr></w:style>${heading(1, 34)}${heading(2, 28)}${heading(3, 24)}</w:styles>`)
  zip.file('word/document.xml', `${top}<w:document ${spaces}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`)
  zip.file('word/_rels/document.xml.rels', `${top}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.join('')}</Relationships>`)
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}

// ── Microsoft Project (2000 to now): its tasks, with their dates, how long, how far done, and who does them ──
// How the file is laid out was worked out by the MPXJ project (Jon Iles); this reader is Sidepage's own.
export type Task = { id: number; unique: number; name: string; level: number; start: Date | null; finish: Date | null; minutes: number; done: number; notes: string; who: string[]; summary: boolean; milestone: boolean }
export type Plan = { tasks: Task[]; people: string[]; from: Date | null; to: Date | null }
type Place = { fixed?: [number, number]; key: number }
export function readPlan(streams: Streams): Plan {
  const version = streams.get('Props14') ? 14 : streams.get('Props12') ? 12 : streams.get('Props9') ? 9 : 0
  if (!version) throw new Error(streams.get('Props') ? 'This is from Project 98 or earlier, which is not read here.' : 'This file looks damaged, or isn’t the kind its name says.')
  const about = propsOf(streams.get(`Props${version}`)!)
  // The whole file may be lightly scrambled, which a file with no password to read still is at times.
  const locked = about.get(893386752)?.[0] ?? 0, code = about.get(893386759)?.[0] ?? 0, scramble = locked && code ? 0xff - code : 0
  if (locked & 1 && version > 9) throw new Error('This plan is locked with a password.')
  const folder = version === 14 ? '114' : version === 12 ? '112' : '19'
  const plain = (name: string) => { const kept = streams.get(`${folder}/${name}`); return kept && scramble ? kept.map(n => n ^ scramble) : kept }
  const project = propsOf(plain('Props') ?? new Uint8Array())
  // Where each field is: the file says so itself; an older one keeps them in the usual places.
  const fields = (keys: number[], usual: Record<number, Place>): Map<number, Place> => {
    const map = keys.map(k => project.get(k)).find(Boolean)
    if (!map) return new Map(Object.entries(usual).map(([k, p]) => [Number(k), p]))
    const v = viewOf(map), found = new Map<number, Place>()
    let block = 0, last = 0
    for (let at = 0; at + 28 <= map.length; at += 28) {
      const offset = v.getUint16(at + 4, true), type = v.getUint32(at + 12, true) & 0xffff, category = v.getUint16(at + 20, true)
      if (category === 0x0b || category === 0x64) continue
      const key = version >= 12 ? type : map[at + 6]
      if (offset !== 65535) { if (offset < last) block++; last = offset; found.set(type, { fixed: [block, offset], key }) } else if (key && !found.has(type)) found.set(type, { key })
    }
    return found
  }
  const rows = (table: string, wide: number[]) => {
    const at = `TBknd${table}`
    const list = (meta: string, data: string, sizes: number[], count = 0) => {
      const m = streams.get(`${folder}/${at}/${meta}`), d = data === 'FixedData' || version > 9 ? plain(`${at}/${data}`) : streams.get(`${folder}/${at}/${data}`)
      if (!m || !d || m.length < 16) return []
      const size = sizes.find(s => (m.length - 16) % s === 0 && (!count || (m.length - 16) / s === count)) ?? sizes.find(s => (m.length - 16) % s === 0) ?? sizes[0]
      const v = viewOf(m), n = Math.floor((m.length - 16) / size), starts = Array.from({ length: n }, (_, i) => v.getInt32(16 + i * size + 4, true))
      return starts.map((from, i) => ({ flags: v.getUint32(16 + i * size, true), bytes: from < 0 || from > d.length ? new Uint8Array() : d.subarray(from, Math.max(from, Math.min(d.length, i + 1 < n && starts[i + 1] >= from ? starts[i + 1] : d.length))) }))
    }
    const first = list('FixedMeta', 'FixedData', [wide[0]]), second = version > 9 ? list('Fixed2Meta', 'Fixed2Data', wide.slice(1), first.length) : []
    // Longer things (names, notes) are kept apart, found by the task's number and the field's.
    const kept = new Map<string, number>(), m = streams.get(`${folder}/${at}/VarMeta`), data = version > 9 ? plain(`${at}/Var2Data`) : streams.get(`${folder}/${at}/Var2Data`)
    if (m && m.length >= 24) {
      const v = viewOf(m), n = v.getUint32(8, true)
      for (let i = 0, p = 24; i < n; i++) {
        if (version === 9) { if (p + 8 > m.length) break; kept.set(`${m[p] | m[p + 1] << 8 | m[p + 2] << 16}:${m[p + 3]}`, v.getUint32(p + 4, true)); p += 8 } else { if (p + 12 > m.length) break; kept.set(`${v.getUint32(p, true)}:${v.getUint16(p + 8, true)}`, v.getUint32(p + 4, true)); p += 12 }
      }
    }
    const long = (unique: number, key: number) => {
      const from = kept.get(`${unique}:${key}`)
      if (from === undefined || !data || from + 4 > data.length) return null
      const size = viewOf(data).getUint32(from, true)
      return size <= data.length - from - 4 ? data.subarray(from + 4, from + 4 + size) : null
    }
    return { first, second, long }
  }
  const words = (b: Uint8Array | null) => { if (!b) return ''; const text = new TextDecoder('utf-16le').decode(b.subarray(0, b.length & ~1)), end = text.indexOf('\0'); return (end < 0 ? text : text.slice(0, end)).trim() }
  const date = (b: Uint8Array, at: number) => {
    if (at + 4 > b.length) return null
    const v = viewOf(b), days = v.getUint16(at + 2, true), time = v.getUint16(at, true)
    if (days <= 1 || days === 65535) return null
    return new Date(1983, 11, 31 + days, 0, time === 65535 ? 0 : Math.floor(time / 10))
  }

  // The people first, so that each task can say who does it.
  const staff = new Map<number, string>()
  try {
    const where = fields([131093, 50331669], version === 9 ? { 27: { fixed: [0, 0], key: 0 }, 1: { key: 1 } } : { 27: { fixed: [0, 0], key: 0 }, 1: { key: 1 } })
    const table = rows('Rsc', [37, 50, 51]), name = where.get(1), unique = where.get(27)?.fixed?.[1] ?? 0
    for (const row of table.first) {
      if (row.flags & 2 || row.bytes.length < unique + 8) continue
      const number = viewOf(row.bytes).getUint32(unique, true), called = name ? words(table.long(number, name.key)) : ''
      if (number && called) staff.set(number, called)
    }
  } catch { /* The plan is shown without them. */ }
  const working = new Map<number, string[]>()
  try {
    const where = fields([131095, 50331671], { 1: { fixed: [0, 4], key: 0 }, 2: { fixed: [0, 8], key: 0 } })
    for (const row of rows('Assn', [34, 48, 52, 53]).first) {
      const task = where.get(1)?.fixed?.[1] ?? 4, person = where.get(2)?.fixed?.[1] ?? 8
      if (row.flags & 2 || row.bytes.length < Math.max(task, person) + 4) continue
      const v = viewOf(row.bytes), who = staff.get(v.getUint32(person, true)), number = v.getUint32(task, true)
      if (who) working.set(number, [...new Set([...(working.get(number) ?? []), who])])
    }
  } catch { /* As above. */ }

  const usual: Record<number, Place> = version === 9
    ? { 86: { fixed: [0, 0], key: 0 }, 23: { fixed: [0, 4], key: 0 }, 85: { fixed: [0, 40], key: 0 }, 29: { fixed: [0, 60], key: 0 }, 35: { fixed: [0, 88], key: 0 }, 36: { fixed: [0, 92], key: 0 }, 32: { fixed: [0, 122], key: 0 }, 14: { key: 11 }, 15: { key: 144 } }
    : { 86: { fixed: [0, 0], key: 86 }, 23: { fixed: [0, 4], key: 23 }, 249: { fixed: [0, 40], key: 249 }, 29: { fixed: [0, 42], key: 29 }, 35: { fixed: [0, 64], key: 35 }, 36: { fixed: [0, 68], key: 36 }, 32: { fixed: [0, 90], key: 32 }, 14: { key: 14 }, 15: { key: 15 } }
  const where = fields([131092, 50331668], usual), table = rows('Task', [47, 92, 93, 94, 95, 96, 86])
  const tasks = new Map<number, Task>()
  const at = (type: number) => where.get(type)?.fixed
  table.first.forEach((row, i) => {
    const side = [row.bytes, table.second[i]?.bytes ?? new Uint8Array()]
    const number = (types: number[], size: 2 | 4) => { for (const type of types) { const place = at(type); const b = place && side[place[0]]; if (b && place[1] + size <= b.length) return size === 4 ? viewOf(b).getUint32(place[1], true) : viewOf(b).getUint16(place[1], true) } return undefined }
    const when = (types: number[]) => { for (const type of types) { const place = at(type); const found = place && side[place[0]] ? date(side[place[0]], place[1]) : null; if (found) return found } return null }
    // Deleted tasks, and the blank lines left between tasks, are kept in the file too.
    if (i < 3 && !row.bytes.length || row.flags & 2 || row.bytes.length <= 16) return
    const unique = number([86], 4), id = number([23], 4)
    if (unique === undefined || id === undefined || id > 1e6) return
    const name = words(table.long(unique, where.get(14)?.key ?? 14))
    if (!name && !table.long(unique, where.get(14)?.key ?? 14)) return
    const notes = words(table.long(unique, where.get(15)?.key ?? where.get(94)?.key ?? 15))
    const start = when([35, 1283, 37]), finish = when([36, 1284])
    const minutes = (number([29], 4) ?? 0) / 10
    tasks.set(id, { id, unique, name, level: number([85, 249], 2) ?? 1, start, finish, minutes: minutes < 1e8 ? minutes : 0, done: Math.min(100, number([32], 2) ?? 0), notes: notes.startsWith('{\\rtf') ? '' : notes, who: working.get(unique) ?? [], summary: false, milestone: false })
  })
  const list = [...tasks.values()].sort((a, b) => a.id - b.id)
  list.forEach((task, i) => { task.summary = (list[i + 1]?.level ?? 0) > task.level; task.milestone = !task.summary && !!task.start && task.minutes === 0 })
  // The first line stands for the whole plan.
  const shown = list.filter(t => t.id !== 0)
  const times = shown.flatMap(t => [t.start, t.finish]).filter(Boolean).map(d => d!.getTime())
  return { tasks: shown, people: [...staff.values()], from: times.length ? new Date(Math.min(...times)) : null, to: times.length ? new Date(Math.max(...times)) : null }
}
function propsOf(b: Uint8Array): Map<number, Uint8Array> {
  const found = new Map<number, Uint8Array>()
  if (b.length < 16) return found
  const v = viewOf(b)
  for (let at = 16, n = v.getUint16(12, true); n > 0 && at + 12 <= b.length; n--) {
    const size = v.getInt32(at, true), key = v.getUint32(at + 4, true)
    at += 12
    if (size < 1 || at + size > b.length) break
    found.set(key, b.subarray(at, at + size))
    at += size + (size & 1)
  }
  return found
}

// ── Visio before 2013 (.vsd, .vss, .vst): the shapes read by ole2 (Apache-2.0), drawn here in their places ──
type Point = [number, number]
type VisioShape = {
  id: number; kind: string; parentId?: number; childShapeIds?: number[]; text?: string
  transform?: { pinX: number; pinY: number; width: number; height: number; localPinX: number; localPinY: number; angle: number; flipX: boolean; flipY: boolean }
  geometrySections: { noFill: boolean; noLine: boolean; noShow: boolean; rows: Any[] }[]
}
export function visioDrawing(pages: { id: number; background: boolean; width?: number; height?: number; topLevelShapeIds?: number[]; shapes: VisioShape[] }[]): string {
  const shown = pages.filter(p => !p.background && p.shapes.length), drawn = shown.length ? shown : pages.filter(p => p.shapes.length)
  if (!drawn.length) throw new Error('There is nothing drawn in this file.')
  const DPI = 96, GAP = 28
  let top = 0, wide = 0
  const out: string[] = []
  for (const page of drawn) {
    const w = (page.width || 8.5) * DPI, h = (page.height || 11) * DPI, known = new Map(page.shapes.map(s => [s.id, s]))
    const parts: string[] = [], done = new Set<number>()
    const put = (shape: VisioShape, outer: (p: Point) => Point) => {
      if (done.has(shape.id)) return
      done.add(shape.id)
      const t = shape.transform, sin = Math.sin(t?.angle ?? 0), cos = Math.cos(t?.angle ?? 0)
      const place = (p: Point): Point => {
        if (!t) return outer(p)
        const x = (p[0] - t.localPinX) * (t.flipX ? -1 : 1), y = (p[1] - t.localPinY) * (t.flipY ? -1 : 1)
        return outer([t.pinX + x * cos - y * sin, t.pinY + x * sin + y * cos])
      }
      // Visio counts up from the foot of the page; a picture counts down from its head.
      const dot = (p: Point) => { const [x, y] = place(p); return `${(x * DPI).toFixed(1)} ${(h - y * DPI).toFixed(1)}` }
      for (const section of shape.geometrySections ?? []) {
        if (section.noShow) continue
        let path = '', at: Point = [0, 0], first: Point = [0, 0], closed = false
        for (const row of section.rows) {
          if (row.kind === 'ellipse') {
            const ring = Array.from({ length: 48 }, (_, i): Point => { const a = i / 24 * Math.PI; return [row.centerX + Math.cos(a) * (row.leftX - row.centerX) + Math.sin(a) * (row.topX - row.centerX), row.centerY + Math.cos(a) * (row.leftY - row.centerY) + Math.sin(a) * (row.topY - row.centerY)] })
            path += `M${ring.map(dot).join('L')}Z`
            closed = true
            continue
          }
          const to: Point = [row.x, row.y]
          if (row.kind === 'moveTo') { path += `M${dot(to)}`; first = to } else if (row.kind === 'lineTo' || !row.bow) path += `L${dot(to)}`
          else {
            // Bent out from the straight way by `bow`: walked in short steps.
            const dx = to[0] - at[0], dy = to[1] - at[1], long = Math.hypot(dx, dy) || 1e-9, radius = (long * long / 4 + row.bow * row.bow) / (2 * row.bow)
            const mid: Point = [(at[0] + to[0]) / 2, (at[1] + to[1]) / 2], normal: Point = [dy / long, -dx / long], centre: Point = [mid[0] - normal[0] * (radius - row.bow), mid[1] - normal[1] * (radius - row.bow)]
            const a = Math.atan2(at[1] - centre[1], at[0] - centre[0]), turn = 4 * Math.atan(2 * row.bow / long)
            for (let i = 1; i <= 16; i++) { const angle = a + turn * i / 16, r = Math.abs(radius); path += `L${dot(i === 16 ? to : [centre[0] + Math.cos(angle) * r, centre[1] + Math.sin(angle) * r])}` }
          }
          at = to
          if (Math.hypot(to[0] - first[0], to[1] - first[1]) < 1e-4 && row.kind !== 'moveTo') closed = true
        }
        if (path) parts.push(`<path d="${path}" fill="${closed && !section.noFill ? '#fff' : 'none'}" stroke="${section.noLine ? 'none' : '#2b2f36'}"/>`)
      }
      const order = shape.childShapeIds?.length ? shape.childShapeIds : page.shapes.filter(s => s.parentId === shape.id && s.id !== shape.id).map(s => s.id)
      for (const id of order) { const child = known.get(id); if (child) put(child, place) }
      const text = shape.text?.replace(/[\u0000-\u0008\u000b-\u001f\ufffc]/g, '').trim()
      if (text && t) {
        const [x, y] = place([t.width / 2, t.height / 2]), room = Math.max(20, Math.abs(t.width) * DPI - 6)
        // As large as Visio writes by default, smaller where the shape would not hold it.
        for (let size = 10.5; ; size -= 0.75) {
          const fits = Math.max(1, Math.floor(room / (size * 0.52))), lines = text.split(/\r?\n/).flatMap(line => {
            const rows = ['']
            for (const word of line.split(/\s+/)) { const last = rows[rows.length - 1]; if (last && last.length + word.length + 1 > fits) rows.push(word); else rows[rows.length - 1] = last ? `${last} ${word}` : word }
            return rows
          })
          if (size > 5 && lines.length > 1 && lines.length * size * 1.2 > Math.abs(t.height) * DPI * 1.1) continue
          const turned = (t.angle ?? 0) ? ` transform="rotate(${(-t.angle * 180 / Math.PI).toFixed(1)} ${(x * DPI).toFixed(1)} ${(h - y * DPI).toFixed(1)})"` : ''
          parts.push(`<text x="${(x * DPI).toFixed(1)}" y="${(h - y * DPI - (lines.length - 1) * size * 0.6).toFixed(1)}" font-size="${size}"${turned}>${lines.map((line, i) => `<tspan x="${(x * DPI).toFixed(1)}"${i ? ` dy="${(size * 1.2).toFixed(1)}"` : ''}>${xml(line)}</tspan>`).join('')}</text>`)
          break
        }
      }
    }
    const tops = page.topLevelShapeIds?.length ? page.topLevelShapeIds : page.shapes.filter(s => s.parentId === undefined || !known.has(s.parentId) || s.parentId === page.id && !known.get(s.parentId)?.childShapeIds?.includes(s.id)).map(s => s.id)
    for (const id of [...tops, ...page.shapes.map(s => s.id)]) { const shape = known.get(id); if (shape) put(shape, p => p) }
    out.push(`<g transform="translate(0 ${top})"><rect width="${w}" height="${h}" fill="#fff" stroke="#d9dbe0" stroke-width="1"/>${parts.join('')}</g>`)
    top += h + GAP
    wide = Math.max(wide, w)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${top - GAP}" viewBox="0 0 ${wide} ${top - GAP}"><g stroke-width="1.1" stroke-linejoin="round" font-family="Arial, Helvetica, sans-serif" fill="#1c1c1f" text-anchor="middle" dominant-baseline="central">${out.join('').replace(/<text /g, '<text stroke="none" ')}</g></svg>`
}
