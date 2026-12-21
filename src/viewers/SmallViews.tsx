import { many } from '../lib/counts'
import { uiLocale } from '../lib/language'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Copy, ExternalLink, PenLine, Save as SaveIcon, FolderOpen, Link as LinkIcon, ListTree as ListTreeIcon, LocateFixed, Magnet, Package, SquareArrowOutUpRight } from 'lucide-react'
type Anything = any // eslint-disable-line @typescript-eslint/no-explicit-any
import { Tool } from '../ui'
import { FactTools, GridTools } from './Takeaway'
import { Frame, sizeOf } from './MoreViews'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { baseName, extensionOf, isTauri, openOutside, saveFileAs } from '../lib/platform'
import { isWebLink, openLink } from '../lib/links'

// Small kinds of file, each shown as its own app or the system shows it: a program's properties, a shortcut's
// target, a saved web page, a torrent, a property list, NumPy arrays, and the preview inside Pages and Keynote files.

const AnyFile = lazy(() => import('./MoreViews').then(m => ({ default: m.FileView })))
const openInSidepage = (file: File) => window.dispatchEvent(new CustomEvent('sidepage:open-file', { detail: file }))
const copy = (text: string) => void navigator.clipboard?.writeText(text)
const latin = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes)
const utf16 = (bytes: Uint8Array) => new TextDecoder('utf-16le').decode(bytes)
const cString = (bytes: Uint8Array, at: number) => { let end = at; while (end < bytes.length && bytes[end]) end++; return latin(bytes.subarray(at, end)) }

