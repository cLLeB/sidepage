import { baseName, saveFileAs } from './platform'

// The colours a picture is made of, as Adobe Color and Coolors take them from a photo: its pixels gathered around the few
// colours that stand for them best (k-means in Oklab, where a distance is what the eye sees), those of most of it first.
export type Colour = { hex: string; share: number }
const toLinear = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const fromLinear = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))
type Lab = [number, number, number]
function lab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function hexOf([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return `#${[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(v => fromLinear(v).toString(16).padStart(2, '0')).join('')}`
}

export function coloursOf({ data }: { data: Uint8ClampedArray }, count: number): Colour[] {
  // Alike pixels counted together first, so a large photo is as quick as a small one.
  const bins = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const key = data[i] >> 3 << 10 | data[i + 1] >> 3 << 5 | data[i + 2] >> 3, bin = bins.get(key)
    if (bin) { bin[0] += data[i]; bin[1] += data[i + 1]; bin[2] += data[i + 2]; bin[3]++ } else bins.set(key, [data[i], data[i + 1], data[i + 2], 1])
  }
  const points = [...bins.values()].map(([r, g, b, n]) => ({ at: lab(r / n, g / n, b / n), n })).sort((a, b) => b.n - a.n)
  if (!points.length) return []
  const far = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  // Begun from the commonest, then each time from what is furthest from those there, weighed by how much of it there is:
  // a small red boat on a grey sea is found too, and the same picture always gives the same colours.
  const middles: Lab[] = [points[0].at], near = points.map(p => far(p.at, middles[0]))
  while (middles.length < Math.min(count, points.length)) {
    let best = 0, most = -1
    points.forEach((p, i) => { const pull = near[i] * Math.sqrt(p.n); if (pull > most) { most = pull; best = i } })
    if (near[best] < 1e-6) break
    middles.push(points[best].at)
    points.forEach((p, i) => { near[i] = Math.min(near[i], far(p.at, points[best].at)) })
  }
  const weight = middles.map(() => 0)
  for (let turn = 0; turn < 12; turn++) {
    const sums = middles.map(() => [0, 0, 0, 0])
    for (const { at, n } of points) { let k = 0; for (let m = 1; m < middles.length; m++) if (far(at, middles[m]) < far(at, middles[k])) k = m; const s = sums[k]; s[0] += at[0] * n; s[1] += at[1] * n; s[2] += at[2] * n; s[3] += n }
    sums.forEach((s, k) => { weight[k] = s[3]; if (s[3]) middles[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]] })
  }
  const all = weight.reduce((a, b) => a + b, 0), found = new Map<string, number>()
  middles.forEach((m, k) => { if (weight[k]) found.set(hexOf(m), (found.get(hexOf(m)) ?? 0) + weight[k] / all) })
  // Less than a two-hundredth of it is where two colours meet, not one of its own.
  return [...found].map(([hex, share]) => ({ hex, share })).filter(c => c.share >= 0.005).sort((a, b) => b.share - a.share)
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
export type PaletteKind = 'css' | 'gpl' | 'ase'
// For a web page (CSS), for GIMP, Inkscape and Krita (GPL), and for Photoshop, Illustrator and InDesign (ASE).
export async function savePalette(name: string, colours: Colour[], kind: PaletteKind) {
  const called = baseName(name)
  if (kind !== 'ase') {
    const text = kind === 'css' ? `:root {\n${colours.map((c, i) => `  --colour-${i + 1}: ${c.hex};`).join('\n')}\n}\n` : `GIMP Palette\nName: ${called}\n#\n${colours.map(c => `${rgb(c.hex).map(v => String(v).padStart(3)).join(' ')}\t${c.hex}`).join('\n')}\n`
    return saveFileAs(`${called} (colours).${kind}`, new TextEncoder().encode(text))
  }
  // Each colour a block: its name in UTF-16, "RGB ", three numbers from 0 to 1, and that it is an ordinary one.
  const blocks = colours.map(c => { const words = c.hex.length + 1, bytes = new Uint8Array(6 + 2 + words * 2 + 4 + 12 + 2), view = new DataView(bytes.buffer); view.setUint16(0, 1); view.setUint32(2, bytes.length - 6); view.setUint16(6, words); [...c.hex].forEach((ch, i) => view.setUint16(8 + i * 2, ch.charCodeAt(0))); const at = 8 + words * 2; bytes.set([82, 71, 66, 32], at); rgb(c.hex).forEach((v, i) => view.setFloat32(at + 4 + i * 4, v / 255)); view.setUint16(at + 16, 2); return bytes })
  const out = new Uint8Array(12 + blocks.reduce((n, b) => n + b.length, 0)), view = new DataView(out.buffer)
  out.set([65, 83, 69, 70, 0, 1, 0, 0]); view.setUint32(8, blocks.length)
  let at = 12
  for (const block of blocks) { out.set(block, at); at += block.length }
  return saveFileAs(`${called} (colours).ase`, out)
}
