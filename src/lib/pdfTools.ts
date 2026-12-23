import { isMobile, isTauri, saveFileAs, baseName } from './platform'

// PDF jobs that need no PDF open: several joined into one, and one split into a PDF for each page (pdf-lib, MIT).

// Several files picked at once.
export async function pickFiles(extensions: string[], name = 'Files'): Promise<File[]> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const paths = await open({ multiple: true, filters: isMobile ? undefined : [{ name, extensions }] })
    if (!paths) return []
    const { readFile } = await import('@tauri-apps/plugin-fs')
    return Promise.all((Array.isArray(paths) ? paths : [paths]).map(async path => new File([await readFile(path)], path.split(/[\\/]/).pop() || 'file.pdf')))
  }
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    if (!isMobile && !extensions.includes('*')) input.accept = extensions.map(e => `.${e}`).join(',')
    input.onchange = () => resolve([...(input.files ?? [])])
    input.oncancel = () => resolve([])
    input.click()
  })
}

// The files' pages one after another, in the order they were picked (by name when picked together).
export async function mergePdfs(files: File[]) {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
    for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page)
  }
  await saveFileAs(`${baseName(files[0].name)} and ${files.length - 1} more.pdf`, await out.save())
  return out.getPageCount()
}

// Each page its own PDF, the lot in one zip.
export async function splitPdf(file: File) {
  const [{ PDFDocument }, { default: JSZip }] = await Promise.all([import('pdf-lib'), import('jszip')])
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  const zip = new JSZip()
  const width = String(doc.getPageCount()).length
  for (const i of doc.getPageIndices()) {
    const one = await PDFDocument.create()
    const [page] = await one.copyPages(doc, [i])
    one.addPage(page)
    zip.file(`${baseName(file.name)} p${String(i + 1).padStart(width, '0')}.pdf`, await one.save())
  }
  await saveFileAs(`${baseName(file.name)} (pages).zip`, await zip.generateAsync({ type: 'uint8array' }))
  return doc.getPageCount()
}

// Page numbers, a header, a footer and a watermark written onto every page, as Acrobat's "Header & Footer" and
// "Watermark" do (pdf-lib). Words in a header may name the page ({n}), the count ({total}), the day ({date}) and
// the file ({name}). Pages turned in the file are written on the right way up, as they are shown.
export type Stamp = {
  numbers: 'none' | 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-center'
  style: '1' | 'Page 1' | 'Page 1 of 9' | '1 / 9' | '- 1 -'
  start: number
  header: string
  footer: string
  watermark: string
  opacity: number
  skipFirst: boolean
  size: number
}
export const STAMP: Stamp = { numbers: 'bottom-center', style: '1', start: 1, header: '', footer: '', watermark: '', opacity: 0.18, skipFirst: false, size: 10 }

const numberText = (style: Stamp['style'], n: number, total: number) =>
  style === 'Page 1' ? `Page ${n}` : style === 'Page 1 of 9' ? `Page ${n} of ${total}` : style === '1 / 9' ? `${n} / ${total}` : style === '- 1 -' ? `- ${n} -` : String(n)

export async function stampPdf(file: File, stamp: Stamp) {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  // The standard fonts know Western letters only: anything else is left out rather than stopping the whole job.
  const fit = (text: string, f = font) => [...text].filter(ch => { try { f.encodeText(ch); return true } catch { return false } }).join('')
  const pages = doc.getPages()
  const total = pages.length - (stamp.skipFirst ? 1 : 0) + stamp.start - 1
  const date = new Date().toLocaleDateString()
  const name = baseName(file.name)
  const fill = (text: string, n: number) => text.replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total)).replace(/\{date\}/g, date).replace(/\{name\}/g, name)
  pages.forEach((page, i) => {
    if (stamp.skipFirst && i === 0) return
    const n = i + stamp.start - (stamp.skipFirst ? 1 : 0)
    const box = page.getCropBox()
    const turn = ((page.getRotation().angle % 360) + 360) % 360
    // The page as it is seen: its width and height, and where a point seen on it lies in the page's own space.
    const seenW = turn % 180 ? box.height : box.width, seenH = turn % 180 ? box.width : box.height
    const toPage = (x: number, y: number) =>
      turn === 90 ? { x: box.x + box.width - y, y: box.y + x } : turn === 180 ? { x: box.x + box.width - x, y: box.y + box.height - y }
        : turn === 270 ? { x: box.x + y, y: box.y + box.height - x } : { x: box.x + x, y: box.y + y }
    const margin = Math.max(18, Math.min(seenW, seenH) * 0.045)
    const write = (raw: string, where: 'left' | 'center' | 'right', top: boolean) => {
      const text = fit(raw)
      if (!text.trim()) return
      const width = font.widthOfTextAtSize(text, stamp.size)
      const x = where === 'left' ? margin : where === 'right' ? seenW - margin - width : (seenW - width) / 2
      const y = top ? seenH - margin - stamp.size * 0.8 : margin
      page.drawText(text, { ...toPage(x, y), size: stamp.size, font, color: rgb(0.25, 0.25, 0.25), rotate: degrees(turn) })
    }
    if (stamp.numbers !== 'none') {
      const [edge, where] = stamp.numbers.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
      write(numberText(stamp.style, n, total), where, edge === 'top')
    }
    if (stamp.header) write(fill(stamp.header, n), stamp.numbers.startsWith('top') ? 'left' : 'center', true)
    if (stamp.footer) write(fill(stamp.footer, n), stamp.numbers.startsWith('bottom') ? (stamp.numbers === 'bottom-left' ? 'right' : 'left') : 'center', false)
    const mark = fit(fill(stamp.watermark, n), bold)
    if (mark.trim()) {
      // Across the page from corner to corner, as large as fits.
      const angle = Math.atan2(seenH, seenW)
      const diagonal = Math.hypot(seenW, seenH)
      const size = Math.min(seenH / 4, (diagonal * 0.7) / Math.max(1, bold.widthOfTextAtSize(mark, 1)))
      const width = bold.widthOfTextAtSize(mark, size), rise = size * 0.35
      const x = seenW / 2 - (width / 2) * Math.cos(angle) + rise * Math.sin(angle)
      const y = seenH / 2 - (width / 2) * Math.sin(angle) - rise * Math.cos(angle)
      page.drawText(mark, { ...toPage(x, y), size, font: bold, color: rgb(0.5, 0.5, 0.5), opacity: stamp.opacity, rotate: degrees(turn + (angle * 180) / Math.PI) })
    }
  })
  await saveFileAs(`${baseName(file.name)} (numbered).pdf`, await doc.save())
  return pages.length
}

