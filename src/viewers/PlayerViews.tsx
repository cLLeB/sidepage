import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Expand, Mail, Music, Paperclip, Pause, Play, Repeat, Square, Volume2, VolumeX } from 'lucide-react'
import { Tool } from '../ui'
import { artOf, Transport } from './Transport'
import { Frame, sizeOf } from './MoreViews'
import { Aside, WithAside, useAsideOpen } from './Aside'
import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { baseName, saveFileAs } from '../lib/platform'
import type { Pst, PstFolder, PstMessage, PstSummary } from '../lib/pst'

// Flash (Ruffle), music from trackers (libopenmpt), PostScript and EPS (Ghostscript), and Outlook data files.

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const openInSidepage = (file: File) => window.dispatchEvent(new CustomEvent('sidepage:open-file', { detail: file }))
const CodeView = lazy(() => import('./CodeView'))
const PdfView = lazy(() => import('./PdfView'))

// ── Flash (.swf): played by Ruffle (MIT or Apache-2.0), Flash's open-source successor ──
const RUFFLE = fromNpm('@ruffle-rs/ruffle@0.8.0', '')
export function FlashView({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<Any>(null)
  const [state, setState] = useState('Fetching the Flash player…')
  const [playing, setPlaying] = useState(true)
  const [muted, setMuted] = useState(false)
  const [facts, setFacts] = useState('')
  // The movie at its own shape, and at most twice its size: no black bars, no blur.
  const [shape, setShape] = useState<Record<string, string | number>>({})
  useEffect(() => {
    let gone = false, element: HTMLElement | null = null
    void (async () => {
      const w = window as Any
      w.RufflePlayer = w.RufflePlayer || {}
      // Played as it is, with no splash, no menu of Ruffle's own, and no going off to other pages.
      w.RufflePlayer.config = { publicPath: RUFFLE, autoplay: 'on', unmuteOverlay: 'hidden', letterbox: 'on', contextMenu: 'off', splashScreen: false, warnOnUnsupportedContent: false, allowNetworking: 'internal', openUrlMode: 'deny' }
      await addonScript(`${RUFFLE}ruffle.js`)
      if (gone || !host.current) return
      element = w.RufflePlayer.newest().createPlayer() as HTMLElement
      element.className = 'flash-player'
      host.current.appendChild(element)
      const api = (element as Any).ruffle?.() ?? element
      player.current = api
      setState('Opening…')
      await api.load({ data: new Uint8Array(await file.arrayBuffer()) })
      if (gone) return
      const m = api.metadata
      if (m?.width && m?.height) setShape({ '--ratio': m.width / m.height, '--wide': `${m.width * 2}px` })
      if (m) setFacts(`${m.width} × ${m.height} · ${Math.round(m.frameRate)} frames a second · Flash ${m.swfVersion}`)
      setState('')
    })().catch(error => { if (!gone) setState(`This Flash file could not be played. ${addonProblem(error)}`) })
    return () => { gone = true; try { player.current?.pause?.(); player.current?.destroy?.() } catch { /* gone */ } element?.remove(); player.current = null }
  }, [file])
  const toggle = () => { const p = player.current; if (!p) return; if (playing) p.pause(); else p.play(); setPlaying(!playing) }
  const mute = () => { const p = player.current; if (!p) return; p.volume = muted ? 1 : 0; setMuted(!muted) }
  return (
    <Frame state={state} bar={!state && <>
      <Tool icon={playing ? Pause : Play} label={playing ? 'Pause' : 'Play'} onClick={toggle} />
      <Tool quiet icon={muted ? VolumeX : Volume2} label={muted ? 'Sound on' : 'Sound off'} onClick={mute} />
      <span className="file-facts"><span>{facts}</span></span>
      <span className="grow" />
      <Tool quiet icon={Expand} label="Full screen" onClick={() => player.current?.enterFullscreen?.()} />
    </>}>
      <div ref={host} className="flash-host" style={shape as React.CSSProperties} />
    </Frame>
  )
}

// ── Music from trackers (.mod, .xm, .s3m, .it and their many cousins): played by libopenmpt through chiptune3 (MIT) ──
const CHIPTUNE = fromNpm('chiptune3@0.8.10', 'chiptune3.js')
type Meta = { title?: string; artist?: string; type_long?: string; tracker?: string; message?: string; dur?: number; song?: { channels?: string[]; instruments?: string[]; samples?: string[] } }
export function TrackerView({ file }: { file: File }) {
  const [text, setText] = useState<boolean | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [state, setState] = useState('')
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [loop, setLoop] = useState(false)
  const [speed, setSpeed] = useState(1)
  const player = useRef<Any>(null)
  const bytes = useRef<ArrayBuffer | null>(null)
  // A Go module file (go.mod) and other text share the .mod ending: those open as text.
  useEffect(() => {
    void file.slice(0, 2048).arrayBuffer().then(b => { const head = new Uint8Array(b); setText(/^go\.mod$/i.test(file.name) || (head.length > 0 && head.every(c => c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127)))) })
  }, [file])
  useEffect(() => () => { try { player.current?.stop(); player.current?.context?.close() } catch { /* closed */ } player.current = null }, [file])
  const start = async () => {
    if (player.current) { player.current.togglePause(); setPlaying(!playing); return }
    setState('Fetching the player…')
    try {
      const { ChiptuneJsPlayer } = await addon<Any>(CHIPTUNE)
      const made = new ChiptuneJsPlayer({ repeatCount: loop ? -1 : 0 })
      player.current = made
      made.onMetadata((m: Meta) => setMeta(m))
      made.onProgress((p: { pos: number }) => setAt(p.pos))
      made.onEnded(() => { setPlaying(false); setAt(0); player.current = null })
      made.onError((e: { type: string }) => setState(`This music could not be played (${e.type}).`))
      bytes.current ??= await file.arrayBuffer()
      made.onInitialized(() => { made.play(bytes.current!.slice(0)); setPlaying(true); setState('') })
    } catch (error) { setState(addonProblem(error)) }
  }
  const stop = () => { player.current?.stop(); try { player.current?.context?.close() } catch { /* closed */ } player.current = null; setPlaying(false); setAt(0) }
  useEffect(() => { player.current?.setRepeatCount(loop ? -1 : 0) }, [loop])
  useEffect(() => { player.current?.setTempo(speed) }, [speed])
  if (text === null) return <Frame state="Opening…"><span /></Frame>
  if (text) return <Suspense fallback={null}><CodeView file={file} /></Suspense>
  const names = [...(meta?.song?.instruments ?? []), ...(meta?.song?.samples ?? [])].filter(n => n.trim())
  return (
    <Frame state={state} bar={<>
      <Tool quiet icon={Square} label="Stop" onClick={stop} />
      <Tool quiet icon={Repeat} label="Loop" on={loop} onClick={() => setLoop(!loop)} />
      <select className="small-pick" value={speed} onChange={e => setSpeed(Number(e.target.value))} aria-label="Speed">{[0.75, 1, 1.25, 1.5].map(v => <option key={v} value={v}>{v === 1 ? 'Speed' : `${v * 100}%`}</option>)}</select>
    </>}>
      <div className="media-host audio tracker">
        <div className="media-cover blank" style={artOf(meta?.title?.trim() || baseName(file.name))}><Music size={64} strokeWidth={1.5} aria-hidden /></div>
        <div className="tracker-title"><h2 className="media-title">{meta?.title?.trim() || baseName(file.name)}</h2>
          <p>{[meta?.artist, meta?.type_long, meta?.tracker].filter(Boolean).join(' · ') || 'Music from a tracker'}{meta?.song?.channels ? ` · ${meta.song.channels.length} channels` : ''}</p></div>
        <Transport at={at} length={meta?.dur ?? 0} playing={playing} onToggle={() => void start()} onSeek={to => { player.current?.setPos(to); setAt(to) }} />
        {meta?.message?.trim() && <pre className="tracker-message">{meta.message.trim()}</pre>}
        {/* Trackers' musicians wrote their greetings in the names of the instruments. */}
        {names.length > 0 && <ol className="tracker-names">{names.map((n, i) => <li key={i}>{n}</li>)}</ol>}
      </div>
    </Frame>
  )
}

