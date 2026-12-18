import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Ellipsis, X } from 'lucide-react'
import { Menu } from '../ui'

// A viewer's second surface (the files in an archive, a query over a table, the parts of an email, an article's
// contents) kept off the page until asked for, and shaped for the device in hand:
//   computer: a column beside the file, its width dragged and remembered, the file still in full view;
//   tablet:   a drawer that slides over the file's edge and goes again with a tap on the file;
//   phone:    a sheet that rises from the bottom, half way or (dragged by its grip) almost to the top.
export type Surface = 'column' | 'drawer' | 'sheet'

export const surfaceNow = (): Surface =>
  matchMedia('(max-width: 700px)').matches ? 'sheet'
    : matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 960px)').matches ? 'drawer' : 'column'

export function useSurface() {
  const [surface, setSurface] = useState<Surface>(surfaceNow)
  useEffect(() => {
    const check = () => setSurface(surfaceNow())
    addEventListener('resize', check)
    return () => removeEventListener('resize', check)
  }, [])
  return surface
}

// Open or tucked away, remembered for each kind of viewer: someone who likes the list beside a zip sees it again.
export function useAsideOpen(id: string, firstTime: boolean) {
  const key = `sidepage:aside:${id}`
  // Shown unasked only where there is plenty of room for it beside the file.
  const [open, setOpen] = useState(() => { const kept = localStorage.getItem(key); return kept === null ? firstTime && surfaceNow() === 'column' && innerWidth >= 1280 : kept === '1' })
  const set = (next: boolean) => { setOpen(next); try { localStorage.setItem(key, next ? '1' : '0') } catch { /* not remembered */ } }
  return [open, set] as const
}

export function Aside({ id, title, open, onClose, children, actions, start }: {
  id: string
  title: ReactNode
  open: boolean
  onClose(): void
  children: ReactNode
  actions?: ReactNode
  // Before the file instead of after it, where the kind's own app keeps it (a mailbox's list of messages).
  start?: boolean
}) {
  const device = useSurface()
  // On a computer, a column only where the file's panel has room for both; in a narrow panel, a drawer over its edge.
  const room = useContext(Room)
  const surface: Surface = device === 'column' && room < 640 ? 'drawer' : device
  const widthKey = `sidepage:aside-width:${id}`
  const [width, setWidth] = useState(() => Number(localStorage.getItem(widthKey)) || 300)
  const [tall, setTall] = useState(false)
  const box = useRef<HTMLElement>(null)

  // The column's width, dragged by its edge.
  const dragWidth = (e: React.PointerEvent) => {
    const startX = e.clientX, startWidth = width
    const move = (m: PointerEvent) => setWidth(Math.max(220, Math.min(720, startWidth + (start ? m.clientX - startX : startX - m.clientX))))
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); setWidth(w => { localStorage.setItem(widthKey, String(w)); return w }) }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }
  // The sheet's grip: a tap goes between half and tall; a drag down far enough puts it away.
  const dragSheet = (e: React.PointerEvent) => {
    const startY = e.clientY
    let moved = 0
    const sheet = box.current
    const move = (m: PointerEvent) => { moved = m.clientY - startY; if (sheet) sheet.style.translate = `0 ${Math.max(tall ? -0 : -120, moved)}px` }
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      if (sheet) sheet.style.translate = ''
      if (Math.abs(moved) < 6) return setTall(!tall)
      if (moved > 90) { if (tall) setTall(false); else onClose() } else if (moved < -50) setTall(true)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }
  useEffect(() => { if (!open) setTall(false) }, [open])
  if (!open) return null

  const head = (
    <header className="aside-head">
      <span className="aside-title">{title}</span>
      {actions}
      <button className="aside-close" aria-label="Put away" title="Put away" onClick={onClose}><X size={16} /></button>
    </header>
  )
  if (surface === 'column') return (
    <aside ref={box} className={start ? 'aside aside-column at-start' : 'aside aside-column'} style={{ width }}>
      <div className="aside-edge" onPointerDown={dragWidth} role="separator" aria-orientation="vertical" aria-label="Width" />
      {head}
      <div className="aside-body">{children}</div>
    </aside>
  )
  return <>
    <div className={`aside-scrim aside-scrim-${surface}`} onClick={onClose} />
    <aside ref={box} className={`aside aside-${surface}${tall ? ' tall' : ''}`} role="dialog" aria-label={typeof title === 'string' ? title : undefined}>
      {surface === 'sheet' && <div className="aside-grip" onPointerDown={dragSheet}><i /></div>}
      {head}
      <div className="aside-body">{children}</div>
    </aside>
  </>
}

// The file and its second surface, side by side or one over the other. The panel's own width is measured, as a
// book beside its notes may be narrow on the widest screen.
const Room = createContext(Infinity)
export function WithAside({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(Infinity)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(() => setRoom(el.clientWidth))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return <Room.Provider value={room}><div ref={box} className="with-aside">{children}</div></Room.Provider>
}

// Tools used now and then: in the bar where there is room, gathered under one "More" on a phone, where the bar is
// kept to what is used most and the rest rise in a sheet under the thumb.
export function Spill({ children }: { children: ReactNode }) {
  const surface = useSurface()
  if (surface !== 'sheet') return <>{children}</>
  return <Menu quiet icon={Ellipsis} label="More" hint="More for this file"><div className="spill">{children}</div></Menu>
}
