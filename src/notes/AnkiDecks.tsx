import { useEffect, useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import DOMPurify from 'dompurify'
import { Tool } from '../ui'
import { loadNoteFile, pickFile } from '../lib/platform'
import { ANKI, ankiImports, importAnki, removeAnkiImport, type AnkiImport } from '../lib/ankiImport'

// One side of a card brought in from Anki, drawn from its HTML (made safe first), with its own pictures and sounds.
export function AnkiFace({ html, className }: { html: string; className: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current
    if (!el) return
    const urls: string[] = []
    let gone = false
    const made = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true, FORBID_TAGS: ['style', 'form', 'input', 'button'] })
    el.replaceChildren(made)
    for (const media of el.querySelectorAll<HTMLImageElement | HTMLAudioElement>('img[src^="m-"], audio[src^="m-"]')) {
      const name = media.getAttribute('src')!
      media.removeAttribute('src')
      void loadNoteFile(ANKI, name).then(blob => {
        if (gone || !blob) return
        const type = /\.(mp3)$/i.test(name) ? 'audio/mpeg' : /\.svg$/i.test(name) ? 'image/svg+xml' : blob.type
        const url = URL.createObjectURL(type && type !== blob.type ? new Blob([blob], { type }) : blob)
        urls.push(url)
        media.src = url
      })
    }
    // Anki plays a card's first sound when the card is shown.
    const first = el.querySelector('audio')
    if (first) setTimeout(() => { if (!gone) void first.play().catch(() => {}) }, 300)
    return () => { gone = true; for (const url of urls) URL.revokeObjectURL(url) }
  }, [html])
  return <div ref={host} className={`${className} anki-face`} />
}

// Bringing in Anki decks, and the ones brought in so far.
export function AnkiDecks({ onChange, compact }: { onChange: () => void; compact?: boolean }) {
  const [decks, setDecks] = useState<AnkiImport[]>([])
  const [state, setState] = useState('')
  useEffect(() => { void ankiImports().then(setDecks) }, [])
  const bring = async () => {
    const file = await pickFile({ name: 'Anki decks', extensions: ['apkg', 'colpkg'] })
    if (!file) return
    try {
      const made = await importAnki(file, setState)
      setState(`${made.count} ${made.count === 1 ? 'card' : 'cards'} from ${made.name} are with your cards.`)
      setDecks(await ankiImports())
      onChange()
    } catch (error) {
      setState(error instanceof Error && /deck|cards/.test(error.message) ? error.message : `This deck could not be read: ${(error as Error)?.message ?? error}`)
    }
  }
  const remove = async (id: string) => {
    await removeAnkiImport(id)
    setDecks(await ankiImports())
    onChange()
  }
  return (
    <div className={compact ? 'anki-decks compact' : 'anki-decks'}>
      <Tool icon={FileUp} label="Bring in an Anki deck" hint="An Anki deck (.apkg) or collection (.colpkg): its cards join yours, pictures and sounds included. Bringing it in again updates it." onClick={() => void bring()} />
      {state && <p className="review-note" role="status">{state}</p>}
      {!compact && decks.length > 0 && <ul>{decks.map(deck =>
        <li key={deck.id}>
          <span>{deck.name}</span>
          <small>{`${deck.count} ${deck.count === 1 ? 'card' : 'cards'}`}</small>
          <button className="menu-x" aria-label="Take this deck out" title={deck.name} onClick={() => void remove(deck.id)}>×</button>
        </li>)}</ul>}
    </div>
  )
}
