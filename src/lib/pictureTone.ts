import { blank } from './pictures'

// Light and contrast found from the picture itself, as the Auto button of a phone's photo app: its darkest and brightest
// parts (all but the last hundredth) stretched towards black and white, never by much.
export function autoTone(canvas: HTMLCanvasElement): { light: number; contrast: number } {
  const small = blank(120, 120 * canvas.height / canvas.width), ctx = small.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(canvas, 0, 0, small.width, small.height)
  const data = ctx.getImageData(0, 0, small.width, small.height).data, counts = new Array<number>(256).fill(0)
  let all = 0
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) { counts[Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)]++; all++ }
  const at = (share: number) => { let sum = 0; for (let v = 0; v < 256; v++) { sum += counts[v]; if (sum >= all * share) return v / 255 } return 1 }
  const low = at(0.01), high = at(0.99)
  if (!all || high - low < 0.05) return { light: 100, contrast: 100 }
  const stretch = Math.min(1.8, 0.96 / (high - low))
  // The filters make a value v into (v × light − ½) × contrast + ½: these take low to nearly black and high to nearly white.
  const middle = (low + high) / 2, contrast = Math.min(1.7, Math.max(0.9, 2 * middle * stretch)), light = stretch / contrast
  return { light: Math.round(Math.min(1.7, Math.max(0.7, light)) * 100), contrast: Math.round(contrast * 100) }
}

// Edges made crisper: the picture less its own blur, added back (an unsharp mask), a strip at a time.
export function sharpen(canvas: HTMLCanvasElement, amount: number) {
  if (!amount) return
  const { width, height } = canvas, ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const soft = blank(width, height), s = soft.getContext('2d', { willReadFrequently: true })!
  s.filter = `blur(${Math.max(0.8, Math.max(width, height) / 1600)}px)`
  s.drawImage(canvas, 0, 0)
  const by = amount / 100 * 1.4
  for (let y = 0; y < height; y += 512) {
    const h = Math.min(512, height - y), a = ctx.getImageData(0, y, width, h), b = s.getImageData(0, y, width, h).data, d = a.data
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = d[i + k] + (d[i + k] - b[i + k]) * by
    ctx.putImageData(a, 0, y)
  }
}
// How much a tilted picture is enlarged so that no empty corner shows.
export const fillScale = (width: number, height: number, degrees: number) => { const a = Math.abs(degrees) * Math.PI / 180; return Math.cos(a) + Math.max(width / height, height / width) * Math.sin(a) }
// What is seen of a picture tilted that way, drawn on the picture itself (for clip-path): the frame turned back and shrunk.
export function tiltClip(width: number, height: number, crop: { x: number; y: number; w: number; h: number }, degrees: number) {
  const w = crop.w * width, h = crop.h * height, s = fillScale(w, h, degrees), a = -degrees * Math.PI / 180
  const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const px = x * w / 2 / s, py = y * h / 2 / s; return `${((crop.x + crop.w / 2) + (px * Math.cos(a) - py * Math.sin(a)) / width) * 100}% ${((crop.y + crop.h / 2) + (px * Math.sin(a) + py * Math.cos(a)) / height) * 100}%` })
  return { clipPath: `polygon(${points.join(', ')})`, transformOrigin: `${(crop.x + crop.w / 2) * 100}% ${(crop.y + crop.h / 2) * 100}%`, scale: s }
}
export function tilted(picture: ImageBitmap | HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const out = blank(picture.width, picture.height), ctx = out.getContext('2d')!, s = fillScale(picture.width, picture.height, degrees)
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(out.width / 2, out.height / 2); ctx.rotate(degrees * Math.PI / 180); ctx.scale(s, s)
  ctx.drawImage(picture, -out.width / 2, -out.height / 2)
  return out
}
