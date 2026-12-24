import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { showPage, type Draw } from '../lib/print'

// What will be printed, a page at a time, beside the fields that shape it.
export function PrintView({ size, count, draw }: { size: [number, number]; count: number; draw: Draw }) {
  const [at, setAt] = useState(0), view = useRef<HTMLCanvasElement>(null), page = Math.min(at, count - 1)
  useEffect(() => { if (page >= 0) showPage(view.current, size, page, draw) }, [size, page, draw])
  return (
    <div className="labels-view">
      <canvas ref={view} aria-hidden />
      {count > 1 && <div className="copies-row"><button className="soft" aria-label="Previous page" disabled={!page} onClick={() => setAt(page - 1)}><ChevronLeft size={15} aria-hidden /></button><small translate="no">{page + 1} / {count}</small><button className="soft" aria-label="Next page" disabled={page >= count - 1} onClick={() => setAt(page + 1)}><ChevronRight size={15} aria-hidden /></button></div>}
    </div>
  )
}
