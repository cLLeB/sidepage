import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { picturesOf } from './pdfWords'

// A PDF made into a Word document to go on writing in, as Acrobat's Export and iLovePDF's PDF to Word do: paragraphs that
// flow again, headings, bold and italic, lists, tables with their cells, and the pictures where they stood. Read by
// PDF.js, written by docx (MIT), on this device.
type Piece = { text: string; x: number; right: number; size: number; bold: boolean; italic: boolean }
type Row = { cells: Piece[][]; x: number; right: number; top: number; bottom: number; size: number; page: number }
type Block = { kind: 'text'; pieces: Piece[]; size: number; list?: 'dot' | 'number'; centred?: boolean; heading?: 1 | 2 | 3 }
  | { kind: 'table'; rows: string[][] } | { kind: 'picture'; bytes: Uint8Array; w: number; h: number }

const wordsIn = (pieces: Piece[]) => pieces.map(p => p.text).join('')

// The page's words as rows; a wide gap within one starts another cell.
async function rowsOf(page: PDFPageProxy, number: number): Promise<Row[]> {
  const height = page.view[3], left = page.view[0]
  const content = await page.getTextContent()
  // The names of the fonts say which are bold or slanted; they are known once the page has been read for drawing.
  await page.getOperatorList()
  const looks = new Map<string, { bold: boolean; italic: boolean }>()
  const look = (font: string) => {
    if (!looks.has(font)) {
      let name = ''
      try { const f = page.commonObjs.get(font) as { name?: string; bold?: boolean; black?: boolean; italic?: boolean } | null; name = `${f?.name ?? ''}${f?.bold || f?.black ? ' Bold' : ''}${f?.italic ? ' Italic' : ''}` } catch { /* not known */ }
      looks.set(font, { bold: /bold|black|heavy|semibold|demi/i.test(name), italic: /italic|oblique|slanted/i.test(name) })
    }
    return looks.get(font)!
  }
  const rows: (Row & { base: number })[] = []
  let row: (Row & { base: number }) | null = null
  for (const item of content.items) {
    if (!('str' in item) || !item.str) continue
    const size = Math.hypot(item.transform[2], item.transform[3]) || item.height || 10
    const x = item.transform[4] - left, base = item.transform[5], right = x + item.width
    const blank = !item.str.trim()
    const small = row && size < row.size * 0.8
    if (row && (Math.abs(base - row.base) > Math.max(2, (small ? row.size : size) * 0.45) || x < row.right - size * 2)) row = null
    if (!row) { if (blank) continue; row = { cells: [[]], x, right: x, base, top: height - base - size * 0.85, bottom: height - base + size * 0.25, size, page: number }; rows.push(row) }
    if (blank) { const cell = row.cells.at(-1)!; if (cell.length && !/\s$/.test(cell.at(-1)!.text) && item.width < size * 1.2) cell.at(-1)!.text += ' '; continue }
    const gap = x - row.right
    if (gap > size * 1.6 && row.cells.at(-1)!.length) row.cells.push([])
    const cell = row.cells.at(-1)!, before = cell.at(-1), { bold, italic } = look(item.fontName)
    const space = before && gap > size * 0.18 && !/\s$/.test(before.text) && !/^\s/.test(item.str) ? ' ' : ''
    if (before && before.bold === bold && before.italic === italic) { before.text += space + item.str; before.right = right }
    else { if (before && space) before.text += ' '; cell.push({ text: item.str, x, right, size, bold, italic }) }
    row.right = Math.max(row.right, right); row.size = Math.max(row.size, size)
  }
  return rows
}

async function pictureBlocks(doc: PDFDocumentProxy, number: number): Promise<{ top: number; block: Block }[]> {
  const page = await doc.getPage(number), [x0, y0, x1, y1] = page.view
  // One that covers the page is a scan under its words, or paper: the words are what is wanted.
  const boxes = (await picturesOf(doc, number)).filter(b => b.w > 24 && b.h > 24 && b.w * b.h < (x1 - x0) * (y1 - y0) * 0.85)
  if (!boxes.length) return []
  const scale = 2, viewport = page.getViewport({ scale, rotation: 0 })
  const canvas = document.createElement('canvas')
  canvas.width = viewport.width; canvas.height = viewport.height
  await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
  const out = []
  for (const box of boxes.slice(0, 40)) {
    const x = Math.max(0, box.x), y = Math.max(0, box.y), w = Math.min(x1 - x0 - x, box.w), h = Math.min(y1 - y0 - y, box.h)
    if (w < 24 || h < 24) continue
    const cut = document.createElement('canvas')
    cut.width = Math.round(w * scale); cut.height = Math.round(h * scale)
    cut.getContext('2d')!.drawImage(canvas, -x * scale, -y * scale)
    const blob = await new Promise<Blob | null>(resolve => cut.toBlob(resolve, 'image/png'))
    if (blob) out.push({ top: y, block: { kind: 'picture' as const, bytes: new Uint8Array(await blob.arrayBuffer()), w, h } })
  }
  canvas.width = 0
  return out
}

