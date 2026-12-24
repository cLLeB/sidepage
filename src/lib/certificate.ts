import { fill } from './labels'
import { sizeFor, write, type Draw } from './print'

// A certificate for everyone on a list, as Canva's bulk create makes them: a border drawn here, or a design of one's own behind.
export type Certificate = { look: 'frame' | 'band' | 'plain'; colour: string; title: string; before: string; after: string; date: string; signs: string }
export type Person = { name: string; row: Record<string, string> }
export function certificateDraw([W, H]: [number, number], c: Certificate, people: Person[], ground: HTMLCanvasElement | null): Draw {
  return (ctx, page) => {
    const person = people[page] ?? { name: '…', row: {} }, said = (text: string) => fill(text, { Name: person.name, ...person.row }), wide = W - 640, x = 320
    if (ground) { const scale = Math.max(W / ground.width, H / ground.height), w = ground.width * scale, h = ground.height * scale; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(ground, (W - w) / 2, (H - h) / 2, w, h) }
    else if (c.look === 'frame') {
      ctx.strokeStyle = c.colour
      for (const [at, thick] of [[80, 26], [122, 5]]) { ctx.lineWidth = thick; ctx.strokeRect(at, at, W - 2 * at, H - 2 * at) }
      // A small turned square in each corner.
      ctx.fillStyle = c.colour
      for (const [cx, cy] of [[122, 122], [W - 122, 122], [122, H - 122], [W - 122, H - 122]]) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(-34, -34, 68, 68); ctx.fillStyle = c.colour; ctx.fillRect(-24, -24, 48, 48); ctx.restore() }
    } else if (c.look === 'band') { ctx.fillStyle = c.colour; ctx.fillRect(0, 0, W, 90); ctx.fillRect(0, H - 90, W, 90); ctx.globalAlpha = 0.35; ctx.fillRect(0, 104, W, 12); ctx.fillRect(0, H - 116, W, 12); ctx.globalAlpha = 1 }
    const title = said(c.title), titleSize = sizeFor(ctx, title, wide, 130, 750), nameSize = sizeFor(ctx, person.name, wide - 100, 150, 700)
    let y = write(ctx, title, x, H * 0.17, wide, { size: titleSize, weight: 750, align: 'center', colour: ground ? undefined : c.colour }) + H * 0.05
    if (c.before.trim()) y = write(ctx, said(c.before), x, y, wide, { size: 52, align: 'center' }) + 30
    y = write(ctx, person.name, x, y, wide, { size: nameSize, weight: 700, align: 'center' })
    ctx.strokeStyle = '#9aa1ad'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W / 2 - 520, y + 6); ctx.lineTo(W / 2 + 520, y + 6); ctx.stroke()
    if (c.after.trim()) write(ctx, said(c.after), x, y + 50, wide, { size: 52, align: 'center' })
    const foot = H - 330, feet = [c.date.trim(), ...c.signs.split(/[\n;]/).map(s => s.trim())].filter(Boolean).slice(0, 4), room = wide / Math.max(1, feet.length)
    feet.forEach((text, i) => { const left = x + i * room + 40, day = !!c.date.trim() && !i; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(left, foot + 60); ctx.lineTo(left + room - 80, foot + 60); ctx.stroke(); write(ctx, said(text), left, day ? foot - 8 : foot + 72, room - 80, { size: sizeFor(ctx, text, room - 80, 42), align: 'center' }) })
  }
}
