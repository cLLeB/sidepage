import { addon, fromNpm } from './addons'
import { blank } from './pictures'

// Pictures one after another as an animated GIF, as ezgif and Photoshop's timeline make it (gifenc, MIT).
type Gif = { GIFEncoder(): { writeFrame(index: Uint8Array, w: number, h: number, options: object): void; finish(): void; bytes(): Uint8Array }; quantize(data: Uint8ClampedArray, most: number, options?: object): number[][]; applyPalette(data: Uint8ClampedArray, palette: number[][], format?: string): Uint8Array }
export type GifWay = { seconds: number; width: number; again: boolean; back: boolean; fill: boolean }
export async function makeGif(pictures: HTMLCanvasElement[], way: GifWay, onStep: (done: number, total: number) => void): Promise<Uint8Array> {
  const { GIFEncoder, quantize, applyPalette } = await addon<Gif>(fromNpm('gifenc@1.0.3', 'dist/gifenc.esm.js'))
  const first = pictures[0], width = Math.min(way.width, Math.max(...pictures.map(p => p.width))), height = Math.max(1, Math.round(width * first.height / first.width))
  const order = way.back && pictures.length > 2 ? [...pictures, ...pictures.slice(1, -1).reverse()] : pictures
  const gif = GIFEncoder(), made = new Map<HTMLCanvasElement, { index: Uint8Array; palette: number[][] }>()
  for (const [i, picture] of order.entries()) {
    onStep(i + 1, order.length)
    let frame = made.get(picture)
    if (!frame) {
      const sheet = blank(width, height, '#ffffff'), ctx = sheet.getContext('2d', { willReadFrequently: true })!
      const scale = Math[way.fill ? 'max' : 'min'](width / picture.width, height / picture.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(picture, (width - picture.width * scale) / 2, (height - picture.height * scale) / 2, picture.width * scale, picture.height * scale)
      const { data } = ctx.getImageData(0, 0, width, height), palette = quantize(data, 256)
      frame = { index: applyPalette(data, palette), palette }
      made.set(picture, frame)
    }
    gif.writeFrame(frame.index, width, height, { palette: frame.palette, delay: Math.round(way.seconds * 1000), repeat: way.again ? 0 : -1 })
    await new Promise(done => setTimeout(done))
  }
  gif.finish()
  return gif.bytes()
}
