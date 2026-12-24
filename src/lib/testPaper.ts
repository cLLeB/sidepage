import { shuffled } from './chance'
import { highOf, sizeOf, write, type Draw, type Paper } from './print'
import { t } from './language'

// A test on paper made from questions and their answers, as Quizlet's printed tests: written answers, a choice of four, or two
// columns to match, in several versions, with the answers on a page of their own.
export type Pair = { ask: string; answer: string }
export type Test = { title: string; how: 'write' | 'choose' | 'match'; many: number; versions: number; turned: boolean; answers: boolean }
const plain = (text: string) => text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`|\$/g, '').replace(/\s+/g, ' ').trim()
export const pairLine = (pair: Pair) => `${plain(pair.ask)} = ${plain(pair.answer)}`
// "Question = answer", one on each line; a tab, as a list copied from Quizlet or a spreadsheet has, will do as well.
export const readPairs = (text: string): Pair[] => text.split('\n').flatMap(line => { const at = line.includes('\t') ? line.indexOf('\t') : line.lastIndexOf(' = '); if (at < 1) return []; const ask = line.slice(0, at).trim(), answer = line.slice(at + (line.includes('\t') ? 1 : 3)).trim(); return ask && answer ? [{ ask, answer }] : [] })

type Asked = { ask: string; answer: string; choices: string[]; right: number }
export function makeVersions(pairs: Pair[], test: Test): Asked[][] {
  const all = test.turned ? pairs.map(p => ({ ask: p.answer, answer: p.ask })) : pairs, chosen = shuffled(all).slice(0, Math.max(1, test.many))
  return Array.from({ length: Math.min(6, Math.max(1, test.versions)) }, () => {
    if (test.how === 'match') {
      // Ten at a time, so that a match is on the same page as its question.
      const mixed = shuffled(chosen), out: Asked[] = []
      for (let i = 0; i < mixed.length; i += 10) { const part = mixed.slice(i, i + 10), choices = shuffled(part.map(p => p.answer)), left = new Set(choices.map((_, n) => n)); for (const p of part) { const right = [...left].find(n => choices[n] === p.answer)!; left.delete(right); out.push({ ...p, choices, right }) } }
      return out
    }
    return shuffled(chosen).map(pair => { const others = shuffled([...new Set(all.map(p => p.answer).filter(a => a.toLowerCase() !== pair.answer.toLowerCase()))]).slice(0, 3), choices = shuffled([pair.answer, ...others]); return { ...pair, choices, right: choices.indexOf(pair.answer) } })
  })
}
const LETTERS = 'ABCDEFGHIJ', letter = (i: number) => LETTERS[i] ?? '?'
export function testPages(paper: Paper, test: Test, versions: Asked[][]): { size: [number, number]; count: number; draw: Draw } {
  const size = sizeOf(paper), [W, H] = size, left = 160, wide = W - 320, foot = H - 180, probe = document.createElement('canvas').getContext('2d')!, body = { size: 42 }, inset = 85
  // Every page is a list of things to draw at their heights.
  const pages: ((ctx: CanvasRenderingContext2D) => void)[][] = [], name = (v: number) => versions.length > 1 ? ` ${letter(v)}` : ''
  versions.forEach((asked, v) => {
    let y = 0
    const turn = (first: boolean) => { const at = first ? 460 : 170; pages.push([ctx => { if (first) { write(ctx, `${test.title.trim() || t('Test')}${name(v)}`, left, 130, wide, { size: 70, weight: 720 }); write(ctx, `${t('Name')} ____________________________`, left, 290, wide * 0.6, { size: 40 }); write(ctx, `${t('Date')} ______________`, left, 290, wide, { size: 40, align: 'right' }) } }]); y = at }
    turn(true)
    const block = (high: number, draw: (ctx: CanvasRenderingContext2D, y: number) => void) => { if (y + high > foot && y > 500) turn(false); const at = y; pages.at(-1)!.push(ctx => draw(ctx, at)); y += high }
    if (test.how === 'match') for (let i = 0; i < asked.length; i += 10) {
      const part = asked.slice(i, i + 10), col = wide / 2 - 50, highs = part.map((q, n) => Math.max(highOf(probe, q.ask, col - 190, body), highOf(probe, q.choices[n], col - 70, body)) + 34)
      block(highs.reduce((a, b) => a + b, 60), (ctx, at) => part.forEach((q, n) => { write(ctx, `${i + n + 1}.`, left, at, inset, body); write(ctx, '____', left + inset, at, 110, body); write(ctx, q.ask, left + inset + 115, at, col - 190, body); write(ctx, `${letter(n)}.`, left + wide / 2 + 50, at, 60, { ...body, weight: 600 }); write(ctx, q.choices[n], left + wide / 2 + 115, at, col - 70, body); at += highs[n] }))
    } else asked.forEach((q, i) => {
      const own = highOf(probe, q.ask, wide - inset, body)
      if (test.how === 'choose') {
        // Short ones two beside each other.
        const half = (wide - inset) / 2, two = q.choices.every(c => highOf(probe, c, half - 90, body) < 60), highs = q.choices.map(c => highOf(probe, c, (two ? half : wide - inset) - 90, body) + 10), high = two ? Math.ceil(q.choices.length / 2) * 67 : highs.reduce((a, b) => a + b, 0)
        block(own + 16 + high + 44, (ctx, at) => { write(ctx, `${i + 1}.`, left, at, inset, { ...body, weight: 650 }); let to = write(ctx, q.ask, left + inset, at, wide - inset, body) + 16; q.choices.forEach((c, n) => { const x = left + inset + (two && n % 2 ? half : 0), cy = two ? to + Math.floor(n / 2) * 67 : to; write(ctx, `${letter(n)}.`, x, cy, 60, { ...body, weight: 600 }); write(ctx, c, x + 70, cy, (two ? half : wide - inset) - 90, body); if (!two) to += highs[n] }) })
      } else {
        // Room to write in, as long as the answer.
        const rows = Math.min(5, Math.max(1, Math.ceil(q.answer.length / 45)))
        block(own + rows * 90 + 50, (ctx, at) => { write(ctx, `${i + 1}.`, left, at, inset, { ...body, weight: 650 }); const to = write(ctx, q.ask, left + inset, at, wide - inset, body); ctx.strokeStyle = '#aab1bd'; ctx.lineWidth = 2.5; for (let r = 1; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(left + inset, to + r * 90); ctx.lineTo(left + wide, to + r * 90); ctx.stroke() } })
      }
    })
  })
  if (test.answers) {
    let y = 0
    const turn = () => { pages.push([ctx => { write(ctx, t('Answers'), left, 130, wide, { size: 60, weight: 720 }) }]); y = 270 }
    turn()
    versions.forEach((asked, v) => {
      const lines = [...(versions.length > 1 ? [`**${name(v).trim()}`] : []), ...asked.map((q, i) => `${i + 1}. ${test.how === 'write' ? '' : `${letter(q.right)}. `}${q.answer}`)]
      for (const line of lines) { const head = line.startsWith('**'), text = head ? line.slice(2) : line, look = { size: head ? 46 : 36, weight: head ? 700 : 400 }, high = highOf(probe, text, wide, look) + 8; if (y + high > foot) turn(); const at = y; pages.at(-1)!.push(ctx => { write(ctx, text, left, at, wide, look) }); y += high }
      y += 40
    })
  }
  return { size, count: pages.length, draw: (ctx, page) => { for (const put of pages[page] ?? []) put(ctx) } }
}
