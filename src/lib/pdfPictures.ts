import type { PDFDict, PDFDocument, PDFRawStream, PDFRef } from 'pdf-lib'
import { baseName, saveFileAs } from './platform'

// The pictures inside a PDF: packed again so a scan or a report full of photos becomes small enough to send, as Acrobat's
// Reduce File Size and iLovePDF do; or taken out as picture files, as Acrobat's Export All Images does. The words, the
// drawings and the pages themselves are never touched (pdf-lib).
type Lib = typeof import('pdf-lib')
type Found = { ref: PDFRef; stream: PDFRawStream; width: number; height: number; jpeg: boolean }

const open = async (file: File): Promise<[Lib, PDFDocument]> => {
  const lib = await import('pdf-lib')
  const doc = await lib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  return [lib, doc]
}

function picturesOf({ PDFName, PDFRawStream, PDFNumber, PDFArray }: Lib, doc: PDFDocument): Found[] {
  const found: Found[] = []
  // A picture used as another's see-through parts is not a picture of its own.
  const masks = new Set<string>()
  for (const [, object] of doc.context.enumerateIndirectObjects()) if (object instanceof PDFRawStream) { const mask = object.dict.get(PDFName.of('SMask')) ?? object.dict.get(PDFName.of('Mask')); if (mask) masks.add(mask.toString()) }
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.dict.lookup(PDFName.of('Subtype'))?.toString() !== '/Image' || masks.has(ref.toString())) continue
    if (object.dict.lookup(PDFName.of('ImageMask'))?.toString() === 'true') continue
    const width = object.dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0, height = object.dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0
    const filter = object.dict.lookup(PDFName.of('Filter'))
    const names = filter instanceof PDFArray ? filter.asArray().map(String) : filter ? [String(filter)] : []
    if (width && height) found.push({ ref, stream: object, width, height, jpeg: names.length === 1 && names[0] === '/DCTDecode' })
  }
  return found
}

// Rows written as the difference from the row above (PNG's way, which PDF borrows) put back as they were.
function unpredict(data: Uint8Array, stride: number, per: number, rows: number): Uint8Array {
  const out = new Uint8Array(stride * rows)
  for (let y = 0; y < rows; y++) {
    const how = data[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride
    for (let x = 0; x < stride; x++) {
      const left = x >= per ? out[to + x - per] : 0, up = y ? out[to + x - stride] : 0, corner = y && x >= per ? out[to + x - stride - per] : 0
      let guess = 0
      if (how === 1) guess = left
      else if (how === 2) guess = up
      else if (how === 3) guess = (left + up) >> 1
      else if (how === 4) { const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner); guess = a <= b && a <= c ? left : b <= c ? up : corner }
      out[to + x] = data[from + x] + guess
    }
  }
  return out
}

