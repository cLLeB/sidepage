import { baseName, saveFileAs } from './platform'

// The files put inside a PDF (an invoice's data, a form's instructions, a thesis's tables), as Acrobat's Attachments: seen,
// taken out, added, or left out of a copy.
export type Attached = { name: string; bytes: Uint8Array; about: string }
export async function attachedTo(file: File): Promise<Attached[]> {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise, found: Attached[] = [], seen = new Set<string>()
    const put = (name: string, content: Uint8Array | undefined, about = '') => { if (!content) return; const key = `${name}:${content.length}`; if (seen.has(key)) return; seen.add(key); found.push({ name: name || 'file', bytes: content, about }) }
    const read = async (id: string) => await pdf.getAttachmentContent(id).catch(() => null) ?? undefined
    for (const [id, one] of await pdf.getAttachments() ?? []) put(one.filename, await read(id), one.description)
    // …and those pinned to a page with a paper clip.
    for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n); for (const mark of await page.getAnnotations()) if (mark.subtype === 'FileAttachment' && mark.file && mark.fileId) put(mark.file.filename, await read(mark.fileId), mark.contentsObj?.str ?? ''); page.cleanup() }
    return found
  } finally { void task.destroy() }
}
async function open(file: File) {
  const lib = await import('pdf-lib'), doc = await lib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) throw new Error('This PDF is locked. Take its password off first, then try again.')
  return { lib, doc }
}
export async function attach(file: File, extra: File[]): Promise<void> {
  const { doc } = await open(file)
  for (const one of extra) await doc.attach(await one.arrayBuffer(), one.name, { mimeType: one.type || 'application/octet-stream', creationDate: new Date(), modificationDate: new Date(one.lastModified || Date.now()) })
  await saveFileAs(`${baseName(file.name)} (with files).pdf`, await doc.save())
}
export async function withoutAttached(file: File): Promise<void> {
  const { lib: { PDFName, PDFDict, PDFArray, PDFRef }, doc } = await open(file)
  doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict)?.delete(PDFName.of('EmbeddedFiles'))
  doc.catalog.delete(PDFName.of('AF'))
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of('AF'))
    const marks = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    for (let i = (marks?.size() ?? 0) - 1; i >= 0; i--) if (marks!.lookupMaybe(i, PDFDict)?.lookupMaybe(PDFName.of('Subtype'), PDFName)?.asString() === '/FileAttachment') marks!.remove(i)
  }
  // The files themselves go too, not only the way to them.
  for (const [ref, thing] of doc.context.enumerateIndirectObjects()) {
    if (thing instanceof PDFDict && thing.get(PDFName.of('EF'))) { const held = thing.lookupMaybe(PDFName.of('EF'), PDFDict); for (const value of held?.values() ?? []) if (value instanceof PDFRef) doc.context.delete(value); doc.context.delete(ref) }
  }
  await saveFileAs(`${baseName(file.name)} (no files inside).pdf`, await doc.save())
}
