import { many } from '../lib/counts'
import { uiLocale } from '../lib/language'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { AArrowDown, AArrowUp, ArrowLeft, FilePlus, Pencil, Save, Trash2, Bookmark, ArrowRight, Code2, Dices, Download, Forward, Reply, ReplyAll, RotateCw, Copy, Eye, File as FileIcon, FileArchive, FileText, Folder, FolderOpen, Hash, House, Image as ImageIcon, Layers, ListTree, Lock, Mail, Paperclip, Search, SquareArrowOutUpRight, StickyNote, Type } from 'lucide-react'
import { Tool } from '../ui'
import { Aside, Spill, WithAside, useAsideOpen, useSurface } from './Aside'
import { addon, addonProblem, engineKept, fromNpm, keepEngine } from '../lib/addons'
import { SqlPane } from './SqlPane'
import { baseName, extensionOf, openOutside, saveFileAs, sendClip, sendQuote, tellPlace } from '../lib/platform'
import { openLink, isWebLink } from '../lib/links'
import { pageFilter, useTheme } from '../lib/theme'
import { Zim, type ZimEntry } from '../lib/zim'
import { sizeOnDisk } from '../lib/disk'

// More kinds of file, each shown the way its own app shows it: offline libraries (ZIM), archives, email, fonts,
// pictures from phones and design tools, data files, and, for anything else, what the file is and what is in it.

