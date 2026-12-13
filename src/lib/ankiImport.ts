import { addon, fromNpm } from './addons'
import { loadNote, saveNote, saveNoteFile } from './platform'

// Anki decks brought in (.apkg, or a whole collection .colpkg), so the cards made in Anki or shared by others are
// gone through here with the rest. The deck is a zip holding Anki's SQLite database, read with sql.js; newer Anki
// (2.1.50 on) squeezes the database and the pictures and sounds with zstd, undone with fzstd (101arrowz/fzstd, MIT).
// Each card is drawn from its note type's own templates (fields, conditional parts, cloze deletions, sounds), the
// way Anki draws it. A card keeps its Anki note's name, so bringing the deck in again updates it and keeps when it is due.
export const ANKI = '_anki'
export type AnkiCard = { id: string; deck: string; front: string; back: string; frontHtml: string; backHtml: string }
export type AnkiImport = { id: string; name: string; decks: string[]; count: number; at: number }

type Template = { ord: number; qfmt: string; afmt: string }
type NoteType = { cloze: boolean; fields: string[]; templates: Template[] }

// The few protobuf messages Anki keeps its settings and media list in: field number → values (text or numbers).
function protobuf(bytes: Uint8Array): Map<number, (Uint8Array | number)[]> {
  const found = new Map<number, (Uint8Array | number)[]>()
  let at = 0
  const varint = () => { let value = 0, shift = 0, byte; do { byte = bytes[at++]; value += (byte & 127) * 2 ** shift; shift += 7 } while (byte & 128); return value }
  while (at < bytes.length) {
    const key = varint(), field = Math.floor(key / 8), wire = key & 7
    let value: Uint8Array | number
    if (wire === 0) value = varint()
    else if (wire === 2) { const length = varint(); value = bytes.subarray(at, at + length); at += length }
    else if (wire === 5) { value = 0; at += 4 } else if (wire === 1) { value = 0; at += 8 } else break
    found.set(field, [...(found.get(field) ?? []), value])
  }
  return found
}
const text = (value: Uint8Array | number | undefined) => value instanceof Uint8Array ? new TextDecoder().decode(value) : ''

// ── Drawing a card from its template, as Anki does ──
const plain = (html: string) => {
  const parsed = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li|tr|h\d)>/gi, '$&\n'), 'text/html')
  return (parsed.body.textContent ?? '').replace(/\[sound:[^\]]+\]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
