import { addon, fromNpm } from './addons'
import { sourceOf, type Source } from './disk'

// ZIM files: whole websites kept offline (Wikipedia, Wiktionary, Stack Exchange, Gutenberg, TED, medical and
// survival libraries), as made by openZIM (openzim.org) and read by Kiwix. The format is open and documented
// (https://wiki.openzim.org/wiki/ZIM_file_format); this reads it straight from the file, a few bytes at a time,
// so a 100 GB Wikipedia opens at once and nothing is copied. Each cluster of articles is compressed with
// Zstandard (fzstd, MIT) or, in older files, XZ (xz-decompress, MIT); both are fetched the first time.

export type ZimEntry = {
  index: number
  namespace: string
  url: string
  title: string
  mime: string
  redirect?: number
  cluster?: number
  blob?: number
}

const decoder = new TextDecoder()

export class Zim {
  private file: Source
  private mimes: string[] = []
  private head!: DataView
  private clusters = new Map<number, Promise<Uint8Array[]>>()
  private order: number[] = []
  entryCount = 0
  clusterCount = 0
  mainPage = -1
  private urlPtrPos = 0
  private titlePtrPos = 0
  private clusterPtrPos = 0
  private checksumPos = 0

  private constructor(file: Source) { this.file = file }

  // A file in the browser, or one on the computer read a stretch at a time where it lies (lib/disk.ts).
  static async open(file: File) {
    const zim = new Zim(sourceOf(file))
    await zim.readHeader()
    return zim
  }

  private async bytes(at: number, length: number) {
    return this.file.read(at, length)
  }
  private async u64(at: number) {
    const view = new DataView((await this.bytes(at, 8)).buffer)
    return Number(view.getBigUint64(0, true))
  }

  private async readHeader() {
    const head = new DataView((await this.bytes(0, 80)).buffer)
    if (head.getUint32(0, true) !== 72173914) throw new Error('This is not a ZIM file, or it is damaged.')
    this.head = head
    this.entryCount = head.getUint32(24, true)
    this.clusterCount = head.getUint32(28, true)
    this.urlPtrPos = Number(head.getBigUint64(32, true))
    this.titlePtrPos = Number(head.getBigUint64(40, true))
    this.clusterPtrPos = Number(head.getBigUint64(48, true))
    const mimeListPos = Number(head.getBigUint64(56, true))
    this.mainPage = head.getUint32(64, true)
    this.checksumPos = Number(head.getBigUint64(72, true))
    // The kinds of content, as a list of names ending with an empty one.
    const list = await this.bytes(mimeListPos, Math.min(8192, this.urlPtrPos - mimeListPos || 8192))
    let start = 0
    for (let i = 0; i < list.length; i++) if (list[i] === 0) {
      if (i === start) break
      this.mimes.push(decoder.decode(list.subarray(start, i)))
      start = i + 1
    }
  }

  // The entry at a place in the list of addresses.
  async entry(index: number): Promise<ZimEntry> {
    const at = await this.u64(this.urlPtrPos + index * 8)
    const raw = await this.bytes(at, 1024)
    const view = new DataView(raw.buffer)
    const mimeIndex = view.getUint16(0, true)
    const namespace = String.fromCharCode(raw[3])
    const redirect = mimeIndex === 0xffff
    let p = redirect ? 12 : 16
    const text = () => { const end = raw.indexOf(0, p); const s = decoder.decode(raw.subarray(p, end < 0 ? raw.length : end)); p = end + 1; return s }
    const url = text()
    const title = text() || url
    return redirect
      ? { index, namespace, url, title, mime: '', redirect: view.getUint32(8, true) }
      : { index, namespace, url, title, mime: this.mimes[mimeIndex] ?? '', cluster: view.getUint32(8, true), blob: view.getUint32(12, true) }
  }

  // An entry with its redirects followed.
  async resolve(index: number): Promise<ZimEntry> {
    let found = await this.entry(index)
    for (let hops = 0; found.redirect !== undefined && hops < 8; hops++) found = await this.entry(found.redirect)
    return found
  }

  private async entryByTitleIndex(i: number) {
    const view = new DataView((await this.bytes(this.titlePtrPos + i * 4, 4)).buffer)
    return this.entry(view.getUint32(0, true))
  }

  // The entry at an address (namespace and url), found by halving the sorted list of addresses.
  async find(namespace: string, url: string): Promise<ZimEntry | null> {
    const wanted = namespace + url
    let low = 0, high = this.entryCount - 1
    while (low <= high) {
      const middle = (low + high) >> 1
      const here = await this.entry(middle)
      const key = here.namespace + here.url
      if (key === wanted) return here
      if (key < wanted) low = middle + 1; else high = middle - 1
    }
    return null
  }

