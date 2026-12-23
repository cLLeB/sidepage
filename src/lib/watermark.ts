// Words or a logo laid over a picture, once or all across it, as Photoshop's batch or uMark does it.
export type WaterMark = { words: string; logo: HTMLCanvasElement | null; where: 'corner' | 'middle' | 'across'; strength: number; size: number; colour: string }
export function drawWatermark(canvas: HTMLCanvasElement, mark: WaterMark) {
  const ctx = canvas.getContext('2d')!, { width, height } = canvas, short = Math.min(width, height)
  const high = short * mark.size / 100
  ctx.save()
  ctx.globalAlpha = mark.strength / 100
  ctx.font = `600 ${high}px system-ui, sans-serif`
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  const lines = mark.words.split('\n')
  const w = mark.logo ? high * 2.4 * mark.logo.width / mark.logo.height : Math.max(...lines.map(line => ctx.measureText(line).width)), h = mark.logo ? high * 2.4 : high * 1.25 * lines.length
  const one = (x: number, y: number) => {
    if (mark.logo) { ctx.drawImage(mark.logo, x - w / 2, y - h / 2, w, h); return }
    // An edge of the other shade keeps the words readable on light and dark.
    ctx.fillStyle = mark.colour; ctx.lineJoin = 'round'; ctx.lineWidth = high * 0.06; ctx.strokeStyle = mark.colour === '#ffffff' ? 'rgb(0 0 0 / 0.55)' : 'rgb(255 255 255 / 0.55)'
    lines.forEach((line, i) => { const at = y + (i - (lines.length - 1) / 2) * high * 1.25; ctx.strokeText(line, x, at); ctx.fillText(line, x, at) })
  }
  const edge = short * 0.03
  if (mark.where === 'corner') one(width - edge - w / 2, height - edge - h / 2)
  else if (mark.where === 'middle') one(width / 2, height / 2)
  else {
    ctx.translate(width / 2, height / 2); ctx.rotate(-Math.PI / 6)
    const reach = Math.hypot(width, height) / 2, stepX = w + high * 2.5, stepY = h + high * 2.5
    for (let row = -Math.ceil(reach / stepY); row <= Math.ceil(reach / stepY); row++) for (let col = -Math.ceil(reach / stepX) - 1; col <= Math.ceil(reach / stepX) + 1; col++) one(col * stepX + (row % 2 ? stepX / 2 : 0), row * stepY)
  }
  ctx.restore()
}
