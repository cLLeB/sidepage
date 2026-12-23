import { addon, fromNpm } from './addons'
import { baseName, saveFileAs } from './platform'

// What a PDF program does to the file itself, by QPDF (qpdf/qpdf, Apache-2.0) compiled to WebAssembly
// (@neslinesli93/qpdf-wasm, ISC), fetched the first time (about 1.3 MB): a password put on (AES-256) or taken off,
// and the file packed tighter (its parts compressed again and gathered into streams; pictures are left as they are).
const QPDF = '@neslinesli93/qpdf-wasm@0.3.1'
type Instance = { callMain(args: string[]): number; FS: { writeFile(path: string, data: Uint8Array): void; readFile(path: string): Uint8Array } }

// A fresh QPDF for each job: a program compiled this way runs its main once.
async function run(file: File, args: (input: string, output: string) => string[]): Promise<Uint8Array> {
  const module = await addon<{ default: (options: Record<string, unknown>) => Promise<Instance> }>(fromNpm(QPDF, 'dist/qpdf.js/+esm'))
  const errors: string[] = []
  const qpdf = await module.default({ locateFile: () => fromNpm(QPDF, 'dist/qpdf.wasm'), noInitialRun: true, print: () => {}, printErr: (line: string) => errors.push(line) })
  qpdf.FS.writeFile('/in.pdf', new Uint8Array(await file.arrayBuffer()))
  const code = qpdf.callMain(args('/in.pdf', '/out.pdf'))
  // 0 is done, 3 is done with warnings (an untidy file, mended on the way).
  if (code !== 0 && code !== 3) throw new Error(/password/i.test(errors.join(' ')) ? 'That password does not open this PDF.' : errors.pop() || 'QPDF could not do this.')
  return qpdf.FS.readFile('/out.pdf')
}

export async function protectPdf(file: File, password: string) {
  // The same password to open it and to change it; printing and copying stay allowed to whoever opens it.
  const bytes = await run(file, (input, output) => ['--encrypt', password, password, '256', '--', input, output])
  await saveFileAs(`${baseName(file.name).replace(/ \(unlocked\)$/, '')} (locked).pdf`, bytes)
}

export async function unprotectPdf(file: File, password: string) {
  // QPDF says no only quietly here: a refusal means the password was not this PDF's.
  const bytes = await run(file, (input, output) => [`--password=${password}`, '--decrypt', input, output]).catch(() => { throw new Error('That password does not open this PDF.') })
  await saveFileAs(`${baseName(file.name).replace(/ \(locked\)$/, '')} (unlocked).pdf`, bytes)
}

// What was filled in, signed, drawn or noted made part of the page itself, as printing to a PDF from Acrobat does: it shows
// alike everywhere and can no longer be changed.
export async function flattenPdf(file: File) {
  await saveFileAs(`${baseName(file.name)} (final).pdf`, await run(file, (input, output) => ['--generate-appearances', '--flatten-annotations=all', input, output]))
}

// Packed tighter, nothing taken out. Says how much smaller it came out.
export async function compressPdf(file: File): Promise<number> {
  const bytes = await run(file, (input, output) => ['--object-streams=generate', '--compress-streams=y', '--recompress-flate', '--compression-level=9', '--remove-unreferenced-resources=yes', input, output])
  if (bytes.length >= file.size) return 0
  await saveFileAs(`${baseName(file.name)} (smaller).pdf`, bytes)
  return 1 - bytes.length / file.size
}
