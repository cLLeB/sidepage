import { baseName, saveFileAs } from './platform'

// A PDF cut into several, as PDFsam and Acrobat's Split do it: every so many pages, at its chapters, or where asked; and
// several put together, in the order chosen, the fronts and the backs of a pile scanned one side at a time shuffled into
// place as PDFsam's Alternate Mix does (pdf-lib).
export type Parts = { how: 'pages' | 'every' | 'chapters' | 'ranges'; every: number; ranges: string }
export type Part = { name: string; pages: number[] }

const load = async (file: File) => {
  const lib = await import('pdf-lib')
  const doc = await lib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  if (doc.isEncrypted) throw new Error(`“${file.name}” is locked. Take its password off first, then try again.`)
  return [lib, doc] as const
}
const spread = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + (to < from ? -i : i))

// "1-3, 8, 10-" as the pages of each part, counted from 0; null for something that is not pages of this PDF.
export function readRanges(text: string, count: number): Part[] | null {
  const parts: Part[] = []
  for (const piece of text.split(/[,;]/).map(p => p.trim()).filter(Boolean)) {
    const found = /^(\d+)?\s*(?:([-–])\s*(\d+)?)?$/.exec(piece)
    if (!found || (!found[1] && !found[3])) return null
    const from = Number(found[1] ?? 1), to = found[2] ? Number(found[3] ?? count) : from
    if (from < 1 || to < 1 || from > count || to > count) return null
    parts.push({ name: from === to ? `p${from}` : `p${from}-${to}`, pages: spread(from - 1, to - 1) })
  }
  return parts.length ? parts : null
}

// The PDF's own chapters: its contents' first level, each from its page to the next one's.
async function chaptersOf(file: File, count: number): Promise<Part[]> {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pdf = await task.promise
  const starts: { name: string; page: number }[] = []
  const at = async (dest: unknown) => { const place = typeof dest === 'string' ? await pdf.getDestination(dest) : dest as unknown[] | null; return Array.isArray(place) && place[0] ? typeof place[0] === 'number' ? place[0] : pdf.getPageIndex(place[0] as never) : null }
  let items = await pdf.getOutline() ?? []
  // A contents with one title over everything: its chapters are one step in.
  while (items.length === 1 && items[0].items.length > 1) items = items[0].items
  for (const item of items) { const page = await at(item.dest).catch(() => null); if (page !== null) starts.push({ name: item.title.trim(), page }) }
  void task.destroy()
  if (!starts.length) throw new Error('This PDF has no contents to cut it by. Cut it every few pages, or at the pages you name.')
  starts.sort((a, b) => a.page - b.page)
  if (starts[0].page > 0) starts.unshift({ name: 'Start', page: 0 })
  // Two chapters on one page go together.
  return starts.filter((s, i) => i === 0 || s.page > starts[i - 1].page).map((s, i, kept) => ({ name: s.name, pages: spread(s.page, (kept[i + 1]?.page ?? count) - 1) }))
}

export async function cutPdf(file: File, { how, every, ranges }: Parts, onStep: (step: string) => void): Promise<number> {
  const [{ PDFDocument }, doc] = await load(file)
  const count = doc.getPageCount()
  const each = Math.max(1, how === 'pages' ? 1 : Math.floor(every) || 1), wide = String(count).length
  const page = (n: number) => String(n).padStart(wide, '0')
  const parts = how === 'chapters' ? (await chaptersOf(file, count)).map((part, i, all) => ({ ...part, name: `${String(i + 1).padStart(String(all.length).length, '0')} ${part.name}` }))
    : how === 'ranges' ? readRanges(ranges, count)
    : Array.from({ length: Math.ceil(count / each) }, (_, i) => { const from = i * each, to = Math.min(count, from + each) - 1; return { name: from === to ? `p${page(from + 1)}` : `p${page(from + 1)}-${page(to + 1)}`, pages: spread(from, to) } })
  if (!parts) throw new Error(`Write pages between 1 and ${count}, such as 1-3, 4-10, 11-.`)
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  let last: Uint8Array = new Uint8Array()
  const used = new Set<string>()
  for (const [i, part] of parts.entries()) {
    onStep(`Cutting part ${i + 1} of ${parts.length}…`)
    const one = await PDFDocument.create()
    for (const made of await one.copyPages(doc, part.pages)) one.addPage(made)
    last = await one.save()
    const plain = `${baseName(file.name)} ${part.name}`.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120).trim() // eslint-disable-line no-control-regex
    let name = plain, n = 2
    while (used.has(name.toLowerCase())) name = `${plain} (${n++})`
    used.add(name.toLowerCase())
    zip.file(`${name}.pdf`, last)
  }
  if (parts.length === 1) await saveFileAs([...used][0] ? `${baseName(file.name)} ${parts[0].name}.pdf` : file.name, last)
  else await saveFileAs(`${baseName(file.name)} (${how === 'pages' ? 'pages' : 'parts'}).zip`, await zip.generateAsync({ type: 'uint8array' }))
  return parts.length
}

// shuffle: a page from each in turn. backwards: the second was scanned from the last page to the first, as a pile turned
// over comes out of a feeder.
export async function joinPdfs(files: File[], { shuffle, backwards }: { shuffle: boolean; backwards: boolean }): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  const piles = []
  for (const file of files) { const [, doc] = await load(file); piles.push(await out.copyPages(doc, doc.getPageIndices())) }
  if (shuffle) {
    if (backwards) piles.slice(1).forEach(pile => pile.reverse())
    for (let i = 0; i < Math.max(...piles.map(pile => pile.length)); i++) for (const pile of piles) if (pile[i]) out.addPage(pile[i])
  } else for (const page of piles.flat()) out.addPage(page)
  await saveFileAs(`${baseName(files[0].name)} and ${files.length - 1} more.pdf`, await out.save())
  return out.getPageCount()
}
