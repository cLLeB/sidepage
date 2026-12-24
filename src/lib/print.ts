import { saveFileAs } from './platform'
import { blank, pictureBytes } from './pictures'

// Pages to print, drawn at 300 dots an inch so that any writing can be on them, and saved as a PDF whose words can still be
// found and copied: they lie under the drawing, as under a scan. Everything is measured in tenths of a millimetre.
export type Paper = 'a4' | 'letter'
export const paperHere = (): Paper => /-(US|CA|MX|PH|CL|CO)\b/.test(navigator.language) ? 'letter' : 'a4'
export const sizeOf = (paper: Paper, wide = false): [number, number] => { const [w, h] = paper === 'letter' ? [2159, 2794] : [2100, 2970]; return wide ? [h, w] : [w, h] }
export const letters = (size: number, weight = 400) => `${weight} ${size}px system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`
export const INK = '#17191c'

type Laid = { text: string; x: number; y: number; w: number; size: number }
const laidOn = new WeakMap<CanvasRenderingContext2D, Laid[]>()
export type Write = { size?: number; weight?: number; align?: 'left' | 'center' | 'right'; lead?: number; colour?: string }
// Words broken into lines as wide as they may be; a word too long for a line is cut.
export function lines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split('\n').flatMap(paragraph => {
    const out: string[] = []
    let now = ''
    for (let word of paragraph.trim().split(/\s+/)) {
      const next = now ? `${now} ${word}` : word
      if (ctx.measureText(next).width <= width) { now = next; continue }
      if (now) out.push(now)
      while (word.length > 1 && ctx.measureText(word).width > width) { let n = word.length - 1; while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--; out.push(word.slice(0, n)); word = word.slice(n) }
      now = word
    }
    return [...out, now]
  })
}
// Written from y down, in as many lines as it needs. Says where the next thing can go.
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, { size = 42, weight = 400, align = 'left', lead = 1.35, colour = INK }: Write = {}): number {
  ctx.font = letters(size, weight); ctx.fillStyle = colour; ctx.textBaseline = 'alphabetic'
  for (const line of lines(ctx, text, width)) {
    // Arabic and Hebrew begin at the right.
    const rtl = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line), side = align === 'left' && rtl ? 'right' : align, at = side === 'center' ? x + width / 2 : side === 'right' ? x + width : x, base = y + size * (lead / 2 + 0.36)
    ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = side; ctx.fillText(line, at, base)
    if (line.trim()) { const w = ctx.measureText(line).width; laidOn.get(ctx)?.push({ text: line, x: side === 'center' ? at - w / 2 : side === 'right' ? at - w : at, y: base, w, size }) }
    y += size * lead
  }
  return y
}
export const highOf = (ctx: CanvasRenderingContext2D, text: string, width: number, { size = 42, weight = 400, lead = 1.35 }: Write = {}) => { ctx.font = letters(size, weight); return lines(ctx, text, width).length * size * lead }
// A size at which the words fit on one line.
export function sizeFor(ctx: CanvasRenderingContext2D, text: string, width: number, size: number, weight = 400) { ctx.font = letters(size, weight); return Math.min(size, size * width / Math.max(1, ctx.measureText(text).width)) }

export type Draw = (ctx: CanvasRenderingContext2D, page: number) => void
export function drawPage([w, h]: [number, number], page: number, draw: Draw, dpi: number, laid?: Laid[]): HTMLCanvasElement {
  const canvas = blank(w / 254 * dpi, h / 254 * dpi, '#ffffff'), ctx = canvas.getContext('2d')!
  ctx.scale(dpi / 254, dpi / 254)
  if (laid) laidOn.set(ctx, laid)
  draw(ctx, page)
  return canvas
}
export function showPage(view: HTMLCanvasElement | null, size: [number, number], page: number, draw: Draw) {
  if (!view) return
  const drawn = drawPage(size, page, draw, 110)
  view.width = drawn.width; view.height = drawn.height; view.getContext('2d')!.drawImage(drawn, 0, 0)
}
// A page as a picture in the PDF, packed by the browser itself: many times faster than taking a PNG apart again. Without
// colour when it has none; a page with a photo on it is far smaller as a JPEG.
async function pageImage(lib: typeof import('pdf-lib'), doc: import('pdf-lib').PDFDocument, canvas: HTMLCanvasElement) {
  const { width, height } = canvas, from = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  let grey = true
  for (let i = 0; i < from.length; i += 4) if (from[i] !== from[i + 1] || from[i] !== from[i + 2]) { grey = false; break }
  const each = grey ? 1 : 3, plain = new Uint8Array(width * height * each)
  for (let i = 0, at = 0; i < from.length; i += 4) { plain[at++] = from[i]; if (!grey) { plain[at++] = from[i + 1]; plain[at++] = from[i + 2] } }
  let bytes = new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), filter = 'FlateDecode', space = grey ? 'DeviceGray' : 'DeviceRGB'
  if (bytes.length > 2.5e6) { bytes = await pictureBytes(canvas, 'jpeg', 0.93) as Uint8Array<ArrayBuffer>; filter = 'DCTDecode'; space = 'DeviceRGB' }
  return doc.context.register(lib.PDFRawStream.of(doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: space, BitsPerComponent: 8, Filter: filter, Length: bytes.length }), bytes))
}
export async function savePages(name: string, size: [number, number], count: number, draw: Draw, onStep?: (step: string) => void): Promise<void> {
  const lib = await import('pdf-lib'), doc = await lib.PDFDocument.create(), font = await doc.embedFont(lib.StandardFonts.Helvetica), k = 72 / 254
  for (let i = 0; i < count; i++) {
    if (count > 2) onStep?.(`Drawing page ${i + 1} of ${count}…`)
    const laid: Laid[] = [], canvas = drawPage(size, i, draw, 300, laid), image = await pageImage(lib, doc, canvas)
    canvas.width = 0
    const page = doc.addPage([size[0] * k, size[1] * k])
    page.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(size[0] * k, 0, 0, size[1] * k, 0, 0), lib.drawObject(page.node.newXObject('Page', image)), lib.popGraphicsState())
    const key = page.node.newFontDictionary(font.name, font.ref), ops = [lib.pushGraphicsState(), lib.beginText(), lib.setTextRenderingMode(lib.TextRenderingMode.Invisible)]
    for (const line of laid) {
      // The plain letters PDF readers always have; what is in another writing is only seen.
      let said; try { said = font.encodeText(line.text) } catch { continue }
      const high = line.size * k, natural = font.widthOfTextAtSize(line.text, high) || 1
      ops.push(lib.setFontAndSize(key, high), lib.setCharacterSqueeze(Math.max(10, Math.min(400, line.w * k / natural * 100))), lib.setTextMatrix(1, 0, 0, 1, line.x * k, (size[1] - line.y) * k), lib.showText(said))
    }
    page.pushOperators(...ops, lib.endText(), lib.popGraphicsState())
  }
  doc.setTitle(name); doc.setProducer('Sidepage')
  await saveFileAs(`${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Pages'}.pdf`, await doc.save())
}
