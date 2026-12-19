import { addon, addonScript, fromNpm } from './addons'

// One file squeezed on its own (note.txt.gz, data.bz2, dump.xz, old.Z…), not an archive of many: unpacked here so
// the file inside can be opened. Each kind is known by its first bytes, and its unpacker is fetched the first time:
// gzip by the browser itself, bzip2 by seek-bzip (MIT), XZ by xz-decompress (MIT), LZMA and lzip by LZMA-JS (MIT),
// and Unix compress (.Z) by the few lines below.

// xz-decompress, fetched the first time; its module hands the stream over under its default export.
type XzModule = { XzReadableStream?: XzStream; default?: { XzReadableStream?: XzStream } }
type XzStream = new (input: ReadableStream<Uint8Array>) => ReadableStream<Uint8Array>
export async function unxz(bytes: Uint8Array): Promise<Uint8Array> {
  const m = await addon<XzModule>(fromNpm('xz-decompress@0.2.3'))
  const Xz = (m.XzReadableStream ?? m.default?.XzReadableStream)!
  return new Uint8Array(await new Response(new Xz(new Blob([bytes as BlobPart]).stream())).arrayBuffer())
}

type Unpacked = { name: string; bytes: Uint8Array }

const starts = (b: Uint8Array, ...sig: number[]) => sig.every((v, i) => b[i] === v)

// The name of the file inside: the squeezing ending taken off ("note.txt.gz" is "note.txt"), a tar for the short
// endings that stand for one (".tgz" is ".tar").
export function innerName(name: string) {
  const tars: Record<string, string> = { tgz: 'tar', taz: 'tar', tlz: 'tar', tbz2: 'tar', tbz: 'tar', txz: 'tar', tzst: 'tar' }
  const m = name.match(/^(.*)\.([^.]+)$/)
  if (!m) return `${name}.unpacked`
  const ext = m[2].toLowerCase()
  return tars[ext] ? `${m[1]}.${tars[ext]}` : m[1]
}

async function stream(bytes: Uint8Array, format: 'gzip' | 'deflate'): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer())
}

type Lzma = { decompress(bytes: Uint8Array, done: (result: Uint8Array | string, error?: unknown) => void): void }
async function lzma(bytes: Uint8Array): Promise<Uint8Array> {
  await addonScript(fromNpm('lzma@2.3.2', 'src/lzma_worker-min.js'))
  const L = (window as unknown as { LZMA: Lzma }).LZMA
  const out = await new Promise<Uint8Array | string>((resolve, reject) => L.decompress(bytes, (result, error) => error ? reject(error) : resolve(result)))
  return typeof out === 'string' ? new TextEncoder().encode(out) : new Uint8Array(out as unknown as ArrayLike<number>)
}

// lzip: an LZMA stream behind a small header, its unpacked size in the trailer. Given the header LZMA expects
// (lc 3, lp 0, pb 2, as lzip always uses), it unpacks as plain LZMA.
async function lzip(bytes: Uint8Array): Promise<Uint8Array> {
  const coded = bytes[5]
  const base = 2 ** (coded & 0x1f)
  const dict = base - (base / 16) * ((coded >> 5) & 7)
  const trailer = new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 20, 20)
  const size = trailer.getBigUint64(4, true)
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  header[0] = 0x5d
  view.setUint32(1, dict, true)
  view.setBigUint64(5, size, true)
  const alone = new Uint8Array(13 + bytes.length - 26)
  alone.set(header)
  alone.set(bytes.subarray(6, bytes.length - 20), 13)
  return lzma(alone)
}

// Unix compress (.Z): LZW with codes growing from 9 bits to the most the header allows, in blocks of eight codes.
function unixCompress(bytes: Uint8Array): Uint8Array {
  const maxBits = bytes[2] & 0x1f, blockMode = (bytes[2] & 0x80) !== 0
  const out: number[] = []
  let prefix = new Int32Array(1 << maxBits), suffix = new Uint8Array(1 << maxBits)
  for (let i = 0; i < 256; i++) suffix[i] = i
  let bits = 9, next = blockMode ? 257 : 256, old = -1, first = 0
  let pos = 3 * 8
  const total = bytes.length * 8
  let groupStart = pos
  const stack: number[] = []
  while (pos + bits <= total) {
    let code = 0
    for (let i = 0; i < bits; i++, pos++) code |= ((bytes[pos >> 3] >> (pos & 7)) & 1) << i
    if (blockMode && code === 256) {
      // A clear: the table starts again, and the rest of this group of eight codes is skipped.
      const group = bits * 8
      pos = groupStart + Math.ceil((pos - groupStart) / group) * group
      groupStart = pos
      bits = 9; next = 256; old = -1
      continue
    }
    let c = code
    if (old === -1) { out.push(c); old = first = c; continue }
    if (c >= next) { stack.push(first); c = old }
    while (c >= 256) { stack.push(suffix[c]); c = prefix[c] }
    first = c
    out.push(c)
    while (stack.length) out.push(stack.pop()!)
    if (next < (1 << maxBits)) { prefix[next] = old; suffix[next] = first; next++ }
    old = code
    if (next >= (1 << bits) && bits < maxBits) {
      // The codes grow a bit: the rest of the current group of eight is padding.
      const group = bits * 8
      pos = groupStart + Math.ceil((pos - groupStart) / group) * group
      groupStart = pos
      bits++
    }
  }
  prefix = new Int32Array(0); suffix = new Uint8Array(0)
  return new Uint8Array(out)
}