// ── PostScript and EPS: made into a PDF on the device by Ghostscript (AGPL), in a worker, then shown with every PDF tool ──
const GHOSTSCRIPT = fromNpm('@jspawn/ghostscript-wasm@0.0.2', '')
const GS_WORKER = `onmessage = async e => {
  try {
    const m = await import('${GHOSTSCRIPT}gs.mjs')
    const gs = await m.default({ locateFile: f => '${GHOSTSCRIPT}' + f, print: () => {}, printErr: () => {} })
    gs.FS.writeFile('/in.ps', e.data)
    gs.callMain(['-dSAFER', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-sDEVICE=pdfwrite', '-sOutputFile=/out.pdf', '/in.ps'])
    const out = gs.FS.readFile('/out.pdf')
    if (!out.length) throw new Error('Nothing was drawn.')
    postMessage({ out }, [out.buffer])
  } catch (error) { postMessage({ error: String(error?.message ?? error) }) }
}`
export async function postscriptToPdf(file: File): Promise<File> {
  const url = URL.createObjectURL(new Blob([GS_WORKER], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module' })
  try {
    const out = await new Promise<Uint8Array>((ok, no) => {
      worker.onmessage = ({ data }) => data.error ? no(new Error(data.error)) : ok(data.out)
      worker.onerror = e => no(new Error(e.message || 'The PostScript reader stopped.'))
      void file.arrayBuffer().then(b => worker.postMessage(new Uint8Array(b), [b]))
    })
    return new File([out as BlobPart], file.name, { type: 'application/pdf' })
  } finally { worker.terminate(); URL.revokeObjectURL(url) }
}
export function PostScriptView({ file }: { file: File }) {
  const [pdf, setPdf] = useState<File | null>(null)
  const [state, setState] = useState('Drawing the pages…')
  useEffect(() => {
    let gone = false
    setPdf(null); setState('Drawing the pages…')
    postscriptToPdf(file).then(p => { if (!gone) setPdf(p) }).catch(error => { if (!gone) setState(`This PostScript file could not be drawn. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  if (pdf) return <Suspense fallback={null}><PdfView file={pdf} /></Suspense>
  return <Frame state={state}><span /></Frame>
}

// ── Outlook data files (.pst, .ost): folders, messages and the one open, as Outlook lays them out (lib/pst.ts) ──
function FolderTree({ folders, chosen, onChoose, depth = 0 }: { folders: PstFolder[]; chosen: string; onChoose(f: PstFolder): void; depth?: number }) {
  return <>{folders.map(f => (
    <div key={f.path.join('.')}>
      <button className={`data-node${chosen === f.path.join('.') ? ' on' : ''}`} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => onChoose(f)}>
        <span className="data-node-name">{f.name || 'Folder'}</span>
        {f.count > 0 && <span className="data-node-shape">{f.unread ? <b>{f.unread}</b> : f.count}</span>}
      </button>
      {f.children.length > 0 && <FolderTree folders={f.children} chosen={chosen} onChoose={onChoose} depth={depth + 1} />}
    </div>
  ))}</>
}
const PAGE = 200
export function PstView({ file }: { file: File }) {
  const [pst, setPst] = useState<Pst | null>(null)
  const [state, setState] = useState('Opening the mailbox…')
  const [folder, setFolder] = useState<PstFolder | null>(null)
  const [list, setList] = useState<PstSummary[]>([])
  const [message, setMessage] = useState<(PstMessage & { index: number }) | null>(null)
  const [pictures, setPictures] = useState(false)
  const [open, setOpen] = useAsideOpen('pst', true)
  useEffect(() => {
    let gone = false, made: Pst | null = null
    setPst(null); setFolder(null); setList([]); setMessage(null)
    if (file.size > 1.5 * 1024 ** 3) { setState('Mailboxes over 1.5 GB are not opened here yet.'); return }
    void import('../lib/pst').then(m => m.openPst(file)).then(p => {
      if (gone) { p.close(); return }
      made = p; setPst(p); setState('')
      // The inbox, or else the folder with the most mail, opens first.
      const all: PstFolder[] = []
      const walk = (fs: PstFolder[]) => fs.forEach(f => { all.push(f); walk(f.children) })
      walk(p.folders)
      setFolder(all.find(f => /^(inbox|boîte de réception)$/i.test(f.name) && f.count) ?? [...all].sort((a, b) => b.count - a.count).find(f => f.count > 0) ?? null)
    }).catch(error => { if (!gone) setState(`This mailbox could not be opened. ${addonProblem(error)}`) })
    return () => { gone = true; made?.close() }
  }, [file])
  useEffect(() => {
    if (!pst || !folder) return
    let gone = false
    setList([]); setMessage(null)
    void pst.list(folder.path, 0, PAGE).then(l => { if (!gone) setList(l) }).catch(e => { if (!gone) setState(addonProblem(e)) })
    return () => { gone = true }
  }, [pst, folder])
  const more = () => { if (pst && folder) void pst.list(folder.path, list.length, PAGE).then(l => setList([...list, ...l])) }
  const read = (s: PstSummary) => { if (pst && folder) { setPictures(false); void pst.read(folder.path, s.index).then(m => setMessage({ ...m, index: s.index })).catch(e => setState(addonProblem(e))) } }
  const take = async (i: number, then: (f: File) => void) => { if (pst && folder && message) { try { then(await pst.attachment(folder.path, message.index, i)) } catch (e) { setState(addonProblem(e)) } } }
  // The message as sent: its own HTML in a sealed frame, pictures from the web held back until asked.
  const body = useMemo(() => {
    if (!message) return ''
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: ${pictures ? 'https: http:' : ''}; font-src data:">`
    if (message.html) return `${policy}<base target="_blank">${message.html.replace(/<script\b[\s\S]*?<\/script>/gi, '')}`
    return `${policy}<pre style="font:14px/1.55 system-ui,sans-serif;white-space:pre-wrap;margin:16px">${message.text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</pre>`
  }, [message, pictures])
  const when = (t: number) => t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''
  return (
    <Frame state={state} bar={pst && <>
      <span className="file-facts"><Mail size={15} /><b>{pst.name || baseName(file.name)}</b>{folder && <span>{folder.name} · {folder.count}</span>}</span>
      <span className="grow" />
      <Tool quiet icon={Mail} label="Folders" on={open} onClick={() => setOpen(!open)} />
    </>}>
      {pst && <WithAside>
        <div className="aside-main pst-box"><div className="pst-main">
          <div className="pst-list">
            {list.map(s => (
              <button key={s.index} className={`pst-item${message?.index === s.index ? ' on' : ''}${s.read ? '' : ' unread'}`} onClick={() => read(s)}>
                <span className="pst-from">{s.from || '(no sender)'}</span>
                <span className="pst-date">{when(s.date)}</span>
                <span className="pst-subject">{s.attachments && <Paperclip size={12} />}{s.subject || '(no subject)'}</span>
              </button>
            ))}
            {folder && list.length < folder.count && list.length > 0 && <button className="any-more" onClick={more}>Show more</button>}
            {folder && !list.length && <p className="small-note" style={{ padding: 14 }}>{folder.count ? 'Opening…' : 'This folder is empty.'}</p>}
          </div>
          <div className={`pst-read${message ? ' open' : ''}`}>
            {message ? <>
              <header className="pst-head">
                <button className="pst-back" onClick={() => setMessage(null)}>‹ Back</button>
                <h3>{message.subject || '(no subject)'}</h3>
                <p><b>{message.from}</b>{message.fromAddress && message.fromAddress !== message.from ? ` <${message.fromAddress}>` : ''} · {when(message.date)}</p>
                {message.to && <p>To {message.to}{message.cc ? ` · Cc ${message.cc}` : ''}</p>}
                {message.starts > 0 && <p>{when(message.starts)} to {when(message.ends)}{message.where ? ` · ${message.where}` : ''}</p>}
                {message.attachments.length > 0 && <div className="pst-attachments">{message.attachments.map(a => (
                  <span key={a.i} className="pst-attachment">
                    <button onClick={() => void take(a.i, openInSidepage)} title="Open in Sidepage"><Paperclip size={13} /> {a.name} <small>{sizeOf(a.size)}</small></button>
                    <button onClick={() => void take(a.i, async f => saveFileAs(f.name, new Uint8Array(await f.arrayBuffer())))} title="Save a copy">↓</button>
                  </span>
                ))}</div>}
                {message.html && !pictures && /<img[^>]+src=["']?https?:/i.test(message.html) && <button className="pst-pictures" onClick={() => setPictures(true)}>Show pictures from the web</button>}
              </header>
              <iframe key={message.index} className="pst-body" title={message.subject} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={body} />
            </> : <p className="small-note pst-none">Choose a message to read it.</p>}
          </div>
        </div></div>
        <Aside id="pst" start title="Folders" open={open} onClose={() => setOpen(false)}>
          <nav className="chm-topics"><FolderTree folders={pst.folders} chosen={folder?.path.join('.') ?? ''} onChoose={f => setFolder(f)} /></nav>
        </Aside>
      </WithAside>}
    </Frame>
  )
}