const DOT = /^\s*[•▪◦●○■·‣–-]\s+/, NUMBER = /^\s*(?:\d{1,3}|[a-z]|[ivx]{1,4})[.)]\s+/i

// The rows as paragraphs and tables. Rows over each other whose cells start at the same places are a table.
function blocksOf(rows: Row[], body: number, wide: number, side: number): { top: number; block: Block }[] {
  const out: { top: number; block: Block }[] = []
  const gaps = rows.slice(1).map((r, i) => r.top - rows[i].bottom).filter(g => g > -body && g < body * 1.5).sort((a, b) => a - b)
  const usual = gaps[Math.floor(gaps.length / 2)] ?? 2
  let last: Row | null = null, open: Extract<Block, { kind: 'text' }> | null = null
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (row.cells.length > 1) {
      let end = i
      const near = (a: Row, b: Row) => b.cells.filter(cell => a.cells.some(other => Math.abs(other[0].x - cell[0].x) < body * 1.5 || Math.abs(other.at(-1)!.right - cell.at(-1)!.right) < body)).length >= Math.min(a.cells.length, b.cells.length) - 0.5
      while (rows[end + 1] && rows[end + 1].cells.length > 1 && rows[end + 1].top - rows[end].bottom < body * 2.5 && rows[end + 1].top > rows[end].top && near(rows[end], rows[end + 1])) end++
      if (end > i) {
        // The columns: where the fullest row's cells begin.
        const group = rows.slice(i, end + 1), fullest = group.reduce((a, b) => b.cells.length > a.cells.length ? b : a)
        const middles = fullest.cells.map(cell => (cell[0].x + cell.at(-1)!.right) / 2)
        const lines = group.map(r => {
          const line = Array<string>(middles.length).fill('')
          for (const cell of r.cells) { const middle = (cell[0].x + cell.at(-1)!.right) / 2; let best = 0; fullest.cells.forEach((_, n) => { const far = (k: number) => Math.min(Math.abs(fullest.cells[k][0].x - cell[0].x), Math.abs(middles[k] - middle), Math.abs(fullest.cells[k].at(-1)!.right - cell.at(-1)!.right)); if (far(n) < far(best)) best = n }); line[best] = `${line[best]} ${wordsIn(cell)}`.trim() }
          return line
        })
        out.push({ top: row.top, block: { kind: 'table', rows: lines } })
        i = end; open = null; last = null
        continue
      }
    }
    const pieces = row.cells.flatMap((cell, n) => n ? [{ ...cell[0], text: `\t${cell[0].text}` }, ...cell.slice(1)] : cell)
    const text = wordsIn(pieces).trim()
    if (!text) continue
    const allBold = pieces.every(p => p.bold || !p.text.trim())
    const large = row.size >= body * 1.18, heading = text.length < 130 && (large || (allBold && text.length < 80 && !/[.,;]$/.test(text)))
    const list = DOT.test(text) ? 'dot' as const : NUMBER.test(text) && !heading ? 'number' as const : undefined
    const gap = last ? row.top - last.bottom : Infinity
    const middle = (row.x + row.right) / 2, centred = row.x > side + body * 2 && Math.abs(middle - wide / 2) < body * 1.2 && row.right - row.x < wide * 0.7
    const joins = open && last && !list && gap < usual + body * 0.45 && gap > -body && Math.abs(row.size - last.size) < body * 0.12 && !!open.heading === heading
      && (!!open.list || centred === !!open.centred) && (heading || !(/[.!?:]["”’)]?$/.test(wordsIn(last.cells.flat()).trim()) && last.right < wide - side - body * 6)) && !(row.x > last.x + body * 0.9 && !open.list && !centred && open.pieces.length > 0 && last.x <= side + body)
    if (joins) {
      const end = open!.pieces.at(-1)!
      if (/\p{L}-$/u.test(end.text) && /^\p{Ll}/u.test(text)) end.text = end.text.slice(0, -1)
      else if (!/\s$/.test(end.text)) end.text += ' '
      for (const piece of pieces) { const tail = open!.pieces.at(-1)!; if (tail.bold === piece.bold && tail.italic === piece.italic) tail.text += piece.text; else open!.pieces.push({ ...piece }) }
    } else {
      open = { kind: 'text', pieces: pieces.map(p => ({ ...p })), size: row.size, list, centred: centred || undefined, heading: heading ? row.size >= body * 1.6 ? 1 : large ? 2 : 3 : undefined }
      out.push({ top: row.top, block: open })
    }
    last = row
  }
  return out
}

// The size most of the words are written in, and what is only said again at the edge of every page (its number, a running
// head), left out.
function bodyOf(pages: { rows: Row[]; height: number }[]): { body: number; own: (page: { rows: Row[]; height: number }) => Row[] } {
  const all = pages.flatMap(page => page.rows)
  if (!all.length) throw new Error('This PDF has no words to take: its pages are pictures. Make it searchable first, from its tools.')
  // The size most of the words are in is the body's; a line in the same place on many pages is a running head.
  const weight = new Map<number, number>()
  for (const row of all) { const size = Math.round(row.size * 2) / 2; weight.set(size, (weight.get(size) ?? 0) + wordsIn(row.cells.flat()).length) }
  const body = [...weight].sort((a, b) => b[1] - a[1])[0][0]
  const key = (row: Row) => `${wordsIn(row.cells.flat()).replace(/\d+/g, '#').toLowerCase().trim()}@${Math.round(row.top / 6)}`
  const seen = new Map<string, number>()
  for (const row of all) seen.set(key(row), (seen.get(key(row)) ?? 0) + 1)
  return { body, own: page => page.rows.filter(row => {
    const edge = row.top < page.height * 0.1 || row.bottom > page.height * 0.9
    return !(edge && row.size < body * 1.3 && (/^[-–\s]*\d{1,4}[-–\s]*$/.test(wordsIn(row.cells.flat())) || (pages.length > 2 && (seen.get(key(row)) ?? 0) > Math.max(2, pages.length * 0.4))))
  }) }
}

export async function pdfAsWord(file: File, onStep?: (step: string) => void): Promise<Uint8Array> {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pdf = await task.promise
  try {
    const pages: { rows: Row[]; pictures: { top: number; block: Block }[]; width: number; height: number }[] = []
    for (let n = 1; n <= pdf.numPages; n++) {
      onStep?.(`Reading page ${n} of ${pdf.numPages}…`)
      const page = await pdf.getPage(n)
      pages.push({ rows: await rowsOf(page, n), pictures: await pictureBlocks(pdf, n).catch(() => []), width: page.view[2] - page.view[0], height: page.view[3] - page.view[1] })
      page.cleanup()
    }
    const { body, own } = bodyOf(pages)
    const blocks: Block[] = []
    for (const page of pages) {
      const rows = own(page)
      const side = Math.min(...rows.map(row => row.x), page.width / 3)
      const here = blocksOf(rows, body, page.width, side)
      // Each picture before the first words that stand under it.
      for (const picture of page.pictures) { const at = here.findIndex(one => one.block.kind !== 'picture' && one.top >= picture.top); here.splice(at < 0 ? here.length : at, 0, picture) }
      for (const [i, { block }] of here.entries()) {
        // A paragraph carried over from the page before goes on.
        const before = blocks.at(-1)
        if (!i && before?.kind === 'text' && block.kind === 'text' && !before.heading && !block.heading && !block.list && !before.centred && !block.centred && !/[.!?:"”]\s*$/.test(wordsIn(before.pieces)) && /^\s*\p{Ll}/u.test(wordsIn(block.pieces))) {
          const end = before.pieces.at(-1)!
          if (/\p{L}-$/u.test(end.text)) end.text = end.text.slice(0, -1); else end.text += ' '
          before.pieces.push(...block.pieces)
        } else blocks.push(block)
      }
    }
    onStep?.('Writing the Word document…')
    const D = await import('docx')
    const { width, height } = pages[0]
    const margin = 1080, room = width * 20 - margin * 2
    const half = (n: number) => Math.max(12, Math.round(n * 2))
    const line = { style: D.BorderStyle.SINGLE, size: 4, color: 'BFBFBF' }
    // Letters a Word file may not hold.
    const plain = (text: string) => text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '') // eslint-disable-line no-control-regex
    const children = blocks.map(block => {
      if (block.kind === 'picture') { const fit = Math.min(1, room / 20 / block.w); return new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 120, after: 120 }, children: [new D.ImageRun({ type: 'png', data: block.bytes, transformation: { width: Math.round(block.w * fit * 96 / 72), height: Math.round(block.h * fit * 96 / 72) } })] }) }
      if (block.kind === 'table') return new D.Table({ width: { size: Math.round(room), type: D.WidthType.DXA }, columnWidths: block.rows[0].map(() => Math.round(room / block.rows[0].length)), borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
        rows: block.rows.map(cells => new D.TableRow({ children: cells.map(cell => new D.TableCell({ margins: { left: 80, right: 80, top: 40, bottom: 40 }, children: [new D.Paragraph({ children: [new D.TextRun({ text: plain(cell), size: half(body) })] })] })) })) })
      let pieces = block.pieces
      if (block.list === 'dot') pieces = pieces.map((p, i) => i ? p : { ...p, text: p.text.replace(DOT, '') })
      return new D.Paragraph({
        heading: block.heading ? [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3][block.heading - 1] : undefined,
        alignment: block.centred ? D.AlignmentType.CENTER : undefined, bullet: block.list === 'dot' ? { level: 0 } : undefined, indent: block.list === 'number' ? { left: 360, hanging: 360 } : undefined,
        spacing: { before: block.heading ? 240 : 0, after: block.list ? 60 : 140 },
        children: pieces.filter(p => p.text).map(p => new D.TextRun({ text: plain(p.text), bold: p.bold || (block.heading ? true : undefined), italics: p.italic || undefined, size: half(block.size), color: block.heading ? '000000' : undefined })),
      })
    })
    // Word needs a paragraph between two tables, or they become one.
    const spaced = children.flatMap(child => child instanceof D.Table ? [child, new D.Paragraph({ spacing: { after: 60 }, children: [] })] : [child])
    const doc = new D.Document({ sections: [{ properties: { page: { size: { width: Math.round(width * 20), height: Math.round(height * 20) }, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, children: spaced }] })
    return new Uint8Array(await (await D.Packer.toBlob(doc)).arrayBuffer())
  } finally { void task.destroy() }
}

// The words of every page, read once, for what only wants its tables or its headings.
async function everyPage(file: File, onStep?: (step: string) => void) {
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise, pages: { rows: Row[]; width: number; height: number }[] = []
    for (let n = 1; n <= pdf.numPages; n++) {
      onStep?.(`Reading page ${n} of ${pdf.numPages}…`)
      const page = await pdf.getPage(n)
      pages.push({ rows: await rowsOf(page, n), width: page.view[2] - page.view[0], height: page.view[3] - page.view[1] })
      page.cleanup()
    }
    return pages
  } finally { void task.destroy() }
}

