import { decodeText } from './encoding'
import { filesIn, listFolder, type Entry, type Folder } from './folders'
import { folderSource } from './duplicates'
import { KINDS } from './kinds'
import { extensionOf } from './platform'

// Words looked for inside every file of a folder, as Agent Ransack, VS Code's Search and Windows' own index look: texts and
// code line by line, PDFs page by page, and Word, PowerPoint, Excel, OpenDocument, e-books and saved emails by their words.
export type Hit = { at: number; before: string; match: string; after: string }
export type Found = { entry: Entry; unit: 'line' | 'page' | 'slide' | 'part'; hits: Hit[]; count: number }
export type Ask = { words: string; cased: boolean; whole: boolean; pattern: boolean; names: string }
type Units = { unit: Found['unit']; texts: string[] }
const MOST = 80 * 1024 * 1024

const PLAIN = new Set<string>([...KINDS.code, ...KINDS.tex, ...KINDS.subtitles, ...KINDS.contacts, ...KINDS.calendar, ...KINDS.references, ...KINDS.notebook, 'txt', 'md', 'markdown', 'log', 'csv', 'tsv', 'json', 'xml', 'svg', 'opml', 'gpx', 'kml', 'geojson', 'rtf', 'eml', 'html', 'htm', 'mhtml', 'mht'])
const ZIPPED = new Set(['docx', 'docm', 'dotx', 'pptx', 'pptm', 'ppsx', 'xlsx', 'xlsm', 'odt', 'ods', 'odp', 'ott', 'epub'])
export const canSearch = (name: string) => { const ext = extensionOf(name); return ext === 'pdf' || PLAIN.has(ext) || ZIPPED.has(ext) }

const LETTERS: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' }
// The words of a page written in tags, a line for each paragraph.
const words = (xml: string) => xml.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<w:tab\/>|<\/(?:w:tc|table:table-cell|td|th)>/g, '\t').replace(/<\/(?:w:p|a:p|p|h\d|li|div|tr|text:p|text:h|si|row)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, n?: string, x?: string, name?: string) => n ? String.fromCodePoint(+n) : x ? String.fromCodePoint(parseInt(x, 16)) : LETTERS[name!.toLowerCase()] ?? all).replace(/[ \t]*\n\s*/g, '\n')

// A mail's body as it was written: the sevens and equals signs it was sent with undone.
const mail = (raw: string) => raw.replace(/=\r?\n/g, '').replace(/(?:=[0-9A-F]{2})+/g, hex => { const bytes = Uint8Array.from(hex.slice(1).split('='), h => parseInt(h, 16)); return decodeText(bytes).text })
  .replace(/(?:^|\n)((?:[A-Za-z0-9+/]{60,}\r?\n)+[A-Za-z0-9+/=]*)/g, (_, body: string) => { try { const text = decodeText(Uint8Array.from(atob(body.replace(/\s/g, '')), c => c.charCodeAt(0))).text; return /[\x00-\x08]/.test(text.slice(0, 200)) ? '\n' : `\n${text}` } catch { return '\n' } }) // eslint-disable-line no-control-regex

