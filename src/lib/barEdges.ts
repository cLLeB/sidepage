// Bars of tools that scroll sideways (on a phone, or in a narrow panel) fade at the edge where more tools wait, so
// it is plain that there is more to swipe to. Every bar, whichever viewer drew it, is watched.
const BARS = '.viewer-bar, .note-bar, .page-bar'
const mark = (bar: Element) => {
  const el = bar as HTMLElement
  // A bar whose tab was closed is no longer watched.
  if (!el.isConnected) { sizes.unobserve(el); return }
  const more = el.scrollWidth - el.clientWidth > 4
  const left = String(more && el.scrollLeft > 4), right = String(more && el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  // Written only when it changes: a write makes the page work its styles out again.
  if (el.dataset.moreLeft !== left) el.dataset.moreLeft = left
  if (el.dataset.moreRight !== right) el.dataset.moreRight = right
}
const sizes = new ResizeObserver(entries => entries.forEach(entry => mark(entry.target)))
const seen = new WeakSet<Element>()
const take = (bar: Element) => {
  if (seen.has(bar)) return
  seen.add(bar)
  sizes.observe(bar)
  bar.addEventListener('scroll', () => mark(bar), { passive: true })
}
// Only bars just added are looked at (not every bar on every change of the page: a PDF or a note changes the page
// many times a second, and measuring every bar each time made the whole app lag).
const fresh = new Set<Element>()
let queued = 0
new MutationObserver(records => {
  for (const record of records) for (const node of record.addedNodes) {
    if (!(node instanceof Element)) continue
    if (node.matches(BARS)) fresh.add(node)
    else if (node.firstElementChild) node.querySelectorAll(BARS).forEach(bar => fresh.add(bar))
  }
  if (fresh.size && !queued) queued = requestAnimationFrame(() => { queued = 0; fresh.forEach(take); fresh.clear() })
}).observe(document.body, { childList: true, subtree: true })
document.querySelectorAll(BARS).forEach(take)
