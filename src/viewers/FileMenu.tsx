import { uiLocale } from '../lib/language'
import { useEffect, useState } from 'react'
import { ArrowRightLeft, Binary, Download, Expand, FolderOpen, Hash, Info, Lock, MoreHorizontal, Printer, Share2, UserX } from 'lucide-react'
import { onDisk, pathOf, sizeOnDisk } from '../lib/disk'
import { WRITES, canConvert, convertFile } from '../lib/convert'
import { convertData, DATA_WRITES, dataTargets, type DataWrite } from '../lib/dataConvert'
import { Menu } from '../ui'
import { PICTURE_EXTENSIONS, baseName, extensionOf, saveFileAs } from '../lib/platform'
import { shareFile } from '../lib/share'
import { readSum, sumOf, SUMS, type Sum } from '../lib/checksum'
import { hasDetails, officeDetails, withoutDetails, type Detail } from '../lib/officeDetails'
import { sizeOf } from './MoreViews'
import { BytesSheet } from './BytesSheet'

// What every file can have done to it, whatever kind it is, kept in one quiet menu at the top of its tab so the
// page itself stays clear: print it, keep a copy, send it on, see it alone on the screen, and know what it is.

// The tab's own content, where its viewer is drawn.
const viewerHost = (name: string) => document.querySelector<HTMLElement>(`.viewer-of[data-book="${CSS.escape(name)}"]`)?.parentElement ?? null

const escapeHtml = (text: string) => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

// The viewer as it is drawn, made printable: canvases as pictures, framed pages as their own content, the bars left out.
function printableCopy(host: HTMLElement) {
  const clone = host.cloneNode(true) as HTMLElement
  const canvases = host.querySelectorAll('canvas'), copies = clone.querySelectorAll('canvas')
  canvases.forEach((canvas, i) => { try { const img = document.createElement('img'); img.src = canvas.toDataURL('image/png'); img.style.cssText = 'max-width:100%'; copies[i].replaceWith(img) } catch { /* a tainted canvas stays out */ } })
  const frames = host.querySelectorAll('iframe'), frameCopies = clone.querySelectorAll('iframe')
  frames.forEach((frame, i) => {
    const doc = frame.contentDocument
    const div = document.createElement('div')
    if (doc?.body) div.innerHTML = [...doc.querySelectorAll('style')].map(s => s.outerHTML).join('') + doc.body.innerHTML
    frameCopies[i].replaceWith(div)
  })
  clone.querySelectorAll('.viewer-bar, .aside, .aside-scrim, .page-map, button.tool').forEach(node => node.remove())
  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map(node => node.outerHTML).join('')
  return `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><base href="${document.baseURI}">${styles}
<style>html,body{background:#fff!important;height:auto!important;overflow:visible!important}*{position:static!important;overflow:visible!important;max-height:none!important;inset:auto!important}
.viewer,.viewer-body,.addon-body,.with-aside,.aside-main{display:block!important;height:auto!important}img{max-width:100%}</style></head><body>${clone.innerHTML}</body></html>`
}

export async function printFile(file: File) {
  const ext = extensionOf(file.name)
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
  const url = URL.createObjectURL(ext === 'pdf' ? new Blob([file], { type: 'application/pdf' }) : file)
  if (ext === 'pdf') frame.src = url
  else if (PICTURE_EXTENSIONS.includes(ext)) frame.srcdoc = `<!doctype html><body style="margin:0;display:grid;place-items:center"><img src="${url}" style="max-width:100%;max-height:100vh">`
  else if (ext === 'txt' || ext === 'log') frame.srcdoc = `<!doctype html><pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,Consolas,monospace">${escapeHtml(await file.text())}</pre>`
  else { const host = viewerHost(file.name); frame.srcdoc = host ? printableCopy(host) : `<pre>${escapeHtml(file.name)}</pre>` }
  document.body.appendChild(frame)
  await new Promise<void>(resolve => { frame.onload = () => resolve(); setTimeout(resolve, 4000) })
  // Pictures in the copy are given a moment to arrive before the print dialog takes its snapshot.
  await new Promise(resolve => setTimeout(resolve, 400))
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 60_000)
}

