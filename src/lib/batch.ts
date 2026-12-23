import { baseName, extensionOf, saveFileAs } from './platform'
import { pickFiles } from './pdfTools'

// Jobs on many files at once, as a file manager or a photo app does them.

// Several files packed into one zip (JSZip, MIT).
export async function zipFiles(onStep: (step: string) => void): Promise<string> {
  const files = await pickFiles(['*'], 'Files to pack')
  if (!files.length) return ''
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const used = new Set<string>()
  for (const file of files) {
    // Two files of the same name both go in.
    let name = file.name, n = 2
    while (used.has(name)) name = `${baseName(file.name)} (${n++}).${extensionOf(file.name)}`
    used.add(name)
    zip.file(name, file)
  }
  onStep(`Packing ${files.length} files…`)
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } }, meta => onStep(`Packing… ${Math.round(meta.percent)}%`))
  await saveFileAs(files.length === 1 ? `${baseName(files[0].name)}.zip` : 'Files.zip', bytes)
  const before = files.reduce((sum, f) => sum + f.size, 0)
  return `Packed ${files.length} file${files.length === 1 ? '' : 's'} into a zip${before > bytes.length ? `, ${Math.round((1 - bytes.length / before) * 100)}% smaller` : ''}.`
}

// Many pictures made into JPEG or PNG: photos from an iPhone (HEIC), a camera (RAW), Photoshop, TIFF and the rest,
// read as the picture viewer reads them. One comes back as itself; several come back in a zip.
export async function convertPictures(to: 'jpeg' | 'png', onStep: (step: string) => void): Promise<string> {
  const files = await pickFiles(['*'], 'Pictures')
  if (!files.length) return ''
  const { decodePicture } = await import('../viewers/MoreViews')
  const made: { name: string; bytes: Uint8Array }[] = []
  const failed: string[] = []
  for (const [i, file] of files.entries()) {
    onStep(`Converting ${i + 1} of ${files.length}…`)
    try {
      const found = await decodePicture(file)
      const bitmap = found.canvas ?? await createImageBitmap(found.blob ?? file)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width; canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')!
      // A JPEG has no see-through parts: they become white, as on paper.
      if (to === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height) }
      ctx.drawImage(bitmap, 0, 0)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('empty')), `image/${to}`, 0.92))
      made.push({ name: `${baseName(file.name)}.${to === 'jpeg' ? 'jpg' : 'png'}`, bytes: new Uint8Array(await blob.arrayBuffer()) })
    } catch { failed.push(file.name) }
  }
  if (made.length === 1) await saveFileAs(made[0].name, made[0].bytes)
  else if (made.length > 1) {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const one of made) zip.file(one.name, one.bytes)
    await saveFileAs(`Pictures as ${to === 'jpeg' ? 'JPEG' : 'PNG'}.zip`, await zip.generateAsync({ type: 'uint8array' }))
  }
  return `${made.length} picture${made.length === 1 ? '' : 's'} converted${failed.length ? `; ${failed.length} could not be read (${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''})` : ''}.`
}

// Many pictures as the pages of one PDF, as iLovePDF's "JPG to PDF" or a phone's "Print to PDF" makes it: each on an
// A4 page turned the way the picture is, in name order, any kind the picture viewer reads (pdf-lib).
export async function picturesToPdf(onStep: (step: string) => void): Promise<string> {
  const files = (await pickFiles(['*'], 'Pictures')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  if (!files.length) return ''
  const [{ decodePicture }, { PDFDocument }] = await Promise.all([import('../viewers/MoreViews'), import('pdf-lib')])
  const doc = await PDFDocument.create()
  const failed: string[] = []
  const A4 = [595.28, 841.89], MARGIN = 24
  for (const [i, file] of files.entries()) {
    onStep(`Adding picture ${i + 1} of ${files.length}…`)
    try {
      const found = await decodePicture(file)
      const bitmap = found.canvas ?? await createImageBitmap(found.blob ?? file)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width; canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('empty')), 'image/jpeg', 0.9))
      const image = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()))
      const wide = image.width > image.height
      const [pw, ph] = wide ? [A4[1], A4[0]] : A4
      const scale = Math.min((pw - 2 * MARGIN) / image.width, (ph - 2 * MARGIN) / image.height)
      const w = image.width * scale, h = image.height * scale
      doc.addPage([pw, ph]).drawImage(image, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
    } catch { failed.push(file.name) }
  }
  if (!doc.getPageCount()) return `None of the ${files.length} files could be read as a picture.`
  await saveFileAs(files.length === 1 ? `${baseName(files[0].name)}.pdf` : `${baseName(files[0].name)} and ${files.length - 1} more.pdf`, await doc.save())
  return `Made a PDF of ${doc.getPageCount()} page${doc.getPageCount() === 1 ? '' : 's'}${failed.length ? `; ${failed.length} could not be read (${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''})` : ''}.`
}
