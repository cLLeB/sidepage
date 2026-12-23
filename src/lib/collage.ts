// Several pictures laid out on one, as Google Photos' collage and a contact sheet from Photoshop or IrfanView: whole
// pictures in rows that all reach both edges, or squares, any number to a row, with their names if wished.
export type Layout = { squares: boolean; inRow: number; gap: number; names: boolean; ground: string }
export type Placed = { x: number; y: number; w: number; h: number }
const NAME = 46

// Where each picture goes on a sheet of this width. The rows are kept even: 7 pictures, 3 to a row, are 3, 2 and 2.
export function placePictures(sizes: { width: number; height: number }[], width: number, layout: Layout): { places: Placed[]; height: number } {
  const { gap } = layout, under = layout.names ? NAME : 0
  const rows = Math.ceil(sizes.length / Math.max(1, layout.inRow))
  const places: Placed[] = []
  let at = 0, y = gap
  for (let row = 0; row < rows; row++) {
    const many = Math.ceil((sizes.length - at) / (rows - row))
    const line = sizes.slice(at, at + many)
    const room = width - gap * (many + 1)
    // Squares are all of one size, a shorter row set in the middle; whole pictures share one height that fills the row.
    const side = (width - gap * (Math.min(sizes.length, layout.inRow) + 1)) / Math.min(sizes.length, layout.inRow)
    const height = layout.squares ? side : room / line.reduce((sum, one) => sum + one.width / one.height, 0)
    let x = layout.squares ? (width - many * side - (many - 1) * gap) / 2 : gap
    for (const one of line) {
      const w = layout.squares ? side : height * one.width / one.height
      places.push({ x, y, w, h: height })
      x += w + gap
    }
    y += height + under + gap
    at += many
  }
  return { places, height: y }
}

// Drawn at this width, or smaller where the sheet would be more than a phone's canvas can hold (16 million dots).
export function drawCollage(canvas: HTMLCanvasElement, pictures: { name: string; canvas: HTMLCanvasElement }[], width: number, layout: Layout): Placed[] {
  const base = 2400
  const { places, height } = placePictures(pictures.map(one => one.canvas), base, layout)
  const scale = Math.min(width / base, Math.sqrt(16e6 / (base * height)), 16000 / height)
  canvas.width = Math.max(1, Math.round(base * scale)); canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = layout.ground; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(scale, scale)
  ctx.imageSmoothingQuality = 'high'
  ctx.font = '30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  places.forEach((at, i) => {
    const { canvas: from, name } = pictures[i]
    // A square shows the middle of the picture.
    const crop = Math.max(at.w / from.width, at.h / from.height)
    const sw = at.w / crop, sh = at.h / crop
    ctx.drawImage(from, (from.width - sw) / 2, (from.height - sh) / 2, sw, sh, at.x, at.y, at.w, at.h)
    if (!layout.names) return
    ctx.fillStyle = layout.ground === '#ffffff' ? '#333333' : '#eeeeee'
    let words = name
    while (words.length > 4 && ctx.measureText(words).width > at.w) words = `${words.replace(/…$/, '').slice(0, -1)}…`
    ctx.fillText(words, at.x + at.w / 2, at.y + at.h + NAME / 2 + 2, at.w)
  })
  return places.map(at => ({ x: at.x / base, y: at.y / height, w: at.w / base, h: at.h / height }))
}
