import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { LucideIcon } from 'lucide-react'

// One control in a toolbar: an icon with its name beside it. Where the bar is short of room the name drops
// away (see index.css) and stays available as the tooltip and for screen readers.
export function Tool({ icon: Icon, label, hint, on, quiet, disabled, onClick }: {
  icon: LucideIcon
  label: string
  hint?: string
  on?: boolean
  // Icon only, wherever it is shown.
  quiet?: boolean
  disabled?: boolean
  onClick(): void
}) {
  return (
    <button
      className={['tool', on && 'on', quiet && 'quiet'].filter(Boolean).join(' ')}
      title={hint ?? label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={18} strokeWidth={1.9} aria-hidden />
      <span className="tool-label">{label}</span>
    </button>
  )
}

// Phones show menus as a sheet from the bottom of the screen, within reach of the thumb.
export const sheetNow = () => matchMedia('(max-width: 700px)').matches

// Where a floating panel goes beside the thing that opened it (docs/design/system.md, Overlays): under it when there
// is room, else over it; lined up with its nearer edge; moved back inside the window; never taller than the room.
// Drawn in the top layer (document.body), so no panel can cut it off or paint over it.
export function placeBeside(panel: HTMLElement, anchor: DOMRect, gap = 6, edge = 8) {
  panel.style.position = 'fixed'
  panel.style.right = 'auto'
  panel.style.bottom = 'auto'
  panel.style.translate = 'none'
  panel.style.maxHeight = ''
  const width = panel.offsetWidth
  const below = innerHeight - anchor.bottom - gap - edge
  const above = anchor.top - gap - edge
  const natural = panel.scrollHeight
  const down = natural <= below || below >= above
  const room = Math.max(120, down ? below : above)
  const height = Math.min(natural, room)
  if (natural > room) { panel.style.maxHeight = `${room}px`; panel.style.overflowY = 'auto' }
  // The panel's nearer edge lines up with the button's: a button on the right half opens leftwards.
  let left = anchor.left + anchor.width / 2 > innerWidth / 2 ? anchor.right - width : anchor.left
  left = Math.min(Math.max(edge, left), innerWidth - edge - width)
  const top = down ? anchor.bottom + gap : anchor.top - gap - height
  panel.style.left = `${Math.round(left)}px`
  panel.style.top = `${Math.round(top)}px`
  panel.dataset.side = down ? 'bottom' : 'top'
  panel.style.transformOrigin = `${Math.round(Math.min(Math.max(anchor.left + anchor.width / 2 - left, 0), width))}px ${down ? 'top' : 'bottom'}`
}

// Arrow keys move between the choices of an open menu; Home and End go to the first and the last.
export function moveWithKeys(e: React.KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [role="menuitem"], input, select')]
    .filter(item => item.offsetParent !== null)
  if (!items.length) return
  e.preventDefault()
  const at = items.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
    : e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length
  items[next].focus()
}

// Only one menu is open at a time (Apple HIG: menus never cascade): opening one closes the other.
const MENU_OPENED = 'sidepage:menu-opened'
let menuIds = 0

// A toolbar control that opens a small panel beside itself: a list to pick from, or a few settings.
// Picking a button inside closes it; so does a tap anywhere else, Escape, or opening another menu.
export function Menu({ icon, label, hint, quiet, on, opener, wide, children }: {
  icon: LucideIcon
  label: string
  hint?: string
  quiet?: boolean
  on?: boolean
  // A window event that opens it from elsewhere.
  opener?: string
  // Room for two columns of tiles (a long menu of tools, the Study menu).
  wide?: boolean
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  const [open, setOpen] = useState(false)
  const [id] = useState(() => ++menuIds)
  const anchor = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const close = (giveBack = false) => {
    setOpen(false)
    if (giveBack) anchor.current?.querySelector<HTMLElement>('button')?.focus()
  }
  // On a computer the menu sits beside its button and keeps there while the window or a panel scrolls or resizes.
  useLayoutEffect(() => {
    const menu = panel.current
    if (!open || !menu || sheetNow()) return
    const place = () => { if (anchor.current) placeBeside(menu, anchor.current.getBoundingClientRect()) }
    place()
    addEventListener('resize', place)
    addEventListener('scroll', place, true)
    return () => { removeEventListener('resize', place); removeEventListener('scroll', place, true) }
  }, [open])
  useEffect(() => {
    if (!open) return
    window.dispatchEvent(new CustomEvent(MENU_OPENED, { detail: id }))
    const other = (e: Event) => { if ((e as CustomEvent<number>).detail !== id) setOpen(false) }
    window.addEventListener(MENU_OPENED, other)
    panel.current?.focus({ preventScroll: true })
    return () => window.removeEventListener(MENU_OPENED, other)
  }, [open, id])
  useEffect(() => {
    if (!opener) return
    const show = () => setOpen(true)
    window.addEventListener(opener, show)
    return () => window.removeEventListener(opener, show)
  }, [opener])
  return (
    <span className="menu-anchor" ref={anchor}>
      <Tool icon={icon} label={label} hint={hint} quiet={quiet} on={on || open} onClick={() => setOpen(!open)} />
      {open && createPortal(<>
        <div className="menu-backdrop" onClick={() => close()} />
        <div
          ref={panel}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          className={wide ? 'menu wide' : 'menu'}
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) } else moveWithKeys(e) }}
          onClick={e => { if ((e.target as HTMLElement).closest('button:not(.stay)')) close() }}
        >
          {typeof children === 'function' ? children(() => close()) : children}
        </div>
      </>, document.body)}
    </span>
  )
}
