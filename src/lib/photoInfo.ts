import { addon, fromNpm } from './addons'
import { baseName, extensionOf } from './platform'

// What a photo says about itself, as the Info panel of a phone's or a computer's photo app shows it: the camera and
// lens, how it was taken, when, and where (exifr, MIT, fetched the first time). JPEG, HEIC, TIFF, PNG, WebP and AVIF.
type Exifr = { parse(file: Blob | ArrayBuffer, options?: Record<string, unknown>): Promise<Record<string, unknown> | undefined> }
const exifr = () => addon<Exifr>(fromNpm('exifr@7.1.3', 'dist/full.esm.mjs'))

export type PhotoInfo = {
  facts: [string, string][]
  place?: { lat: number; lon: number }
  orientation: number
  // Whether there is anything to take out before sharing.
  telling: boolean
}

const num = (v: unknown) => typeof v === 'number' && isFinite(v) ? v : undefined
const text = (v: unknown) => typeof v === 'string' ? v.replace(/\0+$/, '').trim() : undefined

export async function readPhotoInfo(file: File): Promise<PhotoInfo> {
  const { parse } = await exifr()
  const tags = await parse(file, { tiff: true, exif: true, gps: true, ifd1: false, xmp: true, iptc: true, icc: false, translateValues: true, reviveValues: true, mergeOutput: true }).catch(() => undefined) ?? {}
  const facts: [string, string][] = []
  const add = (name: string, value: string | undefined) => { if (value) facts.push([name, value]) }
  const when = tags.DateTimeOriginal ?? tags.CreateDate ?? tags.DateCreated ?? tags.ModifyDate
  add('Taken', when instanceof Date && !isNaN(+when) ? when.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' }) : text(when))
  const make = text(tags.Make), model = text(tags.Model)
  add('Camera', [make && !model?.toLowerCase().startsWith(make.toLowerCase().split(' ')[0]) ? make : '', model].filter(Boolean).join(' ') || undefined)
  add('Lens', text(tags.LensModel) ?? text(tags.Lens))
  const exposure = num(tags.ExposureTime), f = num(tags.FNumber), iso = num(tags.ISO), focal = num(tags.FocalLength), focal35 = num(tags.FocalLengthIn35mmFormat)
  add('Exposure', [
    exposure ? (exposure >= 1 ? `${exposure} s` : `1/${Math.round(1 / exposure)} s`) : '',
    f ? `ƒ/${f.toFixed(1).replace(/\.0$/, '')}` : '',
    iso ? `ISO ${iso}` : '',
    focal ? `${Math.round(focal)} mm${focal35 && Math.round(focal35) !== Math.round(focal) ? ` (${focal35} mm on full frame)` : ''}` : '',
  ].filter(Boolean).join(' · ') || undefined)
  const flash = text(tags.Flash)
  if (flash && /fired/i.test(flash) && !/did not|not fire/i.test(flash)) add('Flash', 'Fired')
  const w = num(tags.ExifImageWidth) ?? num(tags.ImageWidth), h = num(tags.ExifImageHeight) ?? num(tags.ImageHeight)
  if (w && h) add('Size', `${w} × ${h} (${((w * h) / 1e6).toFixed(1)} megapixels)`)
  add('Made with', text(tags.Software) ?? text(tags.CreatorTool))
  add('By', text(tags.Artist) ?? text(tags.creator) ?? text(tags.Creator) ?? text(tags['By-line']))
  add('Copyright', text(tags.Copyright) ?? text(tags.rights))
  add('Title', text(tags.ImageDescription) ?? text(tags.title) ?? text(tags.ObjectName))
  const lat = num(tags.latitude), lon = num(tags.longitude)
  const place = lat !== undefined && lon !== undefined && (lat !== 0 || lon !== 0) ? { lat, lon } : undefined
  if (place) add('Where', `${Math.abs(place.lat).toFixed(5)}° ${place.lat >= 0 ? 'N' : 'S'}, ${Math.abs(place.lon).toFixed(5)}° ${place.lon >= 0 ? 'E' : 'W'}${num(tags.GPSAltitude) !== undefined ? ` · ${Math.round(num(tags.GPSAltitude)!)} m up` : ''}`)
  const orientation = typeof tags.Orientation === 'number' ? tags.Orientation : 1
  return { facts, place, orientation, telling: Object.keys(tags).length > 0 }
}

// The photo without its location, camera, dates and names, to share: a JPEG or PNG keeps every pixel as it was
// (the parts that tell are cut out of the file, the colour profile and which way up it goes are kept, as Windows'
// "Remove properties" does); any other kind is saved again as a JPEG, which carries nothing else.
export async function photoWithoutDetails(file: File, orientation: number): Promise<{ name: string; bytes: Uint8Array }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const name = `${baseName(file.name)} (no details)`
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { name: `${name}.${extensionOf(file.name) || 'jpg'}`, bytes: stripJpeg(bytes, orientation) }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { name: `${name}.png`, bytes: stripPng(bytes) }
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width; canvas.height = bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('This picture could not be saved again.')), 'image/jpeg', 0.95))
  return { name: `${name}.jpg`, bytes: new Uint8Array(await blob.arrayBuffer()) }
}

// A JPEG's segments, with EXIF, XMP and IPTC (APP1, APP13) and comments left out; the ICC profile (APP2) and the
// rest kept. When the photo is turned by its EXIF, a small EXIF saying only that is put back, so it stays upright.
function stripJpeg(bytes: Uint8Array, orientation: number) {
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  // Put after the JFIF segment, which must come first.
  let turned = !(orientation > 1 && orientation <= 8)
  const turn = () => {
    if (turned) return
    turned = true
    const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]
    const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
    parts.push(new Uint8Array([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body]))
  }
  let i = 2
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) break
    const marker = bytes[i + 1]
    if (marker !== 0xe0) turn()
    // Start of the picture's data: everything after it is kept as it is.
    if (marker === 0xda) { parts.push(bytes.subarray(i)); i = bytes.length; break }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { parts.push(bytes.subarray(i, i + 2)); i += 2; continue }
    const length = (bytes[i + 2] << 8) | bytes[i + 3]
    const end = i + 2 + length
    const tells = marker === 0xe1 || marker === 0xed || marker === 0xfe || (marker >= 0xe3 && marker <= 0xef && marker !== 0xee)
    if (!tells) parts.push(bytes.subarray(i, end))
    i = end
  }
  turn()
  if (i < bytes.length) parts.push(bytes.subarray(i))
  return join(parts)
}

// A PNG's chunks, with its text, EXIF and time left out.
function stripPng(bytes: Uint8Array) {
  const parts: Uint8Array[] = [bytes.subarray(0, 8)]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let i = 8
  while (i + 12 <= bytes.length) {
    const length = view.getUint32(i)
    const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8))
    const end = i + 12 + length
    if (!['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type)) parts.push(bytes.subarray(i, end))
    i = end
  }
  return join(parts)
}

const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

// Only when a photo was taken, for naming it by its day.
export async function photoDay(file: File): Promise<Date | null> {
  try { const { parse } = await exifr(); const tags = await parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] } as never); const when = tags?.DateTimeOriginal ?? tags?.CreateDate; return when instanceof Date && !isNaN(+when) ? when : null } catch { return null }
}
