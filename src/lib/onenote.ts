import { addon, fromNpm } from './addons'
import { uiLanguage } from './language'

// OneNote sections (.one) and whole notebooks packed in one file (.onepkg). A section comes in two containers: the one
// OneNote keeps on a computer, read by Notesnook's parser (GPL-3.0), and the one OneDrive hands out when a notebook is
// downloaded, read here (after [MS-FSSHTTPB] and [MS-ONE], and what the onenote.rs project found out about them).

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any
export type NotePage = { title: string; level: number; html: string }
// A section still locked is named, with no pages, so that the rest of its notebook can be read.
export type NoteSection = { name: string; pages: NotePage[]; locked?: boolean }
export class NeedsPassword extends Error {}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const FROM_ONEDRIVE = '2fe98d63d4a6c14b9a36b3fc2511a5b7'
const hex = (b: Uint8Array) => Array.from(b, n => n.toString(16).padStart(2, '0')).join('')

// ── The container OneDrive hands out: marked pieces inside marked pieces, each saying its kind and length ──
type Piece = { kind: number; at: number; end: number; inside: Piece[] }
class Bytes {
  at: number
  b: Uint8Array
  view: DataView
  constructor(b: Uint8Array, at = 0) { this.b = b; this.at = at; this.view = new DataView(b.buffer, b.byteOffset, b.byteLength) }
  u8() { return this.b[this.at++] }
  u16() { this.at += 2; return this.view.getUint16(this.at - 2, true) }
  u32() { this.at += 4; return this.view.getUint32(this.at - 4, true) }
  take(n: number) { if (n < 0 || this.at + n > this.b.length) throw new Error('This file looks damaged.'); this.at += n; return this.b.subarray(this.at - n, this.at) }
  // A number as short as it can be: the zeros its first byte ends with say how many bytes it has.
  number() {
    const first = this.b[this.at]
    if (!first) { this.at++; return 0 }
    let size = 1
    while (!(first >> (size - 1) & 1)) size++
    if (size === 8) { this.at++; this.at += 8; return Number(this.view.getBigUint64(this.at - 8, true)) }
    let value = 0
    for (let i = size - 1; i >= 0; i--) value = value * 256 + this.b[this.at + i]
    this.at += size
    return Math.floor(value / 2 ** size)
  }
  // A name no two things share: a 16-byte one and a small number, as one string.
  name() {
    const first = this.u8()
    if (!first) return ''
    let value = 0
    if ((first & 7) === 4) value = first >> 3
    else if ((first & 63) === 32) value = this.u8() << 2 | first >> 6
    else if ((first & 127) === 64) value = this.u16() << 1 | first >> 7
    else if (first === 128) value = this.u32()
    else throw new Error('This file looks damaged.')
    return `${hex(this.take(16))}:${value}`
  }
  names() { return Array.from({ length: this.number() }, () => this.name()) }
  cell(): [string, string] { return [this.name(), this.name()] }
  cells() { return Array.from({ length: this.number() }, () => this.cell()) }
}
function pieces(b: Uint8Array, from: number): Piece[] {
  const read = new Bytes(b, from), top: Piece = { kind: -1, at: 0, end: 0, inside: [] }, open = [top]
  while (read.at < b.length && open.length) {
    const how = b[read.at] & 3
    if (how === 1) { read.at++; open.pop(); if (open.length < 2) break; continue }
    if (how === 3) { read.at += 2; open.pop(); if (open.length < 2) break; continue }
    let kind: number, length: number, nests: boolean
    if (how === 0) { const head = read.u16(); nests = !!(head & 4); kind = head >> 3 & 63; length = head >> 9 } else { const head = read.u32(); nests = !!(head & 4); kind = head >>> 3 & 0x3fff; length = head >>> 17; if (length === 0x7fff) length = read.number() }
    const piece = { kind, at: read.at, end: read.at + length, inside: [] }
    if (piece.end > b.length) throw new Error('This file looks damaged.')
    open[open.length - 1].inside.push(piece)
    read.at = piece.end
    if (nests) open.push(piece)
  }
  return top.inside
}

