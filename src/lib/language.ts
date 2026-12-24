import { getPref, setPref } from './prefs'

// The language of Sidepage's own words: its buttons, menus and messages. The words are written in English in the
// app; in French, each piece of interface text is swapped for its French as it appears on screen (and swapped back
// when English is chosen again). What the reader brought — book pages, notes, mind maps, drawings, titles — is
// left exactly as it is.
export type Language = 'en' | 'fr'
export const LANGUAGES: Record<Language, string> = { en: 'English', fr: 'Français' }
export const uiLanguage = () => getPref<Language>('language', 'en')
// For dates and times written out ("mardi 20 octobre"): the interface's language, or the device's own.
export const uiLocale = () => (uiLanguage() === 'fr' ? 'fr-FR' : undefined)

// Places whose words are the reader's, never the app's.
const CONTENT = [
  '.ProseMirror', '.textLayer', '.pdfViewer', 'foliate-view', '.office-host', '.text-host', '.plain-text', '.html-frame',
  '.excalidraw', '.mindmap-note', '.curl-book', '.flipbook', '.ppt-host', '.slide-book', '.djvu-page', '.image-host',
  '.kin', '.gist', '.quiz-item p', '.review-front', '.review-back', '.highlight-text', '.highlight-comment', '.cite pre',
  '.book-name', '.hero-title', '.bound-title', '.plan-name', '.timeline span', '.translate-from', '.translate-to', '.meaning',
  '.diff-line', '.remembered q', '.exam-miss p', '.exam-choice', '.chip:not(.home *)', '.teach textarea', '.dv-default-tab-content',
  '.crossword-clues li', '.speed-word', '.link-code', '.sums', '.ai-answer', '.ai-said',
  'input', 'textarea',
].join(', ')
// What is inside an opened file, whichever viewer shows it: its cells, its code, its names. Never translated, neither the
// words nor what is said of them on hover: a cell shown in French would be saved in French.
const INSIDE = [
  '[translate="no"]',
  '.note-name', '.lane input', '.sheet-host', '.sheet-formula', '.code-scroll', '.any-text', '.sql-table', '.np-table', '.diagram-svg', '.diagram-stage svg', '.bpmn-host', '.map-canvas',
  '.plist-row:not(.plist-head) .plist-key', '.plist-row:not(.plist-head) .plist-value', '.value-tree', '.tree-path', '.data-node-name',
  '.notebook-cell .markdown-body', '.notebook-cell pre', '.notebook-out', '.markdown-body', '.tex-plain',
  '.mail-head h2', '.mail-names', '.mail-body', '.mail-list', '.pst-list', '.pst-subject', '.pst-head b',
  '.contact-card h2', '.contact-card dd', '.aside-list .row-main', '.map-chosen h4', '.map-chosen dd', '.map-list', '.leaflet-popup', '.leaflet-tooltip',
  '.small-path', '.small-target code', '.cue', '.agenda-event b', '.agenda-event small', '.month-event', '.gantt-name b', '.gantt-chart .gantt-row span', '.section-name',
  '.nodeLabel', '.edgeLabel', '.cluster-label', '.media-title', '.tracker-names', '.tracker-title', '.file-facts b', '.odp-slide', '.xps-pages', '.layer-list', '.any-card h3', '.dxf-host svg', '.music-host svg',
].join(', ')
// …but a tab's title starts with the app's word for the panel ("Notes · …"), which is translated by pattern.
const TAB = '.dv-default-tab-content'

let table: Record<string, string> = {}
// For words drawn into a file made here (a certificate, an invoice), which the translator of the screen never sees.
export const t = (text: string) => table[text] ?? text
let patterns: [RegExp, string | ((...parts: string[]) => string)][] = []
const originals = new Map<Node, string>()
const originalAttributes = new Map<Element, Record<string, string>>()
const ATTRIBUTES = ['title', 'aria-label', 'placeholder']
let watcher: MutationObserver | null = null
let busy = false