// Its tables, page by page (lib/pdfTables.ts): and whether each is the first or the last thing on its page.
export async function pdfTableRows(file: File, onStep?: (step: string) => void) {
  const pages = await everyPage(file, onStep), { body, own } = bodyOf(pages)
  return pages.map((page, i) => {
    const rows = own(page), blocks = blocksOf(rows, body, page.width, Math.min(...rows.map(row => row.x), page.width / 3))
    return { page: i + 1, tables: blocks.flatMap(({ block }, n) => block.kind === 'table' ? [{ rows: block.rows, first: n === 0, last: n === blocks.length - 1 }] : []) }
  })
}

// Its headings, in order, with their page and the size they are written in (lib/pdfContents.ts). One over two lines is one.
export async function pdfHeadings(file: File, onStep?: (step: string) => void): Promise<{ text: string; page: number; size: number }[]> {
  const pages = await everyPage(file, onStep), { body, own } = bodyOf(pages)
  return pages.flatMap((page, i) => {
    const rows = own(page)
    return blocksOf(rows, body, page.width, Math.min(...rows.map(row => row.x), page.width / 3)).flatMap(({ block }) => {
      const text = block.kind === 'text' ? wordsIn(block.pieces).replace(/\s+/g, ' ').trim() : ''
      return block.kind === 'text' && block.heading && /\p{L}/u.test(text) ? [{ text, page: i + 1, size: Math.round(block.size) }] : []
    })
  })
}
