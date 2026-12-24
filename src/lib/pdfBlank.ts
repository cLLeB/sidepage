import { baseName, saveFileAs } from './platform'

// The empty pages of a scanned pile found and taken out, as NAPS2 and Acrobat's scanning do it: the backs of sheets printed
// on one side. A page counts as empty when nothing on it is dark enough to be ink; its edges, where a scanner leaves its own
// shadow, do not count.
export async function findBlank(file: File, onStep: (done: number, total: number) => void, stopped: () => boolean): Promise<{ blank: number[]; count: number }> {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!
  try {
    const pdf = await task.promise, blank: number[] = []
    for (let n = 1; n <= pdf.numPages; n++) {
      if (stopped()) throw new DOMException('Stopped', 'AbortError')
      onStep(n, pdf.numPages)
      const page = await pdf.getPage(n), plain = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 300 / Math.max(plain.width, plain.height) })
      canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height))
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      if (isBlank(ctx.getImageData(0, 0, canvas.width, canvas.height))) blank.push(n)
      page.cleanup()
    }
    return { blank, count: pdf.numPages }
  } finally { canvas.width = 0; void task.destroy() }
}

export function isBlank({ data, width, height }: { data: Uint8ClampedArray; width: number; height: number }): boolean {
  const edge = Math.round(Math.min(width, height) * 0.05), light: number[] = Array(256).fill(0)
  let all = 0
  for (let y = edge; y < height - edge; y++) for (let x = edge; x < width - edge; x++) { const i = (y * width + x) * 4; light[Math.round(data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11)]++; all++ }
  // The paper is the commonest shade; ink is clearly darker than it, or lighter on a dark page.
  const paper = light.indexOf(Math.max(...light))
  let ink = 0
  for (let shade = 0; shade < 256; shade++) if (Math.abs(shade - paper) > 34) ink += light[shade]
  return ink / Math.max(1, all) < 0.0004
}

export async function withoutPages(file: File, pages: number[]): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  const out = [...new Set(pages)].filter(n => n >= 1 && n <= doc.getPageCount()).sort((a, b) => b - a)
  if (out.length >= doc.getPageCount()) throw new Error('That would leave no pages at all.')
  for (const n of out) doc.removePage(n - 1)
  await saveFileAs(`${baseName(file.name)} (no empty pages).pdf`, await doc.save())
  return doc.getPageCount()
}
