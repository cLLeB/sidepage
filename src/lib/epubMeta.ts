// An EPUB's details read and written as Calibre's "Edit metadata" does (JSZip, MIT): the package file's Dublin Core
// (title, authors, publisher, date, language, description, subjects), the series as Calibre and EPUB 3 both write
// it, and the cover picture. Everything else in the book is kept exactly as it was.
export type EpubMeta = { title: string; authors: string[]; series: string; seriesIndex: string; publisher: string; date: string; language: string; description: string; tags: string[]; isbn: string }
type Opened = { meta: EpubMeta; cover: Blob | null; save(meta: EpubMeta, cover: Blob | null): Promise<Uint8Array> }
const DC = 'http://purl.org/dc/elements/1.1/', OPF = 'http://www.idpf.org/2007/opf'

export async function openEpubMeta(file: File): Promise<Opened> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const container = new DOMParser().parseFromString(await zip.file('META-INF/container.xml')!.async('string'), 'application/xml')
  const opfPath = container.querySelector('rootfile')?.getAttribute('full-path') ?? ''
  const opfText = await zip.file(opfPath)?.async('string')
  if (!opfText) throw new Error('This e-book has no package file to keep its details in.')
  const doc = new DOMParser().parseFromString(opfText, 'application/xml')
  const metadata = doc.getElementsByTagNameNS(OPF, 'metadata')[0] ?? doc.getElementsByTagName('metadata')[0]
  const dc = (name: string) => [...metadata.getElementsByTagNameNS(DC, name)]
  const metas = () => [...metadata.getElementsByTagNameNS(OPF, 'meta'), ...metadata.getElementsByTagName('meta')].filter((m, i, all) => all.indexOf(m) === i)
  const metaNamed = (name: string) => metas().find(m => m.getAttribute('name') === name)?.getAttribute('content') ?? ''
  const prop = (property: string) => metas().find(m => m.getAttribute('property') === property)?.textContent?.trim() ?? ''
  const isbn = dc('identifier').map(el => el.textContent?.trim() ?? '').find(id => /^(urn:isbn:)?[\d-]{10,17}X?$/i.test(id.replace(/\s/g, '')))?.replace(/^urn:isbn:/i, '') ?? ''
  const meta: EpubMeta = {
    title: dc('title')[0]?.textContent?.trim() ?? '',
    authors: dc('creator').map(el => el.textContent?.trim() ?? '').filter(Boolean),
    series: metaNamed('calibre:series') || prop('belongs-to-collection'),
    seriesIndex: metaNamed('calibre:series_index') || prop('group-position'),
    publisher: dc('publisher')[0]?.textContent?.trim() ?? '',
    date: (dc('date')[0]?.textContent?.trim() ?? '').slice(0, 10),
    language: dc('language')[0]?.textContent?.trim() ?? '',
    description: (dc('description')[0]?.textContent ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    tags: dc('subject').map(el => el.textContent?.trim() ?? '').filter(Boolean),
    isbn,
  }
  // The cover: the item marked as the cover picture (EPUB 3), or named by <meta name="cover"> (EPUB 2).
  const manifest = [...doc.getElementsByTagNameNS(OPF, 'item'), ...doc.getElementsByTagName('item')].filter((m, i, all) => all.indexOf(m) === i)
  const coverId = metaNamed('cover')
  const coverItem = manifest.find(item => (item.getAttribute('properties') ?? '').split(/\s+/).includes('cover-image')) ?? manifest.find(item => item.getAttribute('id') === coverId && /^image\//.test(item.getAttribute('media-type') ?? ''))
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : ''
  const coverPath = coverItem ? decodeURIComponent(base + (coverItem.getAttribute('href') ?? '')) : ''
  const coverBytes = coverPath ? await zip.file(coverPath)?.async('uint8array') : undefined
  const cover = coverBytes ? new Blob([coverBytes as BlobPart], { type: coverItem?.getAttribute('media-type') ?? 'image/jpeg' }) : null

  const save = async (next: EpubMeta, newCover: Blob | null) => {
    const ns = metadata.lookupPrefix(DC) ?? 'dc'
    const make = (name: string, text: string) => { const el = doc.createElementNS(DC, `${ns}:${name}`); el.textContent = text; return el }
    const setAll = (name: string, values: string[]) => {
      const old = dc(name)
      const anchor = old[old.length - 1]?.nextSibling ?? null
      old.forEach(el => el.remove())
      for (const value of values.filter(v => v.trim())) metadata.insertBefore(make(name, value.trim()), anchor)
    }
    setAll('title', [next.title])
    setAll('creator', next.authors)
    setAll('publisher', [next.publisher])
    setAll('date', [next.date])
    setAll('language', [next.language || meta.language || 'en'])
    setAll('description', [next.description])
    setAll('subject', next.tags)
    // The series, written both ways so Calibre, Apple Books, Kobo and EPUB 3 readers all find it.
    for (const m of metas()) if (['calibre:series', 'calibre:series_index'].includes(m.getAttribute('name') ?? '') || ['belongs-to-collection'].includes(m.getAttribute('property') ?? '') || (m.getAttribute('refines')?.startsWith('#sidepage-series'))) m.remove()
    if (next.series.trim()) {
      const named = (name: string, content: string) => { const el = doc.createElementNS(OPF, 'meta'); el.setAttribute('name', name); el.setAttribute('content', content); metadata.append(el) }
      named('calibre:series', next.series.trim())
      if (next.seriesIndex.trim()) named('calibre:series_index', next.seriesIndex.trim())
      if (doc.documentElement.getAttribute('version')?.startsWith('3')) {
        const collection = doc.createElementNS(OPF, 'meta'); collection.setAttribute('property', 'belongs-to-collection'); collection.setAttribute('id', 'sidepage-series'); collection.textContent = next.series.trim(); metadata.append(collection)
        const kind = doc.createElementNS(OPF, 'meta'); kind.setAttribute('refines', '#sidepage-series'); kind.setAttribute('property', 'collection-type'); kind.textContent = 'series'; metadata.append(kind)
        if (next.seriesIndex.trim()) { const at = doc.createElementNS(OPF, 'meta'); at.setAttribute('refines', '#sidepage-series'); at.setAttribute('property', 'group-position'); at.textContent = next.seriesIndex.trim(); metadata.append(at) }
      }
    }
    if (next.isbn.trim() && next.isbn.trim() !== meta.isbn) {
      const id = make('identifier', next.isbn.trim()); id.setAttributeNS(OPF, 'opf:scheme', 'ISBN'); metadata.append(id)
    }
    // EPUB 3 asks for the day it was last changed.
    const modified = metas().find(m => m.getAttribute('property') === 'dcterms:modified')
    if (modified) modified.textContent = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
    // A book with no cover is given one: a picture in its package, named as the cover both ways.
    let target = coverPath, targetType = coverItem?.getAttribute('media-type')
    if (newCover && !coverPath) {
      const manifestEl = doc.getElementsByTagNameNS(OPF, 'manifest')[0] ?? doc.getElementsByTagName('manifest')[0]
      const item = doc.createElementNS(OPF, 'item')
      item.setAttribute('id', 'sidepage-cover'); item.setAttribute('href', 'sidepage-cover.jpg'); item.setAttribute('media-type', 'image/jpeg')
      if (doc.documentElement.getAttribute('version')?.startsWith('3')) item.setAttribute('properties', 'cover-image')
      manifestEl?.append(item)
      const named = doc.createElementNS(OPF, 'meta'); named.setAttribute('name', 'cover'); named.setAttribute('content', 'sidepage-cover'); metadata.append(named)
      target = `${base}sidepage-cover.jpg`; targetType = 'image/jpeg'
    }
    zip.file(opfPath, new XMLSerializer().serializeToString(doc))
    // A new cover goes where the old one was, in the old one's kind, so every page pointing at it shows it.
    if (newCover && target) {
      const bitmap = await createImageBitmap(newCover)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width; canvas.height = bitmap.height
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
      const type = targetType === 'image/png' ? 'image/png' : 'image/jpeg'
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('The cover could not be made.')), type, 0.92))
      zip.file(target, new Uint8Array(await blob.arrayBuffer()))
    }
    // The mimetype comes first and is stored as it is, as the EPUB rules ask.
    const mimetype = await zip.file('mimetype')?.async('string') ?? 'application/epub+zip'
    zip.remove('mimetype')
    const out = new JSZip()
    out.file('mimetype', mimetype, { compression: 'STORE' })
    for (const [name, entry] of Object.entries(zip.files)) if (!entry.dir) out.file(name, await entry.async('uint8array'), { compression: 'DEFLATE' })
    return out.generateAsync({ type: 'uint8array', mimeType: 'application/epub+zip' })
  }
  return { meta, cover, save }
}
