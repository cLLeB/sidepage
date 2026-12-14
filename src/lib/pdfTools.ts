import { isMobile, isTauri, saveFileAs, baseName } from './platform'

// PDF jobs that need no PDF open: several joined into one, and one split into a PDF for each page (pdf-lib, MIT).

// Several files picked at once.
export async function pickFiles(extensions: string[], name = 'Files'): Promise<File[]> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const paths = await open({ multiple: true, filters: isMobile ? undefined : [{ name, extensions }] })
    if (!paths) return []
    const { readFile } = await import('@tauri-apps/plugin-fs')
    return Promise.all((Array.isArray(paths) ? paths : [paths]).map(async path => new File([await readFile(path)], path.split(/[\\/]/).pop() || 'file.pdf')))
  }
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    if (!isMobile && !extensions.includes('*')) input.accept = extensions.map(e => `.${e}`).join(',')
    input.onchange = () => resolve([...(input.files ?? [])])
    input.oncancel = () => resolve([])
    input.click()
  })
}

// The files' pages one after another, in the order they were picked (by name when picked together).
export async function mergePdfs(files: File[]) {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
    for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page)
  }
  await saveFileAs(`${baseName(files[0].name)} and ${files.length - 1} more.pdf`, await out.save())
  return out.getPageCount()
}

// Each page its own PDF, the lot in one zip.
export async function splitPdf(file: File) {
  const [{ PDFDocument }, { default: JSZip }] = await Promise.all([import('pdf-lib'), import('jszip')])
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })
  const zip = new JSZip()
  const width = String(doc.getPageCount()).length
  for (const i of doc.getPageIndices()) {
    const one = await PDFDocument.create()
    const [page] = await one.copyPages(doc, [i])
    one.addPage(page)
    zip.file(`${baseName(file.name)} p${String(i + 1).padStart(width, '0')}.pdf`, await one.save())
  }
  await saveFileAs(`${baseName(file.name)} (pages).zip`, await zip.generateAsync({ type: 'uint8array' }))
  return doc.getPageCount()
}