// The file's fingerprint, and whether one given beside a download is its own (lib/checksum.ts).
function Checksum({ file }: { file: File }) {
  const [how, setHow] = useState<Sum>('SHA-256')
  const [sum, setSum] = useState('')
  const [given, setGiven] = useState('')
  const read = given.trim() ? readSum(given) : null
  useEffect(() => { let gone = false; setSum('…'); void file.arrayBuffer().then(bytes => sumOf(new Uint8Array(bytes), how)).then(made => { if (!gone) setSum(made) }, () => { if (!gone) setSum('') }); return () => { gone = true } }, [file, how])
  const said = !given.trim() ? '' : !read ? 'That is not a checksum.' : sum === '…' || read.how !== how ? '' : read.sum === sum ? 'It matches: the file is whole and unchanged.' : 'It does not match: this is another file, or it was damaged on the way.'
  return (
    <div className="file-menu-lock">
      <select className="stay" aria-label="Kind of checksum" value={how} onChange={e => setHow(e.target.value as Sum)}>{SUMS.map(one => <option key={one}>{one}</option>)}</select>
      <code className="file-menu-hash" translate="no" onClick={() => void navigator.clipboard?.writeText(sum)} title="Copy">{sum}</code>
      <input className="stay" aria-label="The one you were given" placeholder="Paste the one you were given" value={given} onChange={e => { setGiven(e.target.value); const found = readSum(e.target.value); if (found) setHow(found.how) }} />
      {said && <small role="status">{said}</small>}
    </div>
  )
}

// Who the document says made it, and a copy that does not say (lib/officeDetails.ts).
function WhoMade({ file }: { file: File }) {
  const [found, setFound] = useState<Detail[] | null>(null)
  const [said, setSaid] = useState('')
  const wrong = (error: unknown) => setSaid(String((error as Error)?.message ?? error))
  useEffect(() => { let gone = false; officeDetails(file).then(list => { if (!gone) setFound(list) }, error => { if (!gone) wrong(error) }); return () => { gone = true } }, [file])
  const save = () => void withoutDetails(file).then(bytes => saveFileAs(`${baseName(file.name)} (no names).${extensionOf(file.name)}`, bytes)).then(() => setSaid('Saved.'), wrong)
  return (
    <div className="file-menu-lock">
      {found && (found.length ? <>
        <dl className="file-menu-who">{found.map(one => <div key={one.what}><dt>{one.what}</dt><dd translate="no">{one.said}</dd></div>)}</dl>
        <button className="stay" onClick={save}>Save a copy without them</button>
      </> : <small>It names no one.</small>)}
      <small role="status">{said || (found?.length ? 'What is written in the document itself stays as it is.' : '')}</small>
    </div>
  )
}

