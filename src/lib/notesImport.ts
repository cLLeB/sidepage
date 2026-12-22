import { baseName, extensionOf, fileLink, loadNote, noteLink, saveNote, saveNoteFile } from './platform'
import { holdNews, journalName, setMeta, tagsIn, type Meta } from './notebooks'

// Notes brought in from other apps, each a note of its own with its title, dates, tags, colour and pictures:
//   Obsidian      a vault: its folder, or a zip of it. [[links]] become links between notes, a day's page a day of the journal.
//   Notion        its "Markdown & CSV" export, a zip (with zips inside, sometimes)
//   Google Keep   the zip from Google Takeout: a .json file for each note, its pictures beside it
//   Evernote      .enex files, pictures inside
//   anything else that writes Markdown, plain text or web pages
// Brought in twice, a note is not made twice: one that already has words here is left as it is.

type Part = { name: string; data: Blob }
type Page = { notebook: string; text: string; meta: Partial<Meta>; parts: Part[] }
// A file of what was given, by its path inside it.
type Entry = { path: string; read(): Promise<Blob>; time?: number }

const PICTURE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' }
const last = (path: string) => path.split('/').pop()!
const decode = (text: string) => { try { return decodeURIComponent(text) } catch { return text } }
// Notion ends each page's name with its 32-letter id: "Lecture 3 1a2b…". What a file name cannot hold is left out.
const pageName = (path: string) => baseName(decode(path)).replace(/\s+[0-9a-f]{32}$/i, '').replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[_.\s]+/, '').trim().slice(0, 100) || 'Untitled'
const DAY = /^\d{4}-\d{2}-\d{2}$/
const notebookOf = (page: string) => (DAY.test(page) ? journalName(page) : page)
let made = 0
const partName = (name: string) => { const ext = extensionOf(name).replace(/[^\w]/g, '') || 'bin'; return `${PICTURE.test(name) ? 'picture' : 'file'}-${Date.now().toString(36)}${(made++).toString(36)}.${ext}` }
// Lines written one under another stay so in Markdown.
const lined = (text: string) => text.replace(/\r/g, '').replace(/([^\n])\n(?=[^\n])/g, '$1\n\n')

