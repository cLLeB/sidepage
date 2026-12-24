import { baseName, saveFileAs } from './platform'
import { pictureBytes } from './pictures'

// A picture made as large as a wall over several sheets of ordinary paper, as PosteRazor and Acrobat's Poster printing do
// it: a PDF with a page for each sheet, which overlap a little so they can be cut and glued. All in millimetres.
export const POSTER_PAPERS = { a4: { name: 'A4', w: 210, h: 297 }, a3: { name: 'A3', w: 297, h: 420 }, letter: { name: 'US Letter', w: 215.9, h: 279.4 } } as const
export type Poster = { paper: keyof typeof POSTER_PAPERS; across: number; way: 'auto' | 'tall' | 'wide'; overlap: number }
// Printers cannot print to the very edge.
const MARGIN = 8
export type Laid = { sheetW: number; sheetH: number; innerW: number; innerH: number; across: number; down: number; w: number; h: number }

export function layPoster(width: number, height: number, poster: Poster): Laid {
  const { w, h } = POSTER_PAPERS[poster.paper]
  const lay = (wide: boolean): Laid => {
    const sheetW = wide ? h : w, sheetH = wide ? w : h, innerW = sheetW - 2 * MARGIN, innerH = sheetH - 2 * MARGIN
    const all = poster.across * innerW - (poster.across - 1) * poster.overlap, tall = all * height / width
    return { sheetW, sheetH, innerW, innerH, across: poster.across, down: Math.max(1, Math.ceil((tall - poster.overlap - 0.5) / (innerH - poster.overlap))), w: all, h: tall }
  }
  if (poster.way !== 'auto') return lay(poster.way === 'wide')
  // The way round that wastes less paper for the size it makes.
  const tall = lay(false), wide = lay(true), waste = (l: Laid) => l.across * l.down * l.sheetW * l.sheetH / (l.w * l.h)
  return waste(wide) < waste(tall) ? wide : tall
}

export async function savePoster(name: string, picture: HTMLCanvasElement, poster: Poster): Promise<number> {
  const { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = await import('pdf-lib')
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), pt = 72 / 25.4
  const flat = document.createElement('canvas')
  flat.width = picture.width; flat.height = picture.height
  const ctx = flat.getContext('2d')!
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, flat.width, flat.height); ctx.drawImage(picture, 0, 0)
  const image = await doc.embedJpg(await pictureBytes(flat, 'jpeg', 0.93)), laid = layPoster(picture.width, picture.height, poster)
  // What is left over below the last row is shared between top and bottom.
  const spare = Math.max(0, laid.down * laid.innerH - (laid.down - 1) * poster.overlap - laid.h) / 2, grey = rgb(0.6, 0.6, 0.6)
  for (let row = 0; row < laid.down; row++) for (let col = 0; col < laid.across; col++) {
    const page = doc.addPage([laid.sheetW * pt, laid.sheetH * pt]), left = col * (laid.innerW - poster.overlap), top = row * (laid.innerH - poster.overlap) - spare
    page.pushOperators(pushGraphicsState(), rectangle(MARGIN * pt, MARGIN * pt, laid.innerW * pt, laid.innerH * pt), clip(), endPath())
    page.drawImage(image, { x: (MARGIN - left) * pt, y: (laid.sheetH - MARGIN + top - laid.h) * pt, width: laid.w * pt, height: laid.h * pt })
    page.pushOperators(popGraphicsState())
    // Where to cut: short marks in the margin at the right and the bottom, for the strip the next sheet covers.
    const mark = (x1: number, y1: number, x2: number, y2: number) => page.drawLine({ start: { x: x1 * pt, y: y1 * pt }, end: { x: x2 * pt, y: y2 * pt }, thickness: 0.6, color: grey })
    if (poster.overlap && col < laid.across - 1) { const x = laid.sheetW - MARGIN - poster.overlap; mark(x, laid.sheetH - MARGIN + 1, x, laid.sheetH - 2); mark(x, 2, x, MARGIN - 1) }
    if (poster.overlap && row < laid.down - 1) { const y = MARGIN + poster.overlap; mark(2, y, MARGIN - 1, y); mark(laid.sheetW - MARGIN + 1, y, laid.sheetW - 2, y) }
    if (laid.across * laid.down > 1) page.drawText(`${String.fromCharCode(65 + row % 26)}${col + 1}`, { x: MARGIN * pt, y: 2.6 * pt, size: 8, font, color: grey })
  }
  await saveFileAs(`${baseName(name)} (poster).pdf`, await doc.save())
  return laid.across * laid.down
}
