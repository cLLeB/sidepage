import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Check, Grid2x2, Highlighter, Pen, Square, Type, Undo2, X , Slash, Circle, ListOrdered, Redo2 } from 'lucide-react'

// Marking up a picture, as a phone's photo app or a screenshot tool does: pen, highlighter, arrow, box, text, and
// blur to hide a name or a number. The marks are drawn over the picture and put into it when Done is pressed.

type Kind = 'pen' | 'mark' | 'line' | 'arrow' | 'box' | 'ring' | 'step' | 'text' | 'blur'
type Mark = { kind: Kind; colour: string; size: number; points: { x: number; y: number }[]; text?: string }
const COLOURS = ['#e5383b', '#f4a000', '#2a9d4b', '#1f6feb', '#111111', '#ffffff']
const TOOLS: { kind: Kind; icon: typeof Pen; label: string }[] = [
  { kind: 'pen', icon: Pen, label: 'Pen' }, { kind: 'mark', icon: Highlighter, label: 'Highlighter' }, { kind: 'line', icon: Slash, label: 'Line' }, { kind: 'arrow', icon: ArrowUpRight, label: 'Arrow' },
  { kind: 'box', icon: Square, label: 'Box' }, { kind: 'ring', icon: Circle, label: 'Ring' }, { kind: 'step', icon: ListOrdered, label: 'Numbered steps' }, { kind: 'text', icon: Type, label: 'Text' }, { kind: 'blur', icon: Grid2x2, label: 'Blur' },
]