async function entriesOf(files: File[]): Promise<Entry[]> {
  const found: Entry[] = []
  for (const file of files) {
    if (extensionOf(file.name) !== 'zip') { found.push({ path: file.webkitRelativePath || file.name, read: async () => file, time: file.lastModified }); continue }
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(file)
    for (const entry of Object.values(zip.files)) {
      if (entry.dir) continue
      if (/\.zip$/i.test(entry.name)) found.push(...await entriesOf([new File([await entry.async('blob')], last(entry.name))]))
      else found.push({ path: entry.name, read: () => entry.async('blob'), time: entry.date?.getTime() })
    }
  }
  return found.filter(entry => !/(^|\/)(\.obsidian|\.trash|__MACOSX|\.git)\//.test(entry.path))
}

// ── Google Keep ──
type Keep = { title?: string; textContent?: string; listContent?: { text: string; isChecked: boolean }[]; labels?: { name: string }[]; color?: string; isPinned?: boolean; isArchived?: boolean; isTrashed?: boolean; userEditedTimestampUsec?: number; createdTimestampUsec?: number; attachments?: { filePath: string; mimetype?: string }[]; annotations?: { url?: string; title?: string }[] }
const KEEP_COLOURS: Record<string, string> = { RED: 'coral', ORANGE: 'peach', YELLOW: 'sand', GREEN: 'mint', TEAL: 'sage', BLUE: 'sky', CERULEAN: 'periwinkle', PURPLE: 'lilac', PINK: 'rose', BROWN: 'stone', GRAY: 'stone' }
const asTag = (label: string) => `#${label.trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_/-]/gu, '')}`
const when = (time?: number) => (time ? new Date(time).toLocaleString('sv').slice(0, 16).replace(':', 'h') : '')
async function fromKeep(keep: Keep, beside: (name: string) => Entry | undefined): Promise<Page | null> {
  if (keep.isTrashed) return null
  const parts: Part[] = [], shown: string[] = []
  for (const one of keep.attachments ?? []) {
    const entry = beside(last(one.filePath))
    if (!entry) continue
    const name = partName(last(entry.path))
    parts.push({ name, data: new Blob([await entry.read()], { type: one.mimetype }) })
    shown.push(PICTURE.test(name) ? `![](${name})` : `[${last(entry.path)}](${fileLink(name, last(entry.path))})`)
  }
  const text = [
    ...shown, keep.textContent ? lined(keep.textContent) : '',
    (keep.listContent ?? []).filter(item => item.text.trim()).map(item => `- [${item.isChecked ? 'x' : ' '}] ${item.text.replace(/\n/g, ' ')}`).join('\n'),
    ...(keep.annotations ?? []).filter(link => link.url && !keep.textContent?.includes(link.url)).map(link => `[${(link.title || link.url)!.replace(/[[\]]/g, '')}](${link.url})`),
    (keep.labels ?? []).map(label => asTag(label.name)).filter(tag => tag.length > 1).join(' '),
  ].filter(Boolean).join('\n\n')
  const created = Math.round((keep.createdTimestampUsec ?? 0) / 1000) || undefined, edited = Math.round((keep.userEditedTimestampUsec ?? 0) / 1000) || created
  const title = keep.title?.trim() ?? ''
  if (!text && !title) return null
  return { notebook: `${pageName(title || 'Keep')} ${when(created ?? edited)}`.trim(), text: text || title, parts, meta: { title: title || undefined, colour: KEEP_COLOURS[keep.color ?? ''], pin: keep.isPinned || undefined, archived: keep.isArchived || undefined, made: created, edited } }
}

// ── Web pages, and Evernote's notes, which are written as web pages ──
async function asMarkdown(html: string): Promise<string> {
  const { default: Turndown } = await import('turndown')
  const turn = new Turndown({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' })
  turn.remove(['style', 'script', 'title'])
  // Each box of a checklist is its own line; put together they are one list.
  return turn.turndown(html).replace(/^\u2610[ \t]*/gm, '- [ ] ').replace(/^\u2611[ \t]*/gm, '- [x] ').replace(/^(- +)\u2610[ \t]*/gm, '- [ ] ').replace(/^(- +)\u2611[ \t]*/gm, '- [x] ').replace(/^(- \[[ x]\] .*)\n\n(?=- \[[ x]\] )/gm, '$1\n').replace(/\u00a0/g, ' ').trim()
}
// Evernote names a picture by the MD5 of its bytes (RFC 1321), which browsers do not work out themselves.
export function md5(bytes: Uint8Array): string {
  const turns = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const sines = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0)
  const size = ((bytes.length + 8) >> 6) + 1, words = new Int32Array(size * 16)
  for (let i = 0; i < bytes.length; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8)
  words[bytes.length >> 2] |= 0x80 << ((bytes.length % 4) * 8)
  words[size * 16 - 2] = bytes.length * 8
  words[size * 16 - 1] = Math.floor(bytes.length / 2 ** 29)
  let [a, b, c, d] = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]
  for (let at = 0; at < words.length; at += 16) {
    const [was, wbs, wcs, wds] = [a, b, c, d]
    for (let i = 0; i < 64; i++) {
      const round = i >> 4
      const mix = round === 0 ? (b & c) | (~b & d) : round === 1 ? (d & b) | (~d & c) : round === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const word = words[at + (round === 0 ? i : round === 1 ? (5 * i + 1) % 16 : round === 2 ? (3 * i + 5) % 16 : (7 * i) % 16)]
      const sum = (a + mix + sines[i] + word) | 0, turn = turns[round * 4 + (i % 4)]
      ;[a, d, c, b] = [d, c, b, (b + ((sum << turn) | (sum >>> (32 - turn)))) | 0]
    }
    a = (a + was) | 0; b = (b + wbs) | 0; c = (c + wcs) | 0; d = (d + wds) | 0
  }
  return [a, b, c, d].map(word => [0, 8, 16, 24].map(shift => ((word >>> shift) & 255).toString(16).padStart(2, '0')).join('')).join('')
}
const evernoteTime = (text?: string | null) => { const found = text?.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/); return found ? Date.UTC(+found[1], +found[2] - 1, +found[3], +found[4], +found[5], +found[6]) : undefined }
async function fromEvernote(xml: string, group: string): Promise<Page[]> {
  const pages: Page[] = []
  // One note at a time: a whole notebook, its pictures inside, can be hundreds of megabytes.
  for (const [note] of xml.matchAll(/<note>[\s\S]*?<\/note>/g)) {
    const doc = new DOMParser().parseFromString(note, 'text/xml')
    const say = (name: string) => doc.querySelector(`note > ${name}`)?.textContent?.trim() || undefined
    const parts: Part[] = [], byHash = new Map<string, { name: string; called: string }>()
    for (const resource of doc.querySelectorAll('note > resource')) {
      const data = resource.querySelector('data')?.textContent?.replace(/\s+/g, '')
      if (!data) continue
      const mime = resource.querySelector('mime')?.textContent ?? '', bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
      const called = resource.querySelector('file-name')?.textContent || `file.${mime.split('/').pop()?.replace('jpeg', 'jpg').replace(/\+.*/, '') || 'bin'}`
      const name = partName(called)
      parts.push({ name, data: new Blob([bytes], { type: mime }) })
      byHash.set(md5(bytes), { name, called })
    }
    const body = new DOMParser().parseFromString((say('content') ?? '').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, '').replace(/<(en-media|en-todo)([^>]*)\/>/g, '<$1$2></$1>'), 'text/html')
    for (const box of body.querySelectorAll('en-todo')) box.replaceWith(`${box.getAttribute('checked') === 'true' ? '\u2611' : '\u2610'} `)
    for (const media of body.querySelectorAll('en-media')) {
      const part = byHash.get(media.getAttribute('hash')?.toLowerCase() ?? '')
      if (!part) { media.remove(); continue }
      const shown = body.createElement(part.name.startsWith('picture') ? 'img' : 'a')
      if (shown.tagName === 'IMG') shown.setAttribute('src', part.name)
      else { shown.setAttribute('href', fileLink(part.name, part.called)); shown.textContent = part.called }
      media.replaceWith(shown)
    }
    const tags = [...doc.querySelectorAll('note > tag')].map(tag => asTag(tag.textContent ?? '')).filter(tag => tag.length > 1)
    const title = say('title'), made = evernoteTime(say('created')), text = [await asMarkdown(body.body.innerHTML), tags.join(' ')].filter(Boolean).join('\n\n')
    if (text || title) pages.push({ notebook: `${pageName(title ?? 'Evernote')} ${when(made)}`.trim(), text: text || title!, parts, meta: { title, group: group || undefined, made, edited: evernoteTime(say('updated')) ?? made } })
  }
  return pages
}

