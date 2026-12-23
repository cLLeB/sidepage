import { baseName, saveFileAs } from './platform'

// A picture of any kind the picture viewer reads, drawn on a canvas no larger than asked.
export async function openPicture(file: File, most = Infinity): Promise<HTMLCanvasElement> {
  const { decodePicture } = await import('../viewers/MoreViews')
  const found = await decodePicture(file)
  const from = found.canvas ?? await createImageBitmap(found.blob ?? file)
  const scale = Math.min(1, most / Math.max(from.width, from.height))
  const canvas = blank(from.width * scale, from.height * scale), ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(from, 0, 0, canvas.width, canvas.height)
  if (from instanceof ImageBitmap) from.close()
  return canvas
}
export function blank(width: number, height: number, ground = '') {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width)); canvas.height = Math.max(1, Math.round(height))
  if (ground) { const ctx = canvas.getContext('2d')!; ctx.fillStyle = ground; ctx.fillRect(0, 0, canvas.width, canvas.height) }
  return canvas
}
export async function pictureBytes(canvas: HTMLCanvasElement, type: 'png' | 'jpeg' | 'webp', quality = 0.92): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('This picture is too large to save on this device.')), `image/${type}`, quality))
  return new Uint8Array(await blob.arrayBuffer())
}
// A JPEG that says how large it is to be printed (its JFIF density), so a photo of 35 by 45 mm comes out at that size.
export async function printedJpeg(canvas: HTMLCanvasElement, dpi: number, quality = 0.95) {
  const bytes = await pictureBytes(canvas, 'jpeg', quality)
  if (bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.subarray(6, 10)) === 'JFIF') { bytes[13] = 1; bytes[14] = bytes[16] = dpi >> 8; bytes[15] = bytes[17] = dpi & 255 }
  return bytes
}
// The picture made to fill a size exactly: scaled, and what does not fit its shape trimmed evenly.
export function toSize(from: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const out = blank(width, height), ctx = out.getContext('2d')!
  const scale = Math.max(out.width / from.width, out.height / from.height), w = out.width / scale, h = out.height / scale
  // Halved step by step when made much smaller, so fine lines are not lost.
  let source: HTMLCanvasElement = from, sx = (from.width - w) / 2, sy = (from.height - h) / 2, sw = w, sh = h
  while (sw > out.width * 2 && sh > out.height * 2) { const half = blank(sw / 2, sh / 2), c = half.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.drawImage(source, sx, sy, sw, sh, 0, 0, half.width, half.height); source = half; sx = sy = 0; sw = half.width; sh = half.height }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height)
  return out
}
// The best JPEG or WebP no heavier than asked, as the forms that take a photo "under 200 KB" want it; made smaller only when
// even the lightest quality is too heavy.
export async function underWeight(canvas: HTMLCanvasElement, type: 'jpeg' | 'webp', most: number, mayShrink = true): Promise<Uint8Array> {
  let sheet = canvas
  for (;;) {
    let low = 0.3, high = 0.95, best: Uint8Array | null = null
    const top = await pictureBytes(sheet, type, high)
    if (top.length <= most) return top
    for (let i = 0; i < 6; i++) { const mid = (low + high) / 2, bytes = await pictureBytes(sheet, type, mid); if (bytes.length <= most) { best = bytes; low = mid } else high = mid }
    if (best) return best
    if (!mayShrink || Math.max(sheet.width, sheet.height) < 64) throw new Error('It cannot be made that light at this size.')
    sheet = toSize(sheet, sheet.width * 0.8, sheet.height * 0.8)
  }
}
// An icon (.ico) holding the picture at every size Windows and browsers ask for.
export async function iconBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const side = Math.max(canvas.width, canvas.height), square = blank(side, side)
  square.getContext('2d')!.drawImage(canvas, (side - canvas.width) / 2, (side - canvas.height) / 2)
  const sizes = [16, 24, 32, 48, 64, 128, 256], images = await Promise.all(sizes.map(size => pictureBytes(toSize(square, size, size), 'png')))
  const out = new Uint8Array(6 + 16 * sizes.length + images.reduce((n, i) => n + i.length, 0)), view = new DataView(out.buffer)
  view.setUint16(2, 1, true); view.setUint16(4, sizes.length, true)
  let at = 6 + 16 * sizes.length
  images.forEach((image, i) => { const e = 6 + 16 * i; out[e] = out[e + 1] = sizes[i] & 255; view.setUint16(e + 4, 1, true); view.setUint16(e + 6, 32, true); view.setUint32(e + 8, image.length, true); view.setUint32(e + 12, at, true); out.set(image, at); at += image.length })
  return out
}
// One comes back as itself, several together in a zip.
export async function savePictures(made: { name: string; bytes: Uint8Array }[], zipName: string) {
  if (made.length === 1) { await saveFileAs(made[0].name, made[0].bytes); return }
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip(), used = new Set<string>()
  for (const { name, bytes } of made) { const dot = name.lastIndexOf('.'); let own = name, n = 2; while (used.has(own.toLowerCase())) own = `${baseName(name)} (${n++})${name.slice(dot)}`; used.add(own.toLowerCase()); zip.file(own, bytes) }
  await saveFileAs(zipName, await zip.generateAsync({ type: 'uint8array' }))
}
