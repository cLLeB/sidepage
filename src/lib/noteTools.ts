// Small things done to the words chosen in a note (or to the paragraph the cursor is in): each takes the lines and gives
// them back changed.
export type TextTool = { name: string; about: string; run(lines: string[]): string[] }
const each = (change: (line: string) => string) => (lines: string[]) => lines.map(change)
const small = new Set('a an the and but or nor for of in on at to by up as is if le la les un une des de du et ou à au aux en'.split(' '))
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const ones = (text: string) => text.trim().split(/\s+/)
const shuffled = <T,>(list: T[]) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] } return out }
const capital = (text: string) => text.replace(/^(\P{L}*)(\p{L})/u, (_, before: string, letter: string) => before + letter.toUpperCase())

export const TEXT_TOOLS: Record<string, TextTool[]> = {
  'Capitals': [
    { name: 'UPPER CASE', about: 'Every letter a capital', run: each(line => line.toUpperCase()) },
    { name: 'lower case', about: 'No capitals at all', run: each(line => line.toLowerCase()) },
    { name: 'Sentence case', about: 'A capital at the start of each sentence', run: each(line => line.toLowerCase().replace(/(^\P{L}*|[.!?…]\s+)(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())) },
    { name: 'Title Case', about: 'A capital on each word that carries weight', run: each(line => line.split(' ').map((word, i) => i && small.has(word.toLowerCase()) ? word.toLowerCase() : capital(word.toLowerCase())).join(' ')) },
  ],
  'Lines': [
    { name: 'Sort A to Z', about: 'Lines in alphabetical order, numbers in theirs', run: lines => [...lines].sort(order.compare) },
    { name: 'Sort Z to A', about: 'The other way round', run: lines => [...lines].sort((a, b) => order.compare(b, a)) },
    { name: 'Shortest first', about: 'Lines by how long they are', run: lines => [...lines].sort((a, b) => a.length - b.length) },
    { name: 'Turn upside down', about: 'The last line first', run: lines => [...lines].reverse() },
    { name: 'Shuffle', about: 'Lines in a random order', run: shuffled },
    { name: 'Take out repeats', about: 'Each line once', run: lines => { const seen = new Set<string>(); return lines.filter(line => { const key = line.trim().toLowerCase(); if (key && seen.has(key)) return false; seen.add(key); return true }) } },
    { name: 'Take out empty lines', about: 'Only lines with something on them', run: lines => lines.filter(line => line.trim()) },
    { name: 'Number the lines', about: '1, 2, 3 before each', run: lines => lines.map((line, i) => `${i + 1}. ${line.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '')}`) },
    { name: 'Take off the numbers', about: 'And any dots or dashes before a line', run: each(line => line.replace(/^\s*(?:\d+[.)]|[-*•–])\s+/, '')) },
  ],
  'Shape': [
    { name: 'Join into one line', about: 'Mends text copied from a PDF, split words too', run: lines => [lines.join('\n').replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()] },
    { name: 'One sentence a line', about: 'Each sentence on a line of its own', run: lines => lines.join(' ').split(/(?<=[.!?…])\s+(?=[\p{Lu}«“"'(])/u).map(line => line.trim()).filter(Boolean) },
    { name: 'Split at commas', about: 'A list written in one line, one thing a line', run: lines => lines.flatMap(line => line.split(/\s*[,;]\s*/)).filter(Boolean) },
    { name: 'Join with commas', about: 'Lines into one, commas between', run: lines => [lines.map(line => line.trim()).filter(Boolean).join(', ')] },
    { name: 'One word a line', about: 'Every word on a line of its own', run: lines => ones(lines.join(' ')) },
  ],
  'Tidy': [
    { name: 'Tidy the spaces', about: 'No double spaces, none before a comma or a full stop', run: each(line => line.replace(/[ \t\u00a0]{2,}/g, ' ').replace(/ +([,.])/g, '$1').trim()) },
    { name: 'Curly quotes', about: 'Straight quotes and three dots set as a book sets them', run: each(line => line.replace(/(^|[\s([{])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{])'/g, '$1‘').replace(/'/g, '’').replace(/\.\.\./g, '…')) },
    { name: 'Straight quotes', about: 'Curly quotes made plain, for code', run: each(line => line.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')) },
    { name: 'Take off accents', about: 'é to e, ç to c', run: each(line => line.normalize('NFD').replace(/\p{M}/gu, '')) },
    { name: 'Take out links', about: 'Web addresses removed', run: each(line => line.replace(/https?:\/\/\S+/g, '').replace(/\s{2,}/g, ' ').trim()) },
    { name: 'Keep only the links', about: 'Every web address in the text', run: lines => lines.join(' ').match(/https?:\/\/[^\s)>\]]+/g) ?? [] },
    { name: 'Keep only the email addresses', about: 'Every address in the text', run: lines => lines.join(' ').match(/[\w.+-]+@[\w-]+\.[\w.-]+\w/g) ?? [] },
    { name: 'Add up the numbers', about: 'The numbers in the text, and what they come to', run: lines => {
      const found = (lines.join(' ').match(/-?\d+(?:[.,]\d+)?/g) ?? []).map(number => Number(number.replace(',', '.')))
      return found.length ? [...lines, `= ${Math.round(found.reduce((a, b) => a + b, 0) * 1e6) / 1e6}`] : lines
    } },
  ],
}

// What a text is like: how long it takes to read and to say, and the words that come back most.
const PLAIN = new Set('the and that this with from have has had was were are for not but you your his her its our their they them then than there which what when who will would can could should into over about also more some such only been being very just like les des une est dans que qui pour par sur avec pas plus son ses cette sont ont mais nous vous ils elles leur aux'.split(' '))
export function textStats(text: string) {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []
  const sentences = text.split(/[.!?…]+(?:\s|$)/).filter(part => /\p{L}/u.test(part)).length
  const count = new Map<string, number>()
  for (const word of words) { const key = word.toLowerCase(); if (key.length > 3 && !PLAIN.has(key) && !/^\d/.test(key)) count.set(key, (count.get(key) ?? 0) + 1) }
  return {
    words: words.length, letters: [...text.replace(/\s/g, '')].length, all: [...text].length, sentences,
    paragraphs: text.split(/\n{2,}/).filter(part => part.trim()).length,
    read: Math.max(1, Math.round(words.length / 230)), speak: Math.max(1, Math.round(words.length / 140)),
    often: [...count].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8),
    different: words.length ? Math.round(new Set(words.map(word => word.toLowerCase())).size / words.length * 100) : 0,
  }
}
