import { blank } from './pictures'

// What changed between two pictures, as Diffchecker's and Kaleidoscope's image comparison: the second laid over the first,
// and every spot that is not the same marked. Edges that were only drawn a little differently are let be.
export type Changed = { marked: HTMLCanvasElement; before: HTMLCanvasElement; after: HTMLCanvasElement; share: number; places: { x: number; y: number; w: number; h: number }[]; resized: boolean }
export function changedBetween(first: HTMLCanvasElement, second: HTMLCanvasElement, tolerance: number): Changed {
  const W = first.width, H = first.height, resized = second.width !== W || second.height !== H, after = blank(W, H, '#ffffff'), before = blank(W, H, '#ffffff'), a = before.getContext('2d', { willReadFrequently: true })!, b = after.getContext('2d', { willReadFrequently: true })!
  a.drawImage(first, 0, 0); b.imageSmoothingQuality = 'high'; b.drawImage(second, 0, 0, W, H)
  const p = a.getImageData(0, 0, W, H).data, q = b.getImageData(0, 0, W, H).data, light = (d: Uint8ClampedArray, i: number) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114
  const apart = (i: number, j: number) => { const dl = light(p, i) - light(q, j), dr = p[i] - q[j], db = p[i + 2] - q[j + 2]; return Math.abs(dl) + (Math.abs(dr) + Math.abs(db)) * 0.35 }
  const hit = new Uint8Array(W * H)
  let count = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    if (apart(i, i) <= tolerance) continue
    // The same as one of its neighbours in the other picture, both ways: only a softened or shifted edge.
    let there = false, here = false
    for (let dy = -1; dy <= 1 && !(there && here); dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = (ny * W + nx) * 4; if (apart(i, j) <= tolerance) there = true; if (apart(j, i) <= tolerance) here = true }
    if (there && here) continue
    hit[y * W + x] = 1; count++
  }
  // Spots near each other are one place: gathered on a coarse grid, then grown together.
  const cell = Math.max(8, Math.round(Math.max(W, H) / 90)), gw = Math.ceil(W / cell), gh = Math.ceil(H / cell), full = new Uint16Array(gw * gh), seen = new Uint8Array(gw * gh), places: Changed['places'] = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hit[y * W + x]) full[Math.floor(y / cell) * gw + Math.floor(x / cell)]++
  for (let s = 0; s < full.length; s++) {
    if (!full[s] || seen[s]) continue
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0, sum = 0
    const stack = [s]; seen[s] = 1
    while (stack.length) { const c = stack.pop()!, x = c % gw, y = Math.floor(c / gw); sum += full[c]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, n = ny * gw + nx; if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && full[n] && !seen[n]) { seen[n] = 1; stack.push(n) } } }
    if (sum > 3) places.push({ x: x0 * cell, y: y0 * cell, w: Math.min(W, (x1 + 1) * cell) - x0 * cell, h: Math.min(H, (y1 + 1) * cell) - y0 * cell })
  }
  const marked = blank(W, H), m = marked.getContext('2d')!
  m.drawImage(after, 0, 0); m.fillStyle = 'rgb(255 255 255 / 0.72)'; m.fillRect(0, 0, W, H)
  const show = m.getImageData(0, 0, W, H)
  for (let i = 0; i < hit.length; i++) if (hit[i]) show.data.set([224, 36, 60, 255], i * 4)
  m.putImageData(show, 0, 0)
  m.strokeStyle = '#e0243c'; m.lineWidth = Math.max(2, Math.max(W, H) / 500)
  for (const { x, y, w, h } of places) m.strokeRect(x - 2, y - 2, w + 4, h + 4)
  return { marked, before, after, share: count / hit.length, places, resized }
}
