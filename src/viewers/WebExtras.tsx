import { uiLocale } from '../lib/language'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import DOMPurify from 'dompurify'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { sendQuote } from '../lib/platform'

// For a web page open in a tab: what other readers wrote on it in public (Hypothesis's open annotations), a saved
// copy of it from the Internet Archive's Wayback Machine (for a page gone or changed), and its address as a QR code
// to open it on a phone (qrcode, soldair/node-qrcode).
export type WebExtra = 'annotations' | 'wayback' | 'qr'
type Note = { id: string; user: string; text: string; quote: string; updated: string; links: { incontext?: string } }

export default function WebExtras({ kind, address, title, onGo, onClose }: { kind: WebExtra; address: string; title: string; onGo(url: string): void; onClose(): void }) {
  const [busy, setBusy] = useState('')
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [saved, setSaved] = useState<{ url: string; when: string } | null | undefined>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (kind === 'annotations') {
      setBusy('Looking for public notes on this page…')
      void fetch(`https://api.hypothes.is/api/search?uri=${encodeURIComponent(address)}&limit=100&sort=updated`).then(r => r.json()).then((found: { rows: { id: string; user: string; text: string; updated: string; target: { selector?: { type: string; exact?: string }[] }[]; links: { incontext?: string } }[] }) => {
        setNotes(found.rows.map(row => ({ id: row.id, user: row.user.replace(/^acct:|@hypothes\.is$/g, ''), text: row.text, updated: row.updated, links: row.links,
          quote: row.target?.[0]?.selector?.find(s => s.type === 'TextQuoteSelector')?.exact ?? '' })))
        setBusy('')
      }).catch(error => setBusy(addonProblem(error)))
    }
    if (kind === 'wayback') {
      setBusy('Asking the Internet Archive…')
      void fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(address)}`).then(r => r.json()).then((found: { archived_snapshots?: { closest?: { url: string; timestamp: string; available: boolean } } }) => {
        const closest = found.archived_snapshots?.closest
        const t = closest?.timestamp ?? ''
        setSaved(closest?.available ? { url: closest.url.replace(/^http:/, 'https:'), when: t ? new Date(`${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`).toLocaleDateString(uiLocale()) : '' } : null)
        setBusy('')
      }).catch(error => setBusy(addonProblem(error)))
    }
    if (kind === 'qr') {
      void addon<{ toCanvas(el: HTMLCanvasElement, text: string, options: Record<string, unknown>): Promise<void> }>(fromNpm('qrcode@1.5.4'))
        .then(qr => qr.toCanvas(canvas.current!, address, { width: 260, margin: 2 })).catch(error => setBusy(addonProblem(error)))
    }
  }, [kind, address])
  const heading = kind === 'annotations' ? 'Others’ notes on this page' : kind === 'wayback' ? 'A saved copy' : 'Open it on your phone'
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette scan-pages" role="dialog" aria-label={heading} onClick={e => e.stopPropagation()}>
        <div className="scan-head"><h2>{heading}</h2><button className="menu-x" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button></div>
        {busy && <p className="guide-wait">{busy}</p>}
        {kind === 'annotations' && notes && (notes.length ? <>
          <p className="guide-wait">{notes.length} public {notes.length === 1 ? 'note' : 'notes'} written with Hypothesis, the open annotation tool.</p>
          <ul className="sources-list">{notes.map(note => <li key={note.id}><div>
            {note.quote && <blockquote className="web-note-quote">{note.quote}</blockquote>}
            {note.text && <div className="web-note-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(note.text.replace(/\n/g, '<br>')) }} />}
            <span>{note.user}, {new Date(note.updated).toLocaleDateString(uiLocale())}</span>
            <button className="soft" onClick={() => sendQuote({ text: [note.quote && `> ${note.quote}`, note.text].filter(Boolean).join('\n\n'), source: title, table: true })}>Into my notes</button>
          </div></li>)}</ul>
        </> : <p className="guide-wait">Nobody has written public notes on this page with Hypothesis yet.</p>)}
        {kind === 'wayback' && saved !== undefined && (saved
          ? <><p className="guide-wait">The Internet Archive kept this page on {saved.when}: the closest copy it has.</p><div className="device-ai-row"><button className="primary" onClick={() => { onGo(saved.url); onClose() }}>Open the saved copy</button></div></>
          : <p className="guide-wait">The Internet Archive has no saved copy of this page.</p>)}
        {kind === 'qr' && <div className="web-qr"><canvas ref={canvas} /><p className="guide-wait">Point your phone’s camera at it to open {new URL(address).hostname}.</p></div>}
      </div>
    </div>,
    document.body,
  )
}
