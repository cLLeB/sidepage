import type { PDFRef } from 'pdf-lib'
import { baseName, saveFileAs } from './platform'
import { pdfHeadings } from './pdfWord'

// A PDF's contents (its bookmarks, or outline), made, mended and written into a copy, as JPdfBookmarks and Acrobat do it: a
// line for each, stepped in for a chapter's parts, with its page at the end.
export type Line = { title: string; page: number; depth: number }

export const asText = (lines: Line[]) => lines.map(({ title, page, depth }) => `${'  '.repeat(depth)}${title} … ${page}`).join('\n')

// The lines as they are typed: a tab or two spaces steps in, and the page is the number at the end, after dots or spaces.
export function readContents(text: string, count: number): { lines: Line[]; wrong: number | null } {
  const lines: Line[] = []
  for (const [i, raw] of text.split('\n').entries()) {
    if (!raw.trim()) continue
    const found = /^([ \t]*)(.*?)[\s.…·_-]*?(?:\s|[….])\s*(\d+)\s*$/.exec(raw)
    const page = Number(found?.[3])
    if (!found || !found[2].trim() || page < 1 || page > count) return { lines, wrong: i + 1 }
    const deep = Math.floor(found[1].replace(/\t/g, '  ').length / 2)
    // A line steps in by one at most: it belongs to the one above it.
    lines.push({ title: found[2].trim(), page, depth: Math.min(deep, lines.length ? lines.at(-1)!.depth + 1 : 0) })
  }
  return { lines, wrong: null }
}

export async function contentsNow(file: File): Promise<{ lines: Line[]; count: number }> {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise, lines: Line[] = []
    type Item = NonNullable<Awaited<ReturnType<typeof pdf.getOutline>>>[number]
    const pageOf = async (dest: unknown) => {
      const place = typeof dest === 'string' ? await pdf.getDestination(dest) : dest as unknown[] | null
      return Array.isArray(place) && place[0] !== null ? (typeof place[0] === 'number' ? place[0] : await pdf.getPageIndex(place[0] as never)) + 1 : 1
    }
    const walk = async (items: Item[], depth: number) => { for (const item of items) { lines.push({ title: item.title.replace(/\s+/g, ' ').trim() || '—', page: await pageOf(item.dest).catch(() => 1), depth }); await walk(item.items, depth + 1) } }
    await walk(await pdf.getOutline() ?? [], 0)
    return { lines, count: pdf.numPages }
  } finally { void task.destroy() }
}

// The headings found in the pages, by how large they are written: the largest are the chapters.
export async function findHeadings(file: File, onStep: (step: string) => void): Promise<Line[]> {
  const found = await pdfHeadings(file, onStep)
  // Up to three sizes, the largest first; a size used once on the first page is the title, not a chapter.
  const sizes = [...new Set(found.map(h => h.size))].sort((a, b) => b - a).filter(size => !(found.filter(h => h.size === size).length === 1 && found.find(h => h.size === size)!.page === 1 && found.length > 1)).slice(0, 3)
  const lines: Line[] = []
  for (const { text, page, size } of found) {
    const depth = sizes.indexOf(size)
    if (depth >= 0) lines.push({ title: text, page, depth: Math.min(depth, lines.length ? lines.at(-1)!.depth + 1 : 0) })
  }
  return lines
}

export async function saveContents(file: File, lines: Line[]): Promise<void> {
  const { PDFDocument, PDFName, PDFHexString, PDFNumber } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  const { context, catalog } = doc, pages = doc.getPages()
  if (!lines.length) catalog.delete(PDFName.of('Outlines'))
  else {
    const root = context.nextRef(), refs = lines.map(() => context.nextRef())
    type Kids = { first?: PDFRef; last?: PDFRef; count: number }
    const kids = new Map<PDFRef, Kids>(), above: PDFRef[] = [], parents: PDFRef[] = [], before: (number | null)[] = [], after = new Map<number, number>()
    lines.forEach(({ depth }, i) => {
      above.length = depth
      const parent = depth ? above[depth - 1] : root, had = kids.get(parent) ?? { count: 0 }
      const last = had.last ? refs.indexOf(had.last) : null
      before.push(last)
      if (last !== null) after.set(last, i)
      kids.set(parent, { first: had.first ?? refs[i], last: refs[i], count: had.count + 1 })
      parents.push(parent)
      above[depth] = refs[i]
    })
    lines.forEach(({ title, page }, i) => {
      const own = kids.get(refs[i]), sheet = pages[page - 1]
      const entry = context.obj({ Title: PDFHexString.fromText(title), Parent: parents[i], Dest: [sheet.ref, PDFName.of('XYZ'), null, PDFNumber.of(sheet.getCropBox().y + sheet.getCropBox().height), null] })
      if (before[i] !== null) entry.set(PDFName.of('Prev'), refs[before[i]!])
      if (after.has(i)) entry.set(PDFName.of('Next'), refs[after.get(i)!])
      // Folded up until it is clicked: a count below nought.
      if (own) { entry.set(PDFName.of('First'), own.first!); entry.set(PDFName.of('Last'), own.last!); entry.set(PDFName.of('Count'), PDFNumber.of(-own.count)) }
      context.assign(refs[i], entry)
    })
    const top = kids.get(root)!
    context.assign(root, context.obj({ Type: 'Outlines', First: top.first!, Last: top.last!, Count: top.count }))
    catalog.set(PDFName.of('Outlines'), root)
    catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'))
  }
  await saveFileAs(`${baseName(file.name)} (contents).pdf`, await doc.save())
}
