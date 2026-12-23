import { extensionOf } from './platform'

// Who an Office or OpenDocument file says made it (its author, company, the names on its comments and changes, the
// folder it was kept in), and a copy without those, as Word's Document Inspector makes it.
export const hasDetails = (name: string) => ['docx', 'docm', 'dotx', 'xlsx', 'xlsm', 'xltx', 'pptx', 'pptm', 'ppsx', 'odt', 'ods', 'odp', 'odg'].includes(extensionOf(name))

export type Detail = { what: string; said: string }
const plain = (xml: string) => xml.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim()

// A tag's words, or an attribute, wherever a name can be: what it is called, which parts it is in, and what is put there
// instead (nothing, unless the program needs a name to tell one person's comments from no one's).
type Spot = { what: string; part: RegExp; at: RegExp; put?: string }
const tag = (name: string) => new RegExp(`(<${name}(?:\\s[^>]*)?>)([^<]*)(</${name}>)`, 'g')
const attr = (name: string) => new RegExp(`(\\s${name}=")([^"]*)(")`, 'g')
const CORE = /^docProps\/core\.xml$/, APP = /^docProps\/app\.xml$/, WORD = /^word\/[^/]+\.xml$/, ODF = /^(meta|content|styles)\.xml$/
const SPOTS: Spot[] = [
  { what: 'Author', part: CORE, at: tag('dc:creator') },
  { what: 'Last saved by', part: CORE, at: tag('cp:lastModifiedBy') },
  { what: 'Company', part: APP, at: tag('Company') },
  { what: 'Manager', part: APP, at: tag('Manager') },
  { what: 'Its own fields', part: /^docProps\/custom\.xml$/, at: tag('vt:(?:lpwstr|lpstr|bstr)') },
  { what: 'Comments and changes', part: WORD, at: attr('w:author'), put: 'Author' },
  { what: '', part: WORD, at: attr('w:initials'), put: 'A' },
  { what: 'Comments and changes', part: /^word\/people\.xml$/, at: attr('w15:author'), put: 'Author' },
  { what: 'Accounts', part: /^word\/people\.xml$/, at: attr('w15:userId') },
  { what: 'Comments and changes', part: /^xl\/comments[^/]*\.xml$|^xl\/comments\/[^/]+\.xml$/, at: tag('author'), put: 'Author' },
  { what: 'Comments and changes', part: /^xl\/persons\/[^/]+\.xml$/, at: attr('displayName'), put: 'Author' },
  { what: 'Accounts', part: /^xl\/persons\/[^/]+\.xml$|^ppt\/authors\.xml$/, at: attr('userId') },
  { what: 'Comments and changes', part: /^ppt\/(commentAuthors|authors)\.xml$/, at: attr('name'), put: 'Author' },
  { what: '', part: /^ppt\/(commentAuthors|authors)\.xml$/, at: attr('initials'), put: 'A' },
  { what: 'The folder it was in', part: /^xl\/workbook\.xml$/, at: /(<x15ac:absPath\s[^>]*?url=")([^"]*)(")/g },
  { what: 'The folder it was in', part: /^word\/_rels\/settings\.xml\.rels$/, at: /(\sTarget="file:\/\/\/)([^"]*[\\/])([^"\\/]*")/g },
  { what: 'Author', part: ODF, at: tag('meta:initial-creator') },
  { what: 'Printed by', part: /^meta\.xml$/, at: tag('meta:printed-by') },
  { what: 'Last saved by', part: /^meta\.xml$/, at: tag('dc:creator') },
  { what: 'Comments and changes', part: /^(content|styles)\.xml$/, at: tag('dc:creator'), put: 'Author' },
  { what: '', part: /^(content|styles)\.xml$/, at: tag('meta:creator-initials'), put: 'A' },
  { what: 'Its own fields', part: /^meta\.xml$/, at: tag('meta:user-defined') },
]

async function walk(file: File) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer()), found = new Map<string, Set<string>>()
  for (const [path, entry] of Object.entries(zip.files)) {
    const spots = entry.dir ? [] : SPOTS.filter(spot => spot.part.test(path))
    if (!spots.length) continue
    const before = await entry.async('string')
    let after = before
    for (const { what, at, put = '' } of spots) after = after.replace(at, (all, open: string, said: string, close: string) => {
      const words = plain(said)
      if (!words || words === put) return all
      if (what) found.set(what, (found.get(what) ?? new Set()).add(words))
      return open + put + close
    })
    if (after !== before) zip.file(path, after, { date: entry.date })
  }
  return { zip, found }
}

export async function officeDetails(file: File): Promise<Detail[]> {
  return [...(await walk(file)).found].map(([what, said]) => ({ what, said: [...said].slice(0, 6).join(', ') + (said.size > 6 ? '…' : '') }))
}
export async function withoutDetails(file: File): Promise<Uint8Array> {
  const { zip } = await walk(file)
  // An OpenDocument file says what it is in its first part, which must be left unpacked.
  if (zip.file('mimetype')) zip.file('mimetype', await zip.file('mimetype')!.async('uint8array'), { compression: 'STORE' })
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