async function unitsOf(name: string, bytes: Uint8Array): Promise<Units | null> {
  const ext = extensionOf(name)
  if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc ||= (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const task = pdfjs.getDocument({ data: bytes, verbosity: 0 }), pdf = await task.promise
    const texts: string[] = []
    try {
      for (let n = 1; n <= Math.min(pdf.numPages, 2000); n++) {
        const page = await pdf.getPage(n), content = await page.getTextContent()
        let text = ''
        for (const item of content.items) if ('str' in item) text += item.str + (item.hasEOL ? ' ' : '')
        texts.push(text)
        page.cleanup()
      }
    } finally { void task.destroy() }
    return { unit: 'page', texts }
  }
  if (ZIPPED.has(ext)) {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(bytes)
    const wanted = ext === 'epub' ? /\.x?html?$/i : /^(doc|dot)/.test(ext) ? /^word\/(document|footnotes|endnotes|comments|header\d*|footer\d*)\.xml$/ : /^pp/.test(ext) ? /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/ : /^xl/.test(ext) ? /^xl\/sharedStrings\.xml$|^xl\/worksheets\/sheet\d+\.xml$/ : /^content\.xml$/
    const parts = Object.keys(zip.files).filter(path => wanted.test(path)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    const texts: string[] = []
    for (const path of parts) {
      let xml = await zip.file(path)!.async('string')
      // A sheet's own numbers count; the numbers standing for words kept elsewhere do not.
      if (/worksheets/.test(path)) xml = xml.replace(/<c\b[^>]*t="s"[^>]*>.*?<\/c>/gs, '').replace(/<\/c>/g, '\n')
      const slide = /slide(\d+)\.xml$/i.exec(path)
      if (slide) { const i = Number(slide[1]) - 1; texts[i] = `${texts[i] ? `${texts[i]}\n` : ''}${words(xml)}` } else texts.push(words(xml))
    }
    if (/^pp/.test(ext)) return { unit: 'slide', texts: Array.from(texts, text => text ?? '') }
    return ext === 'epub' ? { unit: 'part', texts } : { unit: 'line', texts: texts.join('\n').split('\n') }
  }
  let { text } = decodeText(bytes)
  if (/^(html?|mht(ml)?)$/.test(ext)) text = words(ext.startsWith('mh') ? mail(text) : text)
  if (ext === 'eml') { const raw = mail(text); text = /<html/i.test(raw) ? words(raw) : raw }
  if (ext === 'rtf') text = text.replace(/\\'([0-9a-f]{2})/gi, (_, h: string) => new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(h, 16)]))).replace(/\{\\\*[^{}]*\}/g, '').replace(/\\par[d]?\b/g, '\n').replace(/\\[a-z]+-?\d* ?|[{}]/gi, '')
  return { unit: 'line', texts: text.split(/\r?\n/) }
}

// What was read of a folder is kept while the sheet is open, so a second search answers at once.
export type Memory = Map<string, Units | null>
export const patternOf = ({ words: wanted, cased, whole, pattern }: Ask): RegExp | null => {
  if (!wanted.trim()) return null
  const body = pattern ? wanted : wanted.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  try { return new RegExp(whole ? `(?<![\\p{L}\\p{N}_])(?:${body})(?![\\p{L}\\p{N}_])` : body, cased ? 'gu' : 'giu') } catch { return null }
}
export async function searchFolder(folder: Folder, ask: Ask, memory: Memory, onStep: (done: number, total: number) => void, onFound: (found: Found) => void, stopped: () => boolean): Promise<{ looked: number; missed: number }> {
  const wanted = patternOf(ask)
  if (!wanted) return { looked: 0, missed: 0 }
  // "*.docx, report" keeps the files called so.
  const names = ask.names.split(/[,;]/).map(n => n.trim()).filter(Boolean).map(n => new RegExp(/[*?]/.test(n) ? `^${n.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$` : n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'))
  const entries = filesIn(await listFolder(folder)).filter(entry => canSearch(entry.name) && (!names.length || names.some(name => name.test(entry.name))))
  let missed = 0
  for (const [i, entry] of entries.entries()) {
    if (stopped()) break
    onStep(i + 1, entries.length)
    let units = memory.get(entry.id)
    if (units === undefined) {
      try {
        const source = await folderSource(folder, entry)
        units = source.size > MOST ? null : await unitsOf(entry.name, new Uint8Array(await source.read(0, source.size)))
      } catch { units = null }
      memory.set(entry.id, units)
    }
    if (!units) { missed++; continue }
    const hits: Hit[] = []
    let count = 0
    units.texts.forEach((text, at) => {
      if (!text) return
      for (const m of text.matchAll(wanted)) {
        if (!m[0]) continue
        count++
        if (hits.length < 6) hits.push({ at: at + 1, before: text.slice(Math.max(0, m.index - 40), m.index).replace(/^\S*\s/, m.index > 40 ? '…' : '$&').replace(/\s+/g, ' '), match: m[0].slice(0, 120), after: text.slice(m.index + m[0].length, m.index + m[0].length + 70).replace(/\s+/g, ' ') })
      }
    })
    if (count) onFound({ entry, unit: units.unit, hits, count })
  }
  return { looked: entries.length, missed }
}
