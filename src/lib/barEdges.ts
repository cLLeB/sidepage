// Bars of tools that scroll sideways (on a phone, or in a narrow panel) fade at the edge where more tools wait, so
// it is plain that there is more to swipe to. Every bar, whichever viewer drew it, is watched.
const BARS = '.viewer-bar, .note-bar, .page-bar'
const mark = (bar: Element) => {
  const el = bar as HTMLElement
  // A bar whose tab was closed is no longer watched.
  if (!el.isConnected) { sizes.unobserve(el); return }
  const more = el.scrollWidth - el.clientWidth > 4
  el.dataset.moreLeft = String(more && el.scrollLeft > 4)
  el.dataset.moreRight = String(more && el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
}
const sizes = new ResizeObserver(entries => entries.forEach(entry => mark(entry.target)))
const seen = new WeakSet<Element>()
const watch = () => {
  for (const bar of document.querySelectorAll(BARS)) {
    if (seen.has(bar)) { mark(bar); continue }
    seen.add(bar)
    sizes.observe(bar)
    bar.addEventListener('scroll', () => mark(bar), { passive: true })
    mark(bar)
  }
}
let queued = 0
new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; watch() }) }).observe(document.body, { childList: true, subtree: true })
watch()
