// XPS and OpenXPS documents (.xps, .oxps), read here: a zip of pages written as XML (FixedPage), with their fonts
// and pictures beside them. Each page is turned into an SVG drawing when it is first shown: shapes as paths, words as
// text in the document's own fonts (unlocked as the XPS standard says), pictures and gradients as they are.

type Zip = { file(path: string): { async(kind: 'string'): Promise<string>; async(kind: 'uint8array'): Promise<Uint8Array>; async(kind: 'blob'): Promise<Blob> } | null; files: Record<string, { name: string; dir: boolean }> }
export type XpsPage = { width: number; height: number; render(): Promise<string>; text(): Promise<string> }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const local = (el: Element) => el.localName
const kids = (el: Element, name?: string) => [...el.children].filter(c => !name || local(c) === name)
const join = (base: string, rel: string) => {
  if (rel.startsWith('/')) return rel.slice(1)
  const parts = base.split('/').slice(0, -1)
  for (const p of rel.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p) }
  return parts.join('/')
}
const xml = (text: string) => new DOMParser().parseFromString(text.replace(/^﻿/, ''), 'application/xml')

// Colours: #RRGGBB, #AARRGGBB, and scRGB (sc#a,r,g,b or sc#r,g,b, from 0 to 1).
function colour(value: string | null): { fill: string; opacity: number } | null {
  if (!value) return null
  const v = value.trim()
  if (v.startsWith('sc#')) {
    const n = v.slice(3).split(',').map(Number)
    const [a, r, g, b] = n.length === 4 ? n : [1, ...n]
    const c = (x: number) => Math.round(255 * Math.max(0, Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)))
    return { fill: `rgb(${c(r)},${c(g)},${c(b)})`, opacity: a }
  }
  const hex = v.replace('#', '')
  if (hex.length === 8) return { fill: `#${hex.slice(2)}`, opacity: parseInt(hex.slice(0, 2), 16) / 255 }
  if (hex.length === 6) return { fill: `#${hex}`, opacity: 1 }
  return null
}
const matrix = (m: string | null) => m ? `matrix(${m.split(/[\s,]+/).filter(Boolean).join(' ')})` : ''
// Path data in XPS's short form is SVG's, with the fill rule first (F0 even-odd, F1 non-zero).
const pathData = (d: string) => { const m = d.trim().match(/^F\s*([01])\s*/i); return { d: m ? d.trim().slice(m[0].length) : d, rule: m?.[1] === '1' ? 'nonzero' : 'evenodd' } }
function geometry(el: Element): { d: string; rule: string } {
  const rule = el.getAttribute('FillRule') === 'NonZero' ? 'nonzero' : 'evenodd'
  const figures = el.getAttribute('Figures')
  if (figures) return { ...pathData(figures), rule: /^\s*F\s*1/i.test(figures) ? 'nonzero' : rule }
  let d = ''
  for (const fig of kids(el, 'PathGeometry.Figures').flatMap(f => kids(f)).concat(kids(el, 'PathFigure'))) {
    d += `M${fig.getAttribute('StartPoint')} `
    for (const seg of kids(fig)) {
      const pts = seg.getAttribute('Points') ?? seg.getAttribute('Point') ?? ''
      switch (local(seg)) {
        case 'PolyLineSegment': d += `L${pts} `; break
        case 'PolyBezierSegment': d += `C${pts} `; break
        case 'PolyQuadraticBezierSegment': d += `Q${pts} `; break
        case 'ArcSegment': {
          const [rx, ry] = (seg.getAttribute('Size') ?? '0,0').split(/[\s,]+/)
          d += `A${rx},${ry} ${seg.getAttribute('RotationAngle') ?? 0} ${seg.getAttribute('IsLargeArc') === 'true' ? 1 : 0} ${seg.getAttribute('SweepDirection') === 'Clockwise' ? 1 : 0} ${pts} `
        }
      }
    }
    if (fig.getAttribute('IsClosed') === 'true') d += 'Z '
  }
  return { d, rule }
}

// A font kept in an XPS file is locked (obfuscated) with the number in its own name; it is unlocked the same way.
function unlockFont(bytes: Uint8Array, name: string) {
  const guid = name.match(/([0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12})/i)?.[1]?.replace(/-/g, '')
  if (!guid) return bytes
  const key = Array.from({ length: 16 }, (_, i) => parseInt(guid.substr(30 - i * 2, 2), 16))
  const out = bytes.slice()
  for (let i = 0; i < 32 && i < out.length; i++) out[i] ^= key[i % 16]
  return out
}

