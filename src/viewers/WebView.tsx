import { useEffect, useRef, useState } from 'react'
import { lazy, Suspense } from 'react'
import { ArrowLeft, ArrowRight, Archive, BookOpen, ExternalLink, Globe, MessagesSquare, QrCode, RotateCw } from 'lucide-react'
import MarkdownBody from './MarkdownBody'
import { Menu, Tool } from '../ui'
import type { WebExtra } from './WebExtras'
const WebExtras = lazy(() => import('./WebExtras'))
import { openLink } from '../lib/links'
import { keepWords } from '../lib/library'
import { setLiveText } from '../lib/liveText'
import { onPlace, openOutside, tellPlace } from '../lib/platform'
import { liveWeb, webTab, hear } from '../lib/webTabs'

// A page on the web as a tab beside the books (a .web file: its address on the first line, then the page's article
// as Markdown, which is what search, the guide and Ask AI read). On a computer the tab is a real browser: a web view
// of its own laid exactly over the tab (see lib/webTabs.ts), on a computer and on Android alike, hidden whenever the tab is not in front or
// something of Sidepage's (a menu, a dialog, a dragged tab) is over it. In Reader view (and the web version), the article.
const live = liveWeb

export function webFile(url: string, title: string, article: string) {
  const name = (title || new URL(url).hostname).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  return new File([`${url}\n${article}`], `${name}.web`, { type: 'text/plain' })
}

