import { addon, fromNpm } from './addons'
import { blank } from './pictures'

// The faces in a photo found on this device, so that they can be hidden before it is posted, as Signal does it (MediaPipe's
// BlazeFace, Apache-2.0; about 10 MB, fetched the first time).
export type Face = { x: number; y: number; w: number; h: number }
const PACKAGE = '@mediapipe/tasks-vision@0.10.21', MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'
type Detector = { detect(picture: HTMLCanvasElement): { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number }; categories: { score: number }[] }[] } }
type Vision = { FilesetResolver: { forVisionTasks(base: string): Promise<unknown> }; FaceDetector: { createFromOptions(files: unknown, options: object): Promise<Detector> } }
let detector: Promise<Detector> | null = null

export async function findFaces(picture: HTMLCanvasElement, onStep: (step: string) => void): Promise<Face[]> {
  if (!detector) {
    onStep('Fetching what finds faces, once (about 10 MB)…')
    detector = addon<Vision>(fromNpm(PACKAGE, 'vision_bundle.mjs')).then(async ({ FilesetResolver, FaceDetector }) => FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks(fromNpm(PACKAGE, 'wasm')), { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 }))
    detector.catch(() => { detector = null })
  }
  const finder = await detector, { width, height } = picture, found: (Face & { score: number })[] = []
  // It looks for faces a good part of the picture tall: so a group is looked at again in pieces, each larger than the last.
  const looks: [number, number, number][] = [[0, 0, Math.max(width, height)]], short = Math.min(width, height)
  for (const part of [1, 0.5, 0.28]) { const side = short * part; if (side < 128) continue; const nx = Math.max(1, Math.ceil((width - side) / (side * 0.7)) + 1), ny = Math.max(1, Math.ceil((height - side) / (side * 0.7)) + 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) looks.push([nx > 1 ? (width - side) * i / (nx - 1) : 0, ny > 1 ? (height - side) * j / (ny - 1) : 0, side]) }
  for (const [i, [x, y, side]] of looks.entries()) {
    if (i % 6 === 0) { onStep(`Looking for faces… ${Math.round(i / looks.length * 100)}%`); await new Promise(done => setTimeout(done)) }
    const size = Math.min(640, side), piece = blank(size, size, '#000000')
    piece.getContext('2d')!.drawImage(picture, x, y, side, side, 0, 0, size, size)
    for (const { boundingBox: box, categories } of finder.detect(piece).detections) if (box) { const s = side / size; found.push({ x: x + box.originX * s, y: y + box.originY * s, w: box.width * s, h: box.height * s, score: categories[0]?.score ?? 0 }) }
  }
  // The same face seen in several pieces is one face: the surest is kept.
  const kept: Face[] = []
  for (const face of found.sort((a, b) => b.score - a.score)) {
    const same = kept.some(k => { const w = Math.min(k.x + k.w, face.x + face.w) - Math.max(k.x, face.x), h = Math.min(k.y + k.h, face.y + face.h) - Math.max(k.y, face.y); return w > 0 && h > 0 && w * h > 0.3 * Math.min(k.w * k.h, face.w * face.h) })
    if (!same) kept.push({ x: face.x, y: face.y, w: face.w, h: face.h })
  }
  return kept
}

export type Hide = 'squares' | 'black' | 'smile'
// Hidden for good: what is under it is not in the picture saved.
export function hideFaces(picture: HTMLCanvasElement, faces: Face[], how: Hide): HTMLCanvasElement {
  const out = blank(picture.width, picture.height), ctx = out.getContext('2d')!
  ctx.drawImage(picture, 0, 0)
  for (const face of faces) {
    // The box goes from the brow to the chin: the hair and the ears are taken in too.
    const cx = face.x + face.w / 2, cy = face.y + face.h * 0.42, rx = face.w * 0.68, ry = face.h * 0.86
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, how === 'smile' ? rx : ry, 0, 0, 7); ctx.clip()
    if (how === 'squares') {
      const cells = 7, small = blank(cells, Math.round(cells * ry / rx)), s = small.getContext('2d')!
      s.imageSmoothingQuality = 'high'; s.drawImage(picture, cx - rx, cy - ry, 2 * rx, 2 * ry, 0, 0, small.width, small.height)
      ctx.imageSmoothingEnabled = false; ctx.drawImage(small, cx - rx, cy - ry, 2 * rx, 2 * ry)
    } else { ctx.fillStyle = how === 'black' ? '#111111' : '#ffcf3f'; ctx.fillRect(cx - rx, cy - ry, 2 * rx, 2 * ry) }
    if (how === 'smile') { ctx.fillStyle = '#3a2b00'; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * rx * 0.34, cy - rx * 0.22, rx * 0.09, rx * 0.15, 0, 0, 7); ctx.fill() } ctx.strokeStyle = '#3a2b00'; ctx.lineWidth = rx * 0.09; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy + rx * 0.05, rx * 0.5, 0.35, Math.PI - 0.35); ctx.stroke() }
    ctx.restore()
  }
  return out
}
