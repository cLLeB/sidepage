import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { ToolSheet } from '../notes/ToolSheet'
import { findBytes, placeOf, reader, readAs, sought } from '../lib/bytes'

const ROW = 21, TALLEST = 8_000_000
const two = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')

// The bytes of any file (lib/bytes.ts): sixteen to a line (eight on a phone), the letters they stand for beside them, found
// by words or by bytes, and what the ones touched are as a number. Nothing is changed.
export function BytesSheet({ file, onClose }: { file: File; onClose(): void }) {
  const across = innerWidth < 620 ? 8 : 16, lines = Math.max(1, Math.ceil(file.size / across)), digits = Math.max(6, (file.size - 1).toString(16).length)
  const read = useMemo(() => reader(file), [file])
  const box = useRef<HTMLDivElement>(null), stop = useRef(false)
  const [first, setFirst] = useState(0)
  const [page, setPage] = useState<{ from: number; bytes: Uint8Array }>({ from: 0, bytes: new Uint8Array() })
  const [here, setHere] = useState<{ at: number; long: number; as: { what: string; said: string }[] } | null>(null)
  const [query, setQuery] = useState('')
  const [asBytes, setAsBytes] = useState(false)
  const [said, setSaid] = useState('')
  const shown = 22, tall = Math.min(TALLEST, lines * ROW), most = Math.max(1, lines - shown + 1)
  useEffect(() => { stop.current = false; return () => { stop.current = true } }, [])
  useEffect(() => { let gone = false; const from = first * across; void read(from, (shown + 1) * across).then(bytes => { if (!gone) setPage({ from, bytes }) }); return () => { gone = true } }, [first, across, read])
  // A very long file has more lines than a page can be tall: then the scroll bar stands for a share of it.
  const scrolled = () => { const el = box.current!; setFirst(Math.min(most - 1, tall < TALLEST ? Math.floor(el.scrollTop / ROW) : Math.round(el.scrollTop / Math.max(1, tall - el.clientHeight) * (most - 1)))) }
  const show = async (at: number, long = 1) => {
    const line = Math.max(0, Math.min(most - 1, Math.floor(at / across) - 6)), el = box.current!
    if (Math.floor(at / across) < first || Math.floor(at / across) >= first + shown - 2) { el.scrollTop = tall < TALLEST ? line * ROW : line / Math.max(1, most - 1) * (tall - el.clientHeight); setFirst(line) }
    setHere({ at, long, as: readAs(await read(at, 8)) })
  }
  const find = async () => {
    const place = placeOf(query)
    if (!asBytes && place !== null && /^0x/i.test(query.trim())) { if (place < file.size) { setSaid(''); void show(place) } else setSaid('The file ends before that.'); return }
    const what = sought(query, asBytes)
    if (!what) { setSaid(query ? 'Bytes are written in pairs, such as 4D 5A.' : ''); return }
    setSaid('Looking…')
    const at = await findBytes(file, what, here ? here.at + 1 : 0, () => stop.current)
    if (stop.current) return
    setSaid(at < 0 ? 'Not found.' : '')
    if (at >= 0) void show(at, what.length)
  }
  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across, PageUp: -across * 16, PageDown: across * 16 }[e.key]
    if (by === undefined && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    void show(Math.max(0, Math.min(file.size - 1, e.key === 'Home' ? 0 : e.key === 'End' ? file.size - 1 : (here?.at ?? 0) + by!)))
  }
  const rows = Array.from({ length: Math.ceil(page.bytes.length / across) }, (_, i) => ({ at: page.from + i * across, bytes: page.bytes.subarray(i * across, (i + 1) * across) }))
  const lit = (at: number) => here && at >= here.at && at < here.at + here.long ? 'on' : undefined
  return (
    <ToolSheet wide name="The bytes of this file" note={<><span translate="no">{file.name}</span>{` · ${file.size.toLocaleString()} bytes`}</>} said={said} onClose={onClose}>
      <form className="bytes-find" onSubmit={e => { e.preventDefault(); void find() }}>
        <input aria-label="Look for" placeholder={asBytes ? '4D 5A' : 'Words, or a place such as 0x400'} value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="What is looked for" value={asBytes ? 'b' : 'w'} onChange={e => setAsBytes(e.target.value === 'b')}><option value="w">Words</option><option value="b">Bytes</option></select>
        <button className="soft" aria-label="Find the next one"><Search size={15} aria-hidden /></button>
      </form>
      <div className="bytes" ref={box} tabIndex={0} role="group" aria-label="Bytes" translate="no" onScroll={scrolled} onKeyDown={keys} style={{ height: Math.min(shown - 1, lines) * ROW }}>
        <div style={{ height: tall }}><div className="bytes-lines">
          {rows.map(row => <div key={row.at}>
            <i>{row.at.toString(16).toUpperCase().padStart(digits, '0')}</i>
            <span>{[...row.bytes].map((byte, i) => <b key={i} className={lit(row.at + i)} data-nought={byte === 0 || undefined} onClick={() => void show(row.at + i)}>{two(byte)}</b>)}{Array.from({ length: across - row.bytes.length }, (_, i) => <b key={`e${i}`}>{'\u00a0\u00a0'}</b>)}</span>
            <code>{[...row.bytes].map((byte, i) => <b key={i} className={lit(row.at + i)} onClick={() => void show(row.at + i)}>{byte >= 32 && byte < 127 ? String.fromCharCode(byte) : '·'}</b>)}</code>
          </div>)}
        </div></div>
      </div>
      {here ? <dl className="bytes-as" translate="no"><div><dt>0x{here.at.toString(16).toUpperCase()}</dt><dd>{here.at.toLocaleString()}</dd></div>{here.as.map(one => <div key={one.what}><dt>{one.what}</dt><dd>{one.said}</dd></div>)}</dl> : <p className="menu-note">Tap a byte to read it as a number.</p>}
    </ToolSheet>
  )
}
