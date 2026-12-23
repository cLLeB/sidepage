import { baseName, extensionOf, saveFileAs } from './platform'
import { pickFiles } from './pdfTools'

// Jobs on many files at once, as a file manager or a photo app does them.

// Several files packed into one zip (JSZip, MIT); or, locked with a password or as a .7z, by 7-Zip (lib/sevenzip.ts).
export type Pack = { type: 'zip' | '7z'; password: string }
export async function zipFiles(onStep: (step: string) => void, pack: Pack = { type: 'zip', password: '' }): Promise<string> {
  const files = await pickFiles(['*'], 'Files to pack')
  if (!files.length) return ''
  const used = new Set<string>()
  const named = files.map(file => {
    // Two files of the same name both go in.
    let name = file.name, n = 2
    while (used.has(name)) name = `${baseName(file.name)} (${n++}).${extensionOf(file.name)}`
    used.add(name)
    return { name, file }
  })
  onStep(`Packing ${files.length} files…`)
  let bytes: Uint8Array
  if (pack.type === 'zip' && !pack.password) {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (const { name, file } of named) zip.file(name, file)
    bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } }, meta => onStep(`Packing… ${Math.round(meta.percent)}%`))
  } else {
    onStep(pack.password ? `Packing and locking ${files.length} files…` : `Packing ${files.length} files…`)
    const { packSeven } = await import('./sevenzip')
    bytes = await packSeven(await Promise.all(named.map(async ({ name, file }) => ({ name, bytes: new Uint8Array(await file.arrayBuffer()) }))), pack.type, pack.password)
  }
  await saveFileAs(`${files.length === 1 ? baseName(files[0].name) : 'Files'}.${pack.type}`, bytes)
  const before = files.reduce((sum, f) => sum + f.size, 0)
  return `Packed ${files.length} file${files.length === 1 ? '' : 's'} into a ${pack.type === '7z' ? '.7z' : 'zip'}${pack.password ? ' locked with the password' : ''}${before > bytes.length ? `, ${Math.round((1 - bytes.length / before) * 100)}% smaller` : ''}.`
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

// Many pictures made smaller at once, as PowerToys' Image Resizer and Squoosh make them: no side longer than asked,
// saved again as JPEG or WebP at the quality chosen (a PNG with see-through parts stays a PNG). A picture already
// smaller than asked keeps its size and is only packed tighter; one that would come out larger is kept as it was.
export type Shrink = { longest: number; quality: number; as: 'same' | 'jpeg' | 'webp' }
export async function shrinkPictures(files: File[], shrink: Shrink, onStep: (step: string) => void): Promise<string> {
  const { decodePicture } = await import('../viewers/MoreViews')
  const made: { name: string; bytes: Uint8Array }[] = []
  const failed: string[] = []
  let before = 0, after = 0
  for (const [i, file] of files.entries()) {
    onStep(`Making ${i + 1} of ${files.length} smaller…`)
    try {
      const found = await decodePicture(file)
      const bitmap = found.canvas ?? await createImageBitmap(found.blob ?? file)
      const scale = Math.min(1, shrink.longest / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      // See-through parts: kept in a PNG or WebP; a JPEG gets white behind them.
      const ext = extensionOf(file.name)
      const clear = ext === 'png' || ext === 'gif' || ext === 'webp' ? hasClearParts(ctx, canvas.width, canvas.height) : false
      const type = shrink.as === 'webp' ? 'webp' : shrink.as === 'jpeg' ? 'jpeg' : clear ? (ext === 'webp' ? 'webp' : 'png') : ext === 'webp' ? 'webp' : 'jpeg'
      if (type === 'jpeg' && clear) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height) }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('empty')), `image/${type}`, shrink.quality))
      const size = file.size || blob.size
      const keepOld = blob.size >= size && scale === 1 && ext === (type === 'jpeg' ? 'jpg' : type)
      const bytes = keepOld ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(await blob.arrayBuffer())
      before += size; after += bytes.length
      made.push({ name: keepOld ? file.name : `${baseName(file.name)}.${type === 'jpeg' ? 'jpg' : type}`, bytes })
    } catch { failed.push(file.name) }
  }
  if (made.length === 1) await saveFileAs(`${baseName(made[0].name)} (smaller).${extensionOf(made[0].name)}`, made[0].bytes)
  else if (made.length > 1) {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    const used = new Set<string>()
    for (const one of made) { let name = one.name, n = 2; while (used.has(name)) name = `${baseName(one.name)} (${n++}).${extensionOf(one.name)}`; used.add(name); zip.file(name, one.bytes) }
    await saveFileAs('Pictures (smaller).zip', await zip.generateAsync({ type: 'uint8array' }))
  }
  const mb = (n: number) => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`
  return `${made.length} picture${made.length === 1 ? '' : 's'}: ${mb(before)} down to ${mb(after)}${before ? ` (${Math.max(0, Math.round((1 - after / before) * 100))}% smaller)` : ''}${failed.length ? `; ${failed.length} could not be read (${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''})` : ''}.`
}
// Whether any pixel is see-through, looked at on a grid so a large picture is not read whole.
function hasClearParts(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h).data
  const step = Math.max(1, Math.floor((w * h) / 250_000))
  for (let i = 3; i < data.length; i += 4 * step) if (data[i] < 250) return true
  return false
}