export default function WebView({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  const [address, setAddress] = useState('')
  const [article, setArticle] = useState('')
  const [reader, setReader] = useState(!live)
  const [extra, setExtra] = useState<WebExtra | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const label = useRef(`web${Math.random().toString(36).slice(2, 10)}`)
  const opened = useRef(false)
  // A video (or anything) gone full screen in the page fills the whole window until Escape or its corner button.
  const full = useRef(false)
  // Whether the page was last told Sidepage is in full screen (it then shows the button that leaves it).
  const focused = useRef(false)
  // The address the tab shows now (the address box may hold one being typed).
  const shown = useRef('')

  // The file: the address, then the article. Its words are kept for search, the guide and Ask AI.
  useEffect(() => {
    void file.text().then(text => {
      const [first, ...rest] = text.split('\n')
      setUrl(first.trim())
      setAddress(first.trim())
      if (first.trim()) { shown.current = first.trim(); tellPlace({ book: file.name, place: `url=${first.trim()}` }) }
      const body = rest.join('\n')
      setArticle(body)
      remember(body)
      // Opened at once, without its article: read in now, in the background, for search, the guide and Ask AI.
      if (!body.trim() && first.trim()) void import('../lib/webpage').then(({ articleFrom }) => articleFrom(first.trim())).then(page => page.text()).then(text => { setArticle(a => a || text); remember(text) }).catch(() => {})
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

  // The live page: opened once its tab has a place, then kept over the tab wherever the tab goes. It is placed
  // again only when something may have moved it or covered it (the tab resized, the window resized, a menu or a
  // dialog opened, full screen), and looked at twice a second besides: not on every frame, which kept the app busy.
  const replace = useRef(() => {})
  useEffect(() => {
    if (!live || !url) return
    let frame = 0, last = ''
    const place = () => {
      frame = 0
      const el = host.current
      if (!el) return
      const r = full.current ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : el.getBoundingClientRect()
      // Sidepage's full screen: the page draws the button that leaves it (Sidepage's own would lie under the page).
      const focusNow = !!document.querySelector('.app.focus')
      if (opened.current && focusNow !== focused.current) { focused.current = focusNow; webTab.focusButton(label.current, focusNow) }
      // Shown only when the tab is in front and nothing of Sidepage's lies over any of it (a few points across it).
      const points: number[][] = []
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) points.push([r.left + 4 + (r.width - 8) * i / 2, r.top + 4 + (r.height - 8) * j / 2])
      // The clear sheet behind an open menu (it only catches the click that closes the menu) does not count, nor the
      // divider beside the tab (on a touch screen it reaches over the tab's edge), nor the tab's own bar.
      const topAt = (x: number, y: number) => document.elementsFromPoint(x, y).find(node => !node.classList.contains('menu-backdrop') && !node.closest('.dv-sash'))
      // An open menu over any of the tab, however small, counts.
      const menuOver = [...document.querySelectorAll('.menu-backdrop')].some(sheet => {
        const m = sheet.nextElementSibling?.getBoundingClientRect()
        return !!m && m.width > 0 && m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top
      })
      const viewer = el.closest('.viewer')
      const free = full.current || !menuOver && r.width > 20 && r.height > 20 && points.every(([x, y]) => { const top = topAt(x, y); return !!top && (el.contains(top) || !!viewer?.contains(top)) })
      const shown = free && !reader
      const now = shown ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : 'hidden'
      if (now === last) return
      last = now
      if (!opened.current) {
        if (!shown) return
        opened.current = true
        webTab.open(label.current, url, r).catch(() => { opened.current = false; setReader(true) })
        return
      }
      webTab.place(label.current, r, shown)
    }
    const soon = () => { if (!frame) frame = requestAnimationFrame(place) }
    replace.current = soon
    const sized = new ResizeObserver(soon)
    if (host.current) sized.observe(host.current)
    sized.observe(document.documentElement)
    // Menus and dialogs come and go as children of the page or of the app.
    const covers = new MutationObserver(soon)
    covers.observe(document.body, { childList: true })
    const app = document.querySelector('.app')
    if (app) covers.observe(app, { childList: true, attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', soon)
    window.addEventListener('pointerup', soon, true)
    window.addEventListener('keyup', soon, true)
    const every = window.setInterval(soon, 500)
    soon()
    return () => { cancelAnimationFrame(frame); sized.disconnect(); covers.disconnect(); window.removeEventListener('resize', soon); window.removeEventListener('pointerup', soon, true); window.removeEventListener('keyup', soon, true); clearInterval(every); replace.current = () => {} }
  }, [url, reader])
  useEffect(() => () => { if (live) webTab.close(label.current) }, [])
  useEffect(() => {
    if (!live) return
    // On a computer the page itself fills the window in full screen; on Android a screen of its own does.
    const stop = hear(news => { if (news.kind === 'fullscreen' && news.label === label.current) { full.current = news.on; replace.current() } })
    // Escape pressed while Sidepage itself has the keys still brings the page back from full screen.
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && full.current) webTab.go(label.current, 'leave-fullscreen') }
    window.addEventListener('keydown', keys, true)
    return () => { stop(); window.removeEventListener('keydown', keys, true) }
  }, [])

  // Ask AI, the guide and search read the page as it is now, straight from the tab (not from a copy made before).
  useEffect(() => {
    if (!live) return
    return setLiveText(file.name, async () => {
      if (!opened.current || reader) return article
      const page = await webTab.text(label.current)
      if (!page) return article
      const { title, url: where, text } = page
      return text?.trim() ? `# ${title}

${where}

${text}` : article
    })
  }, [file, article, reader])

  // Brought to the front again (Sidepage then names the tab with no place): its address is the place.
  useEffect(() => onPlace(now => {
    if (now.book === file.name && !now.place && shown.current) tellPlace({ book: file.name, place: `url=${shown.current}` })
  }), [file])

  // A new page in the tab: its address shows, and its article is read in for search and Ask AI.
  useEffect(() => {
    if (!live) return
    const stop = hear(news => {
      if (news.kind !== 'page' || news.label !== label.current) return
      const now = news.url
      setAddress(now)
      // A new page in Sidepage's full screen gets the button again.
      if (focused.current) webTab.focusButton(label.current, true)
      // The place of a web tab is the address it shows: a linked device carries on at that very page.
      shown.current = now
      tellPlace({ book: file.name, place: `url=${now}` })
      void import('../lib/webpage').then(({ articleFrom }) => articleFrom(now)).then(page => page.text()).then(text => { setArticle(text); remember(text) }).catch(() => {})
    })
    return () => stop()
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: string) => { if (live) webTab.go(label.current, to) }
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
        <Menu quiet icon={MessagesSquare} label="About this page" hint="Others’ public notes on it, a saved copy, its address for your phone">
          <Tool icon={MessagesSquare} label="Others’ notes" hint="Public notes other readers wrote on this page (Hypothesis)" onClick={() => setExtra('annotations')} />
          <Tool icon={Archive} label="Saved copy" hint="The page as the Internet Archive kept it: for a page gone or changed" onClick={() => setExtra('wayback')} />
          <Tool icon={QrCode} label="To your phone" hint="Its address as a QR code" onClick={() => setExtra('qr')} />
        </Menu>
        <Tool quiet icon={ExternalLink} label="Open in your browser" onClick={() => void openOutside(address || url)} />
      </div>
      {extra && <Suspense fallback={null}><WebExtras kind={extra} address={address || url} title={file.name.replace(/\.web$/, '')} onGo={next => visit(next)} onClose={() => setExtra(null)} /></Suspense>}
      <div ref={host} className="viewer-body web-host">
        {reader && (article.trim()
          ? <div className="text-host markdown-host"><MarkdownBody text={article} onLink={openLink} /></div>
          : <div className="viewer-message">No article could be read from this page. Open it in your browser.</div>)}
      </div>
    </div>
  )
}
