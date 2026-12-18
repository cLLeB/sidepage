// Bars of tools that scroll sideways (on a phone, or in a narrow panel) fade at the edge where more tools wait, so
// it is plain that there is more to swipe to. Every bar, whichever viewer drew it, is watched.
const BARS = '.viewer-bar, .note-bar, .page-bar'
//
// A bar is one row (docs/design/system.md, Bars). When its tools do not fit with their names, the names give way
// (they stay as the tooltips); only when the bare icons still do not fit does it scroll, with the fading edge.
const mark = (bar: Element) => {
  const el = bar as HTMLElement
  // A bar whose tab was closed is no longer watched.
  if (!el.isConnected) { sizes.unobserve(el); return }
  if (el.dataset.compact !== 'true') {
    if (el.scrollWidth - el.clientWidth > 4) { el.dataset.full = String(el.scrollWidth); el.dataset.compact = 'true' }
  } else if (el.clientWidth >= Number(el.dataset.full || Infinity) + 8) el.dataset.compact = 'false'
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
  // Tools that arrive after the bar (a file still loading) do not change its size: its own row is watched for them.
  new MutationObserver(() => mark(bar)).observe(bar, { childList: true })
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