// What the translator itself wrote: never taken for new English text and translated again.
const written = new Set<string>()
function french(text: string): string | null {
  if (written.has(text)) return null
  const plain = text.trim()
  if (!plain || !/[A-Za-z]/.test(plain)) return null
  const exact = table[plain]
  if (exact !== undefined) return text.replace(plain, exact)
  for (const [pattern, swap] of patterns) {
    const match = plain.match(pattern)
    if (!match) continue
    const out = typeof swap === 'string' ? plain.replace(pattern, swap) : swap(...(match as unknown as string[]))
    // A part matched by a pattern may itself be interface text ("Theme: Dark" → "Thème : Sombre").
    return text.replace(plain, out.replace(/(?<=: )(.+)$/, part => table[part] ?? part))
  }
  return null
}

function translateText(node: Text) {
  const parent = node.parentElement
  if (!parent) return
  const inTab = parent.closest(TAB)
  if (!inTab && (parent.closest(CONTENT) || parent.closest(INSIDE))) return
  const before = node.data
  if (inTab && !/^(Notes|Canvas|Mind map) · /.test(before)) return
  const after = french(before)
  if (after === null || after === before) return
  if (!originals.has(node)) originals.set(node, before)
  written.add(after)
  node.data = after
}
function translateAttributes(element: Element) {
  // Nothing inside the notes' editor is touched, its hint included: the editor undoes any change it did not make itself,
  // and the two would go on for ever. It is given its hint in the right language instead (see notes/WrittenNote.tsx).
  if (element.closest('.ProseMirror') || element.closest(INSIDE)) return
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name)
    if (!value) continue
    const after = french(value)
    if (after === null || after === value) continue
    const kept = originalAttributes.get(element) ?? {}
    if (!(name in kept)) kept[name] = value
    originalAttributes.set(element, kept)
    written.add(after)
    element.setAttribute(name, after)
  }
}
function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root as Text)
  if (!(root instanceof Element)) return
  translateAttributes(root)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateText(node as Text)
    else translateAttributes(node as Element)
  }
}

async function start() {
  const { FRENCH, FRENCH_PATTERNS } = await import('./french')
  table = FRENCH
  patterns = FRENCH_PATTERNS
  document.documentElement.lang = 'fr'
  busy = true
  translateTree(document.body)
  busy = false
  watcher = new MutationObserver(changes => {
    if (busy) return
    busy = true
    for (const change of changes) {
      if (change.type === 'characterData') {
        if (written.has((change.target as Text).data)) continue
        // The app changed this text again (a count went up): what it now says is the new English.
        originals.delete(change.target)
        translateText(change.target as Text)
      } else if (change.type === 'attributes') {
        const kept = originalAttributes.get(change.target as Element)
        if (kept && change.attributeName) delete kept[change.attributeName]
        translateAttributes(change.target as Element)
      } else change.addedNodes.forEach(translateTree)
    }
    // The changes just made by the translator itself are dropped, not answered.
    watcher?.takeRecords()
    busy = false
  })
  watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES })
}
function stop() {
  watcher?.disconnect()
  watcher = null
  for (const [node, text] of originals) if ((node as Text).isConnected) (node as Text).data = text
  for (const [element, kept] of originalAttributes) for (const [name, value] of Object.entries(kept)) element.setAttribute(name, value)
  originals.clear()
  originalAttributes.clear()
  document.documentElement.lang = 'en'
}

// Words to look something up by, as they are typed or read: without capitals or accents, and what the app calls it in French
// beside its English name while French is shown.
export const plainly = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’ʼ]/g, "'")
export const lookupText = (...parts: string[]) => plainly(parts.map(part => { const said = table[part.trim()]; return said ? `${part} ${said}` : part }).join(' '))

export function setLanguage(language: Language) {
  setPref('language', language)
  stop()
  if (language === 'fr') void start()
}
if (uiLanguage() === 'fr') void start()
