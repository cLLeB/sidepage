import { openTable } from './tables'

// Two versions of a spreadsheet compared cell by cell, as Microsoft's Spreadsheet Compare and xlCompare show them: rows put
// in and taken out found as such, so that one new row does not make every row under it look changed.
export type SheetRow = { how: 'same' | 'gone' | 'new' | 'changed'; left?: number; right?: number; cells: { was: string; now: string }[] }
export type SheetDiff = { name: string; how: 'both' | 'gone' | 'new'; rows: SheetRow[]; changed: number; gone: number; added: number }

async function grids(file: File): Promise<Map<string, string[][]>> {
  const { XLSX, book, text } = await openTable(file)
  return new Map(book.SheetNames.map((name: string) => {
    const sheet = book.Sheets[name], ref = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:A1')
    const rows = Array.from({ length: ref.e.r + 1 }, (_, r) => Array.from({ length: ref.e.c + 1 }, (_, c) => { const cell = sheet[XLSX.utils.encode_cell({ r, c })]; return cell ? String(cell.w ?? cell.v ?? '') : '' }))
    while (rows.length && rows.at(-1)!.every(cell => !cell)) rows.pop()
    // A table saved as text has one sheet, named by the program: it is held against the first sheet of the other.
    return [text ? '' : name, rows]
  }))
}

export async function compareSheets(older: File, newer: File): Promise<SheetDiff[]> {
  const { diffArrays } = await import('diff')
  let a = await grids(older), b = await grids(newer)
  // Tables of one sheet each are compared whatever the sheets are called.
  if (a.size === 1 && b.size === 1) { const name = [...b.keys()][0] || [...a.keys()][0] || newer.name; a = new Map([[name, [...a.values()][0]]]); b = new Map([[name, [...b.values()][0]]]) }
  return [...new Set([...b.keys(), ...a.keys()])].map(name => {
    const was = a.get(name) ?? [], now = b.get(name) ?? []
    const wide = Math.max(1, ...was.map(row => row.length), ...now.map(row => row.length))
    const pair = (l?: string[], r?: string[]) => Array.from({ length: wide }, (_, c) => ({ was: l?.[c] ?? '', now: r?.[c] ?? '' }))
    const key = (row: string[]) => JSON.stringify(Array.from({ length: wide }, (_, c) => row[c] ?? ''))
    const rows: SheetRow[] = []
    let l = 0, r = 0
    const parts = diffArrays(was.map(key), now.map(key))
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      if (!part.added && !part.removed) { for (let k = 0; k < part.value.length; k++) rows.push({ how: 'same', left: ++l, right: ++r, cells: pair(was[l - 1], now[r - 1]) }); continue }
      const other = parts[i + 1]
      const gone = part.removed ? part.value.length : other?.removed ? other.value.length : 0
      const added = part.added ? part.value.length : other?.added ? other.value.length : 0
      if (gone && added) i++
      // A row taken out and one put in are the same row changed when they agree in half their filled cells, or in the first.
      const like = (x: string[], y: string[]) => { let same = 0, filled = 0; for (let c = 0; c < wide; c++) if (x[c] || y[c]) { filled++; if ((x[c] ?? '') === (y[c] ?? '')) same++ } return !!x[0] && x[0] === y[0] ? 1 : filled ? same / filled : 0 }
      let from = 0
      for (let k = 0; k < gone; k++) {
        const row = was[l + k]
        let at = -1
        for (let n = from; n < Math.min(added, from + 200); n++) if (like(row, now[r + n]) >= 0.5) { at = n; break }
        if (at < 0) { rows.push({ how: 'gone', left: l + k + 1, cells: pair(row) }); continue }
        for (; from < at; from++) rows.push({ how: 'new', right: r + from + 1, cells: pair(undefined, now[r + from]) })
        rows.push({ how: 'changed', left: l + k + 1, right: r + at + 1, cells: pair(row, now[r + at]) })
        from = at + 1
      }
      for (; from < added; from++) rows.push({ how: 'new', right: r + from + 1, cells: pair(undefined, now[r + from]) })
      l += gone; r += added
    }
    return { name, how: !a.has(name) ? 'new' : !b.has(name) ? 'gone' : 'both', rows, changed: rows.reduce((n, row) => n + (row.how === 'changed' ? row.cells.filter(c => c.was !== c.now).length : 0), 0), gone: rows.filter(row => row.how === 'gone').length, added: rows.filter(row => row.how === 'new').length }
  })
}
