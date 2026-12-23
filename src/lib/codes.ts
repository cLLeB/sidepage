import { addon, fromNpm } from './addons'

// QR codes and barcodes found in a picture, as a phone's camera or Google Lens finds them (ZXing-C++ through
// zxing-wasm, Apache-2.0 and MIT, fetched the first time): QR, Data Matrix, Aztec, PDF417 and the codes on goods and books.
export type Code = { text: string; format: string; kind: 'link' | 'wifi' | 'book' | 'text'; wifi?: { name: string; password: string } }
type Reader = { readBarcodes(input: Blob | ImageData, options: Record<string, unknown>): Promise<{ text: string; format: string; isValid: boolean }[]> }

const NAMES: Record<string, string> = { QRCode: 'QR code', MicroQRCode: 'Micro QR code', DataMatrix: 'Data Matrix', 'EAN-13': 'EAN-13', EAN13: 'EAN-13', EAN8: 'EAN-8', UPCA: 'UPC-A', UPCE: 'UPC-E', Code128: 'Code 128', Code39: 'Code 39', Code93: 'Code 93' }
// What a code holds: an address, a Wi-Fi network to join, a book's ISBN, or words.
export function understand(text: string, format: string): Code {
  const code = { text, format: NAMES[format] ?? format }
  if (/^https?:\/\/\S+$/i.test(text.trim())) return { ...code, text: text.trim(), kind: 'link' }
  if (/^WIFI:/i.test(text)) {
    // Fields are parted by semicolons; one inside a name or a password is written with a backslash.
    const field = (key: string) => text.slice(5).match(new RegExp(`(?:^|;)${key}:((?:\\\\.|[^\\\\;])*)`, 'i'))?.[1].replace(/\\(.)/g, '$1') ?? ''
    return { ...code, kind: 'wifi', wifi: { name: field('S'), password: field('P') } }
  }
  if (/^97[89]\d{10}$/.test(text)) return { ...code, kind: 'book' }
  return { ...code, kind: 'text' }
}

export async function readCodes(picture: HTMLCanvasElement): Promise<Code[]> {
  const { readBarcodes } = await addon<Reader>(fromNpm('zxing-wasm@3.1.9', 'reader/+esm'))
  const data = picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height)
  const found = await readBarcodes(data, { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 50 })
  const seen = new Set<string>()
  return found.filter(one => one.isValid && one.text && !seen.has(one.text) && seen.add(one.text)).map(one => understand(one.text, one.format))
}
