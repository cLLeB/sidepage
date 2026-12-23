import type { PDFArray as Arr, PDFPage as Page } from 'pdf-lib'
import { baseName, saveFileAs } from './platform'

// A book scanned two pages at a time, each opening cut down the middle into two pages of their own, as ScanTailor and
// Briss do it. Nothing is drawn again: each half is the same page with another edge, so it stays as sharp, its words
// stay words, and the contents still lead to the right place (pdf-lib).
export type Halves = { rightFirst: boolean; keepFirst: boolean }
type Box = { x: number; y: number; width: number; height: number }

// The left and right halves of a page as it is seen, where the file turns it by this much clockwise.
export function halvesOf({ x, y, width: w, height: h }: Box, turn: number): [Box, Box] {
  const low = { x, y, width: w, height: h / 2 }, high = { x, y: y + h / 2, width: w, height: h / 2 }
  const near = { x, y, width: w / 2, height: h }, far = { x: x + w / 2, y, width: w / 2, height: h }
  return turn === 90 ? [low, high] : turn === 180 ? [far, near] : turn === 270 ? [high, low] : [near, far]
}

export async function cutInHalves(file: File, { rightFirst, keepFirst }: Halves): Promise<{ cut: number; pages: number }> {
  const { PDFDocument, PDFName, PDFPage, PDFArray, PDFDict, PDFNumber } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  const pages = doc.getPages()
  let cut = 0
  const edge = (page: Page, box: Box) => {
    page.setMediaBox(box.x, box.y, box.width, box.height)
    page.setCropBox(box.x, box.y, box.width, box.height)
    for (const other of ['BleedBox', 'TrimBox', 'ArtBox']) page.node.delete(PDFName.of(other))
  }
  // Links and marks go with the half they lie on.
  const within = (page: Page, box: Box) => {
    const all = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    if (!all) return null
    const kept = doc.context.obj([]) as Arr
    for (let i = 0; i < all.size(); i++) {
      const rect = all.lookupMaybe(i, PDFDict)?.lookupMaybe(PDFName.of('Rect'), PDFArray)
      if (!rect || rect.size() < 4) { kept.push(all.get(i)); continue }
      const [a, b, c, d] = [0, 1, 2, 3].map(n => rect.lookup(n, PDFNumber).asNumber())
      const mx = (a + c) / 2, my = (b + d) / 2
      if (mx >= box.x && mx < box.x + box.width && my >= box.y && my < box.y + box.height) kept.push(all.get(i))
    }
    return kept
  }
  for (let i = pages.length - 1; i >= 0; i--) {
    const page = pages[i], box = page.getCropBox(), turn = ((page.getRotation().angle % 360) + 360) % 360
    const w = turn % 180 ? box.height : box.width, h = turn % 180 ? box.width : box.height
    // A page that is no wider than tall is one page already: a cover, or a sheet scanned alone.
    if (w <= h * 1.05 || (keepFirst && i === 0)) continue
    const [left, right] = halvesOf(box, turn), [first, second] = rightFirst ? [right, left] : [left, right]
    // What the page has from the tree above it is written on the page itself, so its twin has it too.
    const resources = page.node.Resources()
    if (resources) page.node.set(PDFName.of('Resources'), page.node.getInheritableAttribute(PDFName.of('Resources')) ?? resources)
    page.setRotation(page.getRotation())
    const marks = [within(page, first), within(page, second)]
    const node = page.node.clone(doc.context)
    const twin = PDFPage.of(node, doc.context.register(node), doc)
    edge(page, first); edge(twin, second)
    if (marks[0]) page.node.set(PDFName.of('Annots'), marks[0])
    if (marks[1]) twin.node.set(PDFName.of('Annots'), marks[1])
    doc.insertPage(i + 1, twin)
    cut++
  }
  if (!cut) throw new Error('No page here is wider than it is tall: there is nothing to cut in two.')
  await saveFileAs(`${baseName(file.name)} (single pages).pdf`, await doc.save())
  return { cut, pages: doc.getPageCount() }
}
