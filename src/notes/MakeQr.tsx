import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, Download, X } from 'lucide-react'
import { BARS, barsSvg, barsWrong, drawBars, drawQr, eventWords, personWords, qrSvg, tooLong, wifiWords, type Bars } from '../lib/makeQr'
import { saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'
import '../notes.css'

// A QR code made from words, a link, a Wi-Fi network, a person or an event, or a barcode (lib/makeQr.ts), drawn as it is typed.
const KINDS = { words: 'Words or a link', wifi: 'A Wi-Fi network', person: 'A contact', event: 'An event', bars: 'A barcode' } as const
type Kind = keyof typeof KINDS
export default function MakeQr({ onClose }: { onClose(): void }) {
  const [kind, setKind] = useState<Kind>('words')
  const [words, setWords] = useState('')
  const [network, setNetwork] = useState({ name: '', password: '', hidden: false })
  const [person, setPerson] = useState({ name: '', phone: '', email: '', work: '', web: '' })
  const [event, setEvent] = useState({ title: '', where: '', from: '', to: '' })
  const [bars, setBars] = useState<{ as: Bars; text: string }>({ as: 'EAN13', text: '' })
  const [said, setSaid] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose])
  const text = kind === 'wifi' ? network.name.trim() && wifiWords(network) : kind === 'person' ? person.name.trim() && personWords(person) : kind === 'event' ? event.title.trim() && event.from && eventWords(event) : kind === 'bars' ? bars.text.trim() : words.trim()
  const wrong = kind === 'bars' && text ? barsWrong(bars.as, text) : '', long = kind !== 'bars' && tooLong(text), ready = !!text && !long && !wrong
  const draw = (on: HTMLCanvasElement, big: boolean) => kind === 'bars' ? drawBars(on, bars.as, text, big ? 4 : 1) : drawQr(on, text, big ? 1024 : 240)
  useEffect(() => { if (ready && canvas.current) draw(canvas.current, false).then(() => setSaid(''), error => setSaid(addonProblem(error))) }, [text, ready, kind, bars.as]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = `${kind === 'bars' ? 'Barcode' : 'QR code'} ${({ words: words.trim(), wifi: network.name, person: person.name, event: event.title, bars: bars.text }[kind].replace(/^https?:\/\//, '')).slice(0, 30).replace(/[^\p{L}\p{N} .-]+/gu, ' ').trim()}`.trim()
  const picture = async () => {
    const big = document.createElement('canvas')
    await draw(big, true)
    return new Promise<Blob>((resolve, reject) => big.toBlob(made => made ? resolve(made) : reject(new Error('empty')), 'image/png'))
  }
  const save = async (type: 'png' | 'svg') => {
    try { await saveFileAs(`${name}.${type}`, type === 'svg' ? new TextEncoder().encode(await (kind === 'bars' ? barsSvg(bars.as, text) : qrSvg(text))) : new Uint8Array(await (await picture()).arrayBuffer())) } catch (error) { setSaid(addonProblem(error)) }
  }
  // Safari only takes the picture as a promise, made within the click itself.
  const copy = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': picture() })]).then(() => setSaid('Copied'), () => setSaid('This browser cannot copy a picture: save it instead.'))
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette shrink" role="dialog" aria-label="Make a QR code or a barcode" onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>Make a QR code or a barcode</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        <p className="menu-note">Made on this device: what you write is not sent anywhere. The code never runs out.</p>
        <div className="shrink-sizes qr-kinds" role="radiogroup" aria-label="What it holds">
          {(Object.keys(KINDS) as Kind[]).map(one => <label key={one} className={kind === one ? 'on' : ''}><input type="radio" name="qr-kind" checked={kind === one} onChange={() => { setKind(one); setSaid('') }} /> {KINDS[one]}</label>)}
        </div>
        {kind === 'wifi' && <div className="qr-fields">
          <input autoFocus placeholder="Name of the network" aria-label="Name of the network" autoCapitalize="off" value={network.name} onChange={e => setNetwork({ ...network, name: e.target.value })} />
          <input placeholder="Password (none if it is open)" aria-label="Password" autoCapitalize="off" autoComplete="off" value={network.password} onChange={e => setNetwork({ ...network, password: e.target.value })} />
          <label><input type="checkbox" checked={network.hidden} onChange={e => setNetwork({ ...network, hidden: e.target.checked })} /> The network hides its name</label>
        </div>}
        {kind === 'person' && <div className="qr-fields">
          <input autoFocus placeholder="Name" aria-label="Name" value={person.name} onChange={e => setPerson({ ...person, name: e.target.value })} />
          <input type="tel" placeholder="Phone" aria-label="Phone" value={person.phone} onChange={e => setPerson({ ...person, phone: e.target.value })} />
          <input type="email" placeholder="Email" aria-label="Email" value={person.email} onChange={e => setPerson({ ...person, email: e.target.value })} />
          <input placeholder="School or company" aria-label="School or company" value={person.work} onChange={e => setPerson({ ...person, work: e.target.value })} />
          <input type="url" placeholder="Website" aria-label="Website" value={person.web} onChange={e => setPerson({ ...person, web: e.target.value })} />
        </div>}
        {kind === 'event' && <div className="qr-fields">
          <input autoFocus placeholder="What it is" aria-label="What it is" value={event.title} onChange={e => setEvent({ ...event, title: e.target.value })} />
          <input placeholder="Where" aria-label="Where" value={event.where} onChange={e => setEvent({ ...event, where: e.target.value })} />
          <label className="qr-when">Starts<input type="datetime-local" value={event.from} onChange={e => setEvent({ ...event, from: e.target.value })} /></label>
          <label className="qr-when">Ends<input type="datetime-local" value={event.to} min={event.from} onChange={e => setEvent({ ...event, to: e.target.value })} /></label>
        </div>}
        {kind === 'words' && <div className="qr-fields"><textarea autoFocus rows={3} placeholder="https://… or any words" aria-label="Words or a link" value={words} onChange={e => setWords(e.target.value)} /></div>}
        {kind === 'bars' && <div className="qr-fields">
          <select aria-label="Kind of barcode" value={bars.as} onChange={e => setBars({ ...bars, as: e.target.value as Bars })}>{Object.entries(BARS).map(([as, says]) => <option key={as} value={as}>{says}</option>)}</select>
          <input autoFocus placeholder="The number or letters it holds" aria-label="The number or letters it holds" autoComplete="off" value={bars.text} onChange={e => setBars({ ...bars, text: e.target.value })} />
        </div>}
        {wrong && <p className="menu-note" role="status">{wrong}</p>}
        {long && <p className="menu-note" role="status">Too much for one code. A link to it works better.</p>}
        <div className="qr-shown" hidden={!ready}><canvas ref={canvas} aria-label={kind === 'bars' ? 'The barcode' : 'The QR code'} /></div>
        {said && <p className="menu-note" role="status">{said}</p>}
        <div className="shrink-go">
          {kind === 'person' && <button className="soft" disabled={!ready} title="A contact any phone or address book takes in" onClick={() => void saveFileAs(`${person.name.trim()}.vcf`, new TextEncoder().encode(`${text}\r\n`))}>Save the contact</button>}
          {kind === 'event' && <button className="soft" disabled={!ready} title="An event any calendar takes in" onClick={() => void saveFileAs(`${event.title.trim()}.ics`, new TextEncoder().encode(eventWords(event, true)))}>Save the event</button>}
          <button className="soft" disabled={!ready} onClick={() => void copy()}><Copy size={15} aria-hidden /> Copy</button>
          <button className="soft" disabled={!ready} title="Sharp at any size, for print" onClick={() => void save('svg')}>Save as SVG</button>
          <button className="primary" disabled={!ready} onClick={() => void save('png')}><Download size={16} aria-hidden /> Save as PNG</button>
        </div>
      </div>
    </div>, document.body)
}
