import { md5 } from './notesImport'

// A file's fingerprints, and whether one given beside a download is its own, as 7-Zip, HashTab and certutil work them out.
export const SUMS = ['SHA-256', 'SHA-1', 'MD5', 'SHA-512', 'SHA-384', 'CRC32'] as const
export type Sum = (typeof SUMS)[number]
const LENGTHS: Record<number, Sum> = { 8: 'CRC32', 32: 'MD5', 40: 'SHA-1', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' }
export function crc32(bytes: Uint8Array): string {
  const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
  let c = 0xffffffff
  for (const byte of bytes) c = table[(c ^ byte) & 255] ^ (c >>> 8)
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}
export async function sumOf(bytes: Uint8Array, how: Sum): Promise<string> {
  if (how === 'CRC32') return crc32(bytes)
  if (how === 'MD5') return md5(bytes)
  return [...new Uint8Array(await crypto.subtle.digest(how, bytes as BufferSource))].map(b => b.toString(16).padStart(2, '0')).join('')
}
// The fingerprint in what was pasted ("3a7b…  file.iso", "SHA256: 3A 7B …"), and which kind its length says it is.
export function readSum(text: string): { how: Sum; sum: string } | null {
  const whole = text.replace(/^\s*(?:sha|md|crc)[-\s]?\d+\s*[:=]/i, '').replace(/[\s:-]/g, '').toLowerCase()
  if (/^[0-9a-f]+$/.test(whole) && LENGTHS[whole.length]) return { how: LENGTHS[whole.length], sum: whole }
  const found = text.match(/(?<![0-9a-z])(?:[0-9a-f]{128}|[0-9a-f]{96}|[0-9a-f]{64}|[0-9a-f]{40}|[0-9a-f]{32}|[0-9a-f]{8})(?![0-9a-z])/i)?.[0].toLowerCase()
  return found ? { how: LENGTHS[found.length], sum: found } : null
}