// What an object says of itself: numbered properties. Those that name other objects take the next of the names the
// container lists beside the object.
type Value = number | boolean | Uint8Array | string[] | Values[]
type Values = Map<number, Value>
type Thing = { kind: number; has: Values; file?: string }
function properties(b: Uint8Array, objects: string[], spaces: string[]): Values {
  const read = new Bytes(b)
  const skip = () => { const head = read.u32(); read.take((head & 0xffffff) * 4); return head }
  const first = skip()
  if (!(first >>> 31)) { const second = skip(); if (second >>> 30 & 1) skip() }
  let o = 0, s = 0
  const set = (): Values => {
    const found: Values = new Map(), ids = Array.from({ length: read.u16() }, () => read.u32())
    for (const id of ids) {
      const key = id & 0x7fffffff
      switch (id >>> 26 & 31) {
        case 1: break
        case 2: found.set(key, id >>> 31 === 1); break
        case 3: found.set(key, read.u8()); break
        case 4: found.set(key, read.u16()); break
        case 5: found.set(key, read.u32()); break
        case 6: found.set(key, read.take(8)); break
        case 7: found.set(key, read.take(read.u32())); break
        case 8: found.set(key, [objects[o++] ?? '']); break
        case 9: { const n = read.u32(); found.set(key, objects.slice(o, o += n)); break }
        case 10: found.set(key, [spaces[s++] ?? '']); break
        case 11: { const n = read.u32(); found.set(key, spaces.slice(s, s += n)); break }
        case 12: break
        case 13: read.u32(); break
        case 16: { const n = read.u32(); if (n) read.u32(); found.set(key, Array.from({ length: n }, set)); break }
        case 17: found.set(key, [set()]); break
        default: throw new Error('This file looks damaged.')
      }
    }
    return found
  }
  return set()
}

