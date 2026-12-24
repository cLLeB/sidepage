// A file as its bytes, as a hex editor (HxD) shows them, read a stretch at a time so that a large file is as quick as a small one.
export const PIECE = 1 << 16
export function reader(file: File) {
  const had = new Map<number, Promise<Uint8Array>>()
  return async (from: number, length: number): Promise<Uint8Array> => {
    const out = new Uint8Array(Math.max(0, Math.min(length, file.size - from)))
    for (let piece = Math.floor(from / PIECE); piece * PIECE < from + out.length; piece++) {
      if (!had.has(piece)) { if (had.size > 32) had.delete(had.keys().next().value!); had.set(piece, file.slice(piece * PIECE, (piece + 1) * PIECE).arrayBuffer().then(b => new Uint8Array(b))) }
      const bytes = await had.get(piece)!, start = piece * PIECE
      const a = Math.max(from, start), b = Math.min(from + out.length, start + bytes.length)
      if (b > a) out.set(bytes.subarray(a - start, b - start), a - from)
    }
    return out
  }
}
// What is looked for: bytes written in pairs (4D 5A), or words.
export function sought(text: string, asBytes: boolean): Uint8Array | null {
  if (!asBytes) return text ? new TextEncoder().encode(text) : null
  const pairs = text.replace(/0x|[\s,]/gi, '')
  return pairs && pairs.length % 2 === 0 && /^[\da-f]+$/i.test(pairs) ? new Uint8Array(pairs.match(/../g)!.map(p => parseInt(p, 16))) : null
}
export async function findBytes(file: File, what: Uint8Array, from: number, stopped: () => boolean): Promise<number> {
  const STEP = 1 << 22
  // Once to the end, then from the beginning to where it started.
  for (const [start, end] of [[from, file.size], [0, Math.min(file.size, from + what.length - 1)]]) for (let at = start; at < end; at += STEP) {
    if (stopped()) return -1
    const bytes = new Uint8Array(await file.slice(at, Math.min(end, at + STEP + what.length - 1)).arrayBuffer())
    for (let i = bytes.indexOf(what[0]); i >= 0 && i + what.length <= bytes.length; i = bytes.indexOf(what[0], i + 1)) { let n = 1; while (n < what.length && bytes[i + n] === what[n]) n++; if (n === what.length) return at + i }
  }
  return -1
}
// A place written as people write it: 1024, 0x400 or 400h.
export function placeOf(text: string): number | null {
  const said = text.trim(), hex = /^0x([\da-f]+)$/i.exec(said) ?? /^([\da-f]+)h$/i.exec(said)
  return hex ? parseInt(hex[1], 16) : /^\d+$/.test(said) ? Number(said) : null
}
// The numbers that begin at a byte, the ways a program may have written them.
export function readAs(bytes: Uint8Array): { what: string; said: string }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), out: { what: string; said: string }[] = []
  const put = (what: string, size: number, read: () => number | bigint) => { if (bytes.length >= size) out.push({ what, said: String(read()) }) }
  put('int8', 1, () => view.getInt8(0)); put('uint8', 1, () => view.getUint8(0))
  for (const little of [true, false]) { const end = little ? 'LE' : 'BE'; put(`uint16 ${end}`, 2, () => view.getUint16(0, little)); put(`int32 ${end}`, 4, () => view.getInt32(0, little)); put(`uint32 ${end}`, 4, () => view.getUint32(0, little)); put(`float32 ${end}`, 4, () => Number(view.getFloat32(0, little).toPrecision(7))); put(`float64 ${end}`, 8, () => Number(view.getFloat64(0, little).toPrecision(12))) }
  return out
}
