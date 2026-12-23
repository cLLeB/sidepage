// What a text editor does to whole lines (Notepad++'s Line Operations, VS Code's Sort Lines, Sublime's Permute): put
// in order, turned round, repeats and empty ones taken out, ends tidied; and the case of letters changed.
export const LINE_JOBS = [
  { id: 'sort', name: 'Sort A to Z', hint: 'Numbers in the text count as numbers: file 2 comes before file 10' },
  { id: 'sort-down', name: 'Sort Z to A', hint: 'The other way round' },
  { id: 'turn', name: 'Last first', hint: 'The order of the lines turned round' },
  { id: 'repeats', name: 'Remove repeats', hint: 'Keeps the first of every line that comes more than once' },
  { id: 'empty', name: 'Remove empty lines', hint: 'And those of spaces alone' },
  { id: 'ends', name: 'Trim ends', hint: 'Spaces and tabs at the ends of lines' },
  { id: 'upper', name: 'UPPER CASE', hint: '' },
  { id: 'lower', name: 'lower case', hint: '' },
  { id: 'title', name: 'Title Case', hint: '' },
] as const
export type LineJob = typeof LINE_JOBS[number]['id']

export function changeLines(text: string, job: LineJob): string {
  if (job === 'upper') return text.toLocaleUpperCase()
  if (job === 'lower') return text.toLocaleLowerCase()
  if (job === 'title') return text.toLocaleLowerCase().replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase())
  // The line break at the very end is not a line of its own: it stays where it is.
  const last = text.endsWith('\n') ? '\n' : ''
  let lines = (last ? text.slice(0, -1) : text).split('\n')
  if (job === 'sort' || job === 'sort-down') {
    const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'variant' }).compare
    lines.sort(job === 'sort' ? order : (a, b) => order(b, a))
  } else if (job === 'turn') lines.reverse()
  else if (job === 'repeats') lines = [...new Set(lines)]
  else if (job === 'empty') lines = lines.filter(line => line.trim())
  else lines = lines.map(line => line.replace(/[ \t]+$/, ''))
  return lines.join('\n') + (lines.length ? last : '')
}
