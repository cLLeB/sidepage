import { addon, fromNpm } from './addons'
import { decodeText } from './encoding'
import { KINDS } from './kinds'
import { baseName, extensionOf, saveFileAs } from './platform'
import { openTable } from './tables'

// Data written one way made into another (JSON, YAML, TOML, XML, and tables), as VS Code's converters and jq's friends do:
// js-yaml (MIT), smol-toml (BSD-3-Clause), fast-xml-parser (MIT) and SheetJS, each fetched the first time it is needed.
export const DATA_WRITES = [
  { to: 'json', name: 'JSON' }, { to: 'yaml', name: 'YAML' }, { to: 'toml', name: 'TOML' }, { to: 'xml', name: 'XML' },
  { to: 'csv', name: 'Table as CSV' }, { to: 'xlsx', name: 'Table as Excel (.xlsx)' },
] as const
export type DataWrite = (typeof DATA_WRITES)[number]['to']
const READS: Record<string, 'json' | 'lines' | 'yaml' | 'toml' | 'xml'> = { json: 'json', geojson: 'json', json5: 'yaml', jsonl: 'lines', ndjson: 'lines', yaml: 'yaml', yml: 'yaml', toml: 'toml', xml: 'xml' }
const isTable = (ext: string) => (KINDS.sheet as readonly string[]).includes(ext) && ext !== 'numbers'
export const dataTargets = (name: string) => {
  const ext = extensionOf(name)
  return ext in READS || isTable(ext) ? DATA_WRITES.filter(w => w.to !== (ext === 'yml' ? 'yaml' : ext) && (!isTable(ext) || w.to !== 'xlsx')) : []
}

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const sheets = () => addon<Any>('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
const yaml = () => addon<{ load(text: string): unknown; loadAll(text: string): unknown[]; dump(value: unknown, options?: object): string }>(fromNpm('js-yaml@4.1.0', 'dist/js-yaml.mjs'))
const toml = () => addon<{ parse(text: string): unknown; stringify(value: unknown): string }>(fromNpm('smol-toml@1.3.1'))
const xml = () => addon<{ XMLParser: new (o: object) => { parse(text: string, check?: boolean): unknown }; XMLBuilder: new (o: object) => { build(value: unknown): string } }>(fromNpm('fast-xml-parser@4.5.0'))
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)

async function read(file: File): Promise<unknown> {
  const ext = extensionOf(file.name), bytes = new Uint8Array(await file.arrayBuffer())
  if (isTable(ext)) {
    const { XLSX, book } = await openTable(file)
    const rows = (name: string) => (XLSX.utils.sheet_to_json(book.Sheets[name], { defval: null }) as Record<string, unknown>[]).map(row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Date ? v.toISOString().replace(/T00:00:00\.000Z$/, '') : v])))
    return book.SheetNames.length === 1 ? rows(book.SheetNames[0]) : Object.fromEntries(book.SheetNames.map((name: string) => [name, rows(name)]))
  }
  const { text } = decodeText(bytes), how = READS[ext]
  try {
    if (how === 'json') return JSON.parse(text)
    if (how === 'lines') return text.split('\n').filter(line => line.trim()).map(line => JSON.parse(line))
    if (how === 'yaml') { const all = (await yaml()).loadAll(text); return all.length === 1 ? all[0] : all }
    if (how === 'toml') return (await toml()).parse(text)
    const { XMLParser } = await xml()
    return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', ignoreDeclaration: true, ignorePiTags: true, parseTagValue: true, numberParseOptions: { leadingZeros: false, hex: false, eNotation: false } }).parse(text, true)
  } catch (error) {
    if (/fetch|import/i.test(String(error)) && !navigator.onLine) throw error
    throw new Error(`It could not be read: ${String((error as Error).message ?? error).split('\n')[0]}`)
  }
}

// The list in it that makes the best table: itself, or the first list of things it holds.
function listIn(value: unknown): Record<string, unknown>[] {
  const flat = (v: unknown, under = '', into: Record<string, unknown> = {}): Record<string, unknown> => {
    if (isRecord(v)) for (const [key, one] of Object.entries(v)) flat(one, under ? `${under}.${key}` : key, into)
    else into[under || 'value'] = Array.isArray(v) ? v.every(x => x === null || typeof x !== 'object') ? v.join('; ') : JSON.stringify(v) : v
    return into
  }
  const find = (v: unknown, deep: number): unknown[] | null => {
    if (Array.isArray(v)) return v
    if (isRecord(v) && deep < 6) for (const one of Object.values(v)) { const list = find(one, deep + 1); if (list?.length && list.some(isRecord)) return list }
    return null
  }
  const list = find(value, 0)
  return (list ?? [value]).map(item => flat(item))
}

// TOML has no way to write nothing, and its file must be made of names: what is empty is left out.
const forToml = (value: unknown): unknown => Array.isArray(value) ? value.filter(v => v !== null && v !== undefined).map(forToml)
  : isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, forToml(v)])) : value
// XML's names cannot hold spaces or begin with a number.
const forXml = (value: unknown): unknown => Array.isArray(value) ? value.map(forXml) : isRecord(value)
  ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k === '#text' ? k : k.replace(/[^\p{L}\p{N}_.@-]/gu, '_').replace(/^(?=[\d.-])/, '_'), forXml(v)])) : value

export async function dataAs(file: File, to: DataWrite): Promise<Uint8Array> {
  const value = await read(file), utf8 = (text: string) => new TextEncoder().encode(text.endsWith('\n') ? text : `${text}\n`)
  if (to === 'json') return utf8(JSON.stringify(value, null, 2))
  if (to === 'yaml') return utf8((await yaml()).dump(value, { lineWidth: 100, noRefs: true }))
  if (to === 'toml') return utf8((await toml()).stringify(forToml(isRecord(value) ? value : { items: value })))
  if (to === 'xml') {
    const { XMLBuilder } = await xml()
    // One thing at the root, as XML asks.
    const inner = isRecord(value) ? value : { item: value }, keys = Object.keys(inner)
    const root = keys.length === 1 && !Array.isArray(inner[keys[0]]) && isRecord(inner[keys[0]]) ? inner : { root: inner }
    return utf8(`<?xml version="1.0" encoding="UTF-8"?>\n${new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true, indentBy: '  ', suppressEmptyNode: true, suppressBooleanAttributes: false }).build(forXml(root))}`)
  }
  const XLSX = await sheets(), sheet = XLSX.utils.json_to_sheet(listIn(value))
  if (to === 'csv') return utf8(`\uFEFF${XLSX.utils.sheet_to_csv(sheet)}`)
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Data')
  return new Uint8Array(XLSX.write(book, { bookType: 'xlsx', type: 'array' }))
}
export async function convertData(file: File, to: DataWrite) { await saveFileAs(`${baseName(file.name)}.${to}`, await dataAs(file, to)) }
