import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

// A deck shown as its own app presents it: the whole screen, one slide at a time, black around it. Arrow keys,
// Space, Page Down, a tap or a swipe move on; Escape (or the cross that appears with the pointer) leaves.
export function Present({ slides, start, onSlide, onClose }: { slides: () => HTMLElement[]; start: number; onSlide(index: number): void; onClose(): void }) {
  const [at, setAt] = useState(start)
  const [still, setStill] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const all = useRef<HTMLElement[]>(slides())
  const count = all.current.length
  const go = (to: number) => setAt(Math.max(0, Math.min(count - 1, to)))

  useEffect(() => {
    const el = stage.current
    void el?.requestFullscreen?.().catch(() => {})
    const left = () => { if (!document.fullscreenElement) onClose() }
    document.addEventListener('fullscreenchange', left)
    return () => { document.removeEventListener('fullscreenchange', left); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // The slide drawn as large as the screen allows, its own proportions kept.
  useLayoutEffect(() => {
    const source = all.current[at], box = holder.current
    if (!source || !box) return
    const width = source.offsetWidth || 960, height = source.offsetHeight || 540
    const fit = () => {
      const scale = Math.min(innerWidth / width, innerHeight / height)
      box.style.width = `${width}px`; box.style.height = `${height}px`; box.style.transform = `translate(-50%, -50%) scale(${scale})`
    }
    box.innerHTML = source.outerHTML
    fit()
    onSlide(at)
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [at]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(e.key)) { e.preventDefault(); go(at + 1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(e.key)) { e.preventDefault(); go(at - 1) }
      else if (e.key === 'Home') go(0)
      else if (e.key === 'End') go(count - 1)
      else if (e.key === 'Escape') onClose()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // The controls show while the pointer moves, and step aside when it rests.
  useEffect(() => { if (!still) { const t = setTimeout(() => setStill(true), 2200); return () => clearTimeout(t) } }, [still, at])
  let touchX = 0
  return createPortal(
    <div ref={stage} className={still ? 'present still' : 'present'} onPointerMove={() => setStill(false)}
      onClick={e => { if ((e.target as HTMLElement).closest('button')) return; go(e.clientX < innerWidth / 3 ? at - 1 : at + 1) }}
      onTouchStart={e => { touchX = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 50) go(dx < 0 ? at + 1 : at - 1) }}>
      <div ref={holder} className="present-slide" />
      <div className="present-bar">
        <button aria-label="Previous slide" onClick={() => go(at - 1)}><ChevronLeft size={20} /></button>
        <span>{at + 1} / {count}</span>
        <button aria-label="Next slide" onClick={() => go(at + 1)}><ChevronRight size={20} /></button>
        <button aria-label="Stop presenting" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="present-progress" style={{ width: `${((at + 1) / count) * 100}%` }} />
    </div>,
    document.body,
  )
}
