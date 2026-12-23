import { addon, fromNpm } from './addons'
import { baseName, extensionOf, saveFileAs } from './platform'

// One kind of document into another (Word into Markdown, Markdown into Word or EPUB, a web page into OpenDocument,
// LaTeX into Word…) by Pandoc itself, the Pandoc project's own WebAssembly build (GPL-2.0-or-later), run on this
// device. Pandoc is about 60 MB: fetched the first time, then kept by the device so it converts offline.

const PANDOC = 'pandoc-wasm@1.2.0'
const WASM = `https://unpkg.com/${PANDOC}/src/pandoc.wasm`

// What Pandoc reads, by a file's ending.
const READS: Record<string, string> = {
  docx: 'docx', odt: 'odt', epub: 'epub', md: 'markdown', markdown: 'markdown', txt: 'markdown', html: 'html', htm: 'html', tex: 'latex', latex: 'latex',
  rtf: 'rtf', ipynb: 'ipynb', rst: 'rst', org: 'org', textile: 'textile', fb2: 'fb2', typ: 'typst', opml: 'opml', csv: 'csv', tsv: 'tsv', xml: 'docbook', wiki: 'mediawiki',
}
// What it can write, with the ending each gets.
export const WRITES = [
  { to: 'docx', ext: 'docx', name: 'Word (.docx)' },
  { to: 'odt', ext: 'odt', name: 'OpenDocument (.odt)' },
  { to: 'epub3', ext: 'epub', name: 'E-book (.epub)' },
  { to: 'gfm', ext: 'md', name: 'Markdown' },
  { to: 'html5', ext: 'html', name: 'Web page (.html)' },
  { to: 'pptx', ext: 'pptx', name: 'PowerPoint (.pptx)' },
  { to: 'latex', ext: 'tex', name: 'LaTeX (.tex)' },
  { to: 'typst', ext: 'typ', name: 'Typst (.typ)' },
  { to: 'rtf', ext: 'rtf', name: 'Rich text (.rtf)' },
  { to: 'plain', ext: 'txt', name: 'Plain text' },
] as const
const BINARY_IN = ['docx', 'odt', 'epub']
const BINARY_OUT = ['docx', 'odt', 'epub3', 'pptx']

// (A PDF is made into a Word document first, lib/pdfWord.ts, and from that into the others.)
export const canConvert = (name: string) => extensionOf(name) in READS || extensionOf(name) === 'pdf'

type Pandoc = { convert(options: Record<string, unknown>, stdin: string | null, files: Record<string, Blob | string>): Promise<{ stdout: string; stderr: string; files: Record<string, Blob | string> }> }
let pandoc: Promise<Pandoc> | null = null
async function loadPandoc(onStep?: (step: string) => void): Promise<Pandoc> {
  pandoc ??= (async () => {
    const { createPandocInstance } = await addon<{ createPandocInstance(wasm: ArrayBuffer): Promise<Pandoc> }>(fromNpm(PANDOC, 'src/core.js/+esm'))
    // Kept by the device after the first time.
    const store = 'caches' in window ? await caches.open('sidepage-addons') : null
    let answer = await store?.match(WASM)
    if (!answer) {
      onStep?.('Fetching Pandoc, once (about 60 MB)…')
      answer = await fetch(WASM)
      if (!answer.ok) throw new Error('Pandoc could not be fetched. It needs the internet the first time.')
      await store?.put(WASM, answer.clone())
    }
    onStep?.('Starting Pandoc…')
    return createPandocInstance(await answer.arrayBuffer())
  })()
  pandoc.catch(() => { pandoc = null })
  return pandoc
}

export async function convertFile(file: File, to: (typeof WRITES)[number]['to'], onStep?: (step: string) => void) {
  const ext = WRITES.find(w => w.to === to)!.ext
  await saveFileAs(`${baseName(file.name)}.${ext}`, await convertToBytes(file, to, onStep))
}
// The converted file's bytes, kept rather than saved (to edit an OpenDocument or RTF file in the Word editor, say).
export async function convertToBytes(file: File, to: (typeof WRITES)[number]['to'], onStep?: (step: string) => void): Promise<Uint8Array> {
  if (extensionOf(file.name) === 'pdf') {
    const word = await (await import('./pdfWord')).pdfAsWord(file, onStep)
    if (to === 'docx') return word
    return convertToBytes(new File([word as BlobPart], `${baseName(file.name)}.docx`), to, onStep)
  }
  const from = READS[extensionOf(file.name)]
  if (!from) throw new Error('Pandoc does not read this kind of file.')
  const engine = await loadPandoc(onStep)
  onStep?.('Converting…')
  const ext = WRITES.find(w => w.to === to)!.ext
  const input = `in.${extensionOf(file.name)}`
  const output = `out.${ext}`
  const files: Record<string, Blob | string> = { [input]: BINARY_IN.includes(from) ? file : await file.text() }
  // An e-book with no title of its own is called by its file's name on the shelf, and not UNTITLED.
  if (to === 'epub3') files['title.json'] = JSON.stringify({ title: baseName(file.name) })
  const result = await engine.convert({ from, to, standalone: true, 'input-files': [input], 'output-file': output, ...(to === 'epub3' ? { 'metadata-files': ['title.json'] } : {}) }, null, files)
  const made = result.files[output]
  if (made === undefined) throw new Error(result.stderr.trim().split('\n').pop() || 'Pandoc could not convert this file.')
  const bytes = typeof made === 'string' ? new TextEncoder().encode(made) : new Uint8Array(await made.arrayBuffer())
  if (BINARY_OUT.includes(to) && !bytes.length) throw new Error('Pandoc made an empty file.')
  return bytes
}
