import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import '../notes.css'

// The frame of a tool that works on files picked in it (joining, renaming, comparing folders…): its name, a line saying
// what it does, its own fields, what it is doing now, and its buttons at the foot. Escape or a tap outside closes it,
// unless it is in the middle of something.
export function ToolSheet({ name, note, said, busy, wide, actions, children, onClose }: { name: string; note?: ReactNode; said?: string; busy?: boolean; wide?: boolean; actions?: ReactNode; children?: ReactNode; onClose(): void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy && !document.querySelector('.diff-sheet')) onClose() }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose, busy])
  return createPortal(
    <div className="palette-shade" onClick={() => { if (!busy) onClose() }}>
      <div className={wide ? 'palette shrink tool-sheet wide' : 'palette shrink tool-sheet'} role="dialog" aria-label={name} onClick={e => e.stopPropagation()}>
        <div className="study-sheet-head"><b>{name}</b><button className="menu-x" aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button></div>
        {note && <p className="menu-note">{note}</p>}
        {children}
        {said && <p className="menu-note" role="status">{said}</p>}
        {actions && <div className="shrink-go">{actions}</div>}
      </div>
    </div>, document.body)
}