export function FileMenu({ file }: { file: File }) {
  const [sums, setSums] = useState(false)
  const [who, setWho] = useState(false)
  const [bytes, setBytes] = useState(false)
  const kind = extensionOf(file.name).toUpperCase()
  // One kind of document into another, by Pandoc.
  const [converting, setConverting] = useState('')
  const convertTo = (to: (typeof WRITES)[number]['to'] | DataWrite) => {
    setConverting('Starting…')
    const data = DATA_WRITES.find(w => w.to === to)
    void (data ? convertData(file, data.to) : convertFile(file, to as (typeof WRITES)[number]['to'], setConverting)).then(() => setConverting('Saved.'), error => setConverting(String((error as Error)?.message ?? error)))
  }
  const own = extensionOf(file.name)
  const asData = onDisk(file) ? [] : dataTargets(file.name)
  // A file read where it lies on the computer (a film, an offline library): Sidepage never holds it whole, so it is
  // shown in its folder rather than copied, printed or summed.
  const kept = onDisk(file)
  const where = pathOf(file.name)
  const showInFolder = () => { if (where) void import('@tauri-apps/plugin-opener').then(({ revealItemInDir }) => revealItemInDir(where)) }
  // A copy locked with a password (age), to keep or send safely.
  const [locking, setLocking] = useState(false)
  const [password, setPassword] = useState('')
  const [lockState, setLockState] = useState('')
  const lock = () => { setLockState('Locking…'); void import('../lib/locked').then(({ lockFile }) => lockFile(file, password)).then(() => { setLockState('Saved a locked copy (.age).'); setPassword('') }, error => setLockState(String((error as Error)?.message ?? error))) }
  const alone = () => { const host = viewerHost(file.name); void host?.requestFullscreen?.() }
  return (<>
    {bytes && <BytesSheet file={file} onClose={() => setBytes(false)} />}
    <Menu icon={MoreHorizontal} label="This file" hint="Print, save a copy, share, full screen, and what this file is" quiet>
      {close => <div className="file-menu">
        <div className="file-menu-head"><span className="any-icon small">{kind.slice(0, 5) || '?'}</span><div><b>{file.name}</b><small>{sizeOf(sizeOnDisk(file))}{file.lastModified ? ` · ${new Date(file.lastModified).toLocaleDateString(uiLocale())}` : ''}</small></div></div>
        {!kept && <button onClick={() => { close(); void printFile(file) }}><Printer size={16} />Print<kbd>Ctrl P</kbd></button>}
        {!kept && <button onClick={() => { close(); void file.arrayBuffer().then(bytes => saveFileAs(file.name, new Uint8Array(bytes))) }}><Download size={16} />Save a copy</button>}
        {!kept && <button onClick={() => { close(); void shareFile(file).catch(() => {}) }}><Share2 size={16} />Share</button>}
        <button onClick={() => { close(); alone() }}><Expand size={16} />This file alone, full screen</button>
        {(canConvert(file.name) || asData.length > 0) && <label className="file-menu-convert"><ArrowRightLeft size={16} />
          <select className="stay" value="" aria-label="Convert to" onChange={e => { if (e.target.value) convertTo(e.target.value as Parameters<typeof convertTo>[0]) }}>
            <option value="">Convert to…</option>
            {asData.map(w => <option key={w.to} value={w.to}>{w.name}</option>)}
            {canConvert(file.name) && WRITES.filter(w => w.ext !== own && !(w.ext === 'md' && (own === 'md' || own === 'markdown'))).map(w => <option key={w.to} value={w.to}>{w.name}</option>)}
          </select></label>}
        {converting && <p className="file-menu-note">{converting}</p>}
        {own !== 'age' && <button className="stay" onClick={() => setLocking(!locking)}><Lock size={16} />Lock with a password</button>}
        {locking && <form className="file-menu-lock" onSubmit={e => { e.preventDefault(); if (password.length >= 4) lock() }}>
          <input className="stay" type="password" placeholder="A password to remember" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
          <button className="stay" disabled={password.length < 4}>Save locked copy</button>
          <small>{lockState || 'Anyone with the password, and any age program, can open it. Lost, it cannot be recovered.'}</small>
        </form>}
        {!kept && <button className="stay" aria-expanded={sums} onClick={() => setSums(!sums)}><Hash size={16} />Checksum</button>}
        {sums && <Checksum file={file} />}
        {!kept && file.size > 0 && <button onClick={() => { close(); setBytes(true) }}><Binary size={16} />Its bytes</button>}
        {!kept && hasDetails(file.name) && <button className="stay" aria-expanded={who} onClick={() => setWho(!who)}><UserX size={16} />Names kept in it</button>}
        {who && <WhoMade file={file} />}
        {where && <button onClick={() => { close(); showInFolder() }}><FolderOpen size={16} />Show in its folder</button>}
        <p className="file-menu-note"><Info size={13} />{kept ? 'Read where it lies on this computer, never copied.' : where ? 'Edits are saved back into this file when you press Save.' : 'Opened in Sidepage; the file itself is never changed.'}</p>
      </div>}
    </Menu>
  </>)
}
