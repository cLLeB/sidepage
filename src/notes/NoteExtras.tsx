import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { saveFileAs } from '../lib/platform'

// Extras for a written note, each from an established project fetched on first use (lib/addons.ts):
// a visual equation editor (MathLive), the note as slides (Marp) and as a PowerPoint file (PptxGenJS).

// ── Equation editor: MathLive (arnog/mathlive, MIT) ──
const MATHLIVE = 'mathlive@0.111.4'
export function EquationDialog({ onInsert, onClose }: { onInsert(latex: string): void; onClose(): void }) {
  const host = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLElement & { value: string } | null>(null)
  const [state, setState] = useState('Fetching the equation editor…')
  useEffect(() => {
    let gone = false
    void addon<{ MathfieldElement: { fontsDirectory: string; soundsDirectory: string | null } }>(fromNpm(MATHLIVE)).then(({ MathfieldElement }) => {
      if (gone || !host.current) return
      MathfieldElement.fontsDirectory = fromNpm(MATHLIVE, 'fonts/')
      MathfieldElement.soundsDirectory = null
      const made = document.createElement('math-field') as HTMLElement & { value: string }
      made.className = 'equation-field'
      host.current.replaceChildren(made)
      field.current = made
      setState('')
      setTimeout(() => made.focus(), 50)
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true }
  }, [])
  const insert = () => { const latex = field.current?.value.trim(); if (latex) onInsert(latex); onClose() }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette equation-dialog" role="dialog" aria-label="Equation" onClick={e => e.stopPropagation()}>
        <h2>Equation</h2>
        <p className="guide-wait">Type maths as you would say it (x^2, sqrt, frac, alpha…), or use the keyboard that opens below.</p>
        {state && <p className="guide-wait">{state}</p>}
        <div ref={host} />
        <div className="dialog-actions">
          <button className="soft" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={!!state} onClick={insert}>Put it in the note</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// A note in slides: a new slide at each heading (the first heading's slide holds what comes before it).
const asSlides = (markdown: string) => {
  let first = true
  return markdown.replace(/^(#{1,2}) /gm, heading => {
    if (first) { first = false; return heading }
    return `\n---\n\n${heading}`
  })
}

// ── The note as slides: Marp (marp-team/marp-core, MIT), shown full screen, one slide at a time ──
export function SlidesShow({ markdown, title, onClose }: { markdown: string; title: string; onClose(): void }) {
  const [page, setPage] = useState('')
  const [state, setState] = useState('Making the slides…')
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    let gone = false
    void addon<{ Marp: new (options: Record<string, unknown>) => { render(markdown: string): { html: string; css: string } } }>(fromNpm('@marp-team/marp-core@4.4.0')).then(({ Marp }) => {
      if (gone) return
      const marp = new Marp({ math: 'katex', html: false })
      const { html, css } = marp.render(`---\nmarp: true\ntheme: default\npaginate: true\n---\n\n${asSlides(markdown)}`)
      setPage(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title><style>${css}
html,body{margin:0;height:100%;background:#111;overflow:hidden}
div.marpit{height:100%;display:grid;place-items:center}
div.marpit>svg{display:none;width:100vw;height:100vh}
div.marpit>svg.on{display:block}
</style></head><body>${html}<script>
const all=[...document.querySelectorAll('div.marpit>svg')];let at=0;
const show=()=>all.forEach((s,i)=>s.classList.toggle('on',i===at));show();
const go=by=>{at=Math.max(0,Math.min(all.length-1,at+by));show()};
addEventListener('keydown',e=>{if(['ArrowRight','PageDown',' ','Enter'].includes(e.key))go(1);if(['ArrowLeft','PageUp','Backspace'].includes(e.key))go(-1);if(e.key==='Escape')parent.postMessage('sidepage-slides-close','*')});
addEventListener('click',e=>go(e.clientX>innerWidth/3?1:-1));
</script></body></html>`)
      setState('')
    }).catch(error => setState(addonProblem(error)))
    return () => { gone = true }
  }, [markdown, title])
  useEffect(() => {
    const close = (e: MessageEvent) => { if (e.data === 'sidepage-slides-close') onClose() }
    window.addEventListener('message', close)
    return () => window.removeEventListener('message', close)
  }, [onClose])
  useEffect(() => { if (page) setTimeout(() => frame.current?.contentWindow?.focus(), 100) }, [page])
  const save = () => saveFileAs(`${title}.html`, new TextEncoder().encode(page))
  return createPortal(
    <div className="slides-show">
      {state ? <p className="slides-state">{state}</p> : <iframe ref={frame} title={title} srcDoc={page + '<script>addEventListener("wheel",e=>{if(e.ctrlKey||e.metaKey)e.preventDefault()},{passive:false})</script>'} sandbox="allow-scripts" />}
      <div className="slides-bar">
        <button className="soft" disabled={!page} onClick={() => void save()}>Save as a web page</button>
        <button className="slides-close" aria-label="Close the slides" onClick={onClose}><X size={20} aria-hidden /></button>
      </div>
    </div>,
    document.body,
  )
}

// ── The note as a PowerPoint file: PptxGenJS (gitbrent/PptxGenJS, MIT), a slide per heading ──
const plain = (line: string) => line.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~>#]/g, '').replace(/<[^>]+>/g, '').trim()
export async function saveAsPowerPoint(markdown: string, title: string) {
  type Deck = { title: string; layout: string; addSlide(): { addText(text: unknown, options: Record<string, unknown>): void }; write(options: { outputType: string }): Promise<Uint8Array> }
  const { default: PptxGenJS } = await addon<{ default: new () => Deck }>(fromNpm('pptxgenjs@4.0.1'))
  const deck = new PptxGenJS()
  deck.layout = 'LAYOUT_WIDE'
  deck.title = title
  const parts = asSlides(markdown).split(/\n---\n/)
  for (const part of parts) {
    const lines = part.split('\n')
    const headingAt = lines.findIndex(line => /^#{1,3} /.test(line))
    const heading = headingAt >= 0 ? plain(lines[headingAt]) : title
    const body = lines.filter((_, i) => i !== headingAt).map(plain).filter(Boolean).filter(line => !/^-{3,}$/.test(line) && !/^\|?[-: |]+\|?$/.test(line))
    const slide = deck.addSlide()
    slide.addText(heading, { x: 0.5, y: 0.35, w: 12.3, h: 0.9, fontSize: 30, bold: true, color: '222222' })
    if (body.length) slide.addText(body.slice(0, 14).map(text => ({ text: text.replace(/^[-+] /, '').replace(/^\d+\. /, ''), options: { bullet: /^[-+] |^\d+\. /.test(text) ? true : false, breakLine: true } })), { x: 0.6, y: 1.4, w: 12.1, h: 5.6, fontSize: 18, color: '333333', valign: 'top' })
  }
  const bytes = await deck.write({ outputType: 'uint8array' })
  await saveFileAs(`${title}.pptx`, bytes)
}