  // A path as a page names it ("A/Paris", "../I/map.png", "Paris" in newer files): tried in the old namespaced
  // form and in the newer form where every page sits in C.
  async findPath(path: string): Promise<ZimEntry | null> {
    const clean = path.replace(/^\/+/, '').split('#')[0].split('?')[0]
    if (!clean) return null
    const parts = clean.match(/^([A-Z\-])\/(.+)$/)
    if (parts) { const found = await this.find(parts[1], parts[2]); if (found) return found }
    return (await this.find('C', clean)) ?? (await this.find('A', clean)) ?? (await this.find('I', clean)) ?? (await this.find('-', clean))
  }

  // Titles that begin with what was typed, among the readable pages.
  async search(prefix: string, most = 24): Promise<ZimEntry[]> {
    const typed = prefix.trim()
    if (!typed) return []
    const tries = [...new Set([typed, typed[0].toUpperCase() + typed.slice(1), typed.toLowerCase()])]
    const out: ZimEntry[] = []
    const seen = new Set<number>()
    for (const words of tries) for (const namespace of ['C', 'A']) {
      // The first title at or after namespace + words.
      const wanted = namespace + words
      let low = 0, high = this.entryCount
      while (low < high) {
        const middle = (low + high) >> 1
        const here = await this.entryByTitleIndex(middle)
        if (here.namespace + here.title < wanted) low = middle + 1; else high = middle
      }
      for (let i = low; i < this.entryCount && out.length < most; i++) {
        const here = await this.entryByTitleIndex(i)
        if (here.namespace !== namespace || !here.title.startsWith(words)) break
        if (seen.has(here.index)) continue
        const target = here.redirect !== undefined ? await this.resolve(here.index) : here
        if (!/html/.test(target.mime)) continue
        seen.add(here.index)
        out.push({ ...target, title: here.title })
      }
    }
    return out.slice(0, most)
  }

  // A few facts the file keeps about itself: its title, description, language, date, maker.
  async meta(name: string) {
    const found = await this.find('M', name)
    if (!found) return ''
    return decoder.decode(await this.content(found))
  }

  // The bytes of an entry.
  async content(entry: ZimEntry): Promise<Uint8Array> {
    const target = entry.redirect !== undefined ? await this.resolve(entry.index) : entry
    if (target.cluster === undefined || target.blob === undefined) return new Uint8Array()
    const blobs = await this.cluster(target.cluster)
    return blobs[target.blob] ?? new Uint8Array()
  }

  // The front page.
  async front(): Promise<ZimEntry | null> {
    if (this.mainPage !== 0xffffffff && this.mainPage < this.entryCount) return this.resolve(this.mainPage)
    const known = (await this.find('W', 'mainPage')) ?? (await this.find('-', 'mainPage'))
    return known ? this.resolve(known.index) : null
  }

  // A random page to wander to.
  async random(): Promise<ZimEntry | null> {
    for (let tries = 0; tries < 40; tries++) {
      const found = await this.resolve(Math.floor(Math.random() * this.entryCount))
      if (/html/.test(found.mime) && (found.namespace === 'C' || found.namespace === 'A')) return found
    }
    return null
  }

  // A cluster's blobs, decompressed once and kept while a few others are used.
  private cluster(number: number): Promise<Uint8Array[]> {
    let found = this.clusters.get(number)
    if (!found) {
      found = this.readCluster(number)
      found.catch(() => this.clusters.delete(number))
      this.clusters.set(number, found)
      this.order.push(number)
      while (this.order.length > 12) this.clusters.delete(this.order.shift()!)
    }
    return found
  }

  private async readCluster(number: number): Promise<Uint8Array[]> {
    const start = await this.u64(this.clusterPtrPos + number * 8)
    const end = number + 1 < this.clusterCount ? await this.u64(this.clusterPtrPos + (number + 1) * 8) : this.checksumPos
    const raw = await this.bytes(start, end - start)
    const info = raw[0]
    const kind = info & 0x0f
    const wide = (info & 0x10) !== 0
    let data: Uint8Array
    if (kind === 0 || kind === 1) data = raw.subarray(1)
    else if (kind === 5) {
      const { decompress } = await addon<{ decompress(input: Uint8Array): Uint8Array }>(fromNpm('fzstd@0.1.1'))
      data = decompress(raw.subarray(1))
    } else if (kind === 4) {
      const { XzReadableStream } = await addon<{ XzReadableStream: new (input: ReadableStream<Uint8Array>) => ReadableStream<Uint8Array> }>(fromNpm('xz-decompress@0.2.3'))
      data = new Uint8Array(await new Response(new XzReadableStream(new Blob([raw.subarray(1) as BlobPart]).stream())).arrayBuffer())
    } else throw new Error('This ZIM file is packed in a way Sidepage cannot unpack yet.')
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const size = wide ? 8 : 4
    const offset = (i: number) => wide ? Number(view.getBigUint64(i * size, true)) : view.getUint32(i * size, true)
    const count = offset(0) / size
    const blobs: Uint8Array[] = []
    for (let i = 0; i < count - 1; i++) blobs.push(data.subarray(offset(i), offset(i + 1)))
    return blobs
  }

  get version() { return `${this.head.getUint16(4, true)}.${this.head.getUint16(6, true)}` }
}
