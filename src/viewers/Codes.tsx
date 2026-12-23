import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, ExternalLink, StickyNote, X } from 'lucide-react'
import type { Code } from '../lib/codes'
import { sendQuote } from '../lib/platform'

// What the codes in a picture say, with what each is good for: a link is shown whole before it is opened, never
// opened by itself; a Wi-Fi network shows its name and password; anything can be copied or put in the notes.
export function CodesFound({ codes, source, onClose }: { codes: Code[]; source: string; onClose(): void }) {
  const [copied, setCopied] = useState('')
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => { setCopied(text); setTimeout(() => setCopied(''), 2000) }, () => {})
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette shrink codes" role="dialog" aria-label="Codes in this picture" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
        <div className="study-sheet-head"><b>{codes.length === 1 ? 'A code in this picture' : `${codes.length} codes in this picture`}</b><button className="menu-x" autoFocus aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        {codes.map(code => <section key={code.text} className="code-found">
          <small>{code.kind === 'wifi' ? `Wi-Fi network · ${code.format}` : code.kind === 'book' ? `ISBN of a book · ${code.format}` : code.format}</small>
          <p translate="no">{code.wifi ? <>{code.wifi.name}{code.wifi.password && <><br /><code>{code.wifi.password}</code></>}</> : code.text}</p>
          <div className="code-found-row">
            {code.kind === 'link' && <button className="primary" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: code.text })) }}><ExternalLink size={15} aria-hidden /> Open the link</button>}
            {code.kind === 'book' && <button className="primary" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: `https://openlibrary.org/isbn/${code.text}` })) }}><ExternalLink size={15} aria-hidden /> Find the book</button>}
            <button className="soft" onClick={() => copy(code.wifi ? code.wifi.password || code.wifi.name : code.text)}><Copy size={15} aria-hidden /> {copied && copied === (code.wifi ? code.wifi.password || code.wifi.name : code.text) ? 'Copied' : code.wifi?.password ? 'Copy the password' : 'Copy'}</button>
            <button className="soft" onClick={() => { sendQuote({ text: code.wifi ? `${code.wifi.name} · ${code.wifi.password}` : code.text, source }); onClose() }}><StickyNote size={15} aria-hidden /> Into notes</button>
          </div>
        </section>)}
      </div>
    </div>, document.body)
}
