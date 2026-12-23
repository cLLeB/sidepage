import { addon, fromNpm } from './addons'
import { saveFileAs } from './platform'
import { openTable } from './tables'

// A letter written once and filled in for everyone on a list, as Word's Mail Merge does it: the letter is a Word document
// with the columns' names in {braces}, or with Word's own merge fields; the list any spreadsheet. docxtemplater (MIT).
export type People = { heads: string[]; rows: Record<string, string>[] }

export async function readPeople(file: File): Promise<People> {
  const { XLSX, book } = await openTable(file)
  const lines = (XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '', blankrows: false }) as unknown[][]).map(line => line.map(cell => String(cell ?? '').trim()))
  const heads = (lines[0] ?? []).map((head, i) => head || `Column ${i + 1}`)
  return { heads, rows: lines.slice(1).filter(line => line.some(Boolean)).map(line => Object.fromEntries(heads.map((head, i) => [head, line[i] ?? '']))) }
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
// Word's own merge fields (Insert Merge Field) made into names in braces.
function plainFields(xml: string): string {
  if (!/MERGEFIELD/.test(xml)) return xml
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const nameOf = (code: string) => { const m = /MERGEFIELD\s+(?:"([^"]+)"|(\S+))/.exec(code); return m && (m[1] ?? m[2]) }
  const put = (text: Element, name: string) => { text.textContent = `{${name}}`; text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve') }
  for (const field of [...doc.getElementsByTagNameNS(W, 'fldSimple')]) {
    const name = nameOf(field.getAttributeNS(W, 'instr') ?? '')
    if (!name) continue
    const texts = [...field.getElementsByTagNameNS(W, 't')]
    texts.forEach((text, i) => { if (i) text.textContent = ''; else put(text, name) })
    field.replaceWith(...field.childNodes)
  }
  for (const paragraph of [...doc.getElementsByTagNameNS(W, 'p')]) {
    let code = '', runs: Element[] = [], stage: 'out' | 'code' | 'answer' = 'out', deep = 0
    for (const run of [...paragraph.getElementsByTagNameNS(W, 'r')]) {
      const kind = run.getElementsByTagNameNS(W, 'fldChar')[0]?.getAttributeNS(W, 'fldCharType')
      if (kind === 'begin' && deep++ === 0) { code = ''; runs = []; stage = 'code' }
      if (stage === 'out') continue
      runs.push(run)
      if (stage === 'code') code += [...run.getElementsByTagNameNS(W, 'instrText')].map(t => t.textContent).join('')
      if (kind === 'separate' && deep === 1) stage = 'answer'
      if (kind === 'end' && --deep === 0) {
        const name = nameOf(code)
        stage = 'out'
        if (!name) continue
        // The answer's own run is kept, for its font; a field never filled in has none, and its first run serves.
        const keep = runs.find(r => r.getElementsByTagNameNS(W, 't').length) ?? runs[0]
        const text = keep.getElementsByTagNameNS(W, 't')[0] ?? doc.createElementNS(W, 'w:t')
        for (const child of [...keep.childNodes]) if ((child as Element).localName !== 'rPr') child.remove()
        put(text, name)
        keep.append(text)
        for (const r of runs) if (r !== keep) r.remove()
      }
    }
  }
  return new XMLSerializer().serializeToString(doc)
}

type Zip = { files: Record<string, unknown>; file(path: string): { asText(): string } | null; file(path: string, text: string): void; generate(options: object): Uint8Array }
type Doc = { render(data: object): void; getFullText(): string; getZip(): Zip }
async function engine(letter: File) {
  const [{ default: PizZip }, { default: Docxtemplater }] = await Promise.all([addon<{ default: new (data: ArrayBuffer | Uint8Array) => Zip }>(fromNpm('pizzip@3.1.7')), addon<{ default: new (zip: Zip, options: object) => Doc }>(fromNpm('docxtemplater@3.55.0'))])
  const first = new PizZip(await letter.arrayBuffer())
  for (const path of Object.keys(first.files).filter(p => /^word\/(document|header\d*|footer\d*)\.xml$/.test(p))) first.file(path, plainFields(first.file(path)!.asText()))
  const ready = first.generate({ type: 'uint8array' })
  return (data: Record<string, string>) => {
    // A name is found whatever its capitals and spaces: {first name} for "First_Name".
    const plain = (name: string) => name.toLowerCase().replace(/[\s_.-]+/g, '')
    const byName = new Map(Object.entries(data).map(([name, value]) => [plain(name), value]))
    const missing = new Set<string>()
    const doc = new Docxtemplater(new PizZip(ready), { paragraphLoop: true, linebreaks: true, parser: (tag: string) => ({ get: () => { const value = byName.get(plain(tag)); if (value === undefined) missing.add(tag); return value ?? '' } }) })
    doc.render(data)
    return { doc, missing: [...missing] }
  }
}
function said(error: unknown): Error {
  const inside = (error as { properties?: { errors?: { properties?: { explanation?: string } }[] } }).properties?.errors?.[0]?.properties?.explanation
  return inside ? new Error(`The letter has a name whose braces do not close: ${inside}`) : error as Error
}

// The first letter as words, and the names in it no column has.
export async function tryLetter(letter: File, people: People): Promise<{ text: string; missing: string[] }> {
  try { const { doc, missing } = (await engine(letter))(people.rows[0]); return { text: doc.getFullText(), missing } } catch (error) { throw said(error) }
}

export async function mergeLetters(letter: File, people: People, name: string, onStep: (done: number) => void): Promise<number> {
  try {
    const fill = await engine(letter), { default: JSZip } = await import('jszip')
    const zip = new JSZip(), used = new Set<string>()
    let one: Uint8Array | null = null
    for (const [i, row] of people.rows.entries()) {
      onStep(i + 1)
      one = fill(row).doc.getZip().generate({ type: 'uint8array', compression: 'DEFLATE' })
      const base = (row[name] || String(i + 1)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 80).trim() || String(i + 1) // eslint-disable-line no-control-regex
      let called = base, n = 2
      while (used.has(called.toLowerCase())) called = `${base} (${n++})`
      used.add(called.toLowerCase())
      zip.file(`${called}.docx`, one)
      if (i % 20 === 19) await new Promise(done => setTimeout(done))
    }
    if (people.rows.length === 1) await saveFileAs(`${[...used][0]}.docx`, one!)
    else await saveFileAs(`${letter.name.replace(/\.[^.]+$/, '')} letters.zip`, await zip.generateAsync({ type: 'uint8array' }))
    return people.rows.length
  } catch (error) { throw said(error) }
}