type Space = { root?: string; things: Map<string, Thing> }
function fromOneDrive(b: Uint8Array): { spaces: (cell: string) => Space | null; root: string; blobs: Map<string, Uint8Array> } {
  const packed = pieces(b, 68)
  const all = (kind: number, list: Piece[]): Piece[] => list.flatMap(p => p.kind === kind ? [p] : all(kind, p.inside))
  const cellOf = new Map<string, string>(), revisionOf = new Map<string, string>(), cellRevision = new Map<string, string>()
  const revisions = new Map<string, { base: string; roots: [string, string][]; groups: string[] }>(), groups = new Map<string, Piece>(), blobs = new Map<string, Uint8Array>(), starts = new Map<string, string>()
  for (const element of all(1, packed)) {
    const read = new Bytes(b, element.at), id = read.name()
    if (read.u8()) read.take(24)
    const kind = read.number()
    for (const part of element.inside) {
      const r = new Bytes(b, part.at)
      if (kind === 1 && part.kind === 0x0e) { const cell = r.cell().join('|'); cellOf.set(cell, r.name()) } else if (kind === 1 && part.kind === 0x0d) { const from = r.name(); revisionOf.set(from, r.name()) } else if (kind === 2 && part.kind === 7) { const root = r.name(); starts.set(root, r.cell().join('|')) } else if (kind === 3 && part.kind === 0x0b) cellRevision.set(id, r.name())
      else if (kind === 4) {
        const revision = revisions.get(id) ?? { base: '', roots: [], groups: [] }
        if (part.kind === 0x1a) { r.name(); revision.base = r.name() } else if (part.kind === 0x0a) revision.roots.push([r.name(), r.name()]); else if (part.kind === 0x19) revision.groups.push(r.name())
        revisions.set(id, revision)
      } else if (kind === 10 && part.kind === 2) blobs.set(id, b.subarray(...((): [number, number] => { const size = r.number(); return size === part.end - r.at ? [r.at, part.end] : [part.at, part.end] })()))
    }
    if (kind === 5) groups.set(id, element)
  }
  const made = new Map<string, Space | null>()
  const spaces = (cell: string): Space | null => {
    if (made.has(cell)) return made.get(cell)!
    made.set(cell, null)
    const manifest = cellOf.get(cell)
    if (!manifest) return null
    const here = cell.split('|')[1], space: Space = { things: new Map() }
    let name: string | undefined = cellRevision.get(manifest) ?? manifest
    const seen = new Set<string>()
    // The newest state first, then whatever it was built on.
    while (name) {
      const id: string = revisions.has(revisionOf.get(name) ?? '') ? revisionOf.get(name)! : name, revision = revisions.get(id)
      if (!revision || seen.has(id)) break
      seen.add(id)
      for (const [role, object] of revision.roots) if (role.endsWith(':1')) space.root ??= object
      for (const group of revision.groups) { const found = groups.get(group); if (found) readGroup(b, found, here, space.things) }
      name = revision.base
    }
    made.set(cell, space)
    return space
  }
  const root = [...starts].find(([id]) => id.startsWith('b9fade84'))?.[1] ?? ''
  return { spaces, root, blobs }
}
function readGroup(b: Uint8Array, element: Piece, here: string, into: Map<string, Thing>) {
  const told: { id: string; part: number }[] = [], said: Piece[] = []
  for (const block of element.inside) for (const part of block.inside) {
    const r = new Bytes(b, part.at)
    if (block.kind === 0x1d && part.kind === 0x18) told.push({ id: r.name(), part: r.number() })
    else if (block.kind === 0x1d && part.kind === 5) { const id = r.name(); r.name(); told.push({ id, part: r.number() }) } else if (block.kind === 0x1e) said.push(part)
  }
  const found = new Map<string, { kind?: number; has?: Values; file?: string }>()
  told.forEach(({ id, part }, i) => {
    const piece = said[i]
    if (!piece) return
    const r = new Bytes(b, piece.at), thing = found.get(id) ?? {}
    found.set(id, thing)
    const objects = r.names(), cells = r.cells()
    if (piece.kind === 0x1c) { thing.file = r.name(); return }
    const data = r.take(r.number())
    if (part === 4) thing.kind = new Bytes(data).u32()
    else if (part === 1) try { thing.has = properties(data, objects, cells.filter(c => c[1] !== here).map(c => c.join('|'))) } catch { /* Left out of the page. */ }
  })
  for (const [id, { kind, has, file }] of found) if (kind !== undefined && !into.has(id)) into.set(id, { kind, has: has ?? new Map(), file })
}

