import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, Globe, RotateCw } from 'lucide-react'
import MarkdownBody from './MarkdownBody'
import { Tool } from '../ui'
import { openLink } from '../lib/links'
import { keepWords } from '../lib/library'
import { setLiveText } from '../lib/liveText'
import { isTauri, isMobile, openOutside, tellPlace } from '../lib/platform'

// A page on the web as a tab beside the books (a .web file: its address on the first line, then the page's article
// as Markdown, which is what search, the guide and Ask AI read). On a computer the tab is a real browser: a web view
// of its own laid exactly over the tab (see src-tauri/src/web.rs), hidden whenever the tab is not in front or
// something of Sidepage's (a menu, a dialog, a dragged tab) is over it. On a phone, and in Reader view, the article.
const live = isTauri && !isMobile

export function webFile(url: string, title: string, article: string) {
  const name = (title || new URL(url).hostname).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  return new File([`${url}\n${article}`], `${name}.web`, { type: 'text/plain' })
}

export default function WebView({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  const [address, setAddress] = useState('')
  const [article, setArticle] = useState('')
  const [reader, setReader] = useState(!live)
  const host = useRef<HTMLDivElement>(null)
  const label = useRef(`web${Math.random().toString(36).slice(2, 10)}`)
  const opened = useRef(false)
  // A video (or anything) gone full screen in the page fills the whole window until Escape or its corner button.
  const full = useRef(false)

  // The file: the address, then the article. Its words are kept for search, the guide and Ask AI.
  useEffect(() => {
    void file.text().then(text => {
      const [first, ...rest] = text.split('\n')
      setUrl(first.trim())
      setAddress(first.trim())
      const body = rest.join('\n')
      setArticle(body)
      remember(body)
    })
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps
  const remember = (body: string) => {
    const parts: string[] = []
    for (const paragraph of body.split(/\n\s*\n/)) {
      if (parts.length && parts[parts.length - 1].length + paragraph.length < 4000) parts[parts.length - 1] += `\n\n${paragraph}`
      else if (paragraph.trim()) parts.push(paragraph)
    }
    if (parts.length) void keepWords(file.name, parts.map((part, i) => ({ place: `section=${i}`, text: part })))
  }

  // The live page: opened once its tab has a place, then kept over the tab wherever the tab goes.
  useEffect(() => {
    if (!live || !url) return
    let frame = 0, last = ''
    let invoke: typeof import('@tauri-apps/api/core').invoke | null = null
    void import('@tauri-apps/api/core').then(core => { invoke = core.invoke })
    const place = () => {
      frame = requestAnimationFrame(place)
      const el = host.current
      if (!invoke || !el) return
      const r = full.current ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : el.getBoundingClientRect()
      // Shown only when the tab is in front and nothing of Sidepage's lies over any of it.
      const points = [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + r.width / 2, r.top + r.height / 2], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]]
      // The clear sheet behind an open menu (it only catches the click that closes the menu) does not count.
      const topAt = (x: number, y: number) => document.elementsFromPoint(x, y).find(node => !node.classList.contains('menu-backdrop'))
      const free = full.current || r.width > 20 && r.height > 20 && points.every(([x, y]) => { const top = topAt(x, y); return !!top && el.contains(top) })
      const shown = free && !reader
      const now = shown ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : 'hidden'
      if (now === last) return
      last = now
      if (!opened.current) {
        if (!shown) return
        opened.current = true
        void invoke('web_open', { label: label.current, url, x: r.left, y: r.top, w: r.width, h: r.height }).catch(() => { opened.current = false; setReader(true) })
        return
      }
      void invoke('web_place', { label: label.current, x: r.left, y: r.top, w: r.width, h: r.height, shown })
    }
    frame = requestAnimationFrame(place)
    return () => cancelAnimationFrame(frame)
  }, [url, reader])
  useEffect(() => () => { if (live) void import('@tauri-apps/api/core').then(({ invoke }) => invoke('web_close', { label: label.current })) }, [])
  useEffect(() => {
    if (!live) return
    let stop = () => {}
    void import('@tauri-apps/api/event').then(({ listen }) => listen<[string, boolean]>('web-fullscreen', event => {
      if (event.payload[0] === label.current) full.current = event.payload[1]
    })).then(off => { stop = off })
    // Escape pressed while Sidepage itself has the keys still brings the page back from full screen.
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && full.current) void import('@tauri-apps/api/core').then(({ invoke }) => invoke('web_go', { label: label.current, to: 'leave-fullscreen' })) }
    window.addEventListener('keydown', keys, true)
    return () => { stop(); window.removeEventListener('keydown', keys, true) }
  }, [])

  // Ask AI, the guide and search read the page as it is now, straight from the tab (not from a copy made before).
  useEffect(() => {
    if (!live) return
    return setLiveText(file.name, async () => {
      if (!opened.current || reader) return article
      const { invoke } = await import('@tauri-apps/api/core')
      const answer = await invoke<string>('web_text', { label: label.current })
      let page: unknown = JSON.parse(answer)
      if (typeof page === 'string') page = JSON.parse(page)
      const { title, url: where, text } = page as { title: string; url: string; text: string }
      return text.trim() ? `# ${title}

${where}

${text}` : article
    })
  }, [file, article, reader])

  // A new page in the tab: its address shows, and its article is read in for search and Ask AI.
  useEffect(() => {
    if (!live) return
    let stop = () => {}
    void import('@tauri-apps/api/event').then(({ listen }) => listen<[string, string]>('web-page', event => {
      const [which, now] = event.payload
      if (which !== label.current) return
      setAddress(now)
      tellPlace({ book: file.name, place: 'section=0' })
      void import('../lib/webpage').then(({ articleFrom }) => articleFrom(now)).then(page => page.text()).then(text => { setArticle(text); remember(text) }).catch(() => {})
    })).then(off => { stop = off })
    return () => stop()
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: string) => { if (live) void import('@tauri-apps/api/core').then(({ invoke }) => invoke('web_go', { label: label.current, to })) }
  const visit = (typed: string) => {
    const next = /^https?:\/\//i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`
    if (live && !reader) go(next)
    else openLink(next)
  }

  return (
    <div className="viewer web-viewer">
      <div className="viewer-bar web-bar">
        {live && <>
          <Tool quiet icon={ArrowLeft} label="Back" onClick={() => go('back')} />
          <Tool quiet icon={ArrowRight} label="Forward" onClick={() => go('forward')} />
          <Tool quiet icon={RotateCw} label="Reload" onClick={() => go('reload')} />
        </>}
        <form className="web-address" onSubmit={e => { e.preventDefault(); visit(address) }}>
          <Globe size={15} aria-hidden />
          <input value={address} onChange={e => setAddress(e.target.value)} aria-label="Web address" spellCheck={false} />
        </form>
        {live && <Tool quiet icon={BookOpen} label={reader ? 'The page' : 'Reader view'} hint={reader ? 'The page as the site shows it' : 'Only the article, in your text size, with highlights and quotes'} on={reader} onClick={() => setReader(!reader)} />}
        <Tool quiet icon={ExternalLink} label="Open in your browser" onClick={() => void openOutside(address || url)} />
      </div>
      <div ref={host} className="viewer-body web-host">
        {reader && (article.trim()
          ? <div className="text-host markdown-host"><MarkdownBody text={article} onLink={openLink} /></div>
          : <div className="viewer-message">No article could be read from this page. Open it in your browser.</div>)}
      </div>
    </div>
  )
}