// LZ4 frames: blocks of plain letters and "copy what came N back", each block on its own length.
function lz4(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), flags = bytes[4]
  let at = 7 + (flags & 8 ? 8 : 0) + (flags & 1 ? 4 : 0)
  let out = new Uint8Array(Math.max(1 << 16, bytes.length * 4)), n = 0
  const room = (more: number) => { if (n + more > out.length) { const wider = new Uint8Array(Math.max(out.length * 2, n + more)); wider.set(out.subarray(0, n)); out = wider } }
  while (at + 4 <= bytes.length) {
    const size = view.getUint32(at, true); at += 4
    if (!size) break
    const length = size & 0x7fffffff, end = at + length
    if (size >>> 31) { room(length); out.set(bytes.subarray(at, end), n); n += length; at = end }
    while (at < end) {
      const token = bytes[at++]
      let plain = token >> 4
      if (plain === 15) { let more; do { more = bytes[at++]; plain += more } while (more === 255) }
      room(plain); out.set(bytes.subarray(at, at + plain), n); n += plain; at += plain
      if (at >= end) break
      const back = bytes[at] | bytes[at + 1] << 8; at += 2
      let copy = (token & 15) + 4
      if ((token & 15) === 15) { let more; do { more = bytes[at++]; copy += more } while (more === 255) }
      if (!back || back > n) throw new Error('This file looks damaged.')
      room(copy); for (let i = 0; i < copy; i++, n++) out[n] = out[n - back]
    }
    at = end + (flags & 16 ? 4 : 0)
  }
  return out.slice(0, n)
}

export async function unpackSingle(file: File): Promise<Unpacked | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let out: Uint8Array | null = null
  if (starts(bytes, 0x1f, 0x8b)) out = await stream(bytes, 'gzip').catch(async () => (await addon<{ ungzip(b: Uint8Array): Uint8Array }>(fromNpm('pako@2.1.0'))).ungzip(bytes))
  else if (starts(bytes, 0x42, 0x5a, 0x68)) {
    const m = await addon<Record<string, unknown>>(fromNpm('seek-bzip@2.0.0'))
    const bzip = (m.default ?? m) as { decode(input: Uint8Array): ArrayLike<number> }
    out = new Uint8Array(bzip.decode(bytes))
  } else if (starts(bytes, 0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00)) {
    out = await unxz(bytes)
  } else if (starts(bytes, 0x4c, 0x5a, 0x49, 0x50)) out = await lzip(bytes)
  else if (starts(bytes, 0x1f, 0x9d)) out = unixCompress(bytes)
  else if (bytes[0] === 0x5d && bytes[1] === 0x00) out = await lzma(bytes)
  else if (starts(bytes, 0x28, 0xb5, 0x2f, 0xfd)) out = (await addon<{ decompress(b: Uint8Array): Uint8Array }>(fromNpm('fzstd@0.1.1'))).decompress(bytes)
  else if (starts(bytes, 0x04, 0x22, 0x4d, 0x18)) out = lz4(bytes)
  return out ? { name: innerName(file.name), bytes: out } : null
}

// Whether unpacked bytes are a tar, to be opened as the archive it is.
export const isTar = (bytes: Uint8Array) => bytes.length > 262 && new TextDecoder('latin1').decode(bytes.subarray(257, 262)) === 'ustar'

// XAR archives (macOS installer packages, .pkg and .xar), which libarchive's web build does not read: a table of
// contents in XML (squeezed with zlib) after a short header, then each file's bytes, each squeezed its own way.
export type XarItem = { path: string; name: string; size: number; modified?: number; extract(): Promise<File> }
export const isXar = (head: Uint8Array) => starts(head, 0x78, 0x61, 0x72, 0x21)
export async function readXar(file: File): Promise<XarItem[]> {
  const head = new DataView(await file.slice(0, 28).arrayBuffer())
  const size = head.getUint16(4), packed = Number(head.getBigUint64(8))
  const toc = new TextDecoder().decode(await stream(new Uint8Array(await file.slice(size, size + packed).arrayBuffer()), 'deflate'))
  const doc = new DOMParser().parseFromString(toc, 'application/xml')
  const heap = size + packed
  const items: XarItem[] = []
  const child = (el: Element, name: string) => [...el.children].find(c => c.localName === name)
  const walk = (el: Element, folder: string) => {
    for (const entry of [...el.children].filter(c => c.localName === 'file')) {
      const name = child(entry, 'name')?.textContent ?? 'file'
      const type = child(entry, 'type')?.textContent
      if (type === 'directory') { walk(entry, `${folder}${name}/`); continue }
      const data = child(entry, 'data')
      if (type !== 'file' || !data) continue
      const offset = Number(child(data, 'offset')?.textContent ?? 0), length = Number(child(data, 'length')?.textContent ?? 0)
      const style = child(data, 'encoding')?.getAttribute('style') ?? 'application/octet-stream'
      const mtime = Date.parse(child(entry, 'mtime')?.textContent ?? '')
      items.push({
        path: folder, name, size: Number(child(data, 'size')?.textContent ?? length), modified: Number.isNaN(mtime) ? undefined : mtime,
        extract: async () => {
          const raw = new Uint8Array(await file.slice(heap + offset, heap + offset + length).arrayBuffer())
          const bytes = /gzip|zlib/.test(style) ? await stream(raw, 'deflate')
            : /bzip2/.test(style) ? (await unpackSingle(new File([raw], 'x.bz2')))!.bytes
              : /xz/.test(style) ? await unxz(raw) : /lzma/.test(style) ? await lzma(raw) : raw
          return new File([bytes as BlobPart], name)
        },
      })
    }
  }
  const root = doc.getElementsByTagName('toc')[0]
  if (!root) throw new Error('This XAR archive has no table of contents.')
  walk(root, '')
  return items
}
