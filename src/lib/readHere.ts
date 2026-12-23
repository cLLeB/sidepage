import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useReadAloud } from './speech'

// Read aloud for a page drawn in Sidepage itself (text, Markdown, Word, RTF, OpenDocument, an email…), as Edge's Read
// Aloud reads any page: from the words picked, or else from the top of what is in view, to the end, with the
// sentence being said lit (CSS Custom Highlights, the page left untouched) and kept in view as it goes.
const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'DT', 'DD', 'FIGCAPTION', 'CAPTION', 'DIV', 'SECTION', 'ARTICLE', 'TR'])
type Letter = { node: Text; at: number }
type Paragraph = { text: string; from: number }

function collect(host: HTMLElement) {
  const letters: Letter[] = []
  const paragraphs: Paragraph[] = []
  let joined = ''
  let current: Paragraph | null = null
  let lastBlock: Element | null = null
  const begin = () => { if (current?.text.trim()) paragraphs.push(current); current = { text: '', from: letters.length } }
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, {
    acceptNode: node => (node.parentElement?.closest('script, style, noscript, [aria-hidden="true"], .code-no, .grid-number') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    let block: Element | null = node.parentElement
    while (block && block !== host && !BLOCKS.has(block.tagName)) block = block.parentElement
    if (block !== lastBlock || !current) { begin(); lastBlock = block }
    const text = node.data
    for (let i = 0; i < text.length; i++) {
      // A blank line inside plain text starts a paragraph.
      if (text[i] === '\n' && text[i + 1] === '\n') { begin(); continue }
      current!.text += text[i]
      const ch = text[i].toLowerCase()
      if (/[\p{L}\p{N}]/u.test(ch)) { joined += ch; letters.push({ node, at: i }) }
    }
  }
  begin()
  return { letters, paragraphs, joined }
}

export function useReadHere(host: RefObject<HTMLElement | null>) {
  const voice = useReadAloud()
  const spokenTo = useRef(0)
  const found = useRef<ReturnType<typeof collect> | null>(null)
  const light = useCallback((sentence: string | null) => {
    const registry = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
    const Highlight = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight
    if (!registry || !Highlight) return
    registry.delete('sidepage-speaking')
    const all = found.current
    if (!sentence || !all) return
    const wanted = sentence.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    let from = all.joined.indexOf(wanted.slice(0, 60), spokenTo.current)
    if (from < 0) from = all.joined.indexOf(wanted.slice(0, 60))
    if (wanted.length < 2 || from < 0) return
    const first = all.letters[from], last = all.letters[Math.min(all.letters.length - 1, from + wanted.length - 1)]
    if (!first?.node.isConnected || !last?.node.isConnected) return
    const range = document.createRange()
    range.setStart(first.node, first.at)
    range.setEnd(last.node, last.at + 1)
    registry.set('sidepage-speaking', new Highlight(range))
    spokenTo.current = from + wanted.length
    // Kept in view: once it reaches the lower part of the panel, it is brought up to a third of the way down.
    const box = host.current
    if (!box) return
    const scroller = (() => { for (let el: HTMLElement | null = first.node.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el; return null })()
    if (!scroller) return
    const r = range.getBoundingClientRect(), view = scroller.getBoundingClientRect()
    if (r.top < view.top || r.bottom > view.top + view.height * 0.8) scroller.scrollBy({ top: r.top - view.top - view.height / 3, behavior: 'smooth' })
  }, [host])

  const toggle = useCallback(() => {
    if (voice.speaking) { voice.stop(); return }
    const box = host.current
    if (!box) return
    const all = collect(box)
    found.current = all
    if (!all.paragraphs.length) return
    // Where to start: the words picked, or the first words in view.
    let letter = 0
    const picked = getSelection()
    const point = picked && !picked.isCollapsed && box.contains(picked.anchorNode) ? { node: picked.getRangeAt(0).startContainer, at: picked.getRangeAt(0).startOffset } : null
    const top = (() => {
      if (point) return point
      const rect = box.getBoundingClientRect()
      const caret = (document as Document & { caretRangeFromPoint?(x: number, y: number): Range | null }).caretRangeFromPoint?.(rect.left + Math.min(60, rect.width / 3), Math.max(rect.top, 0) + 12)
      return caret && box.contains(caret.startContainer) ? { node: caret.startContainer, at: caret.startOffset } : null
    })()
    if (top) {
      const i = all.letters.findIndex(l => l.node === top.node && l.at >= top.at)
      if (i >= 0) letter = i
      else if (top.node.nodeType === 1) { const j = all.letters.findIndex(l => (top.node as Node).contains(l.node)); if (j >= 0) letter = j }
    }
    let p = Math.max(0, all.paragraphs.findLastIndex(par => par.from <= letter))
    spokenTo.current = all.paragraphs[p].from
    void voice.start(async () => {
      if (p >= all.paragraphs.length) return null
      // A few paragraphs at a time, each on its own line, so headings are read as headings.
      let text = ''
      while (p < all.paragraphs.length && text.length < 1200) text += `${all.paragraphs[p++].text.trim()}\n`
      return text
    }, light)
  }, [host, voice, light])

  // The light goes out when the reading stops.
  useEffect(() => { if (!voice.speaking) (CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete('sidepage-speaking') }, [voice.speaking])
  useEffect(() => {
    if (document.getElementById('sidepage-speaking-style')) return
    const style = document.createElement('style')
    style.id = 'sidepage-speaking-style'
    style.textContent = '::highlight(sidepage-speaking) { background-color: rgba(255, 216, 77, 0.55); }'
    document.head.append(style)
  }, [])
  return { ...voice, toggle }
}
