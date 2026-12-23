import { baseName, saveFileAs } from './platform'

// Several pages of a PDF on each sheet of paper, or the lot laid out as a booklet to fold down the middle, as
// Acrobat's "Multiple" and "Booklet" printing do; saved as a PDF, so any printer (or a print shop) can print it (pdf-lib).
export type Sheets = { how: 'booklet' | 2 | 4 | 6 | 9; paper: 'a4' | 'letter' | 'a3'; border: boolean }
export const SHEETS: Sheets = { how: 'booklet', paper: 'a4', border: false }
const PAPERS = { a4: [595.28, 841.89], letter: [612, 792], a3: [841.89, 1190.55] } as const

// The pages of a booklet in the order its sheets are printed, two to a side (null: a blank to fill the last sheet).
// Sheet by sheet: the outside (last page, first page), then the inside (second, last but one).
export function bookletOrder(count: number): (number | null)[] {
  const whole = Math.ceil(count / 4) * 4
  const page = (i: number) => i < count ? i : null
  const order: (number | null)[] = []
  for (let s = 0; s < whole / 4; s++) order.push(page(whole - 1 - 2 * s), page(2 * s), page(2 * s + 1), page(whole - 2 - 2 * s))
  return order
}

export async function sheetsPdf(file: File, { how, paper, border }: Sheets): Promise<{ sides: number; papers: number }> {
  const { PDFDocument, degrees, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  // What was filled in a form is part of the page on paper.
  try { if (doc.getForm().getFields().length) doc.getForm().flatten() } catch { /* a form that cannot be flattened is left out */ }
  const pages = doc.getPages()
  const out = await PDFDocument.create()
  // Each page as it is seen: its crop box, turned the way the file turns it. A page with nothing on it stays blank.
  const seen = pages.map(page => {
    const box = page.getCropBox(), turn = ((page.getRotation().angle % 360) + 360) % 360
    return { page, box, turn, w: turn % 180 ? box.height : box.width, h: turn % 180 ? box.width : box.height, blank: !page.node.Contents() }
  })
  const drawn = seen.filter(one => !one.blank)
  const made = drawn.length ? await out.embedPages(drawn.map(one => one.page), drawn.map(({ box }) => ({ left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height }))) : []
  const embedded = new Map(drawn.map((one, i) => [one, made[i]]))

  const order = how === 'booklet' ? bookletOrder(pages.length) : pages.map((_, i) => i)
  const per = how === 'booklet' ? 2 : how
  // Most pages upright: two and six go on a sheet lying down, four and nine on one standing up; and the other way
  // round for pages that lie down themselves (slides). A booklet is always folded from a sheet lying down.
  const upright = seen.filter(one => one.h >= one.w).length * 2 >= seen.length
  const lying = how === 'booklet' || (per === 2 || per === 6 ? upright : !upright)
  const [short, long] = PAPERS[paper]
  const W = lying ? long : short, H = lying ? short : long
  const cols = per === 9 ? 3 : per === 4 ? 2 : per === 6 ? (lying ? 3 : 2) : lying ? 2 : 1
  const rows = per / cols
  const margin = 18, gap = how === 'booklet' ? 0 : 10
  const cellW = (W - margin * 2 - gap * (cols - 1)) / cols, cellH = (H - margin * 2 - gap * (rows - 1)) / rows
  for (let at = 0; at < order.length; at += per) {
    const sheet = out.addPage([W, H])
    order.slice(at, at + per).forEach((index, i) => {
      if (index === null) return
      const one = seen[index]
      const scale = Math.min(cellW / one.w, cellH / one.h)
      const w = one.w * scale, h = one.h * scale
      const cx = margin + (i % cols) * (cellW + gap), cy = H - margin - (Math.floor(i / cols) + 1) * cellH - Math.floor(i / cols) * gap
      const x = cx + (cellW - w) / 2, y = cy + (cellH - h) / 2
      const picture = embedded.get(one)
      if (picture) sheet.drawPage(picture, {
        x: one.turn === 180 || one.turn === 270 ? x + w : x, y: one.turn === 90 || one.turn === 180 ? y + h : y,
        width: one.box.width * scale, height: one.box.height * scale, rotate: degrees(-one.turn),
      })
      if (border) sheet.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 })
    })
  }
  await saveFileAs(`${baseName(file.name)} (${how === 'booklet' ? 'booklet' : `${how} to a sheet`}).pdf`, await out.save())
  const sides = out.getPageCount()
  return { sides, papers: Math.ceil(sides / 2) }
}

// A PDF's own title, author, subject and keywords, as Acrobat's Document Properties shows and changes them.
export type PdfDetails = { title: string; author: string; subject: string; keywords: string }
export async function readPdfDetails(file: File): Promise<PdfDetails> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  const read = (get: () => string | undefined) => { try { return get() ?? '' } catch { return '' } }
  return { title: read(() => doc.getTitle()), author: read(() => doc.getAuthor()), subject: read(() => doc.getSubject()), keywords: read(() => doc.getKeywords()) }
}
export async function savePdfDetails(file: File, details: PdfDetails) {
  const { PDFDocument, PDFName } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  doc.setTitle(details.title.trim(), { showInWindowTitleBar: !!details.title.trim() })
  doc.setAuthor(details.author.trim())
  doc.setSubject(details.subject.trim())
  doc.setKeywords([details.keywords.trim()])
  doc.setModificationDate(new Date())
  // The same facts can be kept a second time (as XMP), which some readers believe first: the old ones go.
  doc.catalog.delete(PDFName.of('Metadata'))
  await saveFileAs(`${baseName(file.name)} (details).pdf`, await doc.save())
}
