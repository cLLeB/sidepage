// How a text file writes its letters and ends its lines, as Notepad++ and VS Code show it at the foot of the window: found
// when the file is read, kept when it is saved, and changed when asked. Older Windows files, and those of other countries,
// are not UTF-8: read as if they were, every é turns into a black diamond.
export type TextForm = { encoding: string; crlf: boolean }
export const UTF8: TextForm = { encoding: 'utf-8', crlf: false }
export const ENCODINGS: [id: string, name: string][] = [
  ['utf-8', 'UTF-8'], ['utf-8-bom', 'UTF-8 with BOM'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE'],
  ['windows-1252', 'Western (Windows-1252)'], ['windows-1250', 'Central European (Windows-1250)'], ['windows-1251', 'Cyrillic (Windows-1251)'], ['windows-1253', 'Greek (Windows-1253)'], ['windows-1254', 'Turkish (Windows-1254)'],
  ['windows-1255', 'Hebrew (Windows-1255)'], ['windows-1256', 'Arabic (Windows-1256)'], ['windows-1257', 'Baltic (Windows-1257)'], ['windows-1258', 'Vietnamese (Windows-1258)'], ['koi8-r', 'Cyrillic (KOI8-R)'], ['ibm866', 'Cyrillic (DOS 866)'], ['macintosh', 'Western (old Mac)'],
  ['shift_jis', 'Japanese (Shift JIS)'], ['euc-jp', 'Japanese (EUC)'], ['gbk', 'Chinese, simplified (GBK)'], ['big5', 'Chinese, traditional (Big5)'], ['euc-kr', 'Korean (EUC-KR)'],
]
export const encodingName = (id: string) => ENCODINGS.find(([known]) => known === id)?.[1] ?? id

const fits = (bytes: Uint8Array, encoding: string) => { try { return new TextDecoder(encoding, { fatal: true }).decode(bytes) } catch { return null } }
const share = (text: string, wanted: RegExp) => (text.match(wanted)?.length ?? 0) / Math.max(1, text.match(/[^\x00-\x7f]/g)?.length ?? 0) // eslint-disable-line no-control-regex

function guess(bytes: Uint8Array): string {
  const [a, b, c] = bytes
  if (a === 0xef && b === 0xbb && c === 0xbf) return 'utf-8-bom'
  if (a === 0xff && b === 0xfe) return 'utf-16le'
  if (a === 0xfe && b === 0xff) return 'utf-16be'
  // Every other byte empty: two bytes a letter, with nothing at the start to say so.
  const head = bytes.subarray(0, 2000)
  let even = 0, odd = 0
  head.forEach((v, i) => { if (!v) { if (i % 2) odd++; else even++ } })
  if (head.length > 3 && odd > head.length * 0.3 && even < head.length * 0.05) return 'utf-16le'
  if (head.length > 3 && even > head.length * 0.3 && odd < head.length * 0.05) return 'utf-16be'
  // A stretch cut in the middle of a letter must not count against UTF-8: the whole file is tried.
  if (fits(bytes, 'utf-8') !== null) return 'utf-8'
  // One of the older ways. Two bytes a letter: only if all of it reads, and as letters of that language.
  const some = bytes.subarray(0, 200_000)
  const reads = (encoding: string) => { for (let cut = 0; cut < 3; cut++) { const text = fits(some.subarray(0, some.length - cut), encoding); if (text !== null) return text } return null }
  const japanese = reads('shift_jis')
  if (japanese && share(japanese, /[\u3040-\u30ff]/g) > 0.3 && share(japanese, /[\uff61-\uff9f]/g) < 0.3) return 'shift_jis'
  const eucjp = reads('euc-jp')
  if (eucjp && share(eucjp, /[\u3040-\u30ff]/g) > 0.3) return 'euc-jp'
  const korean = reads('euc-kr')
  if (korean && share(korean, /[\uac00-\ud7a3]/g) > 0.85) return 'euc-kr'
  const pairs = some.reduce((n, v, i) => n + (v > 0x80 && some[i + 1] > 0x3f ? 1 : 0), 0)
  const chinese = reads('gbk')
  if (chinese && pairs > 6 && share(chinese, /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) > 0.95 && /[\u7684\u4e00\u662f\u4e0d\u4e86\u6709\u5728\u4eba]/.test(chinese)) return 'gbk'
  const taiwan = reads('big5')
  if (taiwan && pairs > 6 && share(taiwan, /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) > 0.95 && /[\u7684\u4e00\u662f\u4e0d\u4e86\u6709\u5728\u4eba]/.test(taiwan)) return 'big5'
  // Words made mostly of letters above the plain ones are Cyrillic, not French or German with an accent here and there.
  const high = some.reduce((n, v) => n + (v >= 0xc0 ? 1 : 0), 0), plain = some.reduce((n, v) => n + ((v | 32) >= 97 && (v | 32) <= 122 ? 1 : 0), 0)
  if (high > plain) return 'windows-1251'
  return 'windows-1252'
}

export function decodeText(bytes: Uint8Array, as?: string): { text: string; form: TextForm } {
  const encoding = as ?? guess(bytes)
  const text = new TextDecoder(encoding === 'utf-8-bom' ? 'utf-8' : encoding).decode(bytes)
  const crlf = (text.slice(0, 200_000).match(/\r\n/g)?.length ?? 0), all = text.slice(0, 200_000).match(/\n/g)?.length ?? 0
  return { text, form: { encoding, crlf: crlf > all / 2 } }
}
// What `file.text()` should have been for a file from anywhere.
export const textOf = async (file: Blob) => decodeText(new Uint8Array(await file.arrayBuffer())).text

// Each letter's bytes in one of the older ways, worked out from what every pair of bytes reads as.
const tables = new Map<string, Map<string, number[]>>()
function tableOf(encoding: string) {
  let table = tables.get(encoding)
  if (table) return table
  table = new Map()
  const reader = new TextDecoder(encoding, { fatal: true })
  const add = (...bytes: number[]) => { try { const letter = reader.decode(new Uint8Array(bytes)); if ([...letter].length === 1 && !table!.has(letter)) table!.set(letter, bytes) } catch { /* no letter there */ } }
  for (let a = 0; a < 256; a++) add(a)
  if (/^(shift_jis|euc-jp|gbk|big5|euc-kr)$/.test(encoding)) for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) add(a, b)
  tables.set(encoding, table)
  return table
}
// The text as the bytes of a file. lost: letters that way of writing does not have, which would become question marks.
export function encodeText(text: string, { encoding, crlf }: TextForm): { bytes: Uint8Array; lost: string[] } {
  const lines = text.replace(/\r\n/g, '\n')
  const out = crlf ? lines.replace(/\n/g, '\r\n') : lines
  if (encoding === 'utf-8' || encoding === 'utf-8-bom') {
    const plain = new TextEncoder().encode(out)
    if (encoding === 'utf-8') return { bytes: plain, lost: [] }
    const bytes = new Uint8Array(plain.length + 3)
    bytes.set([0xef, 0xbb, 0xbf]); bytes.set(plain, 3)
    return { bytes, lost: [] }
  }
  if (encoding.startsWith('utf-16')) {
    const view = new DataView(new ArrayBuffer(out.length * 2 + 2)), little = encoding === 'utf-16le'
    view.setUint16(0, 0xfeff, little)
    for (let i = 0; i < out.length; i++) view.setUint16(2 + i * 2, out.charCodeAt(i), little)
    return { bytes: new Uint8Array(view.buffer), lost: [] }
  }
  const table = tableOf(encoding), bytes: number[] = [], lost = new Set<string>()
  for (const letter of out) { const found = table.get(letter); if (found) bytes.push(...found); else { lost.add(letter); bytes.push(63) } }
  return { bytes: new Uint8Array(bytes), lost: [...lost] }
}
