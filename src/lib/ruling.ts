import { INK, write, type Draw } from './print'

// Paper to write on, printed at home: the rulings of any stationer's shop, as Incompetech's graph paper and Printable Paper.
export type Ruling = 'lines' | 'squares' | 'dots' | 'graph' | 'iso' | 'writing' | 'music' | 'cornell' | 'tasks'
export type PaperLook = { ruling: Ruling; gap: number; colour: string; margin: boolean; heading: string }
export const GAPS: Record<Ruling, number> = { lines: 8, squares: 5, dots: 5, graph: 10, iso: 5, writing: 8, music: 2, cornell: 8, tasks: 9 }

export function paperDraw([W, H]: [number, number], { ruling, gap, colour, margin, heading }: PaperLook): Draw {
  return ctx => {
    const step = Math.max(10, gap * 10), left = 120, right = W - 120, foot = H - 130
    let top = 130
    ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineCap = 'butt'
    const line = (x1: number, y1: number, x2: number, y2: number, thick = 2) => { ctx.lineWidth = thick; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke() }
    if (heading.trim()) { top = write(ctx, heading.trim(), left, 90, right - left, { size: 52, weight: 650, colour: INK }) + 30; ctx.fillStyle = colour }
    // As many whole squares as fit, in the middle of the sheet.
    const whole = (each: number) => { const nx = Math.floor((right - left) / each), ny = Math.floor((foot - top) / each); return { nx, ny, x: (W - nx * each) / 2, y: top } }
    if (ruling === 'lines') {
      for (let y = top + step; y <= foot; y += step) line(margin ? 0 : left, y, margin ? W : right, y)
      if (margin) { ctx.strokeStyle = '#e59a9a'; line(320, 0, 320, H, 3) }
    } else if (ruling === 'squares') {
      const { nx, ny, x, y } = whole(step)
      for (let i = 0; i <= nx; i++) line(x + i * step, y, x + i * step, y + ny * step)
      for (let i = 0; i <= ny; i++) line(x, y + i * step, x + nx * step, y + i * step)
    } else if (ruling === 'graph') {
      // Ten small ones in each large one, every fifth a little darker.
      const { nx, ny, x, y } = whole(step), small = step / 10, thick = (i: number) => i % 10 ? i % 5 ? 0.8 : 1.6 : 3.2
      for (let i = 0; i <= nx * 10; i++) line(x + i * small, y, x + i * small, y + ny * step, thick(i))
      for (let i = 0; i <= ny * 10; i++) line(x, y + i * small, x + nx * step, y + i * small, thick(i))
    } else if (ruling === 'dots') {
      const { nx, ny, x, y } = whole(step)
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { ctx.beginPath(); ctx.arc(x + i * step, y + j * step, 2.6, 0, 7); ctx.fill() }
    } else if (ruling === 'iso') {
      // Triangles: upright lines, and lines at 30 degrees each way.
      const w = step * Math.sqrt(3) / 2, nx = Math.floor((right - left) / w), x = (W - nx * w) / 2, end = x + nx * w, rise = (end - x) / Math.sqrt(3), ny = Math.floor((foot - top) / step), bottom = top + ny * step
      ctx.save(); ctx.beginPath(); ctx.rect(x - 1, top - 1, end - x + 2, bottom - top + 2); ctx.clip()
      for (let i = 0; i <= nx; i++) line(x + i * w, top, x + i * w, bottom, 1.4)
      for (let y = top - Math.ceil(rise / step) * step; y <= bottom + rise; y += step) { line(x, y, end, y + rise, 1.4); line(x, y, end, y - rise, 1.4) }
      ctx.restore()
    } else if (ruling === 'writing') {
      // For learning to write: a line to stand on, one the tall letters reach, and a broken one between for the small ones.
      for (let y = top; y + step * 2 <= foot; y += step * 3.1) {
        line(left, y, right, y, 2); line(left, y + step * 2, right, y + step * 2, 3.4)
        ctx.setLineDash([18, 14]); line(left, y + step, right, y + step, 2); ctx.setLineDash([])
      }
    } else if (ruling === 'music') {
      const staff = step * 4, room = staff + Math.max(step * 4.5, 90)
      for (let y = top; y + staff <= foot; y += room) for (let i = 0; i < 5; i++) line(left, y + i * step, right, y + i * step, 2)
    } else if (ruling === 'cornell') {
      // Cues on the left, notes on the right, what it comes to at the foot.
      const cue = left + 520, sum = foot - 480
      for (let y = top + step; y < sum - step / 2; y += step) line(cue + 30, y, right, y)
      line(cue, top, cue, sum, 4); line(left, sum, right, sum, 4); line(left, top, right, top, 4)
    } else {
      for (let y = top + step; y <= foot; y += step) { ctx.lineWidth = 3; ctx.strokeRect(left, y - 48, 40, 40); line(left + 65, y, right, y) }
    }
  }
}