// A viewer's frame: a thin bar of tools over the file, a quiet message while it comes.
export function Frame({ bar, state, children }: { bar?: ReactNode; state: string; children: ReactNode }) {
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

export const sizeOf = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`
    : bytes < 1073741824 ? `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB` : `${(bytes / 1073741824).toFixed(1)} GB`

// ── Offline libraries: ZIM files (Wikipedia and the rest of the Kiwix library), read by lib/zim.ts ──
const pathOf = (entry: ZimEntry) => entry.namespace === 'C' ? entry.url : `${entry.namespace}/${entry.url}`
const BASE = 'https://zim.invalid/'

export function ZimView({ file }: { file: File }) {
  const zim = useRef<Zim | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const urls = useRef(new Map<string, string>())
  const [state, setState] = useState('Opening the library…')
  const [title, setTitle] = useState('')
  const [facts, setFacts] = useState<{ title: string; description: string; language: string; date: string; creator: string; count: number; size: number }>()
  const [history, setHistory] = useState<{ list: string[]; at: number }>({ list: [], at: -1 })
  const [html, setHtml] = useState('')
  const [heads, setHeads] = useState<{ id: string; text: string; depth: number }[]>([])
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<ZimEntry[]>([])
  const [finding, setFinding] = useState(false)
  const [open, setOpen] = useAsideOpen('zim', true)
  const [textSize, setTextSize] = useState(() => Number(localStorage.getItem('sidepage:zim-size')) || 16)
  const size = (by: number) => { const next = Math.max(11, Math.min(28, textSize + by)); setTextSize(next); localStorage.setItem('sidepage:zim-size', String(next)) }
  const theme = useTheme()
  const current = history.list[history.at]
  // On a phone the search has a row of its own over the page, where the thumb finds it; elsewhere it sits in the bar.
  const phone = useSurface() === 'sheet'

  useEffect(() => {
    let gone = false
    const made = urls.current
    void Zim.open(file).then(async opened => {
      if (gone) return
      zim.current = opened
      const [name, description, language, date, creator] = await Promise.all(['Title', 'Description', 'Language', 'Date', 'Creator'].map(key => opened.meta(key)))
      setFacts({ title: name || baseName(file.name), description, language, date, creator, count: opened.entryCount, size: sizeOnDisk(file) })
      const front = await opened.front()
      if (!front) { setState('This library has no front page. Search for a page by its title.'); setFinding(true); return }
      go(pathOf(front))
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true; for (const url of made.values()) URL.revokeObjectURL(url); made.clear() }
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps

  // A resource of the page (a picture, a style sheet) as an address the page can load.
  const resource = async (path: string): Promise<string | null> => {
    const kept = urls.current.get(path)
    if (kept) return kept
    const entry = await zim.current?.findPath(path)
    if (!entry || !zim.current) return null
    const target = entry.redirect !== undefined ? await zim.current.resolve(entry.index) : entry
    let bytes: Uint8Array | string = await zim.current.content(target)
    // Style sheets point at their own pictures and fonts: those are brought in as well.
    if (/css/.test(target.mime)) bytes = await inlineCss(new TextDecoder().decode(bytes), path)
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: target.mime }))
    urls.current.set(path, url)
    return url
  }
  const resolvePath = (href: string, from: string) => {
    try {
      const url = new URL(href, BASE + from)
      return url.origin + '/' === BASE ? decodeURIComponent(url.pathname.slice(1)) : null
    } catch { return null }
  }
  const inlineCss = async (css: string, from: string) => {
    const found = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)]
    for (const [whole, href] of found) {
      if (/^(data:|https?:)/.test(href)) continue
      const path = resolvePath(href, from)
      const url = path && await resource(path)
      if (url) css = css.split(whole).join(`url("${url}")`)
    }
    return css
  }

  // A page, with its pictures and styles brought in from the file, and no scripts.
  const show = async (path: string) => {
    const opened = zim.current
    if (!opened) return
    const entry = await opened.findPath(path)
    if (!entry) { setState('That page is not in this library.'); return }
    const target = entry.redirect !== undefined ? await opened.resolve(entry.index) : entry
    if (!/html/.test(target.mime)) {
      // A file the page links to (a PDF, a picture): opened as a file of its own in Sidepage.
      const bytes = await opened.content(target)
      window.dispatchEvent(new CustomEvent('sidepage:open-file', { detail: new File([bytes as BlobPart], target.url.split('/').pop() || target.title, { type: target.mime }) }))
      return
    }
    const page = new DOMParser().parseFromString(new TextDecoder().decode(await opened.content(target)), 'text/html')
    page.querySelectorAll('script, iframe, object, embed').forEach(node => node.remove())
    const here = pathOf(target)
    await Promise.all([...page.querySelectorAll<HTMLElement>('[src], link[rel~="stylesheet"][href], [srcset]')].map(async node => {
      node.removeAttribute('srcset')
      const attr = node.tagName === 'LINK' ? 'href' : 'src'
      const href = node.getAttribute(attr)
      if (!href || /^(data:|https?:|blob:)/.test(href)) return
      const resolved = resolvePath(href, here)
      const url = resolved && await resource(resolved)
      if (url) node.setAttribute(attr, url); else node.removeAttribute(attr)
    }))
    await Promise.all([...page.querySelectorAll('style')].map(async style => { style.textContent = await inlineCss(style.textContent ?? '', here) }))
    page.querySelectorAll('a[href]').forEach(a => a.setAttribute('data-zim', a.getAttribute('href')!))
    page.querySelectorAll('details').forEach(d => d.setAttribute('open', ''))
    const found: { id: string; text: string; depth: number }[] = []
    page.querySelectorAll('h2, h3').forEach((h, i) => {
      const text = (h.textContent ?? '').trim()
      if (!text) return
      if (!h.id) h.id = `zim-head-${i}`
      found.push({ id: h.id, text, depth: h.tagName === 'H2' ? 0 : 1 })
    })
    setHeads(found)
    const name = page.title || target.title
    setTitle(name)
    setState('')
    setHtml('<!doctype html>' + page.documentElement.outerHTML)
    tellPlace({ book: file.name, place: `article=${here}` })
  }

  const go = (path: string) => {
    setHistory(({ list, at }) => ({ list: [...list.slice(0, at + 1), path], at: at + 1 }))
    setFinding(false)
  }
  useEffect(() => { if (current) void show(current) }, [current]) // eslint-disable-line react-hooks/exhaustive-deps

  // Links inside the page stay inside the library; links out of it open as web tabs.
  const wire = () => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    doc.addEventListener('click', e => {
      const a = (e.target as HTMLElement).closest('a[data-zim]')
      if (!a) return
      e.preventDefault()
      const href = a.getAttribute('data-zim')!
      if (href.startsWith('#')) return doc.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView({ behavior: 'smooth' })
      if (isWebLink(href)) return openLink(href)
      const path = resolvePath(href, current ?? '')
      if (path) go(path)
    })
  }

  // Titles found as they are typed.
  useEffect(() => {
    if (!query.trim() || !zim.current) { setHits([]); return }
    let gone = false
    const wait = setTimeout(() => void zim.current!.search(query).then(found => { if (!gone) setHits(found) }), 160)
    return () => { gone = true; clearTimeout(wait) }
  }, [query])

  // Pages kept to come back to, for each library.
  const marksKey = `sidepage:zim-marks:${file.name}`
  const [marks, setMarks] = useState<{ path: string; title: string }[]>(() => { try { return JSON.parse(localStorage.getItem(marksKey) ?? '[]') } catch { return [] } })
  const marked = !!current && marks.some(m => m.path === current)
  const toggleMark = () => {
    if (!current) return
    const next = marked ? marks.filter(m => m.path !== current) : [{ path: current, title }, ...marks]
    setMarks(next); localStorage.setItem(marksKey, JSON.stringify(next))
  }
  const wander = () => void zim.current?.random().then(found => { if (found) go(pathOf(found)) })
  const toNotes = () => {
    const picked = frame.current?.contentWindow?.getSelection()?.toString().trim()
    sendQuote({ text: picked || title, source: `${title} · ${facts?.title ?? baseName(file.name)}`, book: file.name, place: `article=${current}` })
  }
  const look = theme === 'dark'
    ? `html{filter:${pageFilter('dark')};background:#fff}img,video,picture,svg image{filter:${pageFilter('dark')}}`
    : theme === 'sepia' ? 'html{background:#f8f1e3}body{background:transparent!important}' : ''
  const doc = html && html.replace('</head>', `<style>html,body{max-width:100%;overflow-x:hidden}body{margin:0 auto;padding:18px clamp(14px,4vw,40px) 60px;max-width:880px;font-size:${textSize}px;line-height:1.6}img{max-width:100%;height:auto}table{max-width:100%;overflow:auto;display:block}${look}</style></head>`)

  const finder = (
    <label className="zim-find">
      <Search size={15} aria-hidden />
      <input value={query} placeholder={facts ? `Search ${facts.title}` : 'Search'} onFocus={() => setFinding(true)} onChange={e => { setQuery(e.target.value); setFinding(true) }}
        onKeyDown={e => { if (e.key === 'Enter' && hits[0]) { go(pathOf(hits[0])); setQuery('') } if (e.key === 'Escape') { setFinding(false); (e.target as HTMLInputElement).blur() } }} />
    </label>
  )
  return (
    <Frame state={facts ? '' : state} bar={<>
      <Tool quiet icon={ArrowLeft} label="Back" disabled={history.at <= 0} onClick={() => setHistory(h => ({ ...h, at: Math.max(0, h.at - 1) }))} />
      <Tool quiet icon={ArrowRight} label="Forward" disabled={history.at >= history.list.length - 1} onClick={() => setHistory(h => ({ ...h, at: Math.min(h.list.length - 1, h.at + 1) }))} />
      <Tool quiet icon={House} label="Front page" onClick={() => void zim.current?.front().then(found => { if (found) go(pathOf(found)) })} />
      {!phone && finder}
      <Spill>
        <Tool quiet icon={Dices} label="A page at random" onClick={wander} />
        <Tool quiet icon={AArrowDown} label="Smaller words" onClick={() => size(-1)} />
        <Tool quiet icon={AArrowUp} label="Larger words" onClick={() => size(1)} />
      </Spill>
      <Tool quiet icon={Bookmark} label={marked ? 'Remove bookmark' : 'Bookmark this page'} on={marked} onClick={toggleMark} />
      <Tool quiet icon={StickyNote} label="Put in notes" hint="Put the words you picked (or this page's title) into your notes" onClick={toNotes} />
      <Tool quiet icon={ListTree} label="Contents" on={open} onClick={() => setOpen(!open)} />
    </>}>
      {facts && <WithAside>
        <div className={phone ? 'aside-main zim-phone' : 'aside-main'}>
          {phone && <div className="zim-find-row">{finder}</div>}
          {finding && query.trim() && <div className="zim-hits">
            {hits.length ? hits.map(hit => <button key={hit.index} onClick={() => { go(pathOf(hit)); setQuery('') }}>{hit.title}</button>)
              : <p className="aside-note">No page title begins with “{query.trim()}”.</p>}
          </div>}
          {state && <div className="viewer-message">{state}</div>}
          {doc && <iframe ref={frame} className="addon-fill zim-page" title={title} sandbox="allow-same-origin" srcDoc={doc} onLoad={wire} />}
        </div>
        <Aside id="zim" title={facts.title} open={open} onClose={() => setOpen(false)}>
          <div className="zim-about">
            {facts.description && <p>{facts.description}</p>}
            <small className="aside-note">{[facts.count.toLocaleString() + ' entries', facts.language, facts.date, facts.creator, sizeOf(facts.size)].filter(Boolean).join(' · ')}</small>
          </div>
          {marks.length > 0 && <>
            <h5 className="aside-sub">Bookmarks</h5>
            <ul className="aside-list">{marks.map(m => <li key={m.path}><button className={m.path === current ? 'on' : ''} onClick={() => go(m.path)}><Bookmark size={14} /><span className="row-main">{m.title}</span></button></li>)}</ul>
          </>}
          {heads.length > 0 && <>
            <h5 className="aside-sub">{title}</h5>
            <ul className="aside-list">{heads.map(head =>
              <li key={head.id}><button style={{ paddingLeft: 8 + head.depth * 14 }} onClick={() => frame.current?.contentDocument?.getElementById(head.id)?.scrollIntoView({ behavior: 'smooth' })}><span className="row-main">{head.text}</span></button></li>)}</ul>
          </>}
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// A file handed on to Sidepage as a file of its own (an attachment, a file inside an archive).
const openInSidepage = (file: File) => window.dispatchEvent(new CustomEvent('sidepage:open-file', { detail: file }))
const saveCopy = async (file: File) => saveFileAs(file.name, new Uint8Array(await file.arrayBuffer()))
type Anything = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

// ── Archives: zip, 7z, rar, tar and the rest, by libarchive.js (nika-begiashvili/libarchivejs, MIT) ──
// Disk images and other kinds only 7-Zip reads here, opened by it straight away.
const SEVEN_FIRST = ['dmg', 'vhd', 'vhdx', 'vmdk', 'vdi', 'qcow', 'qcow2', 'qcow2c', 'wim', 'swm', 'esd', 'squashfs', 'sfs', 'hfs', 'hfsx', 'apfs', 'udf', 'img', 'snap', 'chi', 'chw', 'nsis']
type Packed = { path: string; name: string; size: number; modified?: number; extract(): Promise<File> }
const PlainText = lazy(() => import('./CodeView'))
export function ArchiveView({ file }: { file: File }) {
  const [state, setState] = useState('Opening the archive…')
  const [items, setItems] = useState<Packed[]>([])
  const [folder, setFolder] = useState('')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Packed | null>(null)
  const [locked, setLocked] = useState<{ give(password: string): void } | null>(null)
  const [password, setPassword] = useState('')
  const [open, setOpen] = useAsideOpen('archive', true)
  // A file named like an archive that is only text (a Simulink .slx saved as text, a source listing) is shown as text.
  const [plain, setPlain] = useState(false)
  useEffect(() => {
    let gone = false, closeSeven: (() => void) | null = null
    void (async () => {
      const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
      // Some archives are text themselves (ar, cpio's own text kind, BinHex): those still open as archives.
      const begins = new TextDecoder('latin1').decode(head.subarray(0, 48))
      const textArchive = /^(!<arch>|07070[127]|\(This file must be converted with BinHex)/.test(begins)
      if (head.length && !textArchive && head.every(c => c >= 32 || [9, 10, 12, 13].includes(c))) { if (!gone) setPlain(true); return }
      // An archive opens in libarchive. One file squeezed on its own (note.txt.gz) is unpacked instead and shown as the
      // one file it holds; a tar inside one (.tar.Z, .tar.lz) then opens as the archive it is.
      const single = async (): Promise<boolean> => {
        const { unpackSingle, isTar } = await import('../lib/unpack')
        const inner = await unpackSingle(file).catch(() => null)
        if (!inner || gone) return false
        const made = new File([inner.bytes as BlobPart], inner.name)
        if (isTar(inner.bytes)) { await openArchive(made); return true }
        setItems([{ path: '', name: inner.name, size: inner.bytes.length, extract: async () => made }])
        setState('')
        return true
      }
      const openArchive = async (source: File) => {
        const { Archive } = await import('libarchive.js')
        Archive.init({ workerUrl: new URL('libarchive/worker-bundle.js', document.baseURI).href })
        const archive = await Archive.open(source)
        if (await archive.hasEncryptedData()) {
          setState('')
          const given = await new Promise<string>(resolve => setLocked({ give: resolve }))
          setLocked(null)
          await archive.usePassword(given)
        }
        const all = (await archive.getFilesArray()) as unknown as { file: { name: string; size: number; lastModified?: number; extract(): Promise<File> }; path: string }[]
        if (gone) return
        if (!all.length && (await single() || await bySeven())) return
        setItems(all.map(({ file: inner, path }) => ({ path: path.replace(/^\/+/, ''), name: inner.name, size: inner.size, modified: inner.lastModified, extract: () => inner.extract() })))
        setState(all.length ? '' : 'This archive is empty or damaged.')
      }
      // 7-Zip reads what libarchive's web build does not (disk images, CHM, NSIS…), in a worker, the file left where it is.
      let disk = file
      const bySeven = async (full = false): Promise<boolean> => {
        const { openSeven } = await import('../lib/sevenzip')
        const seven = await openSeven(disk).catch(() => null)
        if (!seven) return false
        if (gone) { seven.close(); return true }
        closeSeven = seven.close
        const files = seven.items.filter(i => !i.folder)
        if (!files.length && (full || !SEVEN_FIRST.includes(extensionOf(file.name)))) { seven.close(); return false }
        setItems(files.map(i => ({ path: i.path, name: i.name, size: i.size, modified: i.modified, extract: async () => {
          const got = (await seven.extract([i.path + i.name])).get(i.path + i.name)
          if (!got) throw new Error(`${i.name} could not be taken out.`)
          return new File([got as BlobPart], i.name)
        } })))
        setState(files.length ? '' : 'This archive is empty or damaged.')
        return true
      }
      // An AppImage is a small starter with a packed disk after it: the disk is what is opened.
      if (extensionOf(file.name) === 'appimage') {
        const starter = new TextDecoder('latin1').decode(await file.slice(0, 2 * 1048576).arrayBuffer())
        for (let at = starter.indexOf('hsqs'); at > 0; at = starter.indexOf('hsqs', at + 4)) {
          disk = new File([file.slice(at)], `${baseName(file.name)}.squashfs`)
          if (await bySeven(true)) return
        }
        disk = file
      }
      if (SEVEN_FIRST.includes(extensionOf(file.name))) {
        if (!(await bySeven()) && !gone) setState('This disk image could not be opened. It may be encrypted, or of a kind not read here.')
        return
      }
      // A XAR archive (a macOS installer package) is read here: libarchive's web build does not know it.
      const { isXar, readXar } = await import('../lib/unpack')
      if (isXar(new Uint8Array(await file.slice(0, 4).arrayBuffer()))) {
        const found = await readXar(file).catch(error => { if (!gone) setState(`This archive could not be opened. ${addonProblem(error)}`); return null })
        if (gone || !found) return
        setItems(found); setState(found.length ? '' : 'This archive is empty or damaged.')
        return
      }
      try { await openArchive(file) }
      catch (error) {
        if (gone) return
        if (/password|encrypt/i.test(String(error))) { setState('That password did not open it.'); return }
        if (!(await single()) && !(await bySeven()) && !gone) setState(`This archive could not be opened. ${addonProblem(error)}`)
      }
    })()
    return () => { closeSeven?.(); gone = true }
  }, [file])
  // What is in the open folder: its folders, then its files.
  const inFolder = items.filter(item => item.path.startsWith(folder))
  const folders = [...new Set(inFolder.map(item => item.path.slice(folder.length).split('/')[0]).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const files = inFolder.filter(item => item.path === folder)
  const found = query.trim() ? items.filter(item => (item.path + item.name).toLowerCase().includes(query.trim().toLowerCase())).slice(0, 300) : null
  const total = items.reduce((sum, item) => sum + item.size, 0)
  const take = async (item: Packed, then: (inner: File) => void) => { setState(`Taking out ${item.name}…`); try { then(await item.extract()); setState('') } catch (error) { setState(addonProblem(error)) } }
  const crumbs = folder ? folder.replace(/\/$/, '').split('/') : []
  // Changed as a file manager changes a folder: files added to the folder open, renamed, deleted; then saved as a zip
  // (back into the file itself when it is a zip on the computer; any other kind of archive becomes a new zip).
  const [changed, setChanged] = useState(false)
  const [renaming, setRenaming] = useState('')
  const adder = useRef<HTMLInputElement>(null)
  const addFiles = (list: FileList | null) => {
    if (!list?.length) return
    const added: Packed[] = [...list].map(f => ({ path: folder, name: f.name, size: f.size, modified: f.lastModified, extract: async () => f }))
    const names = new Set(added.map(a => a.path + a.name))
    setItems([...items.filter(i => !names.has(i.path + i.name)), ...added])
    setChanged(true)
  }
  const remove = (item: Packed) => { setItems(items.filter(i => i !== item)); setChosen(null); setChanged(true) }
  const rename = (item: Packed, name: string) => {
    const clean = name.trim().replace(/[\\/]/g, '')
    setRenaming('')
    if (!clean || clean === item.name) return
    const next = { ...item, name: clean }
    setItems(items.map(i => i === item ? next : i).filter(i => i === next || i.path + i.name !== item.path + clean))
    setChosen(next); setChanged(true)
  }
  const saveZip = async () => {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const [i, item] of items.entries()) {
      setState(`Packing ${i + 1} of ${items.length}…`)
      zip.file(item.path + item.name, await item.extract(), item.modified ? { date: new Date(item.modified) } : undefined)
    }
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
    const { saveBack } = await import('../lib/disk')
    const isZip = extensionOf(file.name) === 'zip'
    if (!(isZip && await saveBack(file.name, bytes).catch(() => false))) await saveFileAs(isZip ? file.name : `${baseName(file.name)}.zip`, bytes)
    setChanged(false); setState('')
  }
  // Everything taken out at once, as one zip any computer or phone opens (a 7z or RAR becomes a zip on the way).
  const extractAll = async () => {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const [i, item] of items.entries()) {
      setState(`Taking out ${i + 1} of ${items.length}…`)
      zip.file(item.path + item.name, await item.extract())
    }
    setState('Packing…')
    await saveFileAs(`${baseName(file.name)} (extracted).zip`, await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }))
    setState('')
  }
  // A look at the chosen file without opening it: a picture, or the start of a text.
  const [peek, setPeek] = useState<{ image?: string; text?: string } | null>(null)
  useEffect(() => {
    setPeek(null)
    if (!chosen || chosen.size > 20 * 1048576) return
    const ext = extensionOf(chosen.name)
    let gone = false, made = ''
    const isPicture = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif', 'bmp'].includes(ext)
    const isText = ['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'css', 'js', 'ts', 'py', 'c', 'h', 'cpp', 'java', 'yml', 'yaml', 'toml', 'ini', 'log', 'sh', 'bat', 'sql', 'tex', 'srt', 'vtt'].includes(ext)
    if (!isPicture && !isText) return
    void chosen.extract().then(async inner => {
      if (gone) return
      if (isPicture) { made = URL.createObjectURL(inner); setPeek({ image: made }) } else setPeek({ text: (await inner.slice(0, 6000).text()) })
    }).catch(() => {})
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [chosen])
  const row = (item: Packed) => (
    <li key={item.path + item.name}>
      <button className={chosen === item ? 'on' : ''} onClick={() => { setChosen(item); if (!open) setOpen(true) }} onDoubleClick={() => void take(item, openInSidepage)}>
        <FileIcon size={16} /><span className="row-main">{found ? item.path + item.name : item.name}</span><small>{sizeOf(item.size)}</small>
      </button>
    </li>
  )
  if (plain) return <Suspense fallback={null}><PlainText file={file} /></Suspense>
  return (
    <Frame state={locked || items.length ? '' : state} bar={<>
      <span className="file-facts"><FileArchive size={15} /><b>{baseName(file.name)}</b>{items.length > 0 && <span>{`${many(items.length, 'file')} · ${sizeOf(total)} unpacked`}</span>}</span>
      <span className="grow" />
      {changed && <Tool icon={Save} label="Save" hint={extensionOf(file.name) === 'zip' ? 'Save the changes into this zip' : 'Save it, with the changes, as a new .zip'} onClick={() => void saveZip()} />}
      {(items.length > 0 || changed) && <Tool quiet icon={FilePlus} label="Add files" hint="Add files to the folder open here" onClick={() => adder.current?.click()} />}
      <input ref={adder} type="file" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      {items.length > 0 && <Tool quiet icon={Download} label="Extract all" hint="Take every file out, as one .zip" onClick={() => void extractAll()} />}
      {items.length > 0 && <Tool quiet icon={ListTree} label="Details" on={open} onClick={() => setOpen(!open)} />}
    </>}>
      {locked && <form className="unlock" onSubmit={e => { e.preventDefault(); locked.give(password) }}>
        <Lock size={28} strokeWidth={1.5} /><p>This archive is locked with a password.</p>
        <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" />
        <button type="submit">Open</button>
      </form>}
      {items.length > 0 && <WithAside>
        <div className="aside-main archive-main">
          <div className="archive-top">
            <nav className="crumbs">
              <button onClick={() => setFolder('')}>{baseName(file.name)}</button>
              {crumbs.map((crumb, i) => <span key={i}><i>/</i><button onClick={() => setFolder(crumbs.slice(0, i + 1).join('/') + '/')}>{crumb}</button></span>)}
            </nav>
            <input className="aside-search archive-search" placeholder="Find a file" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          {state && <p className="aside-note archive-state">{state}</p>}
          <ul className="aside-list archive-list">
            {found ? found.map(row) : <>
              {folder && <li><button onClick={() => setFolder(folder.replace(/[^/]+\/$/, ''))}><FolderOpen size={16} /><span className="row-main">..</span></button></li>}
              {folders.map(name => <li key={name}><button onClick={() => setFolder(folder + name + '/')}><Folder size={16} /><span className="row-main">{name}</span>
                <small>{many(items.filter(item => item.path.startsWith(folder + name + '/')).length, 'file')}</small></button></li>)}
              {files.map(row)}
            </>}
          </ul>
        </div>
        <Aside id="archive" title={chosen ? chosen.name : 'Archive'} open={open} onClose={() => setOpen(false)}>
          {chosen ? <div className="facts-card">
            {peek?.image && <img className="archive-peek" src={peek.image} alt="" />}
            {peek?.text !== undefined && <pre className="any-text archive-peek-text">{peek.text}</pre>}
            {!peek && <div className="any-icon small">{extensionOf(chosen.name).slice(0, 5).toUpperCase() || '?'}</div>}
            <dl className="facts-list">
              <div><dt>Where</dt><dd>{chosen.path || '/'}</dd></div>
              <div><dt>Size</dt><dd>{sizeOf(chosen.size)}</dd></div>
              {chosen.modified ? <div><dt>Changed</dt><dd>{new Date(chosen.modified).toLocaleString(uiLocale())}</dd></div> : null}
            </dl>
            <div className="facts-actions">
              <button className="primary" onClick={() => void take(chosen, openInSidepage)}><SquareArrowOutUpRight size={15} /> Open in Sidepage</button>
              <button onClick={() => void take(chosen, inner => void saveCopy(inner))}><Download size={15} /> Save a copy</button>
              <button onClick={() => setRenaming(chosen.name)}><Pencil size={15} /> Rename</button>
              <button onClick={() => remove(chosen)}><Trash2 size={15} /> Delete</button>
            </div>
            {renaming && <form className="archive-rename" onSubmit={e => { e.preventDefault(); rename(chosen, renaming) }}>
              <input autoFocus value={renaming} onChange={e => setRenaming(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setRenaming('') }} aria-label="New name" />
              <button type="submit" className="primary">Rename</button>
            </form>}
          </div> : <p className="aside-note">Pick a file to see it here. Double-click it, or open it from here, to read it in Sidepage.</p>}
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Email: .eml and .mbox by postal-mime (postalsys/postal-mime, MIT-0), Outlook's .msg by msgreader (kenjiuno/msgreader, Apache-2.0) ──
type Letter = { subject: string; from: string; to: string; cc: string; date: string; html: string; text: string; attachments: File[]; raw?: string; urls?: string[] }
type Person = { name?: string; address?: string }
const people = (list: Person[] | Person | undefined) =>
  (Array.isArray(list) ? list : list ? [list] : []).map(p => p.name ? `${p.name} <${p.address ?? ''}>` : p.address ?? '').filter(Boolean).join(', ')
async function readEml(raw: ArrayBuffer | string): Promise<Letter> {
  const { default: PostalMime } = await addon<Anything>(fromNpm('postal-mime@4.2.1'))
  const mail = await PostalMime.parse(raw)
  const cids = new Map<string, string>()
  const attachments: File[] = []
  for (const a of (mail.attachments ?? []) as Anything[]) {
    const inner = new File([a.content], a.filename || 'attachment', { type: a.mimeType })
    if (a.contentId) cids.set(String(a.contentId).replace(/[<>]/g, ''), URL.createObjectURL(inner))
    if (!a.contentId || a.disposition === 'attachment') attachments.push(inner)
  }
  const html = String(mail.html ?? '').replace(/cid:([^"'\s)]+)/g, (whole: string, id: string) => cids.get(id) ?? whole)
  const original = typeof raw === 'string' ? raw : new TextDecoder().decode(raw)
  return { subject: mail.subject ?? '', from: people(mail.from), to: people(mail.to), cc: people(mail.cc), date: mail.date ? new Date(mail.date).toLocaleString(uiLocale()) : '', html, text: mail.text ?? '', attachments, raw: original, urls: [...cids.values()] }
}
async function readMsg(raw: ArrayBuffer): Promise<Letter> {
  const m = await addon<Anything>(fromNpm('@kenjiuno/msgreader@1.29.0'))
  const Reader = m.default?.default ?? m.default ?? m
  const reader = new Reader(raw)
  const data = reader.getFileData()
  const recipients = (data.recipients ?? []) as Anything[]
  const attachments = ((data.attachments ?? []) as Anything[]).map(a => { const got = reader.getAttachment(a); return new File([got.content], got.fileName || 'attachment') })
  const html = data.bodyHtml ?? (data.html ? new TextDecoder().decode(data.html) : '')
  return {
    subject: data.subject ?? '', from: data.senderName ? `${data.senderName} <${data.senderSmtpAddress ?? data.senderEmail ?? ''}>` : data.senderEmail ?? '',
    to: recipients.filter(r => r.recipType !== 'cc').map(r => r.name ?? r.email).join(', '), cc: recipients.filter(r => r.recipType === 'cc').map(r => r.name ?? r.email).join(', '),
    date: data.messageDeliveryTime ?? data.clientSubmitTime ?? '', html, text: data.body ?? '', attachments,
  }
}
const splitMbox = (text: string) => text.split(/\r?\n(?=From [^\n]*\d{4}\r?\n)/).map(part => part.replace(/^From [^\n]*\n/, '')).filter(part => part.trim())
const escapeHtml = (text: string) => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

export function EmailView({ file }: { file: File }) {
  const ext = extensionOf(file.name)
  const [state, setState] = useState('Opening the email…')
  const [letter, setLetter] = useState<Letter | null>(null)
  const [box, setBox] = useState<{ subject: string; from: string; date: string; raw: string }[]>([])
  const [shown, setShown] = useState(0)
  const [remote, setRemote] = useState(false)
  const [open, setOpen] = useAsideOpen('mbox', true)
  // The addresses of a message's inline pictures are let go once it is no longer shown.
  useEffect(() => () => letter?.urls?.forEach(url => URL.revokeObjectURL(url)), [letter])
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        if (ext === 'msg') { const read = await readMsg(await file.arrayBuffer()); if (!gone) { setLetter(read); setState('') } return }
        if (ext === 'mbox') {
          const heads = splitMbox(await file.text()).map(raw => {
            const head = raw.slice(0, 4000)
            const field = (name: string) => head.match(new RegExp(`^${name}:\\s*(.*)$`, 'mi'))?.[1]?.trim() ?? ''
            return { subject: field('Subject') || '(no subject)', from: field('From').replace(/<.*>/, '').replace(/"/g, '').trim(), date: field('Date'), raw }
          })
          if (gone) return
          setBox(heads)
          if (!heads.length) setState('There are no messages in this mailbox.')
          return
        }
        const read = await readEml(await file.arrayBuffer())
        if (!gone) { setLetter(read); setState('') }
      } catch (error) { if (!gone) setState(`This email could not be opened. ${addonProblem(error)}`) }
    })()
    return () => { gone = true }
  }, [file, ext])
  useEffect(() => {
    if (!box[shown]) return
    let gone = false
    void readEml(box[shown].raw).then(read => { if (!gone) { setLetter(read); setState(''); setRemote(false) } }).catch(error => setState(addonProblem(error)))
    return () => { gone = true }
  }, [box, shown])
  // The message's own look, with nothing run and, until asked, nothing fetched from the web (as mail apps do).
  const policy = `default-src 'none'; img-src data: blob:${remote ? ' https: http:' : ''}; style-src 'unsafe-inline' data: blob:${remote ? ' https:' : ''}; font-src data: blob:`
  const page = letter && (letter.html
    ? `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>body{margin:0;padding:20px;font:15px/1.5 system-ui,sans-serif;color:#222;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${letter.html}</body></html>`
    : `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:20px;font:15px/1.55 system-ui,sans-serif;color:#222;background:#fff;white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body>${escapeHtml(letter.text)}</body></html>`)
  const hasRemote = !!letter?.html && /src=["']?https?:/i.test(letter.html)
  const wire = (frame: HTMLIFrameElement) => {
    frame.contentDocument?.addEventListener('click', e => { const a = (e.target as HTMLElement).closest('a[href]'); if (a) { e.preventDefault(); openLink(a.getAttribute('href')!) } })
  }
  const sender = letter ? letter.from.replace(/\s*<.*>/, '') || letter.from : ''
  const [source, setSource] = useState(false)
  // A reply or a forward, written in the device's own mail app with the message quoted.
  const address = (list: string) => list.split(',').map(p => p.match(/<(.+)>/)?.[1] ?? p.trim()).filter(a => a.includes('@'))
  const quoted = (l: Letter) => `\n\n\nOn ${l.date}, ${sender} wrote:\n` + l.text.trim().split('\n').map(line => `> ${line}`).join('\n')
  const mail = (to: string[], cc: string[], subject: string, body: string) =>
    void openOutside(`mailto:${to.map(encodeURIComponent).join(',')}?${new URLSearchParams({ ...(cc.length ? { cc: cc.join(',') } : {}), subject, body: body.slice(0, 1800) }).toString().replace(/\+/g, '%20')}`)
  const reply = (all: boolean) => letter && mail(address(letter.from), all ? [...address(letter.to), ...address(letter.cc)] : [], /^re:/i.test(letter.subject) ? letter.subject : `Re: ${letter.subject}`, quoted(letter))
  const forward = () => letter && mail([], [], /^fwd?:/i.test(letter.subject) ? letter.subject : `Fwd: ${letter.subject}`, `\n\n---------- Forwarded message ----------\nFrom: ${letter.from}\nDate: ${letter.date}\nSubject: ${letter.subject}\nTo: ${letter.to}\n\n${letter.text.trim()}`)
  const saveAll = async () => { for (const a of letter?.attachments ?? []) await saveCopy(a) }
  const message = letter && (
    <div className="mail">
      <header className="mail-head">
        <h2>{letter.subject || '(no subject)'}</h2>
        <div className="mail-who">
          <span className="mail-avatar">{(sender.replace(/[^\p{L}]/gu, '')[0] ?? '?').toUpperCase()}</span>
          <div className="mail-names"><b>{sender}</b>{letter.from.match(/<(.+)>/)?.[1] && <small>{letter.from.match(/<(.+)>/)![1]}</small>}
            <small>To {letter.to || '—'}{letter.cc ? ` · Cc ${letter.cc}` : ''}</small></div>
          <time>{letter.date}</time>
        </div>
        {letter.attachments.length > 0 && <div className="mail-files">{letter.attachments.map((a, i) =>
          <button key={i} title="Open in Sidepage" onClick={() => openInSidepage(a)}><Paperclip size={14} /><span>{a.name}</span><small>{sizeOf(a.size)}</small></button>)}</div>}
        <div className="mail-actions">
          <button onClick={() => reply(false)}><Reply size={15} />Reply</button>
          {(letter.cc || letter.to.includes(',')) && <button onClick={() => reply(true)}><ReplyAll size={15} />Reply to all</button>}
          <button onClick={forward}><Forward size={15} />Forward</button>
          {letter.attachments.length > 1 && <button onClick={() => void saveAll()}><Download size={15} />Save {letter.attachments.length} attachments</button>}
          {letter.raw && <button className={source ? 'on' : ''} onClick={() => setSource(!source)}><Code2 size={15} />{source ? 'The message' : 'As it was sent'}</button>}
        </div>
        {hasRemote && !remote && <button className="mail-remote" onClick={() => setRemote(true)}><Eye size={14} /> Pictures from the web are held back. Show them</button>}
      </header>
      {source && letter.raw ? <pre className="any-text mail-source">{letter.raw.slice(0, 200000)}</pre> : <iframe key={`${shown}-${remote}`} className="mail-body" title={letter.subject} sandbox="allow-same-origin" srcDoc={page!} onLoad={e => wire(e.currentTarget)} />}
    </div>
  )
  return (
    <Frame state={letter ? '' : state} bar={<>
      <span className="file-facts"><Mail size={15} /><b>{box.length ? baseName(file.name) : 'Email'}</b><span>{box.length > 0 ? `${box.length.toLocaleString()} messages` : letter?.attachments.length ? `${letter.attachments.length} attached` : sizeOf(file.size)}</span></span>
      <span className="grow" />
      {letter && <Tool quiet icon={StickyNote} label="Put in notes" onClick={() => sendQuote({ text: `${letter.subject}\n\n${letter.text.trim().slice(0, 4000)}`, source: `${sender} · ${letter.date}`, book: file.name })} />}
      {box.length > 0 && <Tool quiet icon={ListTree} label="Messages" on={open} onClick={() => setOpen(!open)} />}
    </>}>
      {box.length ? <WithAside>
        <div className="aside-main">{message}</div>
        <Aside id="mbox" start title="Messages" open={open} onClose={() => setOpen(false)}>
          <ul className="aside-list mail-list">{box.map((m, i) => <li key={i}><button className={i === shown ? 'on' : ''} onClick={() => setShown(i)}>
            <span className="row-main"><b>{m.from}</b><span>{m.subject}</span></span><small>{m.date.replace(/\s\d\d:\d\d.*$/, '').replace(/^\w+,\s*/, '')}</small></button></li>)}</ul>
        </Aside>
      </WithAside> : message}
    </Frame>
  )
}

// ── Fonts: TrueType, OpenType, WOFF and WOFF2, shown as a font book shows them; details by opentype.js (MIT) ──
const PANGRAMS = ['The quick brown fox jumps over the lazy dog', 'Sphinx of black quartz, judge my vow']
export function FontView({ file }: { file: File }) {
  const [state, setState] = useState('Opening the font…')
  const [family, setFamily] = useState('')
  const [facts, setFacts] = useState<[string, string][]>([])
  const [glyphs, setGlyphs] = useState<string[]>([])
  const [sample, setSample] = useState(PANGRAMS[0])
  const [size, setSize] = useState(56)
  const [open, setOpen] = useAsideOpen('font', true)
  useEffect(() => {
    let gone = false, face: FontFace | null = null
    void (async () => {
      try {
        const bytes = await file.arrayBuffer()
        const name = `sidepage-font-${Math.random().toString(36).slice(2)}`
        face = new FontFace(name, bytes)
        await face.load()
        document.fonts.add(face)
        if (gone) return
        setFamily(name)
        setState('')
        // The names and the letters it holds (opentype.js reads all but WOFF2 and collections).
        const ext = extensionOf(file.name)
        if (ext !== 'woff2' && new Uint8Array(bytes)[0] !== 0x74) {
          const opentype = await addon<Anything>(fromNpm('opentype.js@1.3.4'))
          const font = (opentype.parse ?? opentype.default.parse)(bytes)
          const n = font.names ?? {}
          const en = (key: string): string => n[key]?.en ?? (Object.values(n[key] ?? {})[0] as string | undefined) ?? ''
          setFacts(([['Family', en('fontFamily')], ['Style', en('fontSubfamily')], ['Version', en('version')], ['Designer', en('designer')], ['Maker', en('manufacturer')],
            ['Letters', String(font.numGlyphs ?? '')], ['Licence', en('license')], ['Copyright', en('copyright')]] as [string, string][]).filter(([, v]) => v))
          const found: string[] = []
          for (let i = 0; i < font.glyphs.length && found.length < 800; i++) { const g = font.glyphs.get(i); if (g.unicode && g.unicode > 32) found.push(String.fromCodePoint(g.unicode)) }
          if (!gone) setGlyphs(found)
        } else setGlyphs([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&@?!%€£$()[]{}.,;:\'"'])
      } catch (error) { if (!gone) setState(`This font could not be opened. ${addonProblem(error)}`) }
    })()
    return () => { gone = true; if (face) document.fonts.delete(face) }
  }, [file])
  const title = facts.find(([k]) => k === 'Family')?.[1] ?? baseName(file.name)
  const style = facts.find(([k]) => k === 'Style')?.[1]
  return (
    <Frame state={state} bar={family ? <>
      <span className="file-facts"><Type size={15} /><b>{title}</b>{style && <span>{style}</span>}</span>
      <span className="grow" />
      <input className="font-size" type="range" min={12} max={160} value={size} aria-label="Size" onChange={e => setSize(+e.target.value)} />
      <span className="viewer-pos">{size} px</span>
      <Tool quiet icon={ListTree} label="Details" on={open} onClick={() => setOpen(!open)} />
    </> : undefined}>
      {family && <WithAside>
        <div className="aside-main font-book" style={{ fontFamily: `"${family}", system-ui` }}>
          <div className="font-hero"><span>Aa</span><small>{title}{style ? ` · ${style}` : ''}</small></div>
          <input className="font-sample" style={{ fontSize: size }} value={sample} onChange={e => setSample(e.target.value)} aria-label="Sample text" />
          <div className="font-ladder">{[72, 48, 32, 24, 18, 14].map(px => <p key={px} style={{ fontSize: px }}><small>{px}</small><span>{sample || PANGRAMS[1]}</span></p>)}</div>
          <div className="font-glyphs">{glyphs.map((g, i) => <span key={i} role="button" tabIndex={0} title={`U+${g.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')} · click to copy`} onClick={() => void navigator.clipboard?.writeText(g)}>{g}</span>)}</div>
        </div>
        <Aside id="font" title="Font details" open={open} onClose={() => setOpen(false)}>
          <dl className="facts-list">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}<div><dt>File</dt><dd>{file.name} · {sizeOf(file.size)}</dd></div></dl>
          <p className="aside-note">Type into the large line to see your own words.</p>
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Pictures from phones, cameras and design tools ──
// HEIC/HEIF by libheif-js (LGPL-3.0), Photoshop by ag-psd (MIT) with its layers, TIFF by UTIF.js (MIT), Targa by
// tga-js (MIT), JPEG XL by jSquash (Apache-2.0), camera RAW by the full-size preview every camera writes into it,
// icons by the browser, and Netpbm by a few lines here.
const RAW = ['dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef', 'srw', '3fr', 'ari', 'crw', 'dcr', 'erf', 'fff', 'iiq', 'kdc', 'mef', 'mos', 'mrw', 'rwl', 'sr2', 'srf', 'x3f']
// Pictures read by ImageMagick (magick-wasm, Apache-2.0), fetched the first time (about 16 MB): by the format each
// ending names, as some of them carry no mark of their own to be known by.
const MAGICK: Record<string, string> = {
  pcx: 'PCX', dcx: 'DCX', xbm: 'XBM', xpm: 'XPM', dds: 'DDS', exr: 'EXR', hdr: 'HDR', qoi: 'QOI', jp2: 'JP2', j2k: 'J2K', jpf: 'JP2', jpx: 'JP2',
  sgi: 'SGI', ras: 'RAS', wbmp: 'WBMP', pict: 'PICT', pct: 'PICT', fits: 'FITS', fts: 'FITS', mng: 'MNG', pfm: 'PFM', pam: 'PAM', dpx: 'DPX',
  cin: 'CIN', miff: 'MIFF', xcf: 'XCF',
  psb: 'PSB', dib: 'BMP', mpo: 'JPEG', insp: 'JPEG', jps: 'JPEG', jfi: 'JPEG', jif: 'JPEG', j2c: 'J2C', jpc: 'JPC', jpm: 'JPM', jng: 'JNG', rle: 'RLE', hrz: 'HRZ', g3: 'G3', fax: 'FAX', cal: 'CAL', cals: 'CALS',
  sun: 'SUN', farbfeld: 'FARBFELD', ff: 'FF', fl32: 'FL32', aai: 'AAI', art: 'ART', avs: 'AVS', mtv: 'MTV', otb: 'OTB', palm: 'PALM', pcd: 'PCD', pcds: 'PCDS', pgx: 'PGX', phm: 'PHM', picon: 'PICON', pix: 'PIX', ptif: 'PTIF',
  rgf: 'RGF', rla: 'RLA', sixel: 'SIXEL', six: 'SIX', tim: 'TIM', tm2: 'TM2', vda: 'VDA', vst: 'VST', icb: 'ICB', vicar: 'VICAR', viff: 'VIFF', xv: 'XV', vips: 'VIPS', wpg: 'WPG',
  icn: 'ICN', ipl: 'IPL', heics: 'HEIC', hif: 'HEIC',
}
type Magick = { initializeImageMagick(wasm: URL): Promise<void>; ImageMagick: { read(data: Uint8Array, format: string, then: (image: { width: number; height: number; write(format: string, done: (data: Uint8Array) => void): void }) => void): void }; MagickFormat: Record<string, string> }
let magick: Promise<Magick> | null = null
const MAGICK_WASM = '@imagemagick/magick-wasm@0.0.47'
async function viaMagick(bytes: Uint8Array, format: string): Promise<{ blob: Blob; width: number; height: number }> {
  magick ??= (async () => {
    const m = await addon<Magick>(fromNpm(MAGICK_WASM))
    await m.initializeImageMagick(new URL(fromNpm(MAGICK_WASM, 'dist/x86/magick.wasm')))
    keepEngine('imagemagick')
    return m
  })()
  magick.catch(() => { magick = null })
  const m = await magick
  return new Promise((resolve, reject) => {
    try {
      m.ImageMagick.read(bytes, format, image => image.write(m.MagickFormat.Png, data => resolve({ blob: new Blob([data.slice() as BlobPart], { type: 'image/png' }), width: image.width, height: image.height })))
    } catch (error) { reject(error) }
  })
}
const canvasOf = (width: number, height: number, rgba?: Uint8ClampedArray) => {
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  if (rgba) canvas.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return canvas
}
// The largest JPEG inside a camera's RAW file: the picture as the camera itself showed it.
function rawPreview(bytes: Uint8Array): Blob | null {
  let best: [number, number] | null = null
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] !== 0xff || bytes[i + 1] !== 0xd8 || bytes[i + 2] !== 0xff) continue
    let end = -1
    for (let j = i + 4; j < bytes.length - 1; j++) {
      if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) { end = j + 2; if (j + 3 >= bytes.length || bytes[j + 2] !== 0x00) break }
    }
    if (end > 0 && (!best || end - i > best[1] - best[0])) best = [i, end]
    if (end > 0) i = end - 1
  }
  return best && best[1] - best[0] > 20000 ? new Blob([bytes.subarray(best[0], best[1]) as BlobPart], { type: 'image/jpeg' }) : null
}
function netpbm(bytes: Uint8Array) {
  const all = new TextDecoder('latin1').decode(bytes)
  const head = all.replace(/#[^\n]*\n/g, '\n').match(/^P([1-6])\s+(\d+)\s+(\d+)\s+(?:(\d+)\s)?/)
  if (!head) throw new Error('This picture is damaged.')
  const [whole, kind, w, h, max = '1'] = head
  const width = +w, height = +h, top = +max || 1, binary = +kind >= 4, colour = kind === '3' || kind === '6'
  const out = new Uint8ClampedArray(width * height * 4)
  const raw = bytes.subarray(bytes.length - (kind === '4' ? Math.ceil(width / 8) * height : width * height * (colour ? 3 : 1)))
  const values = binary ? [] : all.replace(/#[^\n]*\n/g, '\n').slice(whole.length).trim().split(/\s+/).map(Number)
  for (let p = 0; p < width * height; p++) {
    let r: number, g: number, b: number
    if (kind === '4') { const bit = (raw[Math.floor(p / width) * Math.ceil(width / 8) + Math.floor((p % width) / 8)] >> (7 - ((p % width) % 8))) & 1; r = g = b = bit ? 0 : 255 }
    else if (kind === '1') { r = g = b = values[p] ? 0 : 255 }
    else if (colour) { const at = p * 3; const src = binary ? raw : values; r = src[at] * 255 / top; g = src[at + 1] * 255 / top; b = src[at + 2] * 255 / top }
    else { r = g = b = (binary ? raw[p] : values[p]) * 255 / top }
    out[p * 4] = r; out[p * 4 + 1] = g; out[p * 4 + 2] = b; out[p * 4 + 3] = 255
  }
  return canvasOf(width, height, out)
}
// Seattle FilmWorks' photos on disk (.sfw): a JPEG with its markers renamed and its standard tables left out. Both are put
// back here.
const FILM_MARKS: Record<number, number> = { 0xc8: 0xd8, 0xd0: 0xe0, 0xcb: 0xdb, 0xa0: 0xc0, 0xa4: 0xc4, 0xca: 0xda, 0xc9: 0xd9 }
function filmWorks(bytes: Uint8Array): Blob {
  const b = bytes.slice()
  const find = (from: number, ...marks: number[]) => { for (let i = from; i < b.length - marks.length + 1; i++) if (marks.every((m, k) => b[i + k] === m)) return i; return -1 }
  const rename = (i: number) => { b[i + 1] = FILM_MARKS[b[i + 1]] ?? b[i + 1] }
  const start = find(0, 0xff, 0xc8, 0xff, 0xd0)
  if (start < 0) throw new Error('This picture is damaged.')
  rename(start)
  b.set([0x4a, 0x46, 0x49, 0x46, 0, 1, 0], start + 6)
  let at = start + 2
  while (at + 4 < b.length) { rename(at); if (b[at + 1] === 0xda) break; at += ((b[at + 2] << 8) | b[at + 3]) + 2 }
  const end = find(at, 0xff, 0xc9)
  if (end < 0) throw new Error('This picture is damaged.')
  rename(end)
  return new Blob([b.subarray(start, at), huffman(), b.subarray(at, end + 2)] as BlobPart[], { type: 'image/jpeg' })
}
// The tables every JPEG may share (its standard's own, Annex K): how many codes of each length, then what each stands for.
function huffman(): Uint8Array {
  const row = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const read = (text: string) => text.match(/../g)!.map(h => parseInt(h, 16))
  const bright = read('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa')
  const colour = read('0001020311040521310612415107617113223281081442 91a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa'.replace(/ /g, ''))
  const tables: [number, number[], number[]][] = [
    [0x00, [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], row(0, 11)], [0x10, [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], bright],
    [0x01, [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], row(0, 11)], [0x11, [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], colour],
  ]
  const body = tables.flatMap(([name, lengths, codes]) => [name, ...lengths, ...codes])
  return new Uint8Array([0xff, 0xc4, (body.length + 2) >> 8, (body.length + 2) & 255, ...body])
}
type Decoded = { canvas?: HTMLCanvasElement; blob?: Blob; layers?: { name: string; canvas?: HTMLCanvasElement; hidden: boolean }[]; facts: [string, string][] }
export async function decodePicture(file: File): Promise<Decoded> {
  const ext = extensionOf(file.name)
  const bytes = new Uint8Array(await file.arrayBuffer())
  // Painting and design apps keep a finished picture in their zip: Krita and OpenRaster the whole merged picture
  // (OpenRaster each layer too), Procreate and Sketch a preview.
  if (['kra', 'ora', 'procreate', 'sketch'].includes(ext)) {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(bytes)
    const pick = (...names: (string | RegExp)[]) => { for (const n of names) { const f = typeof n === 'string' ? zip.file(n) : zip.file(n)[0]; if (f) return f } return null }
    const whole = pick('mergedimage.png', 'Thumbnails/thumbnail.png', 'QuickLook/Thumbnail.png', 'previews/preview.png', /preview\.png$/i, /thumbnail\.png$/i)
    if (!whole) throw new Error('This file keeps no finished picture to show.')
    const blob = new Blob([await whole.async('uint8array') as BlobPart], { type: 'image/png' })
    const facts: [string, string][] = [['Made with', { kra: 'Krita', ora: 'OpenRaster (Krita, GIMP, MyPaint)', procreate: 'Procreate (its preview)', sketch: 'Sketch (its preview)' }[ext]!]]
    const stack = ext === 'ora' ? zip.file('stack.xml') : null
    if (!stack) return { blob, facts }
    const doc = new DOMParser().parseFromString(await stack.async('string'), 'application/xml')
    const layers = await Promise.all([...doc.getElementsByTagName('layer')].map(async layer => {
      const src = zip.file(layer.getAttribute('src') ?? '')
      const image = src ? await createImageBitmap(new Blob([await src.async('uint8array') as BlobPart], { type: 'image/png' })) : null
      const canvas = image ? canvasOf(image.width, image.height) : undefined
      if (image && canvas) canvas.getContext('2d')!.drawImage(image, 0, 0)
      return { name: layer.getAttribute('name') ?? 'Layer', canvas, hidden: layer.getAttribute('visibility') === 'hidden' }
    }))
    return { blob, facts, layers }
  }
  // Mac icons (.icns): the largest picture inside, most kept as PNG.
  if (ext === 'icns') {
    const v = new globalThis.DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let best: Uint8Array | null = null, older: Uint8Array | null = null
    let plain = { side: 0, colours: new Uint8Array() as Uint8Array, masks: new Map<number, Uint8Array>() }
    for (let at = 8; at + 8 <= bytes.length;) {
      const length = v.getUint32(at + 4)
      if (length < 8) break
      const data = bytes.subarray(at + 8, at + length)
      if (data[0] === 0x89 && data[1] === 0x50 && (!best || data.length > best.length)) best = data
      if (((data[4] === 0x6a && data[5] === 0x50) || (data[0] === 0xff && data[1] === 0x4f)) && (!older || data.length > older.length)) older = data
      // Older still: red, then green, then blue, each with its repeats counted, and how solid it is in a part of its own.
      const kind = new TextDecoder('latin1').decode(bytes.subarray(at, at + 4)), side = ({ is32: 16, il32: 32, ih32: 48, it32: 128 } as Record<string, number>)[kind]
      if (side && side > plain.side) plain = { ...plain, side, colours: kind === 'it32' ? data.subarray(4) : data }
      const mask = ({ s8mk: 16, l8mk: 32, h8mk: 48, t8mk: 128 } as Record<string, number>)[kind]
      if (mask) plain.masks.set(mask, data)
      at += length
    }
    if (!best && older) { const found = await viaMagick(older as Uint8Array, (older as Uint8Array)[0] === 0xff ? 'J2K' : 'JP2'); return { blob: found.blob, facts: [['Size', `${found.width} × ${found.height}`]] } }
    if (!best && plain.side) {
      const { side, colours, masks } = plain, count = side * side, rgba = new Uint8ClampedArray(count * 4), solid = masks.get(side)
      let from = 0
      for (let channel = 0; channel < 3; channel++) for (let n = 0; n < count && from < colours.length;) {
        const c = colours[from++]
        if (c < 128) for (let k = 0; k <= c && n < count; k++) rgba[n++ * 4 + channel] = colours[from++]
        else { for (let k = 0; k < c - 125 && n < count; k++) rgba[n++ * 4 + channel] = colours[from]; from++ }
      }
      for (let n = 0; n < count; n++) rgba[n * 4 + 3] = solid ? solid[n] : 255
      const blob = await new Promise<Blob>(done => canvasOf(side, side, rgba).toBlob(b => done(b!), 'image/png'))
      return { blob, facts: [['Size', `${side} × ${side}`]] }
    }
    if (!best) throw new Error('This icon keeps its pictures in an older form not shown here.')
    return { blob: new Blob([best.slice() as BlobPart], { type: 'image/png' }), facts: [] }
  }
  // Each picture is read by the cheapest reader there is. First the device's own: Safari (Sidepage on Mac, iPhone and
  // iPad) reads HEIC, TIFF and JPEG XL itself, so nothing is fetched there.
  if (['heic', 'heif', 'tif', 'tiff', 'jxl'].includes(ext)) {
    const own = await createImageBitmap(file).catch(() => null)
    if (own) { const facts: [string, string][] = [['Size', `${own.width} × ${own.height}`]]; own.close(); return { blob: file, facts } }
  }
  // Then an engine this device already has: ImageMagick, once fetched for a rarer kind, reads these too, so no second
  // engine is fetched (and none more is held in memory).
  const SHARED: Record<string, string> = { heic: 'HEIC', heif: 'HEIC', tif: 'TIFF', tiff: 'TIFF', jxl: 'JXL', tga: 'TGA' }
  if (SHARED[ext] && engineKept('imagemagick')) {
    const found = await viaMagick(bytes, SHARED[ext]).catch(() => null)
    if (found) return { blob: found.blob, facts: [['Size', `${found.width} × ${found.height}`]] }
  }
  // Otherwise the small engine made for the kind (a few kilobytes for TIFF and Targa, half a megabyte for HEIC).
  if (ext === 'heic' || ext === 'heif') {
    const m = await addon<Anything>('https://cdn.jsdelivr.net/npm/libheif-js@1.23.7/libheif-wasm/libheif-bundle.mjs')
    let lib = m.default ?? m
    if (typeof lib === 'function') lib = await lib()
    const images = new lib.HeifDecoder().decode(bytes)
    if (!images.length) throw new Error('No picture was found in this file.')
    const image = images[0], width = image.get_width(), height = image.get_height()
    const canvas = canvasOf(width, height)
    const data = canvas.getContext('2d')!.createImageData(width, height)
    await new Promise<void>((resolve, reject) => image.display(data, (shown: unknown) => shown ? resolve() : reject(new Error('This picture could not be drawn.'))))
    canvas.getContext('2d')!.putImageData(data, 0, 0)
    return { canvas, facts: [['Size', `${width} × ${height}`], ...(images.length > 1 ? [['Pictures inside', String(images.length)] as [string, string]] : [])] }
  }
  if (ext === 'psd') {
    const psd = await addon<Anything>(fromNpm('ag-psd@34.2.6'))
    const doc = psd.readPsd(bytes.buffer, { skipThumbnail: true })
    const layers: { name: string; canvas?: HTMLCanvasElement; hidden: boolean }[] = []
    const walk = (list: Anything[] = []) => list.forEach(layer => { if (layer.children) walk(layer.children); else layers.push({ name: layer.name ?? 'Layer', canvas: layer.canvas, hidden: !!layer.hidden }) })
    walk(doc.children)
    return { canvas: doc.canvas, layers: layers.reverse(), facts: [['Size', `${doc.width} × ${doc.height}`], ['Layers', String(layers.length)], ['Colour', ['Bitmap', 'Grey', 'Indexed', 'RGB', 'CMYK'][doc.colorMode] ?? '']] }
  }
  if (ext === 'tif' || ext === 'tiff') {
    const m = await addon<Anything>(fromNpm('utif@3.1.0'))
    const UTIF = m.default ?? m
    const pages = UTIF.decode(bytes.buffer)
    UTIF.decodeImage(bytes.buffer, pages[0])
    const rgba = new Uint8ClampedArray(UTIF.toRGBA8(pages[0]))
    return { canvas: canvasOf(pages[0].width, pages[0].height, rgba), facts: [['Size', `${pages[0].width} × ${pages[0].height}`], ...(pages.length > 1 ? [['Pages', String(pages.length)] as [string, string]] : [])] }
  }
  if (ext === 'tga') {
    const m = await addon<Anything>(fromNpm('tga-js@1.1.1'))
    const tga = new (m.default ?? m)()
    tga.load(bytes)
    return { canvas: tga.getCanvas(), facts: [['Size', `${tga.header.width} × ${tga.header.height}`]] }
  }
  if (ext === 'jxl') {
    const m = await addon<Anything>(fromNpm('@jsquash/jxl@1.3.0'))
    const data = await (m.decode ?? m.default.decode)(bytes.buffer)
    return { canvas: canvasOf(data.width, data.height, data.data), facts: [['Size', `${data.width} × ${data.height}`]] }
  }
  if (ext === 'sfw') {
    // Kept with its last row first: drawn the right way up.
    const upsideDown = await createImageBitmap(filmWorks(bytes))
    const canvas = canvasOf(upsideDown.width, upsideDown.height), draw = canvas.getContext('2d')!
    draw.translate(0, canvas.height); draw.scale(1, -1); draw.drawImage(upsideDown, 0, 0)
    return { canvas, facts: [['Made with', 'Seattle FilmWorks'], ['Size', `${canvas.width} × ${canvas.height}`]] }
  }
  if (ext === 'aseprite') {
    const { readAseprite } = await import('../lib/aseprite')
    const art = await readAseprite(bytes)
    return { canvas: canvasOf(art.width, art.height, art.rgba), facts: [['Made with', 'Aseprite'], ['Size', `${art.width} × ${art.height}`], ['Frames', `${art.frames}`], ['Layers', `${art.layers}`], ['Colours', art.mode]] }
  }
  if (MAGICK[ext]) {
    const found = await viaMagick(bytes, MAGICK[ext])
    return { blob: found.blob, facts: [['Size', `${found.width} × ${found.height}`]] }
  }
  if (RAW.includes(ext)) {
    // Some cameras keep the shot itself as a JPEG of a kind no browser draws: that one is developed instead.
    const found = rawPreview(bytes)
    const blob = found && await createImageBitmap(found).then(b => { b.close(); return found }, () => null)
    if (!blob) throw new Error('This camera file holds no preview to show.')
    return { blob, facts: [['Shown', 'The camera’s own full-size preview']] }
  }
  if (['ppm', 'pgm', 'pbm', 'pnm'].includes(ext)) { const canvas = netpbm(bytes); return { canvas, facts: [['Size', `${canvas.width} × ${canvas.height}`]] } }
  return { blob: file, facts: [] }
}
const blobOf = (canvas: HTMLCanvasElement) => new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!), 'image/png'))

// Pictures with layers (Photoshop) keep their own view with the layers beside them; any other picture, once decoded,
// is shown by the picture viewer with all its tools (crop, adjust, read text, take the background away…), under its
// own name so its notes stay its own.
const FullPicture = lazy(() => import('./ImageView'))
const DevelopRaw = lazy(() => import('./ReaderViews').then(m => ({ default: m.RawView })))
export function PictureView({ file }: { file: File }) {
  const [plain, setPlain] = useState<File | null>(null)
  // Camera RAW: the camera's own picture first, developed on the device when asked (or at once if it keeps none).
  const [raw, setRaw] = useState<{ preview: File | null } | null>(null)
  const [state, setState] = useState('Opening the picture…')
  const [url, setUrl] = useState('')
  const [whole, setWhole] = useState('')
  const [facts, setFacts] = useState<[string, string][]>([])
  const [layers, setLayers] = useState<{ name: string; url: string; hidden: boolean }[]>([])
  const [fit, setFit] = useState(true)
  const [turn, setTurn] = useState(0)
  const [open, setOpen] = useAsideOpen('picture', false)
  useEffect(() => {
    let gone = false
    const made: string[] = []
    const keep = (blob: Blob) => { const u = URL.createObjectURL(blob); made.push(u); return u }
    setRaw(null); setPlain(null)
    const isRaw = RAW.includes(extensionOf(file.name))
    void decodePicture(file).then(async found => {
      if (gone) return
      if (isRaw && found.blob) { setRaw({ preview: new File([found.blob], file.name, { type: found.blob.type || 'image/jpeg' }) }); return }
      const picture = found.blob ?? await blobOf(found.canvas!)
      if (!found.layers?.length) { setPlain(new File([picture], file.name, { type: picture.type || 'image/png' })); return }
      const shown = keep(picture)
      setUrl(shown); setWhole(shown)
      setFacts([...found.facts, ['File', `${extensionOf(file.name).toUpperCase()} · ${sizeOf(file.size)}`]])
      if (found.layers?.length) setLayers(await Promise.all(found.layers.filter(l => l.canvas).map(async l => ({ name: l.name, hidden: l.hidden, url: keep(await blobOf(l.canvas!)) }))))
      setState('')
    }).catch(error => { if (gone) return; if (isRaw) setRaw({ preview: null }); else setState(`This picture could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made.forEach(u => URL.revokeObjectURL(u)) }
  }, [file])
  const toNotes = async () => {
    const blob = await (await fetch(url)).blob()
    const image = await new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.readAsDataURL(blob) })
    sendClip({ image, source: baseName(file.name), book: file.name, place: '' })
  }
  // The picture as shown, turned as it is.
  const turned = async () => {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob())
    const side = turn % 180 !== 0
    const c = canvasOf(side ? bitmap.height : bitmap.width, side ? bitmap.width : bitmap.height)
    const ctx = c.getContext('2d')!
    ctx.translate(c.width / 2, c.height / 2); ctx.rotate(turn * Math.PI / 180); ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
    return blobOf(c)
  }
  const copyPicture = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await turned() })]) } catch { /* no picture clipboard here */ } }
  const savePng = async () => {
    const png = await turned()
    await saveFileAs(`${baseName(file.name)}.png`, new Uint8Array(await png.arrayBuffer()))
  }
  if (raw) return <Suspense fallback={null}><DevelopRaw file={file} preview={raw.preview} /></Suspense>
  if (plain) return <Suspense fallback={null}><FullPicture file={plain} original={file} /></Suspense>
  return (
    <Frame state={state} bar={url ? <>
      <span className="file-facts"><ImageIcon size={15} /><b>{baseName(file.name)}</b><span>{facts[0]?.[1]}</span></span>
      <span className="grow" />
      <Tool quiet icon={Eye} label={fit ? 'Actual size' : 'Fit to the window'} onClick={() => setFit(!fit)} />
      <Spill>
        <Tool quiet icon={RotateCw} label="Turn" hint="Turn the picture a quarter" onClick={() => setTurn((turn + 90) % 360)} />
        <Tool quiet icon={Copy} label="Copy" hint="Copy the picture, to paste anywhere" onClick={() => void copyPicture()} />
      </Spill>
      <Tool quiet icon={StickyNote} label="Picture into notes" onClick={() => void toNotes()} />
      <Tool quiet icon={Download} label="Save as PNG" onClick={() => void savePng()} />
      <Tool quiet icon={layers.length ? Layers : ListTree} label={layers.length ? 'Layers' : 'Details'} on={open} onClick={() => setOpen(!open)} />
    </> : undefined}>
      {url && <WithAside>
        <div className={`aside-main picture-stage${fit ? ' fit' : ''}`}><img src={url} alt={baseName(file.name)} style={{ transform: turn ? `rotate(${turn}deg)` : undefined }} onDoubleClick={() => setFit(!fit)} /></div>
        <Aside id="picture" title={layers.length ? 'Layers' : 'Details'} open={open} onClose={() => setOpen(false)}>
          <dl className="facts-list">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {layers.length > 0 && <ul className="aside-list layer-list">
            <li><button className={url === whole ? 'on' : ''} onClick={() => setUrl(whole)}><img src={whole} alt="" /><span className="row-main">The whole picture</span></button></li>
            {layers.map((layer, i) => <li key={i}><button className={url === layer.url ? 'on' : ''} onClick={() => setUrl(layer.url)}><img src={layer.url} alt="" /><span className="row-main">{layer.name}</span>{layer.hidden && <small>hidden</small>}</button></li>)}
          </ul>}
        </Aside>
      </WithAside>}
    </Frame>
  )
}

// ── Data to ask about: Parquet and JSON lines, as a table with SQL over it (DuckDB) ──
export function DataView({ file }: { file: File }) {
  useEffect(() => { tellPlace({ book: file.name, place: '' }) }, [file])
  return (
    <Frame state="" bar={<span className="file-facts"><Hash size={15} /><b>{baseName(file.name)}</b><span>{extensionOf(file.name).toUpperCase()} · {sizeOf(file.size)}</span></span>}>
      <div className="data-main"><SqlPane source={{ name: file.name, file }} /></div>
    </Frame>
  )
}

// ── Any other file: what it is, and what is in it, as text or as bytes ──
const SIGNATURES: [number[] | string, string][] = [
  [[0x7f, 0x45, 0x4c, 0x46], 'A program for Linux (ELF)'], ['MZ', 'A program for Windows'], [[0xcf, 0xfa, 0xed, 0xfe], 'A program for macOS'],
  [[0xca, 0xfe, 0xba, 0xbe], 'A program for macOS, or Java code'], ['SQLite format 3', 'An SQLite database'], ['\u0000asm', 'WebAssembly'],
  ['OggS', 'Ogg audio or video'], ['fLaC', 'FLAC audio'], ['ID3', 'MP3 audio'], ['RIFF', 'A RIFF file (WAV audio or AVI video)'], ['%!PS', 'PostScript'],
  ['BEGIN:VCARD', 'A contact card (vCard)'], ['BEGIN:VCALENDAR', 'A calendar (iCalendar)'], ['-----BEGIN', 'A key or certificate'],
  [[0x1f, 0x8b], 'Gzip-compressed data'], ['8BPS', 'A Photoshop picture'], ['wOFF', 'A web font'], ['bplist', 'An Apple property list'],
]
const kindOfBytes = (head: Uint8Array) => {
  const latin = new TextDecoder('latin1').decode(head.subarray(0, 64))
  for (const [sign, name] of SIGNATURES) if (typeof sign === 'string' ? latin.startsWith(sign) : sign.every((b, i) => head[i] === b)) return name
  return null
}
const looksLikeText = (head: Uint8Array) => {
  if (!head.length) return true
  let odd = 0
  for (const b of head) { if (b === 0) return false; if (b < 9 || (b > 13 && b < 32)) odd++ }
  return odd / head.length < 0.02
}
export function FileView({ file }: { file: File }) {
  const [head, setHead] = useState<Uint8Array | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [hash, setHash] = useState('')
  const [rows, setRows] = useState(256)
  useEffect(() => {
    let gone = false
    void file.slice(0, 2 * 1024 * 1024).arrayBuffer().then(buffer => {
      if (gone) return
      const bytes = new Uint8Array(buffer)
      setHead(bytes)
      setText(looksLikeText(bytes.subarray(0, 8192)) ? new TextDecoder().decode(bytes) : null)
    })
    return () => { gone = true }
  }, [file])
  const checksum = async () => { setHash('Working it out…'); const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); setHash([...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')) }
  if (!head) return <Frame state="Opening…"><span /></Frame>
  const kind = kindOfBytes(head) ?? (text !== null ? 'Text' : 'Data')
  const ext = extensionOf(file.name)
  const hex = () => {
    const out: string[] = []
    for (let row = 0; row < Math.min(rows, Math.ceil(head.length / 16)); row++) {
      const part = head.subarray(row * 16, row * 16 + 16)
      out.push(`${(row * 16).toString(16).padStart(8, '0')}  ${[...part].map(b => b.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${[...part].map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '·').join('')}`)
    }
    return out.join('\n')
  }
  return (
    <Frame state="" bar={<>
      <span className="file-facts">{text !== null ? <FileText size={15} /> : <FileIcon size={15} />}<b>{file.name}</b><span>{kind} · {sizeOf(file.size)}</span></span>
      <span className="grow" />
      <Tool quiet icon={Hash} label="Checksum" hint="Work out the file's SHA-256 checksum, to check it is the file you meant" onClick={() => void checksum()} />
      <Tool quiet icon={Download} label="Save a copy" onClick={() => void saveCopy(file)} />
    </>}>
      <div className="any-file">
        <div className="any-card">
          <div className="any-icon">{ext ? ext.slice(0, 5).toUpperCase() : '?'}</div>
          <div>
            <h3>{baseName(file.name)}</h3>
            <p>{kind}{ext ? ` (.${ext})` : ''} · {sizeOf(file.size)}{file.lastModified ? ` · changed ${new Date(file.lastModified).toLocaleDateString(uiLocale())}` : ''}</p>
            {hash && <p className="any-hash">SHA-256 <code>{hash}</code></p>}
          </div>
        </div>
        {text !== null
          ? <pre className="any-text">{text}{file.size > head.length ? '\n\n…' : ''}</pre>
          : <><pre className="any-hex">{hex()}</pre>
            {rows * 16 < head.length && <button className="any-more" onClick={() => setRows(rows * 4)}>Show more</button>}</>}
      </div>
    </Frame>
  )
}

// ── Files locked with a password (age, .age): the password asked for, then the file opened as itself ──
export function LockedView({ file }: { file: File }) {
  const [password, setPassword] = useState('')
  const [state, setState] = useState('')
  const open = async () => {
    setState('Unlocking…')
    try {
      const { unlockFile } = await import('../lib/locked')
      openInSidepage(await unlockFile(file, password))
      setState('Unlocked: it opens in a tab of its own. Nothing unlocked is kept.')
    } catch (error) { setState(/passphrase|decrypt|identity|MAC|header/i.test(String(error)) ? 'That password does not open it.' : addonProblem(error)) }
  }
  return (
    <Frame state="">
      <form className="unlock" onSubmit={e => { e.preventDefault(); if (password) void open() }}>
        <Lock size={28} strokeWidth={1.5} />
        <p><b>{file.name.replace(/\.age$/i, '')}</b> is locked with a password.</p>
        <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" aria-label="Password" />
        <button type="submit" disabled={!password}>Unlock</button>
        {state && <p className="aside-note">{state}</p>}
      </form>
    </Frame>
  )
}
