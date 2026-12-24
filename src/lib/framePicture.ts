import { blank } from './pictures'

// A screenshot or a photo set on a ground of its own, with round corners and a shadow, as CleanShot, Shots and the posters of
// app stores show them.
export type Frame = { ground: string; space: number; round: number; shadow: boolean; bar: boolean; shape: '' | '16:9' | '1:1' | '4:5' | '9:16' }
export const GROUNDS: { id: string; name: string; colours: string[] }[] = [
  { id: 'dusk', name: 'Dusk', colours: ['#4b6cb7', '#a55eea', '#ff8f70'] }, { id: 'sea', name: 'Sea', colours: ['#0f7ea8', '#4fc3c7', '#c9f0e2'] }, { id: 'dawn', name: 'Dawn', colours: ['#f6a192', '#fbd3a5', '#fdeedb'] }, { id: 'leaf', name: 'Leaf', colours: ['#1f7a56', '#7cc48f', '#e3f1c8'] },
  { id: 'night', name: 'Night', colours: ['#16181d', '#2c3140', '#4a526b'] }, { id: 'sand', name: 'Sand', colours: ['#e9e2d6', '#d8cbb6'] }, { id: 'white', name: 'White', colours: ['#ffffff'] }, { id: 'own', name: 'Its own colours', colours: [] },
]
export function framePicture(picture: HTMLCanvasElement, frame: Frame, own: string[], longest = Infinity): HTMLCanvasElement {
  const shrink = Math.min(1, longest / Math.max(picture.width, picture.height)), w = picture.width * shrink, h = picture.height * shrink
  const side = Math.min(w, h), space = side * frame.space / 100, bar = frame.bar ? Math.max(18, Math.min(w * 0.045, 64)) : 0
  let W = w + 2 * space, H = h + bar + 2 * space
  if (frame.shape) { const [a, b] = frame.shape.split(':').map(Number); if (W / H < a / b) W = H * a / b; else H = W * b / a }
  const out = blank(W, H), ctx = out.getContext('2d')!, colours = frame.ground === 'own' ? own.length ? own : ['#d8dbe2'] : GROUNDS.find(g => g.id === frame.ground)?.colours ?? [frame.ground]
  const ground = ctx.createLinearGradient(0, 0, out.width, out.height)
  if (colours.length === 1) ground.addColorStop(0, colours[0]); else colours.forEach((c, i) => ground.addColorStop(i / (colours.length - 1), c))
  ctx.fillStyle = ground; ctx.fillRect(0, 0, out.width, out.height)
  const x = (out.width - w) / 2, y = (out.height - h - bar) / 2, round = side * frame.round / 100
  const shape = () => { ctx.beginPath(); ctx.roundRect(x, y, w, h + bar, round) }
  if (frame.shadow) { ctx.save(); ctx.shadowColor = 'rgb(0 0 0 / 0.38)'; ctx.shadowBlur = side * 0.07; ctx.shadowOffsetY = side * 0.025; ctx.fillStyle = '#000000'; shape(); ctx.fill(); ctx.restore() }
  ctx.save(); shape(); ctx.clip()
  if (bar) { ctx.fillStyle = '#eceef2'; ctx.fillRect(x, y, w, bar + 1); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + bar * (0.65 + i * 0.6), y + bar / 2, bar * 0.18, 0, 7); ctx.fill() }) }
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(picture, x, y + bar, w, h)
  ctx.restore()
  return out
}
// The picture cut into squares or tiles, row by row, as photos are posted in a grid on Instagram.
export function tilesOf(picture: HTMLCanvasElement, across: number, down: number, square: boolean): HTMLCanvasElement[] {
  let w = picture.width / across, h = picture.height / down, x0 = 0, y0 = 0
  if (square) { const side = Math.min(w, h); x0 = (picture.width - side * across) / 2; y0 = (picture.height - side * down) / 2; w = h = side }
  return Array.from({ length: across * down }, (_, i) => { const tile = blank(w, h); tile.getContext('2d')!.drawImage(picture, x0 + i % across * w, y0 + Math.floor(i / across) * h, w, h, 0, 0, tile.width, tile.height); return tile })
}