function paint(ctx: CanvasRenderingContext2D, base: HTMLCanvasElement, marks: Mark[], unit: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  let steps = 0
  for (const m of marks) {
    const w = m.size * unit
    ctx.save()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = m.colour; ctx.fillStyle = m.colour; ctx.lineWidth = w
    const [a, b] = [m.points[0], m.points[m.points.length - 1]]
    if (m.kind === 'pen' || m.kind === 'mark') {
      if (m.kind === 'mark') { ctx.globalAlpha = 0.35; ctx.lineWidth = w * 4; ctx.lineCap = 'butt' }
      ctx.beginPath()
      m.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
      ctx.stroke()
    } else if (m.kind === 'arrow' && a && b) {
      const angle = Math.atan2(b.y - a.y, b.x - a.x), head = Math.max(w * 4, 14 * unit)
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x - Math.cos(angle) * head * 0.6, b.y - Math.sin(angle) * head * 0.6); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(b.x, b.y)
      ctx.lineTo(b.x - head * Math.cos(angle - 0.45), b.y - head * Math.sin(angle - 0.45))
      ctx.lineTo(b.x - head * Math.cos(angle + 0.45), b.y - head * Math.sin(angle + 0.45))
      ctx.closePath(); ctx.fill()
    } else if (m.kind === 'line' && a && b) {
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    } else if (m.kind === 'ring' && a && b) {
      ctx.beginPath(); ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2); ctx.stroke()
    } else if (m.kind === 'step' && a) {
      // Counted in the order they were put down, so taking one back never leaves a gap.
      const r = 9 * unit + w * 2.5, light = m.colour === '#ffffff' || m.colour === '#f4a000'
      ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, Math.PI * 2); ctx.fill()
      ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = light ? '#111111' : '#ffffff'; ctx.stroke()
      ctx.fillStyle = light ? '#111111' : '#ffffff'; ctx.font = `700 ${Math.round(r * 1.15)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(String(++steps), a.x, a.y + r * 0.06)
    } else if (m.kind === 'box' && a && b) {
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
    } else if (m.kind === 'blur' && a && b) {
      // Squares of colour, too coarse to read through.
      const x = Math.round(Math.min(a.x, b.x)), y = Math.round(Math.min(a.y, b.y)), bw = Math.round(Math.abs(b.x - a.x)), bh = Math.round(Math.abs(b.y - a.y))
      if (bw > 1 && bh > 1) {
        const cell = Math.max(6, Math.round(Math.max(bw, bh) / 14))
        const small = document.createElement('canvas')
        small.width = Math.max(1, Math.ceil(bw / cell)); small.height = Math.max(1, Math.ceil(bh / cell))
        small.getContext('2d')!.drawImage(base, x, y, bw, bh, 0, 0, small.width, small.height)
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(small, 0, 0, small.width, small.height, x, y, bw, bh)
      }
    } else if (m.kind === 'text' && a && m.text) {
      ctx.font = `600 ${Math.round(w * 6)}px system-ui, sans-serif`
      ctx.textBaseline = 'top'
      ctx.lineWidth = Math.max(2, w * 0.8); ctx.strokeStyle = m.colour === '#ffffff' ? '#000000' : '#ffffff'
      m.text.split('\n').forEach((line, i) => { ctx.strokeText(line, a.x, a.y + i * w * 7); ctx.fillText(line, a.x, a.y + i * w * 7) })
    }
    ctx.restore()
  }
}

export default function PictureMarkup({ picture, onDone }: { picture: HTMLCanvasElement; onDone(result: Blob | null): void }) {
  const layer = useRef<HTMLCanvasElement>(null)
  const [marks, putMarks] = useState<Mark[]>([])
  // What was taken back can be put on again, until something new is drawn.
  const [undone, setUndone] = useState<Mark[]>([])
  const setMarks = (next: Mark[]) => { putMarks(next); setUndone([]) }
  const undo = () => { const last = marks.at(-1); if (last) { putMarks(marks.slice(0, -1)); setUndone([...undone, last]) } }
  const redo = () => { const last = undone.at(-1); if (last) { putMarks([...marks, last]); setUndone(undone.slice(0, -1)) } }
  const [kind, setKind] = useState<Kind>('pen')
  const [colour, setColour] = useState(COLOURS[0])
  const [size, setSize] = useState(2)
  const [typing, setTyping] = useState<{ x: number; y: number; left: number; top: number } | null>(null)
  const [words, setWords] = useState('')
  const drawing = useRef<Mark | null>(null)
  const shown = useMemo(() => picture.toDataURL('image/png'), [picture])
  // The picture as large as the space allows, its own proportions kept.
  const stage = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const size = () => { const s = Math.min((el.clientWidth - 32) / picture.width, (el.clientHeight - 106) / picture.height, 1.5); setFit({ w: Math.max(1, picture.width * s), h: Math.max(1, picture.height * s) }) }
    const watch = new ResizeObserver(size)
    watch.observe(el)
    return () => watch.disconnect()
  }, [picture])
  // Sizes follow the picture: a mark is as thick on a large photo as on a small screenshot.
  const unit = Math.max(1, Math.max(picture.width, picture.height) / 900)
  const redraw = (extra?: Mark | null) => { const c = layer.current; if (c) paint(c.getContext('2d')!, picture, extra ? [...marks, extra] : marks, unit) }
  useEffect(() => { redraw() }, [marks]) // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: { clientX: number; clientY: number }) => {
    const r = layer.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * picture.width, y: ((e.clientY - r.top) / r.height) * picture.height }
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (kind === 'text') {
      const r = layer.current!.getBoundingClientRect()
      setTyping({ ...at(e), left: e.clientX - r.left, top: e.clientY - r.top }); setWords('')
      return
    }
    if (kind === 'step') { setMarks([...marks, { kind, colour, size, points: [at(e)] }]); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = { kind, colour, size, points: [at(e)] }
  }
  // Drawn again as the pointer moves while a mark is being made, and not otherwise.
  const move = (e: React.PointerEvent) => {
    const m = drawing.current
    if (!m) return
    const p = at(e)
    if (m.kind === 'pen' || m.kind === 'mark') m.points.push(p); else m.points = [m.points[0], p]
    redraw(m)
  }
  const up = () => { const m = drawing.current; drawing.current = null; if (m && (m.points.length > 1)) setMarks([...marks, m]) }
  const keepText = () => { if (typing && words.trim()) setMarks([...marks, { kind: 'text', colour, size, points: [{ x: typing.x, y: typing.y }], text: words }]); setTyping(null) }
  const done = () => {
    const out = document.createElement('canvas')
    out.width = picture.width; out.height = picture.height
    const ctx = out.getContext('2d')!
    ctx.drawImage(picture, 0, 0)
    ctx.drawImage(layer.current!, 0, 0)
    out.toBlob(b => onDone(b), 'image/png')
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const key = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || typing) return; if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redo() } else if (key === 'z') { e.preventDefault(); undo() } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  return (
    <div className="markup">
      <div className="markup-bar" role="toolbar" aria-label="Mark up">
        {TOOLS.map(t => <button key={t.kind} className={kind === t.kind ? 'on' : ''} onClick={() => setKind(t.kind)} title={t.label} aria-label={t.label} aria-pressed={kind === t.kind}><t.icon size={17} /></button>)}
        <span className="markup-sep" />
        {/* Kept in place (not taken away) for blur, so the picture never moves under the finger as tools change. */}
        <span className="markup-style" style={kind === 'blur' ? { visibility: 'hidden' } : undefined}>
          {COLOURS.map(c => <button key={c} className={`markup-colour${colour === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setColour(c)} aria-label={`Colour ${c}`} />)}
          <select className="small-pick" value={size} onChange={e => setSize(Number(e.target.value))} aria-label="Size"><option value={1}>Thin</option><option value={2}>Medium</option><option value={4}>Thick</option></select>
        </span>
        <span className="markup-sep" />
        <button onClick={undo} disabled={!marks.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={17} /></button>
        <button onClick={redo} disabled={!undone.length} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={17} /></button>
        <span className="grow" />
        <button onClick={() => onDone(null)} title="Leave without the marks" aria-label="Cancel"><X size={17} /></button>
        <button className="primary" onClick={done} disabled={!marks.length}><Check size={16} /> Done</button>
      </div>
      <div ref={stage} className="markup-stage">
        <div className="markup-sheet" style={{ width: fit.w, height: fit.h }}>
          <img src={shown} alt="" draggable={false} />
          <canvas ref={layer} width={picture.width} height={picture.height} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className={`tool-${kind}`} />
          {typing && <textarea className="markup-text" autoFocus value={words} style={{ left: typing.left, top: typing.top, color: colour }} placeholder="Type, then click away"
            onChange={e => setWords(e.target.value)} onBlur={keepText} onKeyDown={e => { if (e.key === 'Escape') setTyping(null); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); keepText() } }} />}
        </div>
      </div>
    </div>
  )
}
