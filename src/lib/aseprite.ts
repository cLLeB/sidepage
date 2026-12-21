// Aseprite drawings (.aseprite, .ase): the first frame, its visible layers laid one over another as Aseprite shows them.
// Read from the file's own published layout (docs/ase-file-specs.md in Aseprite's sources).

type Layer = { visible: boolean; level: number; opacity: number; group: boolean; background: boolean; tileset: number }
type Tileset = { width: number; height: number; tiles: Uint8Array }

const inflate = async (data: Uint8Array) =>
  new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())

export async function readAseprite(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 128 || view.getUint16(4, true) !== 0xa5e0) throw new Error('This is not an Aseprite drawing.')
  const frames = view.getUint16(6, true), width = view.getUint16(8, true), height = view.getUint16(10, true)
  const depth = view.getUint16(12, true), layerOpacity = (view.getUint32(14, true) & 1) === 1, clear = bytes[28]
  const size = depth / 8
  if (![1, 2, 4].includes(size) || !width || !height) throw new Error('This drawing is damaged.')
  const palette: number[][] = []
  const layers: Layer[] = [], tilesets: Tileset[] = []
  const cels: { layer: number; x: number; y: number; opacity: number; z: number; w: number; h: number; pixels: Uint8Array; tiled?: { bits: number; mask: number; xflip: number; yflip: number } }[] = []
  const name = (at: number) => at + 2 + view.getUint16(at, true)
  // Only the first frame is shown: it is the picture the drawing opens on.
  let at = 128
  const frameEnd = at + view.getUint32(at, true)
  if (view.getUint16(at + 4, true) !== 0xf1fa) throw new Error('This drawing is damaged.')
  const old = view.getUint16(at + 6, true), chunks = view.getUint32(at + 12, true) || old
  at += 16
  for (let c = 0; c < chunks && at + 6 <= frameEnd; c++) {
    const length = view.getUint32(at, true), type = view.getUint16(at + 4, true), d = at + 6, end = at + length
    if (length < 6) break
    if (type === 0x2004) {
      const flags = view.getUint16(d, true), kind = view.getUint16(d + 2, true)
      layers.push({ visible: (flags & 1) === 1, level: view.getUint16(d + 4, true), opacity: layerOpacity && (kind !== 1 || bytes[d + 12]) ? bytes[d + 12] : 255, group: kind === 1, background: (flags & 8) === 8,
        tileset: kind === 2 ? view.getUint32(name(d + 16), true) : -1 })
    } else if (type === 0x2005) {
      const layer = view.getUint16(d, true), x = view.getInt16(d + 2, true), y = view.getInt16(d + 4, true), opacity = bytes[d + 6]
      const kind = view.getUint16(d + 7, true), z = view.getInt16(d + 9, true), p = d + 16
      if (kind === 0 || kind === 2) {
        const w = view.getUint16(p, true), h = view.getUint16(p + 2, true), data = bytes.subarray(p + 4, end)
        cels.push({ layer, x, y, opacity, z, w, h, pixels: kind === 2 ? await inflate(data) : data })
      } else if (kind === 3) {
        const w = view.getUint16(p, true), h = view.getUint16(p + 2, true), bits = view.getUint16(p + 4, true)
        cels.push({ layer, x, y, opacity, z, w, h, pixels: await inflate(bytes.subarray(p + 32, end)),
          tiled: { bits, mask: view.getUint32(p + 6, true), xflip: view.getUint32(p + 10, true), yflip: view.getUint32(p + 14, true) } })
      }
    } else if (type === 0x2019) {
      const first = view.getUint32(d + 4, true), last = view.getUint32(d + 8, true)
      let e = d + 20
      for (let i = first; i <= last && e < end; i++) {
        const flags = view.getUint16(e, true)
        palette[i] = [bytes[e + 2], bytes[e + 3], bytes[e + 4], bytes[e + 5]]
        e = flags & 1 ? name(e + 6) : e + 6
      }
    } else if ((type === 0x0004 || type === 0x0011) && !palette.length) {
      let e = d + 2, i = 0
      for (let packet = view.getUint16(d, true); packet > 0; packet--) {
        i += bytes[e]; const count = bytes[e + 1] || 256; e += 2
        const scale = type === 0x0011 ? 255 / 63 : 1
        for (let k = 0; k < count; k++, e += 3) palette[i++] = [bytes[e] * scale, bytes[e + 1] * scale, bytes[e + 2] * scale, 255]
      }
    } else if (type === 0x2023) {
      const id = view.getUint32(d, true), flags = view.getUint32(d + 4, true), count = view.getUint32(d + 8, true)
      const w = view.getUint16(d + 12, true), h = view.getUint16(d + 14, true)
      let e = name(d + 32)
      if (flags & 1) e += 8
      if (flags & 2) tilesets[id] = { width: w, height: h, tiles: await inflate(bytes.subarray(e + 4, e + 4 + view.getUint32(e, true))) }
      void count
    }
    at = end
  }
  // A layer shows only if every group it sits in shows too.
  const shown: boolean[] = [], opacityOf: number[] = [], parents: number[] = []
  // Older files keep a group's opacity at 0, meaning none was set.
  layers.forEach((layer, i) => {
    parents.length = layer.level
    const parent = layer.level ? parents[layer.level - 1] : -1
    shown[i] = layer.visible && (parent < 0 || shown[parent])
    opacityOf[i] = layer.opacity * (parent < 0 ? 1 : opacityOf[parent] / 255)
    parents[layer.level] = i
  })
  const colour = (pixels: Uint8Array, i: number, background: boolean): [number, number, number, number] => {
    if (size === 4) return [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3]]
    if (size === 2) return [pixels[i * 2], pixels[i * 2], pixels[i * 2], pixels[i * 2 + 1]]
    const index = pixels[i]
    if (index === clear && !background) return [0, 0, 0, 0]
    const [r, g, b, a] = palette[index] ?? [0, 0, 0, 0]
    return [r, g, b, a]
  }
  const out = new Uint8ClampedArray(width * height * 4)
  const over = (x: number, y: number, [r, g, b, a]: [number, number, number, number], alpha: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const s = (a / 255) * alpha
    if (s <= 0) return
    const o = (y * width + x) * 4, under = out[o + 3] / 255, all = s + under * (1 - s)
    out[o] = (r * s + out[o] * under * (1 - s)) / all
    out[o + 1] = (g * s + out[o + 1] * under * (1 - s)) / all
    out[o + 2] = (b * s + out[o + 2] * under * (1 - s)) / all
    out[o + 3] = all * 255
  }
  const order = cels.map((cel, i) => ({ cel, rank: cel.layer + cel.z, i })).sort((a, b) => a.rank - b.rank || a.cel.z - b.cel.z || a.i - b.i)
  for (const { cel } of order) {
    const layer = layers[cel.layer]
    if (!layer || layer.group || !shown[cel.layer]) continue
    const alpha = (cel.opacity / 255) * (opacityOf[cel.layer] / 255)
    if (!cel.tiled) {
      for (let y = 0; y < cel.h; y++) for (let x = 0; x < cel.w; x++) over(cel.x + x, cel.y + y, colour(cel.pixels, y * cel.w + x, layer.background), alpha)
      continue
    }
    const set = tilesets[layer.tileset]
    if (!set) continue
    const step = cel.tiled.bits / 8, tile = set.width * set.height
    for (let ty = 0; ty < cel.h; ty++) for (let tx = 0; tx < cel.w; tx++) {
      const k = (ty * cel.w + tx) * step
      const raw = step === 4 ? new DataView(cel.pixels.buffer, cel.pixels.byteOffset).getUint32(k, true) : step === 2 ? cel.pixels[k] | cel.pixels[k + 1] << 8 : cel.pixels[k]
      const id = raw & cel.tiled.mask
      if (!id) continue
      const flipX = (raw & cel.tiled.xflip) !== 0, flipY = (raw & cel.tiled.yflip) !== 0
      for (let y = 0; y < set.height; y++) for (let x = 0; x < set.width; x++) {
        const sx = flipX ? set.width - 1 - x : x, sy = flipY ? set.height - 1 - y : y
        over(cel.x + tx * set.width + x, cel.y + ty * set.height + y, colour(set.tiles, id * tile + sy * set.width + sx, layer.background), alpha)
      }
    }
  }
  return { width, height, rgba: out, frames, layers: layers.filter(l => !l.group).length, mode: size === 4 ? 'RGBA' : size === 2 ? 'Grayscale' : 'Indexed' }
}