// Every page as a picture, as iLovePDF's "PDF to JPG" makes them: JPEG at 150 dots an inch, in a zip (PDF.js draws them).
export async function pagesAsPictures(file: File, onStep: (step: string) => void, dpi = 150) {
  const [pdfjs, { default: JSZip }] = await Promise.all([import('pdfjs-dist'), import('jszip')])
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pdf = await task.promise
  const zip = new JSZip()
  const width = String(pdf.numPages).length
  let last: Uint8Array = new Uint8Array()
  for (let n = 1; n <= pdf.numPages; n++) {
    onStep(`Drawing page ${n} of ${pdf.numPages}…`)
    const page = await pdf.getPage(n)
    const viewport = page.getViewport({ scale: dpi / 72 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('This page could not be drawn.')), 'image/jpeg', 0.9))
    last = new Uint8Array(await blob.arrayBuffer())
    zip.file(`${baseName(file.name)} p${String(n).padStart(width, '0')}.jpg`, last)
    page.cleanup()
    canvas.width = canvas.height = 0
  }
  if (pdf.numPages === 1) await saveFileAs(`${baseName(file.name)}.jpg`, last)
  else await saveFileAs(`${baseName(file.name)} (pictures).zip`, await zip.generateAsync({ type: 'uint8array' }))
  const count = pdf.numPages
  void task.destroy()
  return count
}

// The white margins cut off every page, as Briss and k2pdfopt cut them, so the words fill a phone's or an e-reader's
// screen: each page drawn small (PDF.js), where its ink begins and ends found, and the page's crop box set just
// outside it (pdf-lib). Nothing is taken out of the file: any reader can still be told to show the whole page.
// alike: every page cut to the same box (the ink of all of them together), so they do not jump in size as they turn.
export async function cropMargins(file: File, alike: boolean, pad: number, onStep: (step: string) => void) {
  const [pdfjs, { PDFDocument }] = await Promise.all([import('pdfjs-dist'), import('pdf-lib')])
  const data = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data: data.slice() })
  const pdf = await task.promise
  const boxes: ({ x0: number; y0: number; x1: number; y1: number } | null)[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    onStep(`Looking at page ${n} of ${pdf.numPages}…`)
    const page = await pdf.getPage(n)
    const viewport = page.getViewport({ scale: 0.6 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    const { data: pixels, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const rows = new Uint32Array(height), cols = new Uint32Array(width)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (pixels[i] < 225 || pixels[i + 1] < 225 || pixels[i + 2] < 225) { rows[y]++; cols[x]++ }
    }
    // A speck of dust is not the page's words: a row or column counts when it has a little ink.
    const first = (counts: Uint32Array, least: number) => counts.findIndex(c => c >= least)
    const last = (counts: Uint32Array, least: number) => counts.length - 1 - [...counts].reverse().findIndex(c => c >= least)
    const top = first(rows, 2), left = first(cols, 2)
    if (top < 0 || left < 0) { boxes.push(null); page.cleanup(); continue }
    const corners = [viewport.convertToPdfPoint(left, top), viewport.convertToPdfPoint(last(cols, 2) + 1, last(rows, 2) + 1)] as [number, number][]
    boxes.push({ x0: Math.min(corners[0][0], corners[1][0]), y0: Math.min(corners[0][1], corners[1][1]), x1: Math.max(corners[0][0], corners[1][0]), y1: Math.max(corners[0][1], corners[1][1]) })
    page.cleanup()
    canvas.width = canvas.height = 0
  }
  void task.destroy()
  const found = boxes.filter((b): b is NonNullable<typeof b> => !!b)
  if (!found.length) throw new Error('These pages look empty: there is nothing to crop to.')
  const all = { x0: Math.min(...found.map(b => b.x0)), y0: Math.min(...found.map(b => b.y0)), x1: Math.max(...found.map(b => b.x1)), y1: Math.max(...found.map(b => b.y1)) }
  const doc = await PDFDocument.load(data, { ignoreEncryption: true })
  let cut = 0
  doc.getPages().forEach((page, i) => {
    const ink = alike ? all : boxes[i]
    if (!ink) return
    const own = page.getCropBox()
    const x0 = Math.max(own.x, ink.x0 - pad), y0 = Math.max(own.y, ink.y0 - pad)
    const x1 = Math.min(own.x + own.width, ink.x1 + pad), y1 = Math.min(own.y + own.height, ink.y1 + pad)
    if (x1 - x0 < 20 || y1 - y0 < 20) return
    if (x1 - x0 < own.width - 1 || y1 - y0 < own.height - 1) cut++
    page.setCropBox(x0, y0, x1 - x0, y1 - y0)
  })
  if (!cut) return 0
  await saveFileAs(`${baseName(file.name)} (cropped).pdf`, await doc.save())
  return cut
}
