import { openFileNow, pickFile } from './platform'

// Highlights made on an e-reader, brought into Sidepage: each book's highlights become a Markdown document in the
// library (opened like a book, with notes beside it). Kindle keeps them in "My Clippings.txt" (in the Kindle's
// documents folder); Kobo in its database, KoboReader.sqlite (in the .kobo folder), read here with sql.js.
type Mark = { title: string; author: string; text: string; note: string; where: string; when: string }

function fromKindle(text: string): Mark[] {
  const marks: Mark[] = []
  for (const entry of text.replace(/\r/g, '').replace(/^﻿/, '').split(/\n?==========\n?/)) {
    const lines = entry.split('\n')
    const head = lines.shift()?.trim()
    const meta = lines.shift()?.trim() ?? ''
    const body = lines.join('\n').trim()
    if (!head || !body || /bookmark|signet|marque-page/i.test(meta)) continue
    const match = head.match(/^(.*)\(([^()]*)\)\s*$/)
    const title = (match ? match[1] : head).trim(), author = match ? match[2].trim() : ''
    const where = meta.match(/(page|location|emplacement|position)[^|]*/i)?.[0]?.trim() ?? ''
    const when = meta.split('|').pop()?.replace(/^.*?(Added on|Ajouté le)\s*/i, '').trim() ?? ''
    if (/note/i.test(meta.split('|')[0]) && marks.length && marks[marks.length - 1].title === title) marks[marks.length - 1].note = body
    else marks.push({ title, author, text: body, note: '', where, when })
  }
  return marks
}

async function fromKobo(file: File): Promise<Mark[]> {
  const initSqlJs = (await import('sql.js')).default
  const { default: wasm } = await import('sql.js/dist/sql-wasm-browser.wasm?url')
  const SQL = await initSqlJs({ locateFile: () => wasm })
  const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()))
  try {
    const [found] = db.exec(`SELECT c.Title, c.Attribution, b.Text, b.Annotation, b.DateCreated
      FROM Bookmark b JOIN content c ON c.ContentID = b.VolumeID
      WHERE (b.Text IS NOT NULL AND b.Text != '') OR (b.Annotation IS NOT NULL AND b.Annotation != '')
      ORDER BY c.Title, b.DateCreated`)
    return (found?.values ?? []).map(([title, author, text, note, when]) => ({ title: String(title ?? 'Untitled'), author: String(author ?? ''), text: String(text ?? '').trim(), note: String(note ?? '').trim(), where: '', when: String(when ?? '').slice(0, 10) }))
  } finally { db.close() }
}

// Asks for the file, reads it, opens each book's highlights as a document. Says how many came in.
export async function importHighlights(): Promise<string> {
  const file = await pickFile()
  if (!file) return ''
  const marks = /\.sqlite$|\.db$/i.test(file.name) || new TextDecoder().decode(new Uint8Array(await file.slice(0, 16).arrayBuffer())).startsWith('SQLite format 3')
    ? await fromKobo(file)
    : fromKindle(await file.text())
  if (!marks.length) return 'No highlights were found in that file. Choose My Clippings.txt from a Kindle, or KoboReader.sqlite from a Kobo.'
  const books = new Map<string, Mark[]>()
  for (const mark of marks) books.set(mark.title, [...(books.get(mark.title) ?? []), mark])
  for (const [title, list] of books) {
    const author = list.find(m => m.author)?.author
    const markdown = [`# ${title}`, author ? `*${author}*` : '', '',
      ...list.map(m => [`> ${m.text.replace(/\n+/g, '\n> ')}`, m.note ? `\n${m.note}` : '', m.where || m.when ? `\n<small>${[m.where, m.when].filter(Boolean).join(' · ')}</small>` : '', ''].join('\n'))].join('\n')
    openFileNow(new File([markdown], `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100)} (highlights).md`, { type: 'text/markdown' }))
  }
  return `${marks.length} highlights from ${books.size} ${books.size === 1 ? 'book' : 'books'} came in.`
}
