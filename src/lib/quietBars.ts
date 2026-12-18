// The file first. A viewer's bar of tools no longer takes a strip above the file: it floats over it as a small pill
// and steps aside while the file is read, coming back the moment it is wanted.
//   computer: the pill at the top of the file; it fades once the pointer rests, and returns when the pointer moves
//             over the file, a key is pressed, or the pointer comes near the top edge;
//   tablet:   the pill at the top, kept clear of the dock at the foot of the screen; a tap on the file shows or
//             hides it;
//   phone:    the pill at the foot, under the thumb and above the tabs; a tap shows or hides it, and a small line
//             marks where it waits.
// It stays while it is being used: a field in it has the focus, the pointer is on it, or one of its menus is open.
// While the file is being edited it gives way to the editor's own bar, which has Save and Done. Each file shows it for a few seconds on opening, so it is learnt where it is.
// It is a choice, not the default (docs/design/system.md): out of the box every file's bar sits above the file and
// nothing floats over it. "Bars: step aside while I read" (Go to anything) turns the pill on; "Bars: always show"
// turns it off again. The PDF viewer's bar follows its own layout (PdfView.tsx).

const IDLE = 2600
const PREF = 'sidepage:bars'
export const barsAlways = () => localStorage.getItem(PREF) !== 'quiet'
export const setBarsAlways = (always: boolean) => { localStorage.setItem(PREF, always ? 'always' : 'quiet'); window.dispatchEvent(new Event('sidepage:bars')); apply() }

const form = () => { const app = document.querySelector('.app'); return app?.classList.contains('phone') ? 'phone' : app?.classList.contains('tablet') ? 'tablet' : 'desktop' }
const timers = new WeakMap<HTMLElement, number>()
const known = new WeakSet<HTMLElement>()

// Being used: it must not slip away under the hand.
const inUse = (viewer: HTMLElement) => {
  const bar = viewer.querySelector(':scope > .viewer-bar')
  if (!bar) return true
  return bar.matches(':focus-within, :hover') || !!bar.querySelector('.menu, .menu-backdrop') || !!document.querySelector('body > .menu')
    || !!viewer.querySelector('.zim-hits, .crop-layer, .unlock')
}

// When each bar was last woken: a pointer moving sends dozens of events a second, and the bar needs waking once.
const woken = new WeakMap<HTMLElement, number>()
function wake(viewer: HTMLElement, ms = IDLE) {
  const now = Date.now()
  if (viewer.dataset.awake === 'true' && now - (woken.get(viewer) ?? 0) < 400) return
  woken.set(viewer, now)
  if (viewer.dataset.awake !== 'true') viewer.dataset.awake = 'true'
  clearTimeout(timers.get(viewer))
  timers.set(viewer, window.setTimeout(() => rest(viewer), ms))
}
function rest(viewer: HTMLElement) {
  if (inUse(viewer)) return wake(viewer)
  viewer.dataset.awake = 'false'
}

const INTERACTIVE = 'a, button, input, select, textarea, label, [contenteditable="true"], [role="button"], .leaflet-container, canvas, iframe, .aside, .viewer-bar'

function take(viewer: HTMLElement) {
  if (known.has(viewer)) return
  known.add(viewer)
  // A web page is a layer of its own above the app: nothing may float over it, so its bar stays a strip.
  if (viewer.classList.contains('web-viewer')) return
  viewer.classList.add('quiet-bars')
  // Shown on opening, so it is found.
  wake(viewer, 3800)
  // A computer: the pointer moving over the file wakes the bar; near the top edge it stays.
  viewer.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') wake(viewer) })
  viewer.addEventListener('keydown', () => wake(viewer))
  viewer.addEventListener('focusin', () => wake(viewer))
  // Touch: a tap on the file itself (not on a link, a button or a drawing) shows or hides the bar.
  let start: { x: number; y: number } | null = null
  viewer.addEventListener('pointerdown', e => { start = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null })
  viewer.addEventListener('pointerup', e => {
    if (!start || e.pointerType !== 'touch') return
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10
    start = null
    if (moved || (e.target as HTMLElement).closest(INTERACTIVE)) return
    if (viewer.dataset.awake === 'true') { clearTimeout(timers.get(viewer)); viewer.dataset.awake = 'false' } else wake(viewer, 5000)
  })
  // Pages shown in a frame of their own (a library's article, an email, typeset LaTeX) pass the pointer on too.
  const frames = () => viewer.querySelectorAll('iframe').forEach(frame => {
    const bind = () => { try { frame.contentDocument?.addEventListener('pointermove', () => wake(viewer)) } catch { /* another site's page */ } }
    if (!(frame as HTMLIFrameElement & { quietBound?: boolean }).quietBound) { (frame as HTMLIFrameElement & { quietBound?: boolean }).quietBound = true; frame.addEventListener('load', bind) ; bind() }
  })
  // Frames and the editor, looked for only among what was just added or taken away (once a frame at most).
  let looking = 0
  const editing = () => { const on = !!viewer.querySelector('.editor'); if (viewer.classList.contains('editing') !== on) viewer.classList.toggle('editing', on) }
  new MutationObserver(records => {
    if (looking) return
    const matters = records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element && (node.matches('iframe, .editor') || !!node.querySelector?.('iframe, .editor'))))
    if (matters) looking = requestAnimationFrame(() => { looking = 0; frames(); editing() })
  }).observe(viewer, { childList: true, subtree: true })
  frames()
  editing()
  // A thin band along the edge where the pill waits catches the pointer coming to it.
  const edge = document.createElement('div')
  edge.className = 'bar-edge'
  edge.addEventListener('pointerenter', () => wake(viewer))
  viewer.appendChild(edge)
}

// Set only when it changes: a write on the page's root makes the whole page work its styles out again.
const setRoot = (key: 'bars' | 'form', value: string) => { if (document.documentElement.dataset[key] !== value) document.documentElement.dataset[key] = value }
function apply() {
  const always = barsAlways()
  setRoot('bars', always ? 'always' : 'quiet')
  setRoot('form', form())
  if (always) return
  for (const bar of document.querySelectorAll<HTMLElement>('.viewer > .viewer-bar')) take(bar.parentElement as HTMLElement)
}

// New viewers are taken as they come (only what was just added is looked at, not the whole page on every change).
const fresh = new Set<HTMLElement>()
let queued = 0
new MutationObserver(records => {
  for (const record of records) for (const node of record.addedNodes) {
    if (!(node instanceof Element)) continue
    if (node.matches('.viewer')) fresh.add(node as HTMLElement)
    else if (node.firstElementChild) node.querySelectorAll<HTMLElement>('.viewer').forEach(viewer => fresh.add(viewer))
  }
  if (fresh.size && !queued) queued = requestAnimationFrame(() => {
    queued = 0
    if (!barsAlways()) fresh.forEach(viewer => { if (viewer.querySelector(':scope > .viewer-bar')) take(viewer) })
    fresh.clear()
  })
}).observe(document.body, { childList: true, subtree: true })
// The device's form (computer, tablet, phone) follows the app's own.
const followForm = () => setRoot('form', form())
addEventListener('resize', followForm)
const watchApp = () => { const app = document.querySelector('.app'); if (app) new MutationObserver(followForm).observe(app, { attributes: true, attributeFilter: ['class'] }); else requestAnimationFrame(watchApp) }
watchApp()
apply()