// ── Markdown, from Obsidian, Notion and the rest ──
async function fromMarkdown(entry: Entry, source: string, group: string, find: (from: string, to: string) => Entry | undefined): Promise<Page> {
  const page = pageName(last(entry.path)), day = DAY.test(page) ? page : undefined
  const head = source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  let text = head ? source.slice(head[0].length) : source.replace(/^\uFEFF/, '')
  const fact = (name: string) => head?.[1].match(new RegExp(`^${name}:[ \\t]*(.+)$`, 'mi'))?.[1].trim().replace(/^["']|["']$/g, '')
  const listed = head?.[1].match(/^tags?:[ \t]*(?:\[([^\]]*)\]|((?:\r?\n[ \t]*-[ \t]*.+)+)|(.+))$/mi)
  const tags = (listed?.[1]?.split(',') ?? listed?.[2]?.split('\n').map(line => line.replace(/^\s*-\s*/, '')) ?? listed?.[3]?.split(/[,\s]+/) ?? []).map(tag => asTag(tag.replace(/["'#]/g, ''))).filter(tag => tag.length > 1)
  const parts: Part[] = [], taken = new Map<string, string>()
  const bring = async (to: string) => {
    const other = find(entry.path, decode(to))
    if (!other) return null
    let name = taken.get(other.path)
    if (!name) { name = partName(last(other.path)); taken.set(other.path, name); parts.push({ name, data: new Blob([await other.read()], { type: MIME[extensionOf(other.path)] ?? '' }) }) }
    return PICTURE.test(name) ? { name, words: `![](${name})` } : { name, words: `[${last(other.path)}](${fileLink(name, last(other.path))})` }
  }
  const swap = async (pattern: RegExp, make: (found: RegExpMatchArray) => Promise<string>) => {
    const all = [...text.matchAll(pattern)], said: string[] = []
    for (const found of all) said.push(await make(found))
    let i = 0
    text = text.replace(pattern, () => said[i++])
  }
  // Obsidian: ![[picture.png|300]], [[Page#Heading|shown words]]
  await swap(/!\[\[([^\]|#]+)[^\]]*\]\]/g, async found => (await bring(found[1].trim()))?.words ?? `[${found[1]}](${noteLink(notebookOf(pageName(`${found[1].trim()}.md`)))})`)
  text = text.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, to: string, shown?: string) => `[${shown ?? to.split('/').pop()}](${noteLink(notebookOf(pageName(`${last(to.trim())}.md`)))})`)
  // Notion: [Page](Page%20abc….md), ![picture](Page%20abc…/picture.png), [paper.pdf](Page%20abc…/paper.pdf)
  await swap(/(!?)\[([^\]]*)\]\(<?((?!https?:|#|mailto:|data:)[^)>]+?\.\w+)>?(?:\s+"[^"]*")?\)/g, async found => {
    if (/\.md$/i.test(found[3])) return `[${found[2]}](${noteLink(notebookOf(pageName(last(decode(found[3])))))})`
    const part = await bring(found[3])
    return !part ? found[0] : found[1] ? `![](${part.name})` : part.words
  })
  // The page's own name written again as its first line is not said twice.
  text = text.replace(/^\s*#[ \t]+(.+)\r?\n+/, (whole, title: string) => (pageName(`${title.trim()}.md`).toLowerCase() === page.toLowerCase() ? '' : whole)).replace(/\r/g, '').trim()
  const have = tagsIn(text), more = tags.filter(tag => !have.includes(tag.slice(1)))
  const time = Date.parse(fact('created') ?? fact('date') ?? '') || undefined
  return { notebook: notebookOf(page), text: [text, more.join(' ')].filter(Boolean).join('\n\n'), parts, meta: { title: day ? undefined : fact('title') ?? page, day, group: group || undefined, made: time ?? entry.time, edited: entry.time ?? time } }
}

export async function importNotes(files: File[], onAt?: (done: number, all: number) => void): Promise<{ added: number; kept: number }> {
  const entries = await entriesOf(files)
  const byName = new Map<string, Entry[]>()
  for (const entry of entries) { const name = last(entry.path).toLowerCase(); byName.set(name, [...(byName.get(name) ?? []), entry]) }
  // A link says the path from its page, from the top, or the name alone: the file nearest to the page is meant.
  const find = (from: string, to: string) => {
    const all = byName.get(last(to).toLowerCase()) ?? [], path = to.replace(/^\.?\//, '')
    return all.find(entry => entry.path === `${from.split('/').slice(0, -1).concat('').join('/')}${path}`) ?? all.find(entry => entry.path.endsWith(path)) ?? all[0]
  }
  // Keep says .jpeg where the file beside it is .jpg.
  const beside = (name: string) => (byName.get(name.toLowerCase()) ?? [...byName].find(([other]) => PICTURE.test(other) && baseName(other) === baseName(name.toLowerCase()))?.[1])?.[0]
  const tops = new Set(entries.map(entry => (entry.path.includes('/') ? entry.path.split('/')[0] : '')))
  const groupOf = (path: string) => { const folders = path.split('/').slice(tops.size === 1 && !tops.has('') ? 1 : 0, -1); return folders.length ? pageName(`${folders.at(-1)}.md`) : '' }
  const taken = new Set<string>()
  let added = 0, kept = 0, done = 0
  const put = async (page: Page | null) => {
    if (!page || (!page.text.trim() && !page.parts.length)) return
    let notebook = page.notebook
    for (let n = 2; taken.has(notebook.toLowerCase()); n++) notebook = `${page.notebook} (${n})`
    taken.add(notebook.toLowerCase())
    if ((await loadNote(notebook, 'notes.md'))?.trim()) { kept++; return }
    for (const part of page.parts) await saveNoteFile(notebook, part.name, part.data)
    await saveNote(notebook, 'notes.md', `${page.text.trim()}\n`)
    await setMeta(notebook, { free: true, ...page.meta })
    added++
  }
  // Keep lists its labels in a file of its own.
  const pages = entries.filter(entry => /\.(md|markdown|txt|html?|json|enex)$/i.test(entry.path) && !/(^|\/)Keep\/Labels\.txt$/i.test(entry.path))
  holdNews(true)
  const bring = async (entry: Entry) => {
    const kind = extensionOf(entry.path), text = () => entry.read().then(blob => blob.text())
    try {
      if (kind === 'json') {
        const keep = JSON.parse(await text()) as Keep
        if (keep && ('textContent' in keep || 'listContent' in keep || 'isTrashed' in keep)) await put(await fromKeep(keep, beside))
      } else if (kind === 'enex') for (const page of await fromEvernote(await text(), pageName(last(entry.path)))) await put(page)
      else if (/^html?$/.test(kind)) {
        // Keep writes each note twice, as a page and as data: the data says more.
        if (byName.has(last(entry.path).toLowerCase().replace(/\.html?$/, '.json'))) return
        const doc = new DOMParser().parseFromString(await text(), 'text/html'), title = doc.title.trim()
        const page = await fromMarkdown(entry, await asMarkdown(doc.body.innerHTML), groupOf(entry.path), find)
        await put({ ...page, meta: { ...page.meta, title: title || page.meta.title } })
      } else await put(await fromMarkdown(entry, await text(), groupOf(entry.path), find))
    } catch (error) { console.warn('A note could not be brought in', entry.path, error) }
    onAt?.(++done, pages.length)
  }
  // Several at once: most of the time goes in waiting for storage.
  const queue = [...pages]
  try { await Promise.all(Array.from({ length: 12 }, async () => { for (let entry = queue.shift(); entry; entry = queue.shift()) await bring(entry) })) } finally { holdNews(false) }
  return { added, kept }
}