// A list of any length, drawing only the rows on screen.
const ROW = 30
function Rows<T>({ items, row, className }: { items: T[]; row: (item: T, index: number) => ReactNode; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [from, setFrom] = useState(0)
  const [shown, setShown] = useState(40)
  useEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => setShown(Math.ceil(el.clientHeight / ROW) + 10)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const onScroll = () => {
    const next = Math.max(0, Math.floor(host.current!.scrollTop / ROW) - 5)
    if (next !== from) setFrom(next)
  }
  return (
    <div ref={host} className={`small-rows ${className ?? ''}`} onScroll={onScroll}>
      <div style={{ height: items.length * ROW, position: 'relative' }}>
        {items.slice(from, from + shown).map((item, i) => (
          <div key={from + i} className="small-row" style={{ top: (from + i) * ROW }}>{row(item, from + i)}</div>
        ))}
      </div>
    </div>
  )
}

// A table of any size (an array, a database table), drawing only the rows on screen and at most 200 columns.
export function ArrayTable({ heads, rows, cell, index = true }: { heads: string[]; rows: number; cell: (row: number, column: number) => string; index?: boolean }) {
  const shown = Math.min(heads.length, 200)
  const items = useMemo(() => Array.from({ length: rows }, (_, r) => r), [rows])
  return (
    <div className={`np-table${index ? '' : ' np-plain'}`} style={{ ['--np-columns' as string]: shown }}>
      <div className="np-head">{index && <span>#</span>}{heads.slice(0, shown).map((h, c) => <span key={c} title={h}>{h}</span>)}</div>
      <Rows items={items} row={r => <>{index && <span className="np-index">{r}</span>}{Array.from({ length: shown }, (_, c) => <span key={c}>{cell(r, c)}</span>)}</>} />
      {heads.length > shown && <p className="small-note">The first 200 of {heads.length} columns are shown.</p>}
    </div>
  )
}
export const showValue = (v: unknown): string => v === null || v === undefined ? '' : typeof v === 'number' ? num(v) : typeof v === 'bigint' ? String(v)
  : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v instanceof Date ? v.toLocaleString(uiLocale()) : v instanceof Uint8Array ? `${v.length} bytes`
  : ArrayBuffer.isView(v) ? `[${Array.from(v as unknown as ArrayLike<number>).slice(0, 8).map(x => typeof x === 'number' ? num(x) : String(x)).join(', ')}${(v as unknown as ArrayLike<number>).length > 8 ? ', …' : ''}]`
  : Array.isArray(v) ? (v.length <= 8 ? `[${v.map(showValue).join(', ')}]` : `[${v.slice(0, 8).map(showValue).join(', ')}, …]`) : typeof v === 'object' ? JSON.stringify(v) : String(v)

// A sheet of facts, as a Properties window shows them.
function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="small-facts">{rows.filter(([, v]) => v !== '' && v !== undefined && v !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}
function Card({ badge, icon, title, sub, children }: { badge: string; icon?: string; title: string; sub: ReactNode; children?: ReactNode }) {
  return (
    <div className="any-card">
      {icon ? <img className="small-icon" src={icon} alt="" /> : <div className="any-icon">{badge}</div>}
      <div><h3>{title}</h3><p>{sub}</p>{children}</div>
    </div>
  )
}
function useBytes(file: File, limit = Infinity) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  useEffect(() => {
    let gone = false
    setBytes(null)
    void (file.size > limit ? file.slice(0, limit) : file).arrayBuffer().then(b => { if (!gone) setBytes(new Uint8Array(b)) })
    return () => { gone = true }
  }, [file, limit])
  return bytes
}
const Fallback = ({ file }: { file: File }) => <Suspense fallback={null}><AnyFile file={file} /></Suspense>

// ── Programs for Windows (exe, dll, sys…): the Properties sheet, read from the program's own header and resources ──
type Pe = { bytes: Uint8Array; view: DataView; sections: { rva: number; size: number; raw: number }[]; dirs: { rva: number; size: number }[] }
const fileOffset = (pe: Pe, rva: number) => {
  for (const s of pe.sections) if (rva >= s.rva && rva < s.rva + s.size) return rva - s.rva + s.raw
  return -1
}
// Every resource of one type, the first language of each.
function resources(pe: Pe, type: number): { id: number; data: Uint8Array }[] {
  const root = fileOffset(pe, pe.dirs[2]?.rva ?? 0)
  if (root < 0 || !pe.dirs[2]?.size) return []
  const v = pe.view
  const entries = (at: number) => {
    const count = v.getUint16(at + 12, true) + v.getUint16(at + 14, true)
    return Array.from({ length: count }, (_, i) => ({ name: v.getUint32(at + 16 + i * 8, true), to: v.getUint32(at + 20 + i * 8, true) }))
  }
  const leaf = (to: number): number => (to & 0x80000000) ? leaf(entries(root + (to & 0x7fffffff))[0]?.to ?? 0) : to
  const out: { id: number; data: Uint8Array }[] = []
  for (const kind of entries(root)) {
    if (kind.name !== type || !(kind.to & 0x80000000)) continue
    for (const item of entries(root + (kind.to & 0x7fffffff))) {
      const entry = root + leaf(item.to)
      const at = fileOffset(pe, v.getUint32(entry, true)), size = v.getUint32(entry + 4, true)
      if (at >= 0) out.push({ id: item.name & 0x7fffffff, data: pe.bytes.subarray(at, at + size) })
    }
  }
  return out
}
// The version resource: its strings (company, description, version…) and the fixed version numbers.
function versionInfo(data: Uint8Array) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const strings: Record<string, string> = {}
  let fixed = ''
  const block = (at: number, end: number, depth: number) => {
    while (at + 6 < end) {
      const length = v.getUint16(at, true), valueLength = v.getUint16(at + 2, true), text = v.getUint16(at + 4, true)
      if (!length) break
      let keyEnd = at + 6
      while (keyEnd + 1 < data.length && (data[keyEnd] || data[keyEnd + 1])) keyEnd += 2
      const key = utf16(data.subarray(at + 6, keyEnd))
      let value = (keyEnd + 2 + 3) & ~3
      if (depth === 0 && valueLength >= 52 && v.getUint32(value, true) === 0xfeef04bd) {
        const ms = v.getUint32(value + 8, true), ls = v.getUint32(value + 12, true)
        fixed = `${ms >>> 16}.${ms & 0xffff}.${ls >>> 16}.${ls & 0xffff}`
      }
      if (depth === 3 && text) strings[key] = utf16(data.subarray(value, value + valueLength * 2)).replace(/\0+$/, '')
      value += text ? valueLength * 2 : valueLength
      value = (value + 3) & ~3
      if (depth < 3) block(value, at + length, depth + 1)
      at = (at + length + 3) & ~3
    }
  }
  block(0, data.length, 0)
  return { strings, fixed }
}
// The program's largest icon, made into an .ico a picture can show.
function iconOf(pe: Pe): string {
  const group = resources(pe, 14)[0]?.data
  if (!group || group.length < 6) return ''
  const icons = new Map(resources(pe, 3).map(r => [r.id, r.data]))
  const g = new DataView(group.buffer, group.byteOffset, group.byteLength)
  let best: { entry: Uint8Array; data: Uint8Array; area: number } | null = null
  for (let i = 0; i < g.getUint16(4, true); i++) {
    const at = 6 + i * 14
    const data = icons.get(g.getUint16(at + 12, true))
    const area = (group[at] || 256) * (group[at + 1] || 256) * 64 + g.getUint16(at + 6, true)
    if (data && (!best || area > best.area)) best = { entry: group.subarray(at, at + 12), data, area }
  }
  if (!best) return ''
  const ico = new Uint8Array(22 + best.data.length)
  ico.set([0, 0, 1, 0, 1, 0])
  ico.set(best.entry, 6)
  new DataView(ico.buffer).setUint32(14, best.data.length, true)
  new DataView(ico.buffer).setUint32(18, 22, true)
  ico.set(best.data, 22)
  return URL.createObjectURL(new Blob([ico], { type: 'image/x-icon' }))
}
const MACHINES: Record<number, string> = { 0x14c: 'x86 (32-bit)', 0x8664: 'x64 (64-bit)', 0xaa64: 'ARM64', 0x1c0: 'ARM', 0x1c4: 'ARM (Thumb-2)', 0x200: 'Itanium' }
const SUBSYSTEMS: Record<number, string> = { 1: 'Driver', 2: 'Windows app', 3: 'Console app', 9: 'Windows CE app', 10: 'EFI app', 11: 'EFI boot driver', 12: 'EFI driver', 16: 'Windows boot app' }
function readPe(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const at = view.getUint32(0x3c, true)
  if (at + 24 > bytes.length || latin(bytes.subarray(at, at + 4)) !== 'PE\0\0') return null
  const coff = at + 4, opt = coff + 20
  const machine = view.getUint16(coff, true), count = view.getUint16(coff + 2, true), stamp = view.getUint32(coff + 4, true)
  const optSize = view.getUint16(coff + 16, true), flags = view.getUint16(coff + 18, true)
  const wide = view.getUint16(opt, true) === 0x20b
  const subsystem = view.getUint16(opt + 68, true)
  const dirAt = opt + (wide ? 112 : 96)
  const dirCount = Math.min(16, view.getUint32(dirAt - 4, true))
  const dirs = Array.from({ length: dirCount }, (_, i) => ({ rva: view.getUint32(dirAt + i * 8, true), size: view.getUint32(dirAt + i * 8 + 4, true) }))
  const sections = Array.from({ length: count }, (_, i) => {
    const s = opt + optSize + i * 40
    return { name: cString(bytes.subarray(s, s + 8), 0), rva: view.getUint32(s + 12, true), size: Math.max(view.getUint32(s + 8, true), view.getUint32(s + 16, true)), raw: view.getUint32(s + 20, true) }
  })
  const pe: Pe = { bytes, view, sections, dirs }
  const version = resources(pe, 16)[0]
  // A program built to come out the same every time keeps a hash where the date would be: then there is no date.
  const debug = fileOffset(pe, dirs[6]?.rva ?? 0)
  let repeatable = false
  if (debug >= 0 && dirs[6]?.size) for (let i = 0; i * 28 < dirs[6].size && debug + i * 28 + 16 <= bytes.length; i++) if (view.getUint32(debug + i * 28 + 12, true) === 16) repeatable = true
  return {
    machine: MACHINES[machine] ?? `Machine 0x${machine.toString(16)}`, wide, dll: !!(flags & 0x2000), subsystem: SUBSYSTEMS[subsystem] ?? '',
    built: !repeatable && stamp > 0x2c000000 && stamp < Date.now() / 1000 ? new Date(stamp * 1000) : null,
    dotnet: !!dirs[14]?.size, signed: !!dirs[4]?.size, sections: sections.map(s => s.name),
    version: version ? versionInfo(version.data) : { strings: {}, fixed: '' }, icon: iconOf(pe),
  }
}
// Windows Installer packages: the summary the installer shows (product, maker, platform), read from the package.
type Cfb = { read(data: Uint8Array, options: { type: 'array' }): unknown; find(cfb: unknown, path: string): { content: Uint8Array } | null }
async function installerSummary(bytes: Uint8Array) {
  const CFB = await addon<Cfb>(fromNpm('cfb@1.2.2'))
  const stream = CFB.find(CFB.read(bytes, { type: 'array' }), '\u0005SummaryInformation')?.content
  if (!stream) return null
  const data = Uint8Array.from(stream)
  const v = new DataView(data.buffer)
  const section = v.getUint32(44, true)
  const out: Record<number, string> = {}
  for (let i = 0; i < v.getUint32(section + 4, true); i++) {
    const id = v.getUint32(section + 8 + i * 8, true), at = section + v.getUint32(section + 12 + i * 8, true)
    const type = v.getUint32(at, true)
    if (type === 30) out[id] = latin(data.subarray(at + 8, at + 8 + v.getUint32(at + 4, true))).replace(/\0+$/, '')
    else if (type === 3) out[id] = String(v.getInt32(at + 4, true))
    else if (type === 64) {
      const ticks = v.getUint32(at + 8, true) * 2 ** 32 + v.getUint32(at + 4, true)
      if (ticks) out[id] = new Date(ticks / 10000 - 11644473600000).toLocaleString(uiLocale())
    }
  }
  return out
}
export function ProgramView({ file }: { file: File }) {
  const bytes = useBytes(file, 64 * 1024 * 1024)
  const [msi, setMsi] = useState<Record<number, string> | null | 'reading'>('reading')
  const program = useMemo(() => bytes && bytes[0] === 0x4d && bytes[1] === 0x5a ? (() => { try { return readPe(bytes) } catch { return null } })() : null, [bytes])
  const isMsi = !!bytes && bytes[0] === 0xd0 && bytes[1] === 0xcf
  useEffect(() => {
    if (!isMsi || !bytes) return
    void installerSummary(bytes).then(setMsi).catch(() => setMsi(null))
  }, [bytes, isMsi])
  useEffect(() => () => { if (program?.icon) URL.revokeObjectURL(program.icon) }, [program])
  if (!bytes) return <Frame state="Opening…"><span /></Frame>
  if (isMsi) {
    if (msi === 'reading') return <Frame state="Reading the installer…"><span /></Frame>
    const [platform, language] = (msi?.[7] ?? '').split(';')
    return (
      <Frame state="" bar={<><span className="grow" /><FactTools file={file} /></>}>
        <div className="any-file small-sheet">
          <Card badge="MSI" title={msi?.[3] || baseName(file.name)} sub={`Windows Installer package · ${sizeOf(file.size)}`} />
          <Facts rows={[['Product', msi?.[3]], ['Made by', msi?.[4]], ['Title', msi?.[2]], ['Description', msi?.[6]], ['Keywords', msi?.[5]],
            ['For', platform?.replace('Intel64', 'x64').replace('Intel', 'x86')], ['Languages', language], ['Package code', msi?.[9]], ['Made with', msi?.[18]], ['Made on', msi?.[12]]]} />
          <p className="small-note">Sidepage shows what an installer is; it never runs it.</p>
        </div>
      </Frame>
    )
  }
  if (!program) return <Fallback file={file} />
  const s = program.version.strings
  return (
    <Frame state="" bar={<><span className="grow" /><FactTools file={file} /></>}>
      <div className="any-file small-sheet">
        <Card badge={extensionOf(file.name).toUpperCase()} icon={program.icon} title={s.FileDescription || s.ProductName || baseName(file.name)}
          sub={`${program.dll ? 'Library' : program.subsystem || 'Program'} for Windows · ${sizeOf(file.size)}`} />
        <Facts rows={[
          ['Description', s.FileDescription], ['Product', s.ProductName], ['Made by', s.CompanyName], ['Version', s.FileVersion || program.version.fixed],
          ['Product version', s.ProductVersion !== s.FileVersion ? s.ProductVersion : ''], ['Copyright', s.LegalCopyright], ['Original name', s.OriginalFilename],
          ['Runs on', `${program.machine}${program.dotnet ? ', .NET' : ''}`], ['Kind', program.dll ? 'Library (DLL)' : program.subsystem],
          ['Built', program.built?.toLocaleString(uiLocale()) ?? ''], ['Signature', program.signed ? 'Signed by its maker (not checked here)' : ''],
          ['Sections', program.sections.join(', ')],
        ]} />
        <p className="small-note">Sidepage shows what a program is; it never runs it.</p>
      </div>
    </Frame>
  )
}

// ── Shortcuts (Windows .lnk and .url, Mac .webloc, Linux .desktop): where they lead, and a way to go there ──
type Target = { title: string; target: string; facts: [string, string][] }
function readLnk(b: Uint8Array): Target {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (v.getUint32(0, true) !== 0x4c) throw new Error('This is not a Windows shortcut.')
  const flags = v.getUint32(0x14, true), unicode = !!(flags & 0x80)
  let at = 0x4c
  if (flags & 0x1) at += 2 + v.getUint16(at, true)
  let target = ''
  if (flags & 0x2) {
    const size = v.getUint32(at, true), header = v.getUint32(at + 4, true), infoFlags = v.getUint32(at + 8, true)
    const local = v.getUint32(at + 16, true), network = v.getUint32(at + 20, true), suffix = v.getUint32(at + 24, true)
    const wideLocal = header >= 0x24 ? v.getUint32(at + 28, true) : 0
    const end = (o: number) => { let e = at + o; while (b[e] || b[e + 1]) e += 2; return e }
    if (infoFlags & 1) target = wideLocal ? utf16(b.subarray(at + wideLocal, end(wideLocal))) : cString(b, at + local)
    else if (infoFlags & 2) target = cString(b, at + network + v.getUint32(at + network + 8, true))
    const tail = cString(b, at + suffix)
    if (tail) target = target.replace(/\\?$/, '\\') + tail
    at += size
  }
  const strings: string[] = []
  for (const bit of [0x4, 0x8, 0x10, 0x20, 0x40]) {
    if (!(flags & bit)) { strings.push(''); continue }
    const count = v.getUint16(at, true)
    const length = unicode ? count * 2 : count
    strings.push(unicode ? utf16(b.subarray(at + 2, at + 2 + length)) : latin(b.subarray(at + 2, at + 2 + length)))
    at += 2 + length
  }
  const [comment, relative, folder, args, icon] = strings
  return { title: comment || '', target: target || relative, facts: [['Arguments', args], ['Starts in', folder], ['Icon', icon], ['Comment', comment]] }
}
const iniValue = (text: string, key: string) => text.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, 'mi'))?.[1]?.trim() ?? ''
async function readShortcut(file: File): Promise<Target> {
  const ext = extensionOf(file.name)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (ext === 'lnk') return readLnk(bytes)
  if (ext === 'webloc') {
    const found = readPlist(bytes) as Record<string, unknown>
    return { title: '', target: String(found?.URL ?? ''), facts: [] }
  }
  const text = new TextDecoder().decode(bytes)
  if (ext === 'url') return { title: '', target: iniValue(text, 'URL'), facts: [['Icon', iniValue(text, 'IconFile')]] }
  const type = iniValue(text, 'Type')
  return {
    title: iniValue(text, 'Name'), target: type === 'Link' ? iniValue(text, 'URL') : iniValue(text, 'Exec').replace(/\s%[fFuUdDnNickvm]/g, ''),
    facts: [['Kind', type === 'Application' ? 'Starts an app' : type === 'Link' ? 'Opens a web address' : type], ['Comment', iniValue(text, 'Comment')],
      ['Icon', iniValue(text, 'Icon')], ['Starts in', iniValue(text, 'Path')], ['In a terminal', /^true$/i.test(iniValue(text, 'Terminal')) ? 'Yes' : '']],
  }
}
export function ShortcutView({ file }: { file: File }) {
  const [found, setFound] = useState<Target | null>(null)
  const [state, setState] = useState('Opening…')
  useEffect(() => {
    let gone = false
    void readShortcut(file).then(t => { if (!gone) { setFound(t); setState('') } }).catch(error => { if (!gone) setState(`This shortcut could not be read. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  const target = found?.target ?? ''
  const web = isWebLink(target), local = /^([a-z]:\\|\\\\|\/)/i.test(target)
  const goLocal = async () => {
    try { const { fileAt } = await import('../lib/disk'); openInSidepage(await fileAt(target)) } catch (error) { setState(`It could not be opened. ${addonProblem(error)}`) }
  }
  return (
    <Frame state={state} bar={found && <><span className="grow" /><FactTools file={file} /></>}>
      {found && (
        <div className="any-file small-sheet">
          <Card badge={extensionOf(file.name).toUpperCase()} title={found.title || baseName(file.name)} sub={web ? 'A shortcut to a web page' : 'A shortcut'} />
          <div className="small-target">
            <LinkIcon size={16} />
            <code>{target || 'It leads nowhere.'}</code>
            {target && <button onClick={() => copy(target)} title="Copy"><Copy size={15} /></button>}
          </div>
          <div className="small-actions">
            {web && <button className="primary" onClick={() => openLink(target)}><SquareArrowOutUpRight size={15} /> Open in Sidepage</button>}
            {web && <button onClick={() => void openOutside(target)}><ExternalLink size={15} /> Open in the browser</button>}
            {local && isTauri && <button className="primary" onClick={() => void goLocal()}><FolderOpen size={15} /> Open what it leads to</button>}
          </div>
          <Facts rows={found.facts} />
        </div>
      )}
    </Frame>
  )
}

// ── Saved web pages (.mhtml, .mht): the page as it was saved, every picture and style from inside the file ──
type Part = { headers: Record<string, string>; body: Uint8Array }
const headerOf = (block: string) => {
  const out: Record<string, string> = {}
  for (const line of block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at > 0) out[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim()
  }
  return out
}
const param = (value: string, name: string) => value.match(new RegExp(`${name}\\s*=\\s*"?([^";]+)"?`, 'i'))?.[1] ?? ''
function decodePart(part: Part) {
  const how = (part.headers['content-transfer-encoding'] ?? '').toLowerCase()
  if (how === 'base64') { const s = atob(latin(part.body).replace(/[^A-Za-z0-9+/=]/g, '')); return Uint8Array.from(s, c => c.charCodeAt(0)) }
  if (how === 'quoted-printable') {
    const s = latin(part.body).replace(/=\r?\n/g, '')
    const out: number[] = []
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { out.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2 } else out.push(s.charCodeAt(i))
    }
    return Uint8Array.from(out)
  }
  return part.body
}
function splitMime(bytes: Uint8Array) {
  const text = latin(bytes)
  const headEnd = text.search(/\r?\n\r?\n/)
  const top = headerOf(text.slice(0, headEnd))
  const boundary = param(top['content-type'] ?? '', 'boundary')
  if (!boundary) return { top, parts: [{ headers: top, body: bytes.subarray(text.indexOf('\n', headEnd + 1) + 1) }] }
  const parts: Part[] = []
  const mark = `--${boundary}`
  let at = text.indexOf(mark)
  while (at >= 0) {
    const start = text.indexOf('\n', at) + 1
    const next = text.indexOf(mark, start)
    if (next < 0 || text.startsWith('--', at + mark.length)) break
    const chunk = text.slice(start, next)
    const split = chunk.search(/\r?\n\r?\n/)
    const bodyStart = start + split + (chunk[split] === '\r' ? 4 : 2)
    parts.push({ headers: headerOf(chunk.slice(0, split)), body: bytes.subarray(bodyStart, next).subarray(0, -(text[next - 2] === '\r' ? 2 : 1)) })
    at = next
  }
  return { top, parts }
}
async function savedPage(file: File) {
  const { top, parts } = splitMime(new Uint8Array(await file.arrayBuffer()))
  const typeOf = (p: Part) => (p.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  const root = parts.find(p => typeOf(p) === 'text/html') ?? parts[0]
  if (!root) throw new Error('No page was found inside.')
  const dataUrl = (p: Part) => {
    const body = decodePart(p)
    let s = ''
    for (let i = 0; i < body.length; i += 0x8000) s += String.fromCharCode(...body.subarray(i, i + 0x8000))
    return `data:${typeOf(p) || 'application/octet-stream'};base64,${btoa(s)}`
  }
  const textOf = (p: Part) => new TextDecoder(param(p.headers['content-type'] ?? '', 'charset') || 'utf-8').decode(decodePart(p))
  const links = new Map<string, string>()
  const others = parts.filter(p => p !== root)
  // Pictures and fonts first, then the styles that use them.
  for (const p of others.filter(p => typeOf(p) !== 'text/css')) {
    const url = dataUrl(p)
    if (p.headers['content-location']) links.set(p.headers['content-location'], url)
    if (p.headers['content-id']) links.set(`cid:${p.headers['content-id'].replace(/[<>]/g, '')}`, url)
  }
  const swap = (text: string) => text.replace(/(url\(\s*['"]?)([^'")]+)(['"]?\s*\))/g, (m, a, u, b) => links.has(u) ? a + links.get(u) + b : m)
  for (const p of others.filter(p => typeOf(p) === 'text/css')) {
    const url = `data:text/css;charset=utf-8,${encodeURIComponent(swap(textOf(p)))}`
    if (p.headers['content-location']) links.set(p.headers['content-location'], url)
    if (p.headers['content-id']) links.set(`cid:${p.headers['content-id'].replace(/[<>]/g, '')}`, url)
  }
  let html = swap(textOf(root)).replace(/(\s(?:src|href|background|poster)\s*=\s*)(["'])([^"']+)\2/gi, (m, a, q, u) => links.has(u) ? `${a}${q}${links.get(u)}${q}` : m)
  html = html.replace(/<script\b[\s\S]*?<\/script>/gi, '')
  const base = root.headers['content-location']
  if (base && isWebLink(base)) html = html.replace(/<head[^>]*>/i, h => `${h}<base href="${base.replace(/"/g, '&quot;')}" target="_blank">`)
  return { html, subject: top.subject ?? '', from: base ?? top['snapshot-content-location'] ?? '', date: top.date ?? '' }
}
export function SavedPageView({ file }: { file: File }) {
  const [page, setPage] = useState<Awaited<ReturnType<typeof savedPage>> | null>(null)
  const [state, setState] = useState('Opening the saved page…')
  useEffect(() => {
    let gone = false
    void savedPage(file).then(p => { if (!gone) { setPage(p); setState('') } }).catch(error => { if (!gone) setState(`This page could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  return (
    <Frame state={state} bar={page && <>
      <span className="file-facts"><b>{page.subject || baseName(file.name)}</b>{page.date && <span>Saved {new Date(page.date).toLocaleDateString(uiLocale())}</span>}</span>
      <span className="grow" />
      {isWebLink(page.from) && <Tool quiet icon={SquareArrowOutUpRight} label="Open the page as it is now" onClick={() => openLink(page.from)} />}
    </>}>
      {page && <iframe className="small-page" title={page.subject || file.name} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={page.html} />}
    </Frame>
  )
}

// ── Torrents: what they hold, how big, and the magnet link ──
type Bencoded = number | Uint8Array | Bencoded[] | { [key: string]: Bencoded }
function bdecode(b: Uint8Array) {
  let at = 0, infoFrom = -1, infoTo = -1
  const read = (depth: number): Bencoded => {
    const c = b[at]
    if (c === 0x69) { const end = b.indexOf(0x65, at); const n = Number(latin(b.subarray(at + 1, end))); at = end + 1; return n }
    if (c === 0x6c) { at++; const list: Bencoded[] = []; while (b[at] !== 0x65) { if (at >= b.length) throw new Error('The torrent is cut short.'); list.push(read(depth + 1)) } at++; return list }
    if (c === 0x64) {
      at++
      const dict: { [key: string]: Bencoded } = {}
      while (b[at] !== 0x65) {
        if (at >= b.length) throw new Error('The torrent is cut short.')
        const key = new TextDecoder().decode(read(depth + 1) as Uint8Array)
        if (depth === 0 && key === 'info') infoFrom = at
        dict[key] = read(depth + 1)
        if (depth === 0 && key === 'info') infoTo = at
      }
      at++
      return dict
    }
    const colon = b.indexOf(0x3a, at)
    const length = Number(latin(b.subarray(at, colon)))
    if (!(colon > at) || Number.isNaN(length)) throw new Error('This is not a torrent.')
    at = colon + 1 + length
    return b.subarray(colon + 1, at)
  }
  const value = read(0)
  return { value, info: infoFrom >= 0 ? b.subarray(infoFrom, infoTo) : null }
}
const str = (v: Bencoded | undefined) => v instanceof Uint8Array ? new TextDecoder().decode(v) : typeof v === 'number' ? String(v) : ''
async function readTorrent(file: File) {
  const { value, info: infoBytes } = bdecode(new Uint8Array(await file.arrayBuffer()))
  const t = value as Record<string, Bencoded>
  const info = (t.info ?? {}) as Record<string, Bencoded>
  const name = str(info['name.utf-8'] ?? info.name)
  const files: { path: string; size: number }[] = []
  if (Array.isArray(info.files)) {
    for (const f of info.files as Record<string, Bencoded>[]) {
      const parts = (f['path.utf-8'] ?? f.path) as Bencoded[]
      if (!str(f.attr).includes('p')) files.push({ path: (parts ?? []).map(str).join('/'), size: Number(f.length) || 0 })
    }
  } else if (info['file tree']) {
    const walk = (node: Record<string, Bencoded>, path: string[]) => {
      for (const [key, child] of Object.entries(node)) {
        if (key === '') files.push({ path: path.join('/'), size: Number((child as Record<string, Bencoded>).length) || 0 })
        else walk(child as Record<string, Bencoded>, [...path, key])
      }
    }
    walk(info['file tree'] as Record<string, Bencoded>, [])
  } else files.push({ path: name, size: Number(info.length) || 0 })
  const trackers = [...new Set([str(t.announce), ...((t['announce-list'] as Bencoded[][] | undefined) ?? []).flat().map(str)].filter(Boolean))]
  const hash = infoBytes ? [...new Uint8Array(await crypto.subtle.digest('SHA-1', Uint8Array.from(infoBytes)))].map(x => x.toString(16).padStart(2, '0')).join('') : ''
  const magnet = hash ? `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}${trackers.slice(0, 8).map(tr => `&tr=${encodeURIComponent(tr)}`).join('')}` : ''
  return {
    name, files, trackers, hash, magnet, total: files.reduce((n, f) => n + f.size, 0), piece: Number(info['piece length']) || 0,
    comment: str(t['comment.utf-8'] ?? t.comment), by: str(t['created by']), date: typeof t['creation date'] === 'number' ? new Date(t['creation date'] * 1000) : null,
    private: info.private === 1, pieces: info.pieces instanceof Uint8Array ? info.pieces.length / 20 : 0,
  }
}
export function TorrentView({ file }: { file: File }) {
  const [t, setT] = useState<Awaited<ReturnType<typeof readTorrent>> | null>(null)
  const [state, setState] = useState('Opening…')
  useEffect(() => {
    let gone = false
    void readTorrent(file).then(found => { if (!gone) { setT(found); setState('') } }).catch(error => { if (!gone) setState(`This torrent could not be read. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  return (
    <Frame state={state} bar={t && <>
      <span className="file-facts"><Package size={15} /><b>{t.name || baseName(file.name)}</b><span>{`${many(t.files.length, 'file')} · ${sizeOf(t.total)}`}</span></span>
      <span className="grow" />
      {t.magnet && <Tool quiet icon={Magnet} label="Copy the magnet link" onClick={() => copy(t.magnet)} />}
      {t.magnet && <Tool quiet icon={ExternalLink} label="Open in the torrent app" onClick={() => void openOutside(t.magnet)} />}
    </>}>
      {t && (
        <div className="small-split">
          <Facts rows={[['Size', sizeOf(t.total)], ['Files', String(t.files.length)], ['Pieces', t.pieces ? `${t.pieces} of ${sizeOf(t.piece)}` : ''],
            ['Info hash', t.hash && <code key="hash">{t.hash}</code>], ['Made', t.date?.toLocaleString(uiLocale()) ?? ''], ['Made with', t.by], ['Comment', t.comment],
            ['Private', t.private ? 'Yes: shared only through its own trackers' : ''], ['Trackers', t.trackers.length ? <>{t.trackers.slice(0, 6).map(tr => <div key={tr}>{tr}</div>)}{t.trackers.length > 6 && <div>and {t.trackers.length - 6} more</div>}</> : '']]} />
          <Rows className="small-files" items={t.files} row={f => <><span className="small-path">{f.path}</span><span className="small-size">{sizeOf(f.size)}</span></>} />
        </div>
      )}
    </Frame>
  )
}

// ── Property lists (Apple .plist, XML or binary): a tree, as Xcode shows them ──
type PlistValue = string | number | boolean | Date | Uint8Array | null | PlistValue[] | { [key: string]: PlistValue } | { uid: number }
function readBinaryPlist(b: Uint8Array): PlistValue {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const t = b.length - 32
  const offsetSize = b[t + 6], refSize = b[t + 7]
  const count = Number(v.getBigUint64(t + 8)), top = Number(v.getBigUint64(t + 16)), table = Number(v.getBigUint64(t + 24))
  const uint = (at: number, size: number) => { let n = 0; for (let i = 0; i < size; i++) n = n * 256 + b[at + i]; return n }
  const offsets = Array.from({ length: count }, (_, i) => uint(table + i * offsetSize, offsetSize))
  const seen = new Set<number>()
  const object = (ref: number): PlistValue => {
    if (seen.has(ref)) return null
    const at = offsets[ref], marker = b[at], kind = marker >> 4, low = marker & 15
    const length = () => {
      if (low !== 15) return [low, at + 1]
      const size = 1 << (b[at + 1] & 15)
      return [uint(at + 2, size), at + 2 + size]
    }
    if (kind === 0) return low === 8 ? false : low === 9 ? true : null
    if (kind === 1) { const size = 1 << low; return size === 8 ? Number(v.getBigInt64(at + 1)) : uint(at + 1, size) }
    if (kind === 2) return low === 2 ? v.getFloat32(at + 1) : v.getFloat64(at + 1)
    if (kind === 3) return new Date(978307200000 + v.getFloat64(at + 1) * 1000)
    if (kind === 8) return { uid: uint(at + 1, low + 1) }
    const [n, from] = length()
    if (kind === 4) return b.subarray(from, from + n)
    if (kind === 5) return latin(b.subarray(from, from + n))
    if (kind === 6) return new TextDecoder('utf-16be').decode(b.subarray(from, from + n * 2))
    seen.add(ref)
    try {
      if (kind === 10 || kind === 12) return Array.from({ length: n }, (_, i) => object(uint(from + i * refSize, refSize)))
      if (kind === 13) {
        const out: { [key: string]: PlistValue } = {}
        for (let i = 0; i < n; i++) out[String(object(uint(from + i * refSize, refSize)))] = object(uint(from + (n + i) * refSize, refSize))
        return out
      }
    } finally { seen.delete(ref) }
    return null
  }
  return object(top)
}
function readXmlPlist(text: string): PlistValue {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('This property list is not well formed.')
  const value = (el: Element): PlistValue => {
    switch (el.tagName) {
      case 'dict': {
        const out: { [key: string]: PlistValue } = {}
        const kids = [...el.children]
        for (let i = 0; i < kids.length; i += 2) out[kids[i].textContent ?? ''] = kids[i + 1] ? value(kids[i + 1]) : null
        return out
      }
      case 'array': return [...el.children].map(value)
      case 'integer': return Number(el.textContent)
      case 'real': return Number(el.textContent)
      case 'true': return true
      case 'false': return false
      case 'date': return new Date(el.textContent ?? '')
      case 'data': { const s = atob((el.textContent ?? '').replace(/\s/g, '')); return Uint8Array.from(s, c => c.charCodeAt(0)) }
      default: return el.textContent ?? ''
    }
  }
  const root = doc.documentElement.tagName === 'plist' ? doc.documentElement.firstElementChild : doc.documentElement
  return root ? value(root) : null
}
export const readPlist = (bytes: Uint8Array) => latin(bytes.subarray(0, 8)) === 'bplist00' ? readBinaryPlist(bytes) : readXmlPlist(new TextDecoder().decode(bytes))
const kindOfValue = (v: PlistValue) => v === null ? 'Nothing' : Array.isArray(v) ? 'Array' : v instanceof Uint8Array ? 'Data' : v instanceof Date ? 'Date'
  : typeof v === 'object' ? ('uid' in v && Object.keys(v).length === 1 ? 'UID' : 'Dictionary') : typeof v === 'string' ? 'String' : typeof v === 'number' ? 'Number' : 'Boolean'
const shownValue = (v: PlistValue) => v === null ? '' : v instanceof Uint8Array ? `${v.length} bytes` : v instanceof Date ? v.toLocaleString(uiLocale())
  : Array.isArray(v) ? `${v.length} ${v.length === 1 ? 'item' : 'items'}` : typeof v === 'object' ? ('uid' in v && Object.keys(v).length === 1 ? String(v.uid) : `${Object.keys(v).length} ${Object.keys(v).length === 1 ? 'pair' : 'pairs'}`)
  : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)
function Branch({ name, value, depth, first }: { name: string; value: PlistValue; depth: number; first?: boolean }) {
  const [open, setOpen] = useState(!!first)
  const kind = kindOfValue(value)
  const nested = kind === 'Array' || kind === 'Dictionary'
  const kids = nested ? (Array.isArray(value) ? value.map((v, i) => [`Item ${i}`, v] as const) : Object.entries(value as object)) : []
  return (
    <>
      <div className="plist-row" style={{ paddingLeft: 10 + depth * 16 }}>
        <span className="plist-key">{nested ? <button className={open ? 'open' : ''} onClick={() => setOpen(!open)} aria-label={open ? 'Fold' : 'Unfold'}><ChevronRight size={14} /></button> : <i />}{name}</span>
        <span className="plist-kind">{kind}</span>
        <span className="plist-value">{shownValue(value)}</span>
      </div>
      {open && kids.slice(0, 2000).map(([k, v]) => <Branch key={k} name={k} value={v as PlistValue} depth={depth + 1} />)}
      {open && kids.length > 2000 && <div className="plist-row small-note" style={{ paddingLeft: 26 + depth * 16 }}>and {kids.length - 2000} more</div>}
    </>
  )
}
const asJson = (v: PlistValue): unknown => v instanceof Uint8Array ? `<${v.length} bytes>` : v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.map(asJson)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, asJson(x as PlistValue)])) : v
export function PlistView({ file }: { file: File }) {
  const bytes = useBytes(file)
  const found = useMemo(() => { if (!bytes) return null; try { return { value: readPlist(bytes) } } catch (error) { return { error: addonProblem(error) } } }, [bytes])
  if (!found) return <Frame state="Opening…"><span /></Frame>
  if ('error' in found) return <Fallback file={file} />
  return (
    <Frame state="" bar={<>
      <span className="file-facts"><b>{baseName(file.name)}</b><span>Property list{bytes && latin(bytes.subarray(0, 6)) === 'bplist' ? ' (binary)' : ''} · {sizeOf(file.size)}</span></span>
      <span className="grow" />
      <Tool quiet icon={Copy} label="Copy as JSON" onClick={() => copy(JSON.stringify(asJson(found.value), null, 2))} />
    </>}>
      <div className="plist">
        <div className="plist-row plist-head"><span className="plist-key">Key</span><span className="plist-kind">Type</span><span className="plist-value">Value</span></div>
        <Branch name="Root" value={found.value} depth={0} first />
      </div>
    </Frame>
  )
}

// ── NumPy arrays (.npy, and .npz holding several): a table of the numbers ──
type NpArray = { name: string; shape: number[]; descr: string; fortran: boolean; values: (i: number) => string; count: number }
function readNpy(name: string, b: Uint8Array): NpArray {
  if (latin(b.subarray(1, 6)) !== 'NUMPY') throw new Error('This is not a NumPy array.')
  const major = b[6]
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const headerLength = major === 1 ? v.getUint16(8, true) : v.getUint32(8, true)
  const start = (major === 1 ? 10 : 12)
  const header = latin(b.subarray(start, start + headerLength))
  const descr = header.match(/'descr'\s*:\s*'([^']+)'/)?.[1] ?? ''
  const fortran = /'fortran_order'\s*:\s*True/.test(header)
  const shape = (header.match(/'shape'\s*:\s*\(([^)]*)\)/)?.[1] ?? '').split(',').map(s => s.trim()).filter(Boolean).map(Number)
  const count = shape.reduce((a, n) => a * n, 1)
  const at = start + headerLength
  const little = descr[0] !== '>'
  const kind = descr[1], size = Number(descr.slice(2))
  const data = new DataView(b.buffer, b.byteOffset + at, b.byteLength - at)
  const read: Record<string, (o: number) => string> = {
    b1: o => data.getUint8(o) ? 'True' : 'False',
    i1: o => String(data.getInt8(o)), i2: o => String(data.getInt16(o, little)), i4: o => String(data.getInt32(o, little)), i8: o => String(data.getBigInt64(o, little)),
    u1: o => String(data.getUint8(o)), u2: o => String(data.getUint16(o, little)), u4: o => String(data.getUint32(o, little)), u8: o => String(data.getBigUint64(o, little)),
    f4: o => num(data.getFloat32(o, little)), f8: o => num(data.getFloat64(o, little)), f2: o => num(half(data.getUint16(o, little))),
    c8: o => complex(data.getFloat32(o, little), data.getFloat32(o + 4, little)), c16: o => complex(data.getFloat64(o, little), data.getFloat64(o + 8, little)),
  }
  const one = read[kind + size] ?? (kind === 'U' ? (o: number) => { let s = ''; for (let i = 0; i < size; i++) { const c = data.getUint32(o + i * 4, little); if (!c) break; s += String.fromCodePoint(c) } return s }
    : kind === 'S' || kind === 'a' ? (o: number) => cString(new Uint8Array(data.buffer, data.byteOffset + o, size), 0) : null)
  if (!one) throw new Error(descr.includes('O') ? 'This array holds Python objects, which only Python can read.' : `Arrays of ${descr} cannot be shown yet.`)
  const item = kind === 'U' ? size * 4 : kind === 'b' ? 1 : size
  if (at + count * item > b.length) throw new Error('This array is cut short.')
  return { name, shape, descr, fortran, count, values: i => one(i * item) }
}
export const num = (n: number) => Number.isInteger(n) ? String(n) : Math.abs(n) >= 1e-4 && Math.abs(n) < 1e9 ? String(+n.toPrecision(8)) : n.toExponential(4)
const complex = (re: number, im: number) => `${num(re)}${im < 0 ? '−' : '+'}${num(Math.abs(im))}j`
const half = (h: number) => { const e = (h >> 10) & 31, f = h & 1023, s = h >> 15 ? -1 : 1; return e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024) }
const DTYPES: Record<string, string> = { b: 'true or false', i: 'whole numbers', u: 'whole numbers, never negative', f: 'decimal numbers', c: 'complex numbers', U: 'text', S: 'bytes', a: 'bytes' }
export function NumpyView({ file }: { file: File }) {
  const [arrays, setArrays] = useState<NpArray[] | null>(null)
  const [chosen, setChosen] = useState(0)
  const [state, setState] = useState('Opening…')
  useEffect(() => {
    let gone = false
    void (async () => {
      if (file.size > 1024 ** 3) throw new Error('Arrays over 1 GB are not opened here.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const { default: JSZip } = await import('jszip')
        const zip = await JSZip.loadAsync(bytes)
        const out: NpArray[] = []
        for (const entry of Object.values(zip.files).filter(e => !e.dir && e.name.endsWith('.npy'))) out.push(readNpy(entry.name.replace(/\.npy$/, ''), await entry.async('uint8array')))
        return out
      }
      return [readNpy(baseName(file.name), bytes)]
    })().then(found => { if (!gone) { setArrays(found); setState(found.length ? '' : 'This file holds no arrays.') } }).catch(error => { if (!gone) setState(`This array could not be read. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  const a = arrays?.[chosen]
  const rows = a ? (a.shape.length ? a.shape[0] : 1) : 0
  const columns = a ? Math.max(1, a.count / Math.max(1, rows)) : 0
  const at = (r: number, c: number) => {
    if (!a!.fortran || a!.shape.length < 2) return r * columns + c
    // Column-major: the first index moves fastest.
    const index = [r]
    let rest = c
    for (let d = a!.shape.length - 1; d >= 1; d--) { index[d] = rest % a!.shape[d]; rest = Math.floor(rest / a!.shape[d]) }
    let flat = 0, step = 1
    for (let d = 0; d < a!.shape.length; d++) { flat += index[d] * step; step *= a!.shape[d] }
    return flat
  }
  return (
    <Frame state={state} bar={a && <>
      {arrays!.length > 1
        ? <select className="small-pick" value={chosen} onChange={e => setChosen(Number(e.target.value))} aria-label="Array">{arrays!.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}</select>
        : <span className="file-facts"><b>{a.name}</b></span>}
      <span className="file-facts"><span>{a.shape.length ? a.shape.join(' × ') : 'One value'} · {DTYPES[a.descr[1]] ?? a.descr} ({a.descr.replace(/^[<>|=]/, '')})</span></span>
      <span className="grow" />
      <GridTools file={file} name={arrays!.length > 1 ? a.name : undefined} heads={Array.from({ length: columns }, (_, c) => String(c))} rows={rows} cell={(r, c) => a.values(at(r, c))} />
    </>}>
      {a && <ArrayTable heads={Array.from({ length: columns }, (_, c) => String(c))} rows={rows} cell={(r, c) => a.values(at(r, c))} />}
    </Frame>
  )
}

// ── Pages, Keynote and older Numbers files: the preview they keep inside, and the pictures in them ──
const PdfView = lazy(() => import('./PdfView'))
const KeyFile = lazy(() => import('./ReaderViews').then(m => ({ default: m.CertificateView })))
export function IworkView({ file }: { file: File }) {
  const [found, setFound] = useState<{ preview?: string; pdf?: File; pictures: { name: string; url: string }[] } | null>(null)
  const [state, setState] = useState('Opening…')
  const [notZip, setNotZip] = useState(false)
  useEffect(() => {
    let gone = false
    const made: string[] = []
    void (async () => {
      const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
      if (head[0] !== 0x50 || head[1] !== 0x4b) { setNotZip(true); return null }
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(file)
      const pdf = zip.file(/QuickLook\/Preview\.pdf$/i)[0]
      if (pdf) return { pdf: new File([await pdf.async('uint8array') as BlobPart], `${baseName(file.name)}.pdf`), pictures: [] }
      const url = async (entry: { async(t: 'blob'): Promise<Blob> }) => { const u = URL.createObjectURL(await entry.async('blob')); made.push(u); return u }
      const preview = zip.file(/^preview\.jpg$/i)[0] ?? zip.file(/^preview-web\.jpg$/i)[0] ?? zip.file(/QuickLook\/Thumbnail\.jpg$/i)[0]
      const pictures = await Promise.all(zip.file(/^Data\/.+\.(jpe?g|png|gif|tiff?|heic)$/i).filter(e => !/-small-/.test(e.name)).slice(0, 60)
        .map(async e => ({ name: e.name.replace(/^Data\//, '').replace(/-\d+(\.\w+)$/, '$1'), url: await url(e) })))
      return { preview: preview ? await url(preview) : undefined, pictures }
    })().then(r => { if (!gone && r) { setFound(r); setState(r.preview || r.pdf || r.pictures.length ? '' : 'This file keeps no preview inside.') } })
      .catch(error => { if (!gone) setState(`This file could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [file])
  if (notZip) return <Suspense fallback={null}><KeyFile file={file} /></Suspense>
  if (found?.pdf) return <Suspense fallback={null}><PdfView file={found.pdf} /></Suspense>
  const app = ({ key: 'Keynote', numbers: 'Numbers' } as Record<string, string>)[extensionOf(file.name)] ?? 'Pages'
  return (
    <Frame state={state} bar={found && <span className="file-facts"><b>{baseName(file.name)}</b><span>{`${app} · the preview kept inside it`}</span></span>}>
      {found && (
        <div className="any-file iwork">
          {found.preview && <img className="iwork-preview" src={found.preview} alt={`The first ${app === 'Keynote' ? 'slide' : app === 'Numbers' ? 'sheet' : 'page'}`} />}
          {found.pictures.length > 0 && <>
            <h4>Pictures in it</h4>
            <div className="iwork-pictures">{found.pictures.map(p => <img key={p.url} src={p.url} alt={p.name} title={p.name} loading="lazy" />)}</div>
          </>}
          <p className="small-note">{`${app} keeps its ${app === 'Keynote' ? 'slides' : app === 'Numbers' ? 'sheets' : 'pages'} in a form only ${app} reads; this is the preview it saves alongside.`}</p>
        </div>
      )}
    </Frame>
  )
}

// ── JSON, YAML and XML as a tree (CodeView's Tree mode), as a browser's JSON viewer shows them: fold and unfold,
// find a key or value (the branches holding it open themselves), copy the path to any part ──
export async function treeOf(text: string, language: string): Promise<PlistValue> {
  if (language === 'json') {
    // Comments and trailing commas (JSON with comments, settings files) are left out first.
    try { return JSON.parse(text) } catch { return JSON.parse(text.replace(/\/\*[\s\S]*?\*\/|(^|[^:"'\\])\/\/.*$/gm, '$1').replace(/,(\s*[}\]])/g, '$1')) }
  }
  if (language === 'yaml') {
    const yaml = await addon<{ parseAllDocuments(t: string): { toJSON(): unknown }[] }>(fromNpm('yaml@2.8.1'))
    const docs = yaml.parseAllDocuments(text).map(d => d.toJSON())
    return (docs.length === 1 ? docs[0] : docs) as PlistValue
  }
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('This XML is not well formed.')
  const element = (el: Element): PlistValue => {
    const out: { [key: string]: PlistValue } = {}
    for (const a of [...el.attributes]) out[`@${a.name}`] = a.value
    const counts = new Map<string, number>()
    for (const c of [...el.children]) counts.set(c.tagName, (counts.get(c.tagName) ?? 0) + 1)
    const seen = new Map<string, number>()
    for (const c of [...el.children]) {
      const n = (seen.get(c.tagName) ?? 0) + 1
      seen.set(c.tagName, n)
      out[counts.get(c.tagName)! > 1 ? `${c.tagName}[${n}]` : c.tagName] = element(c)
    }
    const own = [...el.childNodes].filter(n => n.nodeType === 3 || n.nodeType === 4).map(n => n.textContent ?? '').join('').trim()
    if (own) { if (!Object.keys(out).length) return own; out['#text'] = own }
    return out
  }
  return { [doc.documentElement.tagName]: element(doc.documentElement) }
}
const isBranch = (v: PlistValue) => !!v && typeof v === 'object' && !(v instanceof Uint8Array) && !(v instanceof Date) && !('uid' in (v as object) && Object.keys(v as object).length === 1)
const entriesOf = (v: PlistValue) => Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as object) as [string, PlistValue][]
function holds(v: PlistValue, key: string, q: string, memo: Map<PlistValue, boolean>): boolean {
  if (key.toLowerCase().includes(q)) return true
  if (!isBranch(v)) return shownValue(v).toLowerCase().includes(q)
  const hit = memo.get(v)
  if (hit !== undefined) return hit
  const found = entriesOf(v).some(([k, x]) => holds(x, k, q, memo))
  memo.set(v, found)
  return found
}
const pathPart = (parent: string, key: string, array: boolean) => array ? `${parent}[${key}]` : /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}${parent ? '.' : ''}${key}` : `${parent}[${JSON.stringify(key)}]`
function TreeRow({ name, value, depth, path, query, memo }: { name: string; value: PlistValue; depth: number; path: string; query: string; memo: Map<PlistValue, boolean> }) {
  const [open, setOpen] = useState(depth < 1)
  const branch = isBranch(value)
  const shownOpen = open || (!!query && branch && depth > 0)
  const kids = branch && shownOpen ? entriesOf(value).filter(([k, v]) => !query || holds(v, k, query, memo)) : []
  const kind = kindOfValue(value)
  return (
    <>
      <div className="plist-row tree-row" style={{ paddingLeft: 10 + depth * 16 }}>
        <span className="plist-key">{branch ? <button className={shownOpen ? 'open' : ''} onClick={() => setOpen(!shownOpen)} aria-label={shownOpen ? 'Fold' : 'Unfold'}><ChevronRight size={14} /></button> : <i />}{name}</span>
        <span className="plist-kind">{kind === 'Dictionary' ? 'Object' : kind === 'Nothing' ? 'null' : kind}</span>
        <span className={`plist-value tree-${typeof value}`}>{typeof value === 'string' && !branch ? `"${value}"` : typeof value === 'boolean' ? String(value) : value === null ? 'null' : shownValue(value)}</span>
        {path && <button className="tree-path" title={`Copy the path: ${path}`} onClick={() => copy(path)}><Copy size={13} /></button>}
      </div>
      {kids.slice(0, 2000).map(([k, v]) => <TreeRow key={k} name={k} value={v} depth={depth + 1} path={pathPart(path, k, Array.isArray(value))} query={query} memo={memo} />)}
      {kids.length > 2000 && <div className="plist-row small-note" style={{ paddingLeft: 26 + depth * 16 }}>and {kids.length - 2000} more</div>}
    </>
  )
}
export function ValueTree({ text, language }: { text: string; language: string }) {
  const [value, setValue] = useState<{ v: PlistValue } | null>(null)
  const [problem, setProblem] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => { let gone = false; treeOf(text, language).then(v => { if (!gone) setValue({ v }) }).catch(e => { if (!gone) setProblem(addonProblem(e)) }); return () => { gone = true } }, [text, language])
  const q = query.trim().toLowerCase()
  const memo = useMemo(() => new Map<PlistValue, boolean>(), [q, value]) // eslint-disable-line react-hooks/exhaustive-deps
  if (problem) return <div className="viewer-message">{`It cannot be shown as a tree: ${problem}`}</div>
  if (!value) return <div className="viewer-message">Opening…</div>
  return (
    <div className="plist value-tree">
      <div className="tree-find"><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a key or value" aria-label="Find a key or value" /></div>
      <TreeRow name={language.toUpperCase()} value={value.v} depth={0} path="" query={q} memo={memo} />
    </div>
  )
}

// ── Mind maps (XMind, FreeMind .mm, OPML outlines): the map, as the mind-map app draws it (Mind Elixir), or as an outline ──
type Idea = { topic: string; children: Idea[] }
async function readMindMap(file: File): Promise<{ sheets: { name: string; root: Idea }[] } | 'code'> {
  const ext = extensionOf(file.name)
  const fromXml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')
  if (ext === 'xmind') {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(file)
    const json = zip.file('content.json')
    type XTopic = { title?: string; children?: { attached?: XTopic[]; detached?: XTopic[] } }
    if (json) {
      const sheets = JSON.parse(await json.async('string')) as { title?: string; rootTopic: XTopic }[]
      const idea = (t: XTopic): Idea => ({ topic: t.title ?? '', children: (t.children?.attached ?? []).map(idea) })
      return { sheets: sheets.map((s, i) => ({ name: s.title || `Sheet ${i + 1}`, root: idea(s.rootTopic) })) }
    }
    const xml = zip.file('content.xml')
    if (!xml) throw new Error('This XMind file holds no map.')
    const doc = fromXml(await xml.async('string'))
    const idea = (t: Element): Idea => ({
      topic: [...t.children].find(c => c.localName === 'title')?.textContent ?? '',
      children: [...t.children].filter(c => c.localName === 'children').flatMap(c => [...c.children].filter(x => x.localName === 'topics' && x.getAttribute('type') !== 'detached')).flatMap(x => [...x.children].filter(y => y.localName === 'topic')).map(idea),
    })
    return { sheets: [...doc.getElementsByTagNameNS('*', 'sheet')].map((s, i) => ({ name: [...s.children].find(c => c.localName === 'title')?.textContent || `Sheet ${i + 1}`, root: idea([...s.children].find(c => c.localName === 'topic')!) })) }
  }
  const text = await file.text()
  // An .mm that is not a FreeMind map is Objective-C++ code.
  if (ext === 'mm' && !/^\s*(<\?xml[^>]*>\s*)?<map\b/.test(text)) return 'code'
  const doc = fromXml(text)
  if (doc.querySelector('parsererror')) throw new Error('This map is not well formed.')
  if (ext === 'mm') {
    const idea = (n: Element): Idea => ({ topic: n.getAttribute('TEXT') ?? n.querySelector(':scope > richcontent')?.textContent?.trim() ?? '', children: [...n.children].filter(c => c.tagName === 'node').map(idea) })
    const root = doc.querySelector('map > node')
    if (!root) throw new Error('This map is empty.')
    return { sheets: [{ name: baseName(file.name), root: idea(root) }] }
  }
  const idea = (o: Element): Idea => ({ topic: o.getAttribute('text') ?? o.getAttribute('title') ?? '', children: [...o.children].filter(c => c.tagName === 'outline').map(idea) })
  const title = doc.querySelector('head > title')?.textContent || baseName(file.name)
  return { sheets: [{ name: title, root: { topic: title, children: [...(doc.querySelector('body')?.children ?? [])].filter(c => c.tagName === 'outline').map(idea) } }] }
}
// A map written back in its own format: XMind (content.json, the format of XMind since 2020), FreeMind, OPML.
const xmlText = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
async function writeMindMap(file: File, sheets: { name: string; root: Idea }[]): Promise<Uint8Array> {
  const ext = extensionOf(file.name)
  if (ext === 'mm') {
    const node = (i: Idea): string => `<node TEXT="${xmlText(i.topic)}">${i.children.map(node).join('')}</node>`
    return new TextEncoder().encode(`<map version="1.0.1">\n${node(sheets[0].root)}\n</map>\n`)
  }
  if (ext === 'opml') {
    const outline = (i: Idea): string => `<outline text="${xmlText(i.topic)}"${i.children.length ? `>${i.children.map(outline).join('')}</outline>` : '/>'}`
    return new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>${xmlText(sheets[0].root.topic)}</title></head><body>${sheets[0].root.children.map(outline).join('')}</body></opml>\n`)
  }
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const old = zip.file('content.json') ? JSON.parse(await zip.file('content.json')!.async('string')) as Record<string, unknown>[] : []
  const topic = (i: Idea): Record<string, unknown> => ({ id: crypto.randomUUID(), title: i.topic, ...(i.children.length ? { children: { attached: i.children.map(topic) } } : {}) })
  zip.file('content.json', JSON.stringify(sheets.map((s, n) => ({ ...(old[n] ?? { id: crypto.randomUUID(), class: 'sheet' }), title: s.name, rootTopic: { ...((old[n]?.rootTopic as object) ?? {}), ...topic(s.root), class: 'topic' } }))))
  if (!zip.file('manifest.json')) zip.file('manifest.json', JSON.stringify({ 'file-entries': { 'content.json': {}, 'metadata.json': {} } }))
  if (!zip.file('metadata.json')) zip.file('metadata.json', JSON.stringify({ creator: { name: 'Sidepage' } }))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
const outlineOf = (idea: Idea, depth = 0): string => `${'  '.repeat(depth)}- ${idea.topic}\n${idea.children.map(c => outlineOf(c, depth + 1)).join('')}`
const CodeFile = lazy(() => import('./CodeView'))
export function MindMapView({ file }: { file: File }) {
  const [found, setFound] = useState<Awaited<ReturnType<typeof readMindMap>> | null>(null)
  const [state, setState] = useState('Opening the map…')
  const [sheet, setSheet] = useState(0)
  const [outline, setOutline] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const mind = useRef<{ toCenter(): void; destroy?(): void; data?(): Idea } | null>(null)
  // Changed as in a mind-map app: Tab adds a branch, Enter one beside it, Delete takes it away, a double click
  // renames, a drag moves it; then saved back into the file in its own format.
  const [editing, setEditing] = useState(false)
  const [changed, setChanged] = useState(false)
  const capture = () => {
    const now = mind.current?.data?.()
    if (!editing || !now || !found || found === 'code') return found
    const next = { sheets: found.sheets.map((s, i) => i === sheet ? { ...s, root: now } : s) }
    setFound(next)
    return next
  }
  const save = async () => {
    const latest = capture()
    if (!latest || latest === 'code') return
    setState('Saving…')
    try {
      const bytes = await writeMindMap(file, latest.sheets)
      const { saveBack } = await import('../lib/disk')
      if (!(await saveBack(file.name, bytes).catch(() => false))) await saveFileAs(file.name, bytes)
      setChanged(false); setState('')
    } catch (e) { setState(`It could not be saved. ${addonProblem(e)}`) }
  }
  useEffect(() => {
    let gone = false
    setFound(null); setSheet(0); setEditing(false); setChanged(false)
    void readMindMap(file).then(f => { if (!gone) { setFound(f); setState('') } }).catch(e => { if (!gone) setState(`This map could not be opened. ${addonProblem(e)}`) })
    return () => { gone = true }
  }, [file])
  const root = found && found !== 'code' ? found.sheets[sheet]?.root : null
  useEffect(() => {
    if (!root || outline || !host.current) return
    let gone = false, centre: ResizeObserver | null = null
    void Promise.all([import('mind-elixir'), import('mind-elixir/style.css')]).then(([{ default: MindElixir }]) => {
      if (gone || !host.current) return
      let n = 0
      const node = (i: Idea): object => ({ id: `n${n++}`, topic: i.topic || ' ', children: i.children.map(node) })
      const made = new MindElixir({ el: host.current, direction: MindElixir.SIDE, editable: editing, contextMenu: editing, toolBar: false, keypress: editing })
      made.init({ nodeData: node(root) } as never)
      if (editing) made.bus.addListener('operation', () => setChanged(true))
      type Node = { topic: string; children?: Node[] }
      const back = (n: Node): Idea => ({ topic: n.topic, children: (n.children ?? []).map(back) })
      // Sidepage's own light or dark, not the system's.
      made.changeTheme(document.documentElement.dataset.theme === 'dark' ? MindElixir.DARK_THEME : MindElixir.THEME)
      const whole = () => { made.toCenter(); (made as unknown as { scaleFit?(): void }).scaleFit?.() }
      mind.current = { toCenter: whole, destroy: () => made.destroy?.(), data: () => back((made.getData() as unknown as { nodeData: Node }).nodeData) }
      // A map made in a hidden tab has no size yet, and its panel settles after it opens: it is fitted to its room
      // whenever that changes, until the reader takes hold of it.
      let held = false
      const hold = () => { held = true }
      host.current.addEventListener('pointerdown', hold, { once: true })
      host.current.addEventListener('wheel', hold, { once: true, passive: true })
      centre = new ResizeObserver(() => { if (host.current?.clientWidth && !held) whole() })
      centre.observe(host.current)
    })
    return () => { gone = true; centre?.disconnect(); mind.current?.destroy?.(); mind.current = null; if (host.current) host.current.innerHTML = '' }
  }, [root, outline, editing])
  if (found === 'code') return <Suspense fallback={null}><CodeFile file={file} /></Suspense>
  const Outline = ({ idea, depth }: { idea: Idea; depth: number }): ReactNode => (
    <li>{idea.topic}{idea.children.length > 0 && <ul>{idea.children.map((c, i) => <Outline key={i} idea={c} depth={depth + 1} />)}</ul>}</li>
  )
  return (
    <Frame state={state} bar={found && <>
      {found.sheets.length > 1 ? <select className="small-pick" value={sheet} onChange={e => { capture(); setSheet(Number(e.target.value)) }} aria-label="Sheet">{found.sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select> : <span className="file-facts"><b>{baseName(file.name)}</b></span>}
      <span className="grow" />
      {!outline && <Tool quiet icon={LocateFixed} label="Centre" onClick={() => mind.current?.toCenter()} />}
      <Tool quiet icon={ListTreeIcon} label="Outline" hint="Read the map as an outline" on={outline} onClick={() => { capture(); setOutline(!outline) }} />
      {!outline && <Tool icon={PenLine} label="Edit" hint="Change the map: Tab adds a branch, Enter one beside it, Delete takes it away, double-click renames" on={editing} onClick={() => { capture(); setEditing(!editing) }} />}
      {changed && <Tool icon={SaveIcon} label="Save" onClick={() => void save()} />}
      {root && <Tool quiet icon={Copy} label="Copy as an outline" hint="Copy it as a list, to paste into notes or any app" onClick={() => copy(outlineOf(root))} />}
    </>}>
      {root && (outline
        ? <div className="any-file"><ul className="mind-outline"><Outline idea={root} depth={0} /></ul></div>
        : <div className="mind-file"><div ref={host} className="mind-canvas" /></div>)}
    </Frame>
  )
}

// ── Playlists (.m3u, .m3u8, .pls, .xspf): the list, played one after another; a live stream (HLS) played as itself ──
type Track = { title: string; location: string; seconds: number }
function readPlaylist(text: string, ext: string): { tracks: Track[]; stream: boolean } {
  if (ext === 'm3u8' && /#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/.test(text)) return { tracks: [], stream: true }
  if (ext === 'pls') {
    const get = (k: string, i: number) => text.match(new RegExp(`^${k}${i}=(.*)$`, 'mi'))?.[1]?.trim() ?? ''
    const count = Number(text.match(/^NumberOfEntries=(\d+)/mi)?.[1] ?? 0) || (text.match(/^File\d+=/gmi) ?? []).length
    return { stream: false, tracks: Array.from({ length: count }, (_, k) => k + 1).map(i => ({ location: get('File', i), title: get('Title', i), seconds: Number(get('Length', i)) || 0 })).filter(t => t.location) }
  }
  if (ext === 'xspf') {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    return { stream: false, tracks: [...doc.getElementsByTagNameNS('*', 'track')].map(t => {
      const get = (n: string) => [...t.children].find(c => c.localName === n)?.textContent?.trim() ?? ''
      return { location: decodeURI(get('location')), title: [get('creator'), get('title')].filter(Boolean).join(' · '), seconds: Number(get('duration')) / 1000 || 0 }
    }).filter(t => t.location) }
  }
  // Windows Media's lists: <media src="…"> and <entry><ref href="…">, not always well-formed.
  if (['wpl', 'asx', 'wax', 'wvx'].includes(ext) && text.includes('<')) {
    const doc = new DOMParser().parseFromString(text, 'text/html')
    const found = ext === 'wpl' ? [...doc.querySelectorAll('media[src]')].map(m => ({ location: m.getAttribute('src') ?? '', title: '', seconds: 0 }))
      : [...doc.querySelectorAll('entry')].map(e => ({ location: e.querySelector('ref')?.getAttribute('href') ?? '', title: e.querySelector('title')?.textContent?.trim() ?? '', seconds: 0 }))
    return { stream: false, tracks: found.filter(t => t.location).map(t => ({ ...t, title: t.title || t.location.split(/[\\/]/).pop() || t.location })) }
  }
  const tracks: Track[] = []
  let info: { title: string; seconds: number } | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('#EXTINF:')) { const m = line.match(/^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)$/); info = { seconds: Math.max(0, Number(m?.[1] ?? 0)), title: m?.[2]?.trim() ?? '' } }
    else if (line && !line.startsWith('#')) { tracks.push({ location: line, title: info?.title ?? '', seconds: info?.seconds ?? 0 }); info = null }
  }
  return { tracks, stream: false }
}
const clock = (s: number) => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : ''
export function PlaylistView({ file }: { file: File }) {
  const [list, setList] = useState<{ tracks: Track[]; stream: boolean; text: string } | null>(null)
  const [at, setAt] = useState(-1)
  const [state, setState] = useState('Opening…')
  const player = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    let gone = false
    void file.text().then(text => { if (gone) return; const found = readPlaylist(text, extensionOf(file.name)); setList({ ...found, text }); setState(found.stream || found.tracks.length ? '' : 'This playlist is empty.') })
    return () => { gone = true }
  }, [file])
  const web = (t?: Track) => !!t && isWebLink(t.location)
  const play = async (i: number) => {
    const t = list?.tracks[i]
    if (!t) return
    if (web(t)) { setAt(i); return }
    // A file on the computer: opened in Sidepage, in its own player.
    if (isTauri && /^([a-z]:\\|\/|file:)/i.test(t.location)) {
      try { const { fileAt } = await import('../lib/disk'); openInSidepage(await fileAt(decodeURIComponent(t.location.replace(/^file:\/\/\/?/, '')))) } catch (e) { setState(`It could not be opened. ${addonProblem(e)}`) }
    } else setState('That track is a file on another computer, or beside the playlist: open it from its folder.')
  }
  // A live stream (HLS): played through hls.js where the web view cannot play it itself.
  useEffect(() => {
    const el = player.current
    if (!list?.stream || !el) return
    let hls: { destroy(): void } | null = null
    const source = URL.createObjectURL(new Blob([list.text], { type: 'application/vnd.apple.mpegurl' }))
    if (el.canPlayType('application/vnd.apple.mpegurl')) el.src = source
    else void addon<Record<string, Anything>>(fromNpm('hls.js@1.6.15', 'dist/hls.mjs')).then(m => {
      const Hls = m.default
      if (!Hls.isSupported()) { setState('This device cannot play live streams here.'); return }
      const made = new Hls(); made.loadSource(source); made.attachMedia(el); hls = made
    }).catch(e => setState(addonProblem(e)))
    return () => { hls?.destroy(); URL.revokeObjectURL(source) }
  }, [list])
  const current = list?.tracks[at]
  if (list?.stream) return (
    <Frame state={state} bar={<span className="file-facts"><b>{baseName(file.name)}</b><span>Live stream</span></span>}>
      <video ref={player} className="playlist-stream" controls autoPlay playsInline />
    </Frame>
  )
  return (
    <Frame state={state} bar={list && list.tracks.length > 0 && <span className="file-facts"><b>{baseName(file.name)}</b><span>{`${many(list.tracks.length, 'track')}${list.tracks.some(t => t.seconds) ? ` · ${clock(list.tracks.reduce((n, t) => n + t.seconds, 0))}` : ''}`}</span></span>}>
      {list && list.tracks.length > 0 && (
        <div className="playlist">
          {current && (() => {
            const onEnded = () => { const next = list.tracks.findIndex((t, i) => i > at && web(t)); if (next >= 0) setAt(next) }
            return /\.(mp4|webm|m4v|mov|mkv|ogv)(\?|$)/i.test(current.location)
              ? <video key={current.location} className="playlist-video" src={current.location} controls autoPlay playsInline onEnded={onEnded} />
              : <audio key={current.location} className="playlist-audio" src={current.location} controls autoPlay onEnded={onEnded} />
          })()}
          <Rows items={list.tracks} row={(t, i) => (
            <button className={`playlist-row${i === at ? ' on' : ''}`} onClick={() => void play(i)}>
              <span className="playlist-no">{i === at ? '▶' : i + 1}</span>
              <span className="small-path">{t.title || t.location.split(/[\\/]/).pop()}</span>
              <span className="small-size">{clock(t.seconds)}</span>
            </button>
          )} />
        </div>
      )}
    </Frame>
  )
}

// ── Illustrator files (.ai): most are PDFs inside, shown with every PDF tool ──
const PdfFile = lazy(() => import('./PdfView'))
// Older Illustrator files are PostScript.
const PostScript = lazy(() => import('./PlayerViews').then(m => ({ default: m.PostScriptView })))
export function IllustratorView({ file }: { file: File }) {
  const [pdf, setPdf] = useState<boolean | null>(null)
  useEffect(() => { void file.slice(0, 5).text().then(h => setPdf(h === '%PDF-')) }, [file])
  if (pdf === null) return <Frame state="Opening…"><span /></Frame>
  return <Suspense fallback={null}>{pdf ? <PdfFile file={file} /> : <PostScript file={file} />}</Suspense>
}
