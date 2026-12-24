import { baseName, saveFileAs } from './platform'

// A PDF in shades of grey, to print without using up the colour ink, as Acrobat's print to greyscale. A layer over each page
// takes the colour out of what is under it and leaves how light it is: words stay words, and pictures stay sharp.
export async function greyPdf(file: File): Promise<number> {
  const { PDFDocument, PDFName, pushGraphicsState, popGraphicsState, setGraphicsState, setFillingRgbColor, rectangle, fill } = await import('pdf-lib')
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  for (const page of doc.getPages()) {
    const { x, y, width, height } = page.getMediaBox()
    // Mixed in red, green and blue whatever the page's own inks are, as every reader does it alike.
    page.node.set(PDFName.of('Group'), doc.context.obj({ Type: 'Group', S: 'Transparency', CS: 'DeviceRGB' }))
    const layer = page.node.newExtGState('Grey', doc.context.obj({ Type: 'ExtGState', BM: 'Saturation', ca: 1 }))
    page.pushOperators(pushGraphicsState(), setGraphicsState(layer), setFillingRgbColor(1, 1, 1), rectangle(x, y, width, height), fill(), popGraphicsState())
  }
  await saveFileAs(`${baseName(file.name)} (grey).pdf`, await doc.save())
  return doc.getPageCount()
}