const CLOZE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g
function cloze(value: string, number: number, answer: boolean) {
  return value.replace(CLOZE, (_, n: string, words: string, hint?: string) => Number(n) !== number ? words
    : answer ? `<b class="anki-cloze">${words}</b>` : `<b class="anki-cloze">[${hint ?? '…'}]</b>`)
}
function render(format: string, fields: Record<string, string>, extra: { ord: number; front?: string; deck: string; tags: string; card: string; type: string }) {
  let out = format
  // {{#Field}}…{{/Field}} shows when the field has something in it, {{^Field}}…{{/Field}} when it is empty.
  for (let pass = 0; pass < 8; pass++) {
    const before = out
    out = out.replace(/\{\{([#^])\s*([^}]+?)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g, (_, sign: string, name: string, inside: string) => {
      const value = name.includes(':') ? fields[name.split(':').pop()!] : name === 'FrontSide' ? extra.front : fields[name]
      const filled = !!value && !!plain(value)
      return (sign === '#') === filled ? inside : ''
    })
    if (out === before) break
  }
  return out.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, tag: string) => {
    if (tag === 'FrontSide') return extra.front ?? ''
    if (tag === 'Tags') return extra.tags
    if (tag === 'Deck') return extra.deck
    if (tag === 'Subdeck') return extra.deck.split('::').pop() ?? ''
    if (tag === 'Card') return extra.card
    if (tag === 'Type') return extra.type
    const parts = tag.split(':'), name = parts.pop()!.trim(), filters = parts.map(part => part.trim())
    let value = fields[name] ?? ''
    for (const filter of filters.reverse()) {
      if (filter === 'cloze') value = cloze(value, extra.ord + 1, extra.front !== undefined)
      else if (filter === 'type' || filter === 'type:cloze') value = ''
      else if (filter === 'text') value = plain(value)
      // furigana, kana, kanji, hint and the rest: the field as it is, which reads well enough.
    }
    return value
  })
}

// What Anki shows on the back: what follows the line under the question, when the template has one.
const backOnly = (html: string) => { const at = html.search(/<hr[^>]*id\s*=\s*["']?answer/i); return at >= 0 ? html.slice(html.indexOf('>', at) + 1) : html }
const tidy = (html: string) => html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').trim()

async function database(zip: import('jszip')) {
  const newest = zip.file('collection.anki21b')
  let bytes: Uint8Array
  if (newest) {
    const { decompress } = await addon<{ decompress(bytes: Uint8Array): Uint8Array }>(fromNpm('fzstd@0.1.1'))
    bytes = decompress(await newest.async('uint8array'))
  } else {
    const found = zip.file('collection.anki21') ?? zip.file('collection.anki2')
    if (!found) throw new Error('This is not an Anki deck: it has no cards in it.')
    bytes = await found.async('uint8array')
  }
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')])
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  // Newer Anki names its tables' sort order "unicase", its own, which nothing else knows and which stops any read
  // of those tables: it is taken out of the description of the tables, and the database opened again.
  const first = new SQL.Database(bytes)
  if (!first.exec("select 1 from sqlite_master where sql like '%unicase%'").length) return { db: first, zstd: !!newest }
  first.exec("PRAGMA writable_schema = ON; UPDATE sqlite_master SET sql = replace(sql, 'COLLATE unicase', '') WHERE sql LIKE '%unicase%'; PRAGMA writable_schema = OFF")
  const plain = first.export()
  first.close()
  return { db: new SQL.Database(plain), zstd: !!newest }
}
type Db = Awaited<ReturnType<typeof database>>['db']
const rows = (db: Db, sql: string) => { const [result] = db.exec(sql); return result ? result.values : [] }
const hasTable = (db: Db, name: string) => rows(db, `select 1 from sqlite_master where type = 'table' and name = '${name}'`).length > 0

function noteTypes(db: Db): Map<string, NoteType> {
  const types = new Map<string, NoteType>()
  if (hasTable(db, 'notetypes')) {
    for (const [id, config] of rows(db, 'select id, config from notetypes'))
      types.set(String(id), { cloze: (protobuf(config as Uint8Array).get(1)?.[0] ?? 0) === 1, fields: [], templates: [] })
    for (const [ntid, , name] of rows(db, 'select ntid, ord, name from fields order by ntid, ord')) types.get(String(ntid))?.fields.push(String(name))
    for (const [ntid, ord, config] of rows(db, 'select ntid, ord, config from templates order by ntid, ord')) {
      const parts = protobuf(config as Uint8Array)
      types.get(String(ntid))?.templates.push({ ord: Number(ord), qfmt: text(parts.get(1)?.[0]), afmt: text(parts.get(2)?.[0]) })
    }
  } else {
    const models = JSON.parse(String(rows(db, 'select models from col')[0]?.[0] ?? '{}')) as Record<string, { type: number; flds: { name: string; ord: number }[]; tmpls: { ord: number; qfmt: string; afmt: string }[] }>
    for (const [id, model] of Object.entries(models))
      types.set(id, { cloze: model.type === 1, fields: [...model.flds].sort((a, b) => a.ord - b.ord).map(field => field.name), templates: model.tmpls.map(({ ord, qfmt, afmt }) => ({ ord, qfmt, afmt })) })
  }
  return types
}
function deckNames(db: Db): Map<string, string> {
  if (hasTable(db, 'decks')) return new Map(rows(db, 'select id, name from decks').map(([id, name]) => [String(id), String(name).split('\u001f').join('::')]))
  const decks = JSON.parse(String(rows(db, 'select decks from col')[0]?.[0] ?? '{}')) as Record<string, { name: string }>
  return new Map(Object.entries(decks).map(([id, deck]) => [id, deck.name]))
}

// The deck's pictures and sounds: name → where it is in the zip, and how to unpack it.
async function mediaList(zip: import('jszip'), zstd: boolean): Promise<Map<string, string>> {
  const list = zip.file('media')
  if (!list) return new Map()
  if (!zstd) return new Map(Object.entries(JSON.parse(await list.async('string') || '{}') as Record<string, string>).map(([key, name]) => [name, key]))
  const { decompress } = await addon<{ decompress(bytes: Uint8Array): Uint8Array }>(fromNpm('fzstd@0.1.1'))
  const entries = protobuf(decompress(await list.async('uint8array'))).get(1) ?? []
  return new Map(entries.map((entry, i) => {
    const parts = protobuf(entry as Uint8Array)
    return [text(parts.get(1)?.[0]), String(parts.get(4)?.[0] ?? i)]
  }))
}

// Where a card's pictures and sounds are named: src="…", src='…', src=… and [sound:…].
const SOURCE = /\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))|\[sound:([^\]]+)\]/gi
const idOf = (text: string) => { let hash = 5381; for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0; return (hash >>> 0).toString(36) }

export async function importAnki(file: File, onStep: (step: string) => void = () => {}): Promise<AnkiImport> {
  onStep('Opening the deck…')
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const { db, zstd } = await database(zip)
  try {
    const types = noteTypes(db), decks = deckNames(db)
    const importId = idOf(file.name.replace(/\.(apkg|colpkg)$/i, ''))
    const cards: AnkiCard[] = []
    const wanted = new Set<string>()
    const found = rows(db, 'select c.ord, c.did, n.mid, n.flds, n.tags, n.guid from cards c join notes n on c.nid = n.id where c.queue != -1 order by c.did, c.due, c.ord')
    onStep(`Drawing ${found.length} cards…`)
    for (const [ord, did, mid, flds, tags, guid] of found) {
      const type = types.get(String(mid))
      if (!type) continue
      const values = String(flds).split('\x1f')
      const fields = Object.fromEntries(type.fields.map((name, i) => [name, values[i] ?? '']))
      const template = type.cloze ? type.templates[0] : type.templates.find(made => made.ord === Number(ord))
      if (!template) continue
      const deck = decks.get(String(did)) ?? 'Anki'
      const extra = { ord: Number(ord), deck, tags: String(tags).trim(), card: type.cloze ? `Cloze ${Number(ord) + 1}` : `Card ${Number(ord) + 1}`, type: '' }
      const frontHtml = tidy(render(template.qfmt, fields, extra))
      // A cloze card whose number is not in the note has nothing to ask.
      if (type.cloze && !frontHtml.includes('anki-cloze')) continue
      const backHtml = tidy(backOnly(render(template.afmt, fields, { ...extra, front: frontHtml })))
      if (!plain(frontHtml) && !/<img|\[sound:/i.test(frontHtml)) continue
      for (const [, quoted, single, bare, sound] of `${frontHtml} ${backHtml}`.matchAll(SOURCE)) {
        const name = quoted ?? single ?? bare ?? sound
        if (!name || /^(https?:|data:)/i.test(name)) continue
        wanted.add(name)
        try { wanted.add(decodeURIComponent(name)) } catch { /* a name with a bare % in it */ }
      }
      cards.push({ id: `anki-${idOf(`${guid}|${ord}`)}`, deck, front: plain(frontHtml), back: plain(backHtml), frontHtml, backHtml })
    }
    if (!cards.length) throw new Error('No cards were found in this deck.')
    // Keep only the pictures and sounds the cards use, beside the cards, under names that cannot clash with another deck's.
    const media = await mediaList(zip, zstd)
    const stored = new Map<string, string>()
    let kept = 0
    const decompress = zstd ? (await addon<{ decompress(bytes: Uint8Array): Uint8Array }>(fromNpm('fzstd@0.1.1'))).decompress : null
    for (const name of wanted) {
      const inZip = media.get(name)
      const entry = inZip === undefined ? null : zip.file(inZip)
      if (!entry) continue
      onStep(`Keeping its pictures and sounds… ${++kept}`)
      let bytes = await entry.async('uint8array')
      if (decompress) bytes = decompress(bytes)
      const saved = `m-${importId}-${idOf(name)}.${name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'}`
      await saveNoteFile(ANKI, saved, new Blob([bytes as BlobPart]))
      stored.set(name, saved)
    }
    const rename = (html: string) => html
      .replace(/\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (whole, quoted?: string, single?: string, bare?: string) => {
        const name = quoted ?? single ?? bare ?? ''
        let saved = stored.get(name)
        try { saved ??= stored.get(decodeURIComponent(name)) } catch { /* as it is */ }
        return saved ? `src="${saved}"` : whole
      })
      .replace(/\[sound:([^\]]+)\]/g, (_, name: string) => { const saved = stored.get(name); return saved ? `<audio controls src="${saved}"></audio>` : '' })
    for (const card of cards) { card.frontHtml = rename(card.frontHtml); card.backHtml = rename(card.backHtml) }
    await saveNote(ANKI, `deck-${importId}.json`, JSON.stringify(cards))
    const made: AnkiImport = { id: importId, name: file.name.replace(/\.(apkg|colpkg)$/i, ''), decks: [...new Set(cards.map(card => card.deck))], count: cards.length, at: Date.now() }
    await saveNote(ANKI, 'decks.json', JSON.stringify([made, ...(await ankiImports()).filter(kept => kept.id !== importId)]))
    return made
  } finally {
    db.close()
  }
}

export async function ankiImports(): Promise<AnkiImport[]> {
  return JSON.parse((await loadNote(ANKI, 'decks.json')) ?? '[]') as AnkiImport[]
}
// Every card brought in; a note in two of the decks brought in counts once (the deck brought in last).
export async function ankiCards(): Promise<AnkiCard[]> {
  const all = new Map<string, AnkiCard>()
  for (const made of (await ankiImports()).reverse())
    for (const card of JSON.parse((await loadNote(ANKI, `deck-${made.id}.json`)) ?? '[]') as AnkiCard[]) all.set(card.id, card)
  return [...all.values()]
}
// Takes a deck out of the cards gone through (its pictures stay in the notes folder, unused).
export async function removeAnkiImport(id: string) {
  await saveNote(ANKI, `deck-${id}.json`, '[]')
  await saveNote(ANKI, 'decks.json', JSON.stringify((await ankiImports()).filter(made => made.id !== id)))
}
