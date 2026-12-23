import { addon, fromNpm } from './addons'
import { blank } from './pictures'

// A picture drawn again in shapes, as Illustrator's Image Trace and Inkscape's Trace Bitmap do it (imagetracerjs, public
// domain): for a logo, a signature or a drawing, sharp at any size.
export async function traceSvg(canvas: HTMLCanvasElement, colours: number): Promise<string> {
  const { default: tracer } = await addon<{ default: { imagedataToSVG(data: ImageData, options: object): string } }>(fromNpm('imagetracerjs@1.2.6'))
  const scale = Math.min(1, 1400 / Math.max(canvas.width, canvas.height)), sheet = blank(canvas.width * scale, canvas.height * scale)
  const ctx = sheet.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, 0, 0, sheet.width, sheet.height)
  const svg = tracer.imagedataToSVG(ctx.getImageData(0, 0, sheet.width, sheet.height), { numberofcolors: colours, colorquantcycles: 4, pathomit: 10, ltres: 0.8, qtres: 0.8, roundcoords: 1, strokewidth: 0.6, linefilter: true, viewbox: true, desc: false })
  // The tracer's see-through shapes are left out: they draw nothing.
  return svg.replace(/ desc="[^"]*"/, '').replace(/<path [^>]*opacity="0(\.0+)?"[^>]*\/>/g, '')
}
// An SVG without its editor's leftovers, drawn just the same (SVGO, MIT), as SVGOMG makes it.
export async function lighterSvg(text: string): Promise<string> {
  const { optimize } = await addon<{ optimize(text: string, options: object): { data: string } }>(fromNpm('svgo@3.3.2', 'dist/svgo.browser.js'))
  return optimize(text, { multipass: true, plugins: [{ name: 'preset-default', params: { overrides: { removeViewBox: false, cleanupIds: { minify: false }, removeTitle: false } } }] }).data
}
