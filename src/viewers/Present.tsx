import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Eraser, MonitorPlay, Pause, PenLine, Play, Pointer, RotateCcw, X } from 'lucide-react'

// A deck shown as its own app presents it: the whole screen, one slide at a time, black around it. Arrow keys,
// Space, Page Down, a tap or a swipe move on; Escape (or the cross that appears with the pointer) leaves.
// What PowerPoint's slide show adds, the same keys: a number then Enter goes to that slide; B or full stop makes the
// screen black and W or comma white; Ctrl+L is a laser pointer and Ctrl+P a pen to draw on the slide (E wipes it);
// and the Presenter View: the slide, the next one, the speaker's notes, a timer and the time of day.
type Point = [number, number]
export function Present({ slides, start, onSlide, onClose, notes }: { slides: () => HTMLElement[]; start: number; onSlide(index: number): void; onClose(): void; notes?: (index: number) => string }) {
  const [at, setAt] = useState(start)
  const atNow = useRef(start)
  atNow.current = at
  const [still, setStill] = useState(false)
  const [presenter, setPresenter] = useState(() => localStorage.getItem('sidepage:presenter') === '1')
  const [screen, setScreen] = useState<'black' | 'white' | null>(null)
  const [tool, setTool] = useState<'laser' | 'pen' | null>(null)
  const [laser, setLaser] = useState<Point | null>(null)
  const typed = useRef('')
  const stage = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const nextHolder = useRef<HTMLDivElement>(null)
  const nextBox = useRef<HTMLDivElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const all = useRef<HTMLElement[]>(slides())
  // A deck still being drawn when the show began has its later slides taken in as they come.
  const more = () => { const now = slides(); if (now.length > all.current.length) all.current = now }
  const count = all.current.length
  const go = (to: number) => { more(); setAt(Math.max(0, Math.min(all.current.length - 1, to))); setScreen(null) }

  useEffect(() => {
    const el = stage.current
    void el?.requestFullscreen?.().catch(() => {})
    const left = () => { if (!document.fullscreenElement) onClose() }
    document.addEventListener('fullscreenchange', left)
    return () => { document.removeEventListener('fullscreenchange', left); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // The slide drawn as large as its place allows (the screen, or the Presenter View's larger part), its own
  // proportions kept; and in the Presenter View, the next slide small beside it.
  const size = (source: HTMLElement | undefined) => ({ width: source?.offsetWidth || 960, height: source?.offsetHeight || 540 })
  const place = (box: HTMLElement | null, into: HTMLElement | null, source: HTMLElement | undefined) => {
    if (!box || !into) return
    const { width, height } = size(source)
    const scale = Math.min(into.clientWidth / width, into.clientHeight / height)
    box.style.width = `${width}px`; box.style.height = `${height}px`; box.style.transform = `translate(-50%, -50%) scale(${scale})`
  }
  const fit = () => {
    place(holder.current, area.current, all.current[at])
    place(nextHolder.current, nextBox.current, all.current[at + 1])
    redraw()
  }
  useLayoutEffect(() => {
    const source = all.current[at], box = holder.current
    if (!source || !box) return
    box.innerHTML = source.outerHTML
    if (nextHolder.current) nextHolder.current.innerHTML = all.current[at + 1]?.outerHTML ?? ''
    fit()
    onSlide(at)
  }, [at, presenter]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const watch = new ResizeObserver(() => fit())
    if (area.current) watch.observe(area.current)
    return () => watch.disconnect()
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // The pen's lines, kept for each slide in the slide's own measure, so they stay put when the window changes.
  const strokes = useRef(new Map<number, Point[][]>())
  const drawing = useRef<Point[] | null>(null)
  const [, setInked] = useState(0)
  const slideBox = () => holder.current?.getBoundingClientRect()
  const redraw = () => {
    const canvas = ink.current, box = slideBox()
    if (!canvas || !box) return
    const ratio = devicePixelRatio || 1
    canvas.width = innerWidth * ratio; canvas.height = innerHeight * ratio
    const ctx = canvas.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#e8384f'; ctx.lineWidth = Math.max(2.5, box.width / 300)
    for (const line of strokes.current.get(at) ?? []) {
      ctx.beginPath()
      line.forEach(([x, y], i) => { const px = box.left + x * box.width, py = box.top + y * box.height; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py) })
      ctx.stroke()
    }
  }
  useEffect(redraw, [at]) // eslint-disable-line react-hooks/exhaustive-deps
  const relative = (e: React.PointerEvent): Point | null => { const box = slideBox(); return box ? [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height] : null }

  // Time since the show began, paused and set back to nought from the Presenter View.
  const [began, setBegan] = useState(() => Date.now())
  const [held, setHeld] = useState<number | null>(null)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => {
      more()
      // The next slide, copied again if it was still being drawn when it was first shown.
      const next = all.current[atNow.current + 1], box = nextHolder.current
      if (next && box && box.innerHTML !== next.outerHTML) { box.innerHTML = next.outerHTML; place(box, nextBox.current, next) }
      tick(n => n + 1)
    }, 1000)
    return () => clearInterval(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const elapsed = Math.floor(((held ?? Date.now()) - began) / 1000)
  const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (ctrl && k === 'l') { e.preventDefault(); setTool(tool === 'laser' ? null : 'laser'); return }
      if (ctrl && k === 'p') { e.preventDefault(); setTool(tool === 'pen' ? null : 'pen'); return }
      if (ctrl && k === 'a') { e.preventDefault(); setTool(null); return }
      if (ctrl) return
      if (/^[0-9]$/.test(e.key)) { typed.current += e.key; return }
      if (e.key === 'Enter' && typed.current) { e.preventDefault(); go(Number(typed.current) - 1); typed.current = ''; return }
      typed.current = ''
      if (k === 'b' || e.key === '.') { e.preventDefault(); setScreen(screen === 'black' ? null : 'black') }
      else if (k === 'w' || e.key === ',') { e.preventDefault(); setScreen(screen === 'white' ? null : 'white') }
      else if (k === 'e') { strokes.current.delete(at); redraw(); setInked(n => n + 1) }
      else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(e.key)) { e.preventDefault(); go(at + 1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key)) { e.preventDefault(); go(at - 1) }
      else if (e.key === 'Home') go(0)
      else if (e.key === 'End') go(count - 1)
      else if (e.key === 'Escape') { if (screen) setScreen(null); else if (tool) setTool(null); else onClose() }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // The controls show while the pointer moves, and step aside when it rests.
  useEffect(() => { if (!still) { const t = setTimeout(() => setStill(true), 2200); return () => clearTimeout(t) } }, [still, at])
  let touchX = 0
  const spoken = notes?.(at)?.trim()
  const togglePresenter = () => { localStorage.setItem('sidepage:presenter', presenter ? '0' : '1'); setPresenter(!presenter) }
  return createPortal(
    <div ref={stage} className={`present${still && !presenter ? ' still' : ''}${presenter ? ' presenter' : ''}${tool ? ` with-${tool}` : ''}`}
      onPointerMove={e => { setStill(false); if (tool === 'laser') setLaser([e.clientX, e.clientY]); if (tool === 'pen' && drawing.current) { const p = relative(e); if (p) { drawing.current.push(p); redraw() } } }}
      onPointerDown={e => { if (tool !== 'pen' || (e.target as HTMLElement).closest('button, .present-side')) return; const p = relative(e); if (!p) return; drawing.current = [p]; strokes.current.set(at, [...(strokes.current.get(at) ?? []), drawing.current]) }}
      onPointerUp={() => { if (drawing.current) setInked(n => n + 1); drawing.current = null }}
      onClick={e => { if (tool === 'pen' || (e.target as HTMLElement).closest('button, .present-side')) return; go(e.clientX < (area.current?.getBoundingClientRect().left ?? 0) + (area.current?.clientWidth ?? innerWidth) / 3 ? at - 1 : at + 1) }}
      onTouchStart={e => { touchX = e.touches[0].clientX }} onTouchEnd={e => { if (tool === 'pen') return; const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 50) go(dx < 0 ? at + 1 : at - 1) }}>
      <div ref={area} className="present-area"><div ref={holder} className="present-slide" />
        {screen && <div className={`present-screen ${screen}`} />}
      </div>
      {presenter && <aside className="present-side">
        <div className="present-next-label">{at + 1 < count ? 'Next' : 'The end of the show'}</div>
        <div ref={nextBox} className="present-next">{at + 1 < count && <div ref={nextHolder} className="present-slide" />}</div>
        <div className="present-notes">{spoken ? spoken : <span className="present-none">No notes for this slide.</span>}</div>
        <div className="present-time">
          <b>{clock(elapsed)}</b>
          <button aria-label={held ? 'Carry on the timer' : 'Pause the timer'} onClick={() => { if (held) { setBegan(began + Date.now() - held); setHeld(null) } else setHeld(Date.now()) }}>{held ? <Play size={16} /> : <Pause size={16} />}</button>
          <button aria-label="Start the timer again" onClick={() => { setBegan(Date.now()); setHeld(held ? Date.now() : null) }}><RotateCcw size={16} /></button>
          <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          <span>{at + 1} / {count}</span>
        </div>
      </aside>}
      <canvas ref={ink} className="present-ink" />
      {tool === 'laser' && laser && <i className="present-laser" style={{ left: laser[0], top: laser[1] }} />}
      <div className="present-bar">
        <button aria-label="Previous slide" onClick={() => go(at - 1)}><ChevronLeft size={20} /></button>
        <span>{at + 1} / {count}</span>
        <button aria-label="Next slide" onClick={() => go(at + 1)}><ChevronRight size={20} /></button>
        <button aria-label="Laser pointer (Ctrl+L)" title="Laser pointer (Ctrl+L)" className={tool === 'laser' ? 'on' : ''} onClick={() => setTool(tool === 'laser' ? null : 'laser')}><Pointer size={18} /></button>
        <button aria-label="Pen (Ctrl+P)" title="Pen (Ctrl+P); E wipes the slide" className={tool === 'pen' ? 'on' : ''} onClick={() => setTool(tool === 'pen' ? null : 'pen')}><PenLine size={18} /></button>
        {(strokes.current.get(at)?.length ?? 0) > 0 && <button aria-label="Wipe the pen (E)" title="Wipe the pen (E)" onClick={() => { strokes.current.delete(at); redraw(); setInked(n => n + 1) }}><Eraser size={18} /></button>}
        <button aria-label="Presenter view" title="Presenter view: the next slide, your notes and a timer" className={presenter ? 'on' : ''} onClick={togglePresenter}><MonitorPlay size={18} /></button>
        <button aria-label="Stop presenting" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="present-progress" style={{ width: `${((at + 1) / count) * 100}%` }} />
    </div>,
    document.body,
  )
}
