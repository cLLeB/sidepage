type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
type Cell = Any

// A sheet tidied up as Excel's Data tab and OpenRefine do it: repeated and empty rows taken out, spaces trimmed, numbers
// written as words made numbers, gaps filled from above, a column split at a comma, rows turned into columns. Each gives a
// new sheet, so the one before can be put back.
export type Tidy = 'repeats' | 'empty' | 'spaces' | 'numbers' | 'fill' | 'split' | 'turn'
const written = (cell: Cell) => cell ? String(cell.w ?? (cell.v instanceof Date ? cell.v.toISOString() : cell.v) ?? '') : ''
const empty = (cell: Cell) => !cell || (!cell.f && written(cell).trim() === '')
const NUMBER = /^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?%?$/

export function tidySheet(XLSX: Any, sheet: Any, how: Tidy, column = 0, at = ','): { sheet: Any; changed: number } {
  const ref = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:A1'), wide = ref.e.c + 1
  let grid: Cell[][] = Array.from({ length: ref.e.r + 1 }, (_, r) => Array.from({ length: wide }, (_, c) => sheet[XLSX.utils.encode_cell({ r, c })]))
  let changed = 0, moved = false
  const word = (cell: Cell, text: string): Cell => { changed++; const next = { ...cell, t: 's', v: text }; delete next.w; delete next.r; delete next.h; return next }
  if (how === 'spaces') grid = grid.map(row => row.map(cell => { if (cell?.t !== 's' || cell.f) return cell; const text = String(cell.v).replace(/[\u00a0\s]+/g, m => m.includes('\n') ? '\n' : ' ').trim(); return text === cell.v ? cell : word(cell, text) }))
  else if (how === 'numbers') grid = grid.map(row => row.map(cell => {
    const text = cell?.t === 's' && !cell.f ? String(cell.v).replace(/[\s\u00a0\u202f$€£¥']/g, '') : ''
    // A long run of figures, or one that begins with a nought, is a telephone or a card number, not an amount.
    if (!text || !/\d/.test(text) || !NUMBER.test(text) || /^0\d/.test(text) || text.replace(/\D/g, '').length > 15) return cell
    changed++
    const percent = text.endsWith('%'), next = { ...cell, t: 'n', v: Number(text.replace(/[,%]/g, '')) / (percent ? 100 : 1) }
    if (percent) next.z = text.includes('.') ? '0.00%' : '0%'; else delete next.z
    delete next.w; delete next.r; delete next.h
    return next
  }))
  else if (how === 'fill') { for (let r = 2; r < grid.length; r++) if (empty(grid[r][column]) && !empty(grid[r - 1][column]) && grid[r].some(cell => !empty(cell))) { const above = grid[r - 1][column]; grid[r][column] = { ...above }; delete grid[r][column].f; changed++ } }
  else if (how === 'repeats') { const seen = new Set<string>(); const kept = grid.filter(row => { if (row.every(empty)) return true; const key = JSON.stringify(row.map(cell => written(cell).trim())); if (seen.has(key)) return false; seen.add(key); return true }); changed = grid.length - kept.length; grid = kept; moved = changed > 0 }
  else if (how === 'empty') {
    const rows = grid.filter(row => !row.every(empty)), columns = Array.from({ length: wide }, (_, c) => c).filter(c => rows.some(row => !empty(row[c])))
    changed = grid.length - rows.length + wide - columns.length
    grid = rows.map(row => columns.map(c => row[c])); moved = changed > 0
  } else if (how === 'split') {
    const parts = grid.map(row => empty(row[column]) ? [] : written(row[column]).split(at === ' ' ? /\s+/ : at).map(part => part.trim()))
    const most = Math.max(1, ...parts.map(p => p.length))
    if (most > 1) {
      // The names of the columns (a first row with nothing to split) keep their place: the new columns are numbered after it.
      grid = grid.map((row, r) => [...row.slice(0, column), ...Array.from({ length: most }, (_, i) => r === 0 && parts[0].length === 1 && i > 0 ? { t: 's', v: `${parts[0][0]} ${i + 1}` } : parts[r].length > 1 ? parts[r][i] ? { t: 's', v: parts[r][i] } : undefined : i ? undefined : row[column]), ...row.slice(column + 1)])
      changed = parts.filter(p => p.length > 1).length; moved = true
    }
  } else { grid = Array.from({ length: wide }, (_, c) => grid.map(row => row[c])); changed = 1; moved = true }
  if (!changed) return { sheet, changed }
  const next: Any = {}
  // A formula names cells by their place: once those have moved, its answer is kept and not the formula.
  grid.forEach((row, r) => row.forEach((cell, c) => { if (!cell) return; const held = { ...cell }; if (moved) { delete held.f; delete held.F } next[XLSX.utils.encode_cell({ r, c })] = held }))
  next['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, grid.length - 1), c: Math.max(0, Math.max(1, ...grid.map(row => row.length)) - 1) } })
  if (!moved) for (const key of Object.keys(sheet)) if (key[0] === '!' && key !== '!ref') next[key] = sheet[key]
  return { sheet: next, changed }
}