// A picture's colours on a canvas, or null for one packed in a way not read here (fax and JBIG2 scans, rare colour spaces).
async function drawn(lib: Lib, doc: PDFDocument, one: Found, asMask = false): Promise<HTMLCanvasElement | null> {
  const { PDFName, PDFNumber, PDFArray, PDFDict, PDFRawStream, PDFString, PDFHexString } = lib
  const { dict } = one.stream
  const canvas = document.createElement('canvas')
  canvas.width = one.width; canvas.height = one.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  if (one.jpeg) {
    // Colours turned inside out, or four inks: only the PDF's own reader gets those right.
    if (dict.has(PDFName.of('Decode'))) return null
    if (/CMYK/.test(String(dict.lookup(PDFName.of('ColorSpace')))) || inks(one.stream.contents) === 4) return null
    try { const bitmap = await createImageBitmap(new Blob([one.stream.contents as BlobPart], { type: 'image/jpeg' })); ctx.drawImage(bitmap, 0, 0, one.width, one.height); bitmap.close(); return canvas } catch { return null }
  }
  const filter = dict.lookup(PDFName.of('Filter')), names = filter instanceof PDFArray ? filter.asArray().map(String) : filter ? [String(filter)] : []
  if (names.length > 1 || (names[0] && names[0] !== '/FlateDecode') || dict.has(PDFName.of('Decode'))) return null
  const bits = dict.lookupMaybe(PDFName.of('BitsPerComponent'), PDFNumber)?.asNumber() ?? 8
  if (bits !== 8 && bits !== 1) return null
  // What each point is written as: grey, red-green-blue, or its number in a table of colours.
  let space = dict.lookup(PDFName.of('ColorSpace')), table: Uint8Array | null = null
  const partsOf = (s: unknown): number => {
    if (s instanceof PDFArray) { const kind = String(s.lookup(0)); if (kind === '/ICCBased') { const profile = s.lookup(1); return profile instanceof PDFRawStream ? profile.dict.lookupMaybe(PDFName.of('N'), PDFNumber)?.asNumber() ?? 0 : 0 } return kind === '/CalRGB' ? 3 : kind === '/CalGray' ? 1 : 0 }
    return String(s) === '/DeviceRGB' ? 3 : String(s) === '/DeviceGray' ? 1 : 0
  }
  const inflate = async (bytes: Uint8Array) => new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
  if (space instanceof PDFArray && String(space.lookup(0)) === '/Indexed') {
    if (partsOf(space.lookup(1)) !== 3) return null
    const colours = space.lookup(3)
    table = colours instanceof PDFString || colours instanceof PDFHexString ? colours.asBytes() : colours instanceof PDFRawStream ? colours.dict.has(PDFName.of('Filter')) ? await inflate(colours.contents).catch(() => null) : colours.contents : null
    if (!table) return null
    space = undefined
  }
  const parts = table ? 1 : partsOf(space)
  if (parts !== 1 && parts !== 3) return null
  let data: Uint8Array
  try { data = names.length ? await inflate(one.stream.contents) : one.stream.contents } catch { return null }
  const stride = Math.ceil(one.width * parts * bits / 8)
  const how = dict.lookup(PDFName.of('DecodeParms')), settings = (how instanceof PDFArray ? how.lookup(0) : how) as PDFDict | undefined
  const predictor = settings instanceof PDFDict ? settings.lookupMaybe(PDFName.of('Predictor'), PDFNumber)?.asNumber() ?? 1 : 1
  if (predictor === 2) return null
  if (predictor >= 10) data = unpredict(data, stride, Math.max(1, parts * bits >> 3), one.height)
  if (data.length < stride * one.height) return null
  const image = ctx.createImageData(one.width, one.height)
  for (let y = 0, o = 0; y < one.height; y++) for (let x = 0; x < one.width; x++, o += 4) {
    const v = bits === 1 ? (data[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1 : data[y * stride + x * parts]
    if (table) { image.data[o] = table[v * 3]; image.data[o + 1] = table[v * 3 + 1]; image.data[o + 2] = table[v * 3 + 2] }
    else if (parts === 3) { image.data[o] = v; image.data[o + 1] = data[y * stride + x * 3 + 1]; image.data[o + 2] = data[y * stride + x * 3 + 2] }
    else image.data[o] = image.data[o + 1] = image.data[o + 2] = bits === 1 ? v * 255 : v
    image.data[o + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  // Its see-through parts, kept as another picture beside it.
  const mask = asMask ? undefined : dict.lookup(PDFName.of('SMask'))
  if (mask instanceof PDFRawStream) await clear(lib, doc, canvas, mask)
  return canvas
}
async function clear(lib: Lib, doc: PDFDocument, canvas: HTMLCanvasElement, stream: PDFRawStream) {
  const { PDFName, PDFNumber } = lib
  const width = stream.dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0, height = stream.dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0
  const made = await drawn(lib, doc, { ref: null as never, stream, width, height, jpeg: String(stream.dict.lookup(PDFName.of('Filter'))) === '/DCTDecode' }, true)
  if (!made) return
  const fitted = document.createElement('canvas')
  fitted.width = canvas.width; fitted.height = canvas.height
  const f = fitted.getContext('2d', { willReadFrequently: true })!
  f.drawImage(made, 0, 0, canvas.width, canvas.height)
  const shade = f.getImageData(0, 0, canvas.width, canvas.height).data, ctx = canvas.getContext('2d')!, image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < shade.length; i += 4) image.data[i + 3] = shade[i]
  ctx.putImageData(image, 0, 0)
}
// How many inks a JPEG is written in: 1 grey, 3 colour, 4 for print.
function inks(b: Uint8Array): number {
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const mark = b[i + 1]
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return b[i + 9]
    i += 2 + (b[i + 2] << 8 | b[i + 3])
  }
  return 3
}
const packed = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Uint8Array>((resolve, reject) => canvas.toBlob(b => b ? resolve(b.arrayBuffer().then(a => new Uint8Array(a))) : reject(new Error('This picture could not be made.')), type, quality))

// How sharp the pictures are kept, in dots an inch at the size of the page, and how tightly each is packed.
export const LIGHTER = { print: { dpi: 220, quality: 0.8 }, screen: { dpi: 150, quality: 0.68 }, least: { dpi: 96, quality: 0.5 } } as const
export type Lighter = keyof typeof LIGHTER
export async function lighterPdf(file: File, how: Lighter, onStep: (step: string) => void): Promise<number> {
  const [lib, doc] = await open(file)
  const { PDFName, PDFRawStream } = lib
  const { dpi, quality } = LIGHTER[how]
  const all = picturesOf(lib, doc)
  // No picture needs more points than the largest page has at this sharpness.
  const longest = Math.max(1, ...doc.getPages().map(page => { const { width, height } = page.getSize(); return Math.max(width, height) })) / 72 * dpi
  for (const [i, one] of all.entries()) {
    onStep(`Packing picture ${i + 1} of ${all.length}…`)
    // Colours marked as see-through by their value would no longer match once packed again.
    if (one.width * one.height < 4096 || one.stream.dict.lookup(PDFName.of('Mask')) instanceof lib.PDFArray) continue
    const canvas = await drawn(lib, doc, one, true)
    if (!canvas) continue
    const scale = Math.min(1, longest / Math.max(one.width, one.height))
    let sheet = canvas
    if (scale < 0.95) {
      sheet = document.createElement('canvas')
      sheet.width = Math.max(1, Math.round(one.width * scale)); sheet.height = Math.max(1, Math.round(one.height * scale))
      const ctx = sheet.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(canvas, 0, 0, sheet.width, sheet.height)
    }
    const bytes = await packed(sheet, 'image/jpeg', quality)
    if (bytes.length < one.stream.contents.length * 0.92) {
      const dict = one.stream.dict.clone(doc.context)
      for (const gone of ['DecodeParms', 'Decode', 'Length']) dict.delete(PDFName.of(gone))
      dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode')); dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'))
      dict.set(PDFName.of('BitsPerComponent'), doc.context.obj(8)); dict.set(PDFName.of('Width'), doc.context.obj(sheet.width)); dict.set(PDFName.of('Height'), doc.context.obj(sheet.height))
      doc.context.assign(one.ref, PDFRawStream.of(dict, bytes))
    }
    canvas.width = sheet.width = 0
  }
  const out = await doc.save()
  if (out.length >= file.size * 0.98) return 0
  await saveFileAs(`${baseName(file.name)} (smaller).pdf`, out)
  return 1 - out.length / file.size
}