// ── A page, from its objects ──
const utf16 = new TextDecoder('utf-16le'), latin = new TextDecoder('windows-1252')
const P = { text: 0x1c001c22, plain: 0x1c003498, children: 0x24001c20, content: 0x24001c1f, structure: 0x24001d5f, runs: 0x1c001e12, looks: 0x24001e13, style: 0x2000342c, list: 0x24001c26, listFormat: 0x1c001c1a, picture: 0x20001c3f, alt: 0x1c001e58, wide: 0x140034cd, maxWide: 0x14001c1b, down: 0x14001c15, title: 0x1c001d3c, cached: 0x1c001cf3, level: 0x14001dff, spaces: 0x2c001d63, above: 0x24003442, file: 0x1c001d9c, tags: 0x40003489, tagIs: 0x20003488, tagShape: 0x10003464, tagState: 0x10003470 }
const words = (has: Values, key: number) => { const v = has.get(key); return v instanceof Uint8Array ? utf16.decode(v).replace(/\0+$/, '') : '' }
const names = (has: Values, key: number) => { const v = has.get(key); return Array.isArray(v) && typeof v[0] === 'string' ? v as string[] : [] }
const decimal = (v: Value | undefined) => typeof v === 'number' ? new Float32Array(new Uint32Array([v]).buffer)[0] : undefined
function drawPage(space: Space, blobs: Map<string, Uint8Array>): string {
  const get = (id: string) => space.things.get(id)
  const look = (has: Values | undefined) => {
    if (!has) return ''
    const css: string[] = [], on = (key: number) => has.get(key) === true
    if (on(0x08001c04)) css.push('font-weight:600')
    if (on(0x08001c05)) css.push('font-style:italic')
    const lines = [on(0x08001c06) ? 'underline' : '', on(0x08001c07) ? 'line-through' : ''].filter(Boolean)
    if (lines.length) css.push(`text-decoration:${lines.join(' ')}`)
    if (on(0x08001c08)) css.push('vertical-align:super;font-size:.75em'); else if (on(0x08001c09)) css.push('vertical-align:sub;font-size:.75em')
    else { const size = has.get(0x10001c0b); if (typeof size === 'number' && size > 8 && size < 300) css.push(`font-size:${size / 2}pt`) }
    const font = words(has, 0x1c001c0a).replace(/[^\w \-.,]/g, '')
    if (font) css.push(`font-family:'${font}',Calibri,sans-serif`)
    for (const [key, name] of [[0x14001c0c, 'color'], [0x14001c0d, 'background']] as const) { const v = has.get(key); if (typeof v === 'number' && v >>> 24 === 0) css.push(`${name}:rgb(${v & 255},${v >> 8 & 255},${v >> 16 & 255})`) }
    return css.join(';')
  }
  const seen = new Set<string>()
  const text = (thing: Thing) => {
    const { has } = thing, plain = has.get(P.plain)
    const whole = words(has, P.text) || (plain instanceof Uint8Array ? latin.decode(plain).replace(/\0+$/, '') : '')
    const base = get(names(has, P.style)[0] ?? '')?.has, looks = names(has, P.looks).map(id => get(id)?.has)
    const cuts = has.get(P.runs), ends: number[] = []
    if (cuts instanceof Uint8Array) for (const r = new Bytes(cuts); r.at + 4 <= cuts.length;) ends.push(r.u32())
    // A link is kept in the words themselves, its address before the words it lies under.
    let html = '', from = 0, href = ''
    ;[...ends, whole.length].forEach((to, i) => {
      let part = whole.slice(from, to)
      from = Math.max(from, to)
      const link = part.match(/\ufddf?HYPERLINK "([^"]*)"/)
      if (link) { href = /^(https?:|mailto:)/i.test(link[1]) ? link[1] : ''; part = part.replace(link[0], '') }
      part = part.replace(/[\u0000-\u0008\ufddf\ufffc]/g, '')
      if (!part) return
      const css = look(looks[i]), made = escape(part).replace(/\u000b|\n/g, '<br>').replace(/\t/g, '&emsp;')
      html += href ? `<a href="${escape(href)}" style="${escape(css)}">${made}</a>` : css ? `<span style="${escape(css)}">${made}</span>` : made
      if (!link) href = ''
    })
    const heading = /^h([1-6])$/.exec(words(base ?? new Map(), 0x1c00345a))?.[1], css = look(base)
    const tags = has.get(P.tags), marks = (Array.isArray(tags) && typeof tags[0] !== 'string' ? tags as Values[] : []).map(tag => {
      const about = get(names(tag, P.tagIs)[0] ?? '')?.has, shape = about?.get(P.tagShape), state = tag.get(P.tagState)
      return typeof shape === 'number' && shape > 0 && shape <= 12 ? `<input type="checkbox" disabled${typeof state === 'number' && state & 1 ? ' checked' : ''}> ` : ''
    }).join('')
    const how = [undefined, 'center', 'right'][Number(has.get(0x0c003477) ?? 0)]
    return `<${heading ? `h${heading}` : 'p'} style="${escape(css)}${how ? `;text-align:${how}` : ''}">${marks}${html || '&nbsp;'}</${heading ? `h${heading}` : 'p'}>`
  }
  const draw = (id: string): string => {
    const thing = get(id)
    if (!thing || seen.has(id)) return ''
    seen.add(id)
    const { has } = thing, below = () => names(has, P.children).map(draw).join('')
    switch (thing.kind & 0xfffff) {
      case 0x6000e: return text(thing)
      case 0x6000d: {
        const list = get(names(has, P.list)[0] ?? ''), inner = names(has, P.content).map(draw).join(''), deeper = below()
        const under = deeper ? `<div class="deeper">${deeper}</div>` : ''
        if (!list) return `${inner}${under}`
        // How a list is numbered: a field stands where the number goes; with none, it is a bullet.
        const format = words(list.has, P.listFormat), numbered = format.includes('\ufffd')
        return `<div class="item${numbered ? ' numbered' : ''}">${inner}${under}</div>`
      }
      case 0x60022: return `<table>${below()}</table>`
      case 0x60023: return `<tr>${below()}</tr>`
      case 0x60024: return `<td>${below() || '&nbsp;'}</td>`
      case 0x60011: {
        const kept = get(names(has, P.picture)[0] ?? ''), file = kept?.file ? blobs.get(kept.file) : undefined
        const wide = decimal(has.get(P.wide)) ?? decimal(has.get(P.maxWide)), alt = words(has, P.alt)
        if (!file?.length) return alt ? `<p class="quiet">${escape(alt)}</p>` : ''
        return `<img alt="${escape(alt)}" src="${asUrl(file)}"${wide && wide > 0.1 && wide < 60 ? ` style="width:${Math.round(wide * 48)}px"` : ''}>`
      }
      case 0x60035: return `<p class="file">${escape(words(has, P.file) || 'A file')}</p>`
      case 0x60014: return `<p class="quiet">${uiLanguage() === 'fr' ? 'Écriture à la main, visible dans OneNote.' : 'Handwriting, shown in OneNote.'}</p>`
      default: return names(has, P.content).map(draw).join('') + below()
    }
  }
  const page = [...space.things.values()].find(t => (t.kind & 0xfffff) === 0x6000b)
  if (!page) return ''
  const place = (id: string) => decimal(get(id)?.has.get(P.down)) ?? 0
  const title = names(page.has, P.structure).map(draw).join('')
  return `${title ? `<header>${title}</header>` : ''}${names(page.has, P.children).slice().sort((a, c) => place(a) - place(c)).map(draw).map(h => `<section>${h}</section>`).join('')}`
}
function asUrl(b: Uint8Array): string {
  const type = b[0] === 0x89 ? 'image/png' : b[0] === 0xff ? 'image/jpeg' : b[0] === 0x47 ? 'image/gif' : b[0] === 0x42 ? 'image/bmp' : 'image/png'
  let text = ''
  for (let i = 0; i < b.length; i += 8192) text += String.fromCharCode(...b.subarray(i, i + 8192))
  return `data:${type};base64,${btoa(text)}`
}
export function downloadedSection(b: Uint8Array): NotePage[] {
  const { spaces, root, blobs } = fromOneDrive(b)
  const section = spaces(root), pages: NotePage[] = []
  for (const series of section ? [...orderedSeries(section)] : []) {
    const about = names(series.has, P.above).map(id => section!.things.get(id)?.has)
    names(series.has, P.spaces).forEach((cell, i) => {
      const space = spaces(cell)
      if (!space) return
      const html = drawPage(space, blobs), own = [...space.things.values()].map(t => words(t.has, P.title) || words(t.has, P.cached)).find(Boolean)
      if (!html && !own) return
      pages.push({ title: (about[i] && words(about[i]!, P.cached)) || own || html.replace(/<[^>]+>|&nbsp;/g, ' ').trim().slice(0, 60) || 'Untitled page', level: Math.max(1, Number(about[i]?.get(P.level) ?? 1)), html })
    })
  }
  return pages
}
function orderedSeries(section: Space): Thing[] {
  const out: Thing[] = [], seen = new Set<string>()
  const walk = (id: string) => { const thing = section.things.get(id); if (!thing || seen.has(id)) return; seen.add(id); if ((thing.kind & 0xfffff) === 0x60008) out.push(thing); names(thing.has, P.children).forEach(walk) }
  if (section.root) walk(section.root)
  return out.length ? out : [...section.things.values()].filter(t => (t.kind & 0xfffff) === 0x60008)
}