export async function openXps(file: File): Promise<{ pages: XpsPage[]; close(): void }> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file) as unknown as Zip
  const read = async (path: string) => { const f = zip.file(path) ?? zip.file(decodeURIComponent(path)); if (!f) throw new Error(`The part ${path} is missing.`); const raw = await f.async('uint8array'); return new TextDecoder(raw[0] === 0xff && raw[1] === 0xfe ? 'utf-16le' : raw[0] === 0xfe && raw[1] === 0xff ? 'utf-16be' : 'utf-8').decode(raw) }
  // The document sequence named by the package, or the first one there is.
  const rels = zip.file('_rels/.rels') ? xml(await read('_rels/.rels')) : null
  const seqPath = [...(rels?.getElementsByTagNameNS('*', 'Relationship') ?? [])].find(r => /fixedrepresentation/i.test(r.getAttribute('Type') ?? ''))?.getAttribute('Target')?.replace(/^\//, '')
    ?? Object.keys(zip.files).find(n => /\.fdseq$/i.test(n))
  if (!seqPath) throw new Error('This is not an XPS document.')
  const pages: { path: string; width: number; height: number }[] = []
  for (const ref of [...xml(await read(seqPath)).getElementsByTagNameNS('*', 'DocumentReference')]) {
    const docPath = join(seqPath, ref.getAttribute('Source') ?? '')
    for (const pc of [...xml(await read(docPath)).getElementsByTagNameNS('*', 'PageContent')]) {
      pages.push({ path: join(docPath, pc.getAttribute('Source') ?? ''), width: Number(pc.getAttribute('Width')) || 816, height: Number(pc.getAttribute('Height')) || 1056 })
    }
  }
  const urls: string[] = []
  const fonts = new Map<string, Promise<string>>()
  const added: FontFace[] = []
  const fontFamily = (path: string) => {
    let found = fonts.get(path)
    if (!found) {
      found = (async () => {
        const f = zip.file(path) ?? zip.file(decodeURIComponent(path))
        if (!f) return 'serif'
        const name = `xps-${fonts.size}-${Math.random().toString(36).slice(2, 8)}`
        const face = new FontFace(name, unlockFont(await f.async('uint8array'), path.split('/').pop() ?? '') as BufferSource)
        try { await face.load(); document.fonts.add(face); added.push(face); return name } catch { return 'serif' }
      })()
      fonts.set(path, found)
    }
    return found
  }
  const image = async (path: string) => {
    const f = zip.file(path) ?? zip.file(decodeURIComponent(path))
    if (!f) return ''
    const u = URL.createObjectURL(await f.async('blob')); urls.push(u); return u
  }

  const renderPage = async (at: number) => {
    const { path } = pages[at]
    const page = xml(await read(path)).documentElement
    const defs: string[] = []
    let ids = 0
    const id = () => `x${at}-${ids++}`
    const keyed = new Map<string, Element>()
    const collect = async (el: Element, base: string) => {
      for (const dict of [...el.getElementsByTagNameNS('*', 'ResourceDictionary')]) {
        const source = dict.getAttribute('Source')
        if (source) { const p = join(base, source); await collect(xml(await read(p)).documentElement, p) }
        for (const item of kids(dict)) { const key = item.getAttributeNS('http://schemas.microsoft.com/winfx/2006/xaml', 'Key') ?? item.getAttribute('x:Key'); if (key) keyed.set(key, item) }
      }
    }
    await collect(page, path)
    const resource = (value: string | null) => { const m = value?.match(/^\{StaticResource\s+([^}]+)\}$/); return m ? keyed.get(m[1].trim()) ?? null : null }
    // A brush as an SVG paint: a colour, a gradient, or a picture.
    const paint = async (value: string | null, child: Element | undefined, box: () => string): Promise<{ paint: string; opacity: number } | null> => {
      const brush = child ?? resource(value)
      if (!brush) { const c = colour(value); return c ? { paint: c.fill, opacity: c.opacity } : null }
      const opacity = Number(brush.getAttribute('Opacity') ?? 1)
      const name = local(brush)
      if (name === 'SolidColorBrush') { const c = colour(brush.getAttribute('Color')); return c ? { paint: c.fill, opacity: c.opacity * opacity } : null }
      const transform = matrix(brush.getAttribute('Transform') ?? kids(brush, `${name}.Transform`).flatMap(t => kids(t))[0]?.getAttribute('Matrix') ?? null)
      if (name === 'LinearGradientBrush' || name === 'RadialGradientBrush') {
        const g = id()
        const stops = kids(brush, `${name}.GradientStops`).flatMap(s => kids(s)).map(s => { const c = colour(s.getAttribute('Color')); return `<stop offset="${s.getAttribute('Offset') ?? 0}" stop-color="${c?.fill ?? '#000'}" stop-opacity="${c?.opacity ?? 1}"/>` }).join('')
        const spread = (brush.getAttribute('SpreadMethod') ?? 'Pad').toLowerCase()
        if (name === 'LinearGradientBrush') {
          const [x1, y1] = (brush.getAttribute('StartPoint') ?? '0,0').split(','), [x2, y2] = (brush.getAttribute('EndPoint') ?? '0,0').split(',')
          defs.push(`<linearGradient id="${g}" gradientUnits="userSpaceOnUse" spreadMethod="${spread}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${transform ? ` gradientTransform="${transform}"` : ''}>${stops}</linearGradient>`)
        } else {
          const [cx, cy] = (brush.getAttribute('Center') ?? '0,0').split(','), [fx, fy] = (brush.getAttribute('GradientOrigin') ?? '0,0').split(',')
          const rx = Number(brush.getAttribute('RadiusX') ?? 0), ry = Number(brush.getAttribute('RadiusY') ?? rx)
          const scale = rx ? `translate(${cx} ${cy}) scale(1 ${ry / rx}) translate(${-cx} ${-cy})` : ''
          defs.push(`<radialGradient id="${g}" gradientUnits="userSpaceOnUse" spreadMethod="${spread}" cx="${cx}" cy="${cy}" fx="${fx}" fy="${fy}" r="${rx}" gradientTransform="${[transform, scale].filter(Boolean).join(' ')}">${stops}</radialGradient>`)
        }
        return { paint: `url(#${g})`, opacity }
      }
      if (name === 'ImageBrush') {
        const src = await image(join(path, brush.getAttribute('ImageSource') ?? ''))
        const [vx, vy, vw, vh] = (brush.getAttribute('Viewport') ?? '0,0,0,0').split(',').map(Number)
        const [bx, by, bw, bh] = (brush.getAttribute('Viewbox') ?? '0,0,1,1').split(',').map(Number)
        const tiled = (brush.getAttribute('TileMode') ?? 'None') !== 'None'
        const p = id()
        const view = (brush.getAttribute('ViewboxUnits') ?? 'Absolute') === 'Absolute' ? ` viewBox="${bx} ${by} ${bw} ${bh}"` : ''
        defs.push(`<pattern id="${p}" patternUnits="userSpaceOnUse" x="${vx}" y="${vy}" width="${tiled ? vw : 1e6}" height="${tiled ? vh : 1e6}"${transform ? ` patternTransform="${transform}"` : ''}><svg x="0" y="0" width="${vw}" height="${vh}"${view} preserveAspectRatio="none"><image href="${src}" x="${view ? bx : 0}" y="${view ? by : 0}" width="${view ? bw : vw}" height="${view ? bh : vh}" preserveAspectRatio="none"/></svg></pattern>`)
        void box
        return { paint: `url(#${p})`, opacity }
      }
      return null
    }
    const clip = (el: Element, name: string) => {
      const value = el.getAttribute('Clip')
      const geo = value ? (resource(value) ? geometry(resource(value)!) : pathData(value)) : kids(el, `${name}.Clip`).flatMap(c => kids(c)).map(geometry)[0]
      if (!geo?.d) return ''
      const c = id()
      defs.push(`<clipPath id="${c}"><path d="${esc(geo.d)}" clip-rule="${geo.rule}"/></clipPath>`)
      return ` clip-path="url(#${c})"`
    }
    const transformOf = (el: Element, name: string) => matrix(el.getAttribute('RenderTransform') && !resource(el.getAttribute('RenderTransform')) ? el.getAttribute('RenderTransform')
      : (resource(el.getAttribute('RenderTransform')) ?? kids(el, `${name}.RenderTransform`).flatMap(t => kids(t))[0])?.getAttribute('Matrix') ?? null)
    const text: string[] = []
    const draw = async (el: Element): Promise<string> => {
      const name = local(el)
      const t = transformOf(el, name)
      const opacity = Number(el.getAttribute('Opacity') ?? 1)
      const common = `${t ? ` transform="${t}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}${clip(el, name)}`
      if (name === 'Canvas' || name === 'FixedPage') {
        const inner = (await Promise.all(kids(el).filter(c => !c.localName.includes('.')).map(draw))).join('')
        return name === 'FixedPage' ? inner : `<g${common}>${inner}</g>`
      }
      if (name === 'Path') {
        const dataAttr = el.getAttribute('Data')
        const geo = dataAttr ? (resource(dataAttr) ? geometry(resource(dataAttr)!) : pathData(dataAttr)) : kids(el, 'Path.Data').flatMap(c => kids(c)).map(geometry)[0]
        if (!geo?.d) return ''
        const fill = await paint(el.getAttribute('Fill'), kids(el, 'Path.Fill').flatMap(c => kids(c))[0], () => geo.d)
        const stroke = await paint(el.getAttribute('Stroke'), kids(el, 'Path.Stroke').flatMap(c => kids(c))[0], () => geo.d)
        const width = el.getAttribute('StrokeThickness') ?? '1'
        const dash = el.getAttribute('StrokeDashArray')
        const cap = (el.getAttribute('StrokeStartLineCap') ?? 'Flat').toLowerCase().replace('flat', 'butt').replace('triangle', 'butt')
        const joinStyle = (el.getAttribute('StrokeLineJoin') ?? 'Miter').toLowerCase()
        return `<path d="${esc(geo.d)}" fill-rule="${geo.rule}" fill="${fill?.paint ?? 'none'}"${fill && fill.opacity < 1 ? ` fill-opacity="${fill.opacity}"` : ''}${stroke ? ` stroke="${stroke.paint}" stroke-width="${width}" stroke-linecap="${cap}" stroke-linejoin="${joinStyle}"${stroke.opacity < 1 ? ` stroke-opacity="${stroke.opacity}"` : ''}${dash ? ` stroke-dasharray="${dash.split(/[\s,]+/).map(n => Number(n) * Number(width)).join(' ')}"` : ''}` : ''}${common}/>`
      }
      if (name === 'Glyphs') {
        const words = el.getAttribute('UnicodeString')?.replace(/^\{\}/, '') ?? ''
        if (!words) return ''
        text.push(words)
        const size = Number(el.getAttribute('FontRenderingEmSize') ?? 12)
        const family = await fontFamily(join(path, el.getAttribute('FontUri') ?? ''))
        const fill = await paint(el.getAttribute('Fill'), kids(el, 'Glyphs.Fill').flatMap(c => kids(c))[0], () => '')
        const x0 = Number(el.getAttribute('OriginX') ?? 0), y0 = Number(el.getAttribute('OriginY') ?? 0)
        const sim = el.getAttribute('StyleSimulations') ?? ''
        const rtl = Number(el.getAttribute('BidiLevel') ?? 0) % 2 === 1
        // Where the Indices give each letter's advance (in hundredths of the font size), the letters are placed there.
        const indices = el.getAttribute('Indices')
        let xs = ''
        if (indices && !indices.includes('(') && !rtl) {
          const entries = indices.split(';')
          const chars = [...words]
          if (entries.length <= chars.length) {
            let x = x0
            const at: number[] = []
            let natural = false
            chars.forEach((_, i) => {
              at.push(x)
              const advance = entries[i]?.split(',')[1]
              if (advance === undefined || advance === '') natural = true
              else x += (Number(advance) / 100) * size
            })
            if (!natural) xs = at.map(n => +n.toFixed(2)).join(' ')
          }
        }
        return `<text x="${xs || x0}" y="${y0}" font-family="${family}" font-size="${size}"${sim.includes('Bold') ? ' font-weight="bold"' : ''}${sim.includes('Italic') ? ' font-style="italic"' : ''}${rtl ? ' direction="rtl"' : ''} fill="${fill?.paint ?? '#000'}"${fill && fill.opacity < 1 ? ` fill-opacity="${fill.opacity}"` : ''} xml:space="preserve"${common}>${esc(words)}</text>`
      }
      return ''
    }
    const body = await draw(page)
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pages[at].width} ${pages[at].height}" width="100%" style="display:block"><defs>${defs.join('')}</defs>${body}</svg>`, text: text.join(' ') }
  }
  const cache = new Map<number, Promise<{ svg: string; text: string }>>()
  const once = (i: number) => { let p = cache.get(i); if (!p) { p = renderPage(i); cache.set(i, p) } return p }
  return {
    pages: pages.map((p, i) => ({ width: p.width, height: p.height, render: async () => (await once(i)).svg, text: async () => (await once(i)).text })),
    close() { urls.forEach(u => URL.revokeObjectURL(u)); added.forEach(f => document.fonts.delete(f)) },
  }
}