// Every picture as a file of its own: a photo just as it was put in, anything else as a PNG. Lines and icons under 32
// points are left out. A picture packed in a way only a PDF reader knows is drawn by one (PDF.js).
export async function takePictures(file: File, onStep: (step: string) => void): Promise<number> {
  const [lib, doc] = await open(file)
  const made: { ext: string; bytes: Uint8Array }[] = []
  const all = picturesOf(lib, doc).filter(one => one.width >= 32 && one.height >= 32)
  let left = 0
  for (const [i, one] of all.entries()) {
    onStep(`Taking out picture ${i + 1} of ${all.length}…`)
    const seeThrough = one.stream.dict.has(lib.PDFName.of('SMask'))
    if (one.jpeg && !seeThrough && inks(one.stream.contents) !== 4) { made.push({ ext: 'jpg', bytes: one.stream.contents }); continue }
    const canvas = await drawn(lib, doc, one)
    if (!canvas) { left++; continue }
    if (one.jpeg && seeThrough) { const mask = one.stream.dict.lookup(lib.PDFName.of('SMask')); if (mask instanceof lib.PDFRawStream) await clear(lib, doc, canvas, mask) }
    made.push({ ext: 'png', bytes: await packed(canvas, 'image/png') })
    canvas.width = 0
  }
  if (left) {
    const pdfjs = await import('pdfjs-dist')
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }), pdf = await task.promise
    const wanted = new Set(all.filter(one => !one.jpeg || inks(one.stream.contents) === 4).map(one => `${one.width}x${one.height}`)), seen = new Set<string>()
    for (let n = 1; n <= pdf.numPages; n++) {
      onStep(`Looking at page ${n} of ${pdf.numPages}…`)
      const page = await pdf.getPage(n), list = await page.getOperatorList()
      for (const [i, fn] of list.fnArray.entries()) {
        if (fn !== pdfjs.OPS.paintImageXObject) continue
        const id = list.argsArray[i][0] as string
        if (seen.has(id)) continue
        seen.add(id)
        const image = await new Promise<{ width: number; height: number; bitmap?: ImageBitmap } | null>(resolve => { const store = id.startsWith('g_') ? page.commonObjs : page.objs; store.get(id, resolve); setTimeout(() => resolve(null), 8000) })
        if (!image?.bitmap || !wanted.has(`${image.width}x${image.height}`)) continue
        const canvas = document.createElement('canvas')
        canvas.width = image.width; canvas.height = image.height
        canvas.getContext('2d')!.drawImage(image.bitmap, 0, 0)
        made.push({ ext: 'png', bytes: await packed(canvas, 'image/png') })
      }
      page.cleanup()
    }
    void task.destroy()
  }
  if (!made.length) return 0
  const name = baseName(file.name)
  if (made.length === 1) await saveFileAs(`${name}.${made[0].ext}`, made[0].bytes)
  else {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip(), wide = String(made.length).length
    made.forEach((one, i) => zip.file(`${name} ${String(i + 1).padStart(wide, '0')}.${one.ext}`, one.bytes))
    await saveFileAs(`${name} (its pictures).zip`, await zip.generateAsync({ type: 'uint8array' }))
  }
  return made.length
}