// ── Either container, and a packed notebook: its sections with their pages ──
const PARSER = '@notesnook-importer/onenote@1.1.1'
export async function readNotebook(bytes: Uint8Array, name: string, password?: string): Promise<NoteSection[]> {
  if (bytes[0] === 0x4d && bytes[1] === 0x53 && bytes[2] === 0x43 && bytes[3] === 0x46) {
    const kept = await (await addon<Any>(fromNpm(PARSER))).extractOnepkg(bytes)
    const files: [string, Uint8Array][] = kept instanceof Map ? [...kept] : Array.isArray(kept) ? kept.map((f: Any) => [f.name ?? f.path, f.data ?? f.content]) : Object.entries(kept)
    const out: NoteSection[] = []
    for (const [path, data] of files) if (/\.one$/i.test(path) && !/RecycleBin/i.test(path)) out.push(...await readNotebook(data, path.replace(/[\\/]/g, ' › '), password).catch((error): NoteSection[] => error instanceof NeedsPassword ? [{ name: path.replace(/[\\/]/g, ' › ').replace(/\.one$/i, ''), pages: [], locked: true }] : []))
    return out
  }
  const section = name.replace(/\.one$/i, '')
  if (hex(bytes.subarray(48, 64)) === FROM_ONEDRIVE) return [{ name: section, pages: downloadedSection(bytes) }]
  const m = await addon<Any>(fromNpm(PARSER))
  try {
    const read = await m.parseOneNoteSection(bytes, name, password), pages: NotePage[] = []
    for (const page of read.pageSeries.flatMap((series: Any) => series.pages)) {
      const { html, svgSnapshot } = await m.renderPage(page, { resolveResource: (data: Uint8Array, file: string, _: string, size?: { width?: number }) => /\.(png|jpe?g|gif|bmp)$/i.test(file) || [0x89, 0xff, 0x47].includes(data[0]) ? `<img alt="" src="${asUrl(data)}"${size?.width ? ` style="width:${Math.round(size.width)}px"` : ''}>` : `<p class="file">${escape(file)}</p>` })
      const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html
      pages.push({ title: /<title>([^<]*)/i.exec(html)?.[1].replace(/&amp;/g, '&').replace(/^Untitled Page$/i, '').trim() || body.replace(/<style[\s\S]*?<\/style>|<[^>]+>|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Untitled page', level: Number(page.level ?? 1), 
        // A page drawn on by hand comes as a picture of itself too, words and all: shown alone, as both would say it twice, and
        // at its own size, as one stray dot far off would shrink everything else to nothing.
        html: svgSnapshot ? svgSnapshot.replace(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)" style="max-width:100%;height:auto;/, 'viewBox="$1 $2 $3 $4" style="display:block;width:$3px;height:$4px;max-width:none;') : body })
    }
    return [{ name: section, pages }]
  } catch (error) {
    if (/encrypt|password/i.test(`${(error as Error)?.name} ${(error as Error)?.message}`)) throw new NeedsPassword(password ? 'That password did not open it.' : 'This section is locked with a password.')
    throw new Error('This file looks damaged, or isn’t the kind its name says.')
  }
}
