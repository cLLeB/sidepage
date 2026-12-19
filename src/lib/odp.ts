// OpenDocument presentations and drawings (.odp, .otp, .fodp, .odg, .otg, .fodg), read here: each page laid out as
// LibreOffice lays it out (frames of text with their styles, lists, pictures, shapes, lines, tables, the master page
// and its background), as HTML at the page's own size, to be scaled to fit.

export type OdpSlide = { html: string; text: string; notes: string; name: string }
export type OdpDeck = {
  width: number; height: number; slides: OdpSlide[]; close(): void
  // The file written again: paragraphs given new text (by their number on the page), and the slides in a new order
  // (each a slide's first number; one given twice is duplicated, one left out is deleted). Everything else is kept.
  save(edits: Map<number, string>, order: number[]): Promise<Uint8Array>
}

const NS = {
  draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0',
  style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0', fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0', xlink: 'http://www.w3.org/1999/xlink', presentation: 'urn:oasis:names:tc:opendocument:xmlns:presentation:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
}
const at = (el: Element, ns: keyof typeof NS, name: string) => el.getAttributeNS(NS[ns], name)
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
// Lengths in any unit, as CSS pixels.
const px = (v: string | null | undefined) => {
  if (!v) return 0
  const m = v.trim().match(/^(-?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/)
  if (!m) return 0
  const n = Number(m[1])
  return n * ({ cm: 37.7953, mm: 3.77953, in: 96, pt: 4 / 3, pc: 16, px: 1 }[m[2] ?? 'px'] ?? 1)
}

type Props = Record<string, string>
export async function openOdp(file: File): Promise<OdpDeck> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const parse = (t: string) => new DOMParser().parseFromString(t, 'application/xml')
  let content: Document, styles: Document | null = null
  const urls: string[] = []
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b
  let picture: (href: string) => Promise<string> = async () => ''
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(bytes)
    const read = async (name: string) => (await zip.file(name)?.async('string')) ?? ''
    content = parse(await read('content.xml'))
    styles = parse(await read('styles.xml'))
    picture = async href => {
      const f = zip.file(href.replace(/^\.\//, ''))
      if (!f) return ''
      const ext = href.split('.').pop()?.toLowerCase() ?? ''
      const u = URL.createObjectURL(new Blob([await f.async('uint8array') as BlobPart], { type: ext === 'svg' ? 'image/svg+xml' : '' }))
      urls.push(u)
      return u
    }
  } else {
    // A flat file (.fodp, .fodg): everything in one XML document, pictures written into it.
    content = parse(new TextDecoder().decode(bytes))
    if (content.documentElement.namespaceURI !== 'urn:oasis:names:tc:opendocument:xmlns:office:1.0') throw new Error('This is not an OpenDocument file.')
    picture = async () => ''
  }
  const docs = [styles, content].filter(Boolean) as Document[]
  const all = (local: string, ns: keyof typeof NS = 'style') => docs.flatMap(d => [...d.getElementsByTagNameNS(NS[ns], local)])

  // Styles by family and name, and the default style of each family; properties merged up the parent chain.
  const byName = new Map<string, Element>()
  const defaults = new Map<string, Element>()
  for (const s of all('style')) byName.set(`${at(s, 'style', 'family')}:${at(s, 'style', 'name')}`, s)
  for (const s of all('default-style')) defaults.set(at(s, 'style', 'family') ?? '', s)
  const fonts = new Map(all('font-face').map(f => [at(f, 'style', 'name') ?? '', (at(f, 'svg', 'font-family') ?? '').replace(/'/g, '')]))
  const own = (s: Element | undefined): Props => {
    const out: Props = {}
    for (const child of s ? [...s.children] : []) for (const a of [...child.attributes]) out[a.localName] = a.value
    return out
  }
  const cache = new Map<string, Props>()
  const props = (family: string, name: string | null): Props => {
    const key = `${family}:${name}`
    const hit = cache.get(key)
    if (hit) return hit
    const s = name ? byName.get(key) : undefined
    const parent = s ? at(s, 'style', 'parent-style-name') : null
    const made = { ...(parent ? props(family, parent) : own(defaults.get(family))), ...own(s) }
    cache.set(key, made)
    return made
  }
  const named = (local: string, name: string | null | undefined) => name ? all(local, 'draw').find(e => at(e, 'draw', 'name') === name) : undefined

  // A fill (solid, picture or gradient) as CSS.
  const fill = async (p: Props) => {
    if (p['fill'] === 'none') return 'transparent'
    if (p['fill'] === 'bitmap') {
      const img = named('fill-image', p['fill-image-name'])
      const u = img ? await picture(img.getAttributeNS(NS.xlink, 'href') ?? '') : ''
      return u ? `url("${u}") center / ${p['repeat'] === 'repeat' ? 'auto' : 'cover'} ${p['repeat'] === 'repeat' ? 'repeat' : 'no-repeat'}` : ''
    }
    if (p['fill'] === 'gradient') {
      const g = named('gradient', p['fill-gradient-name'])
      if (g) {
        const angle = Number((at(g, 'draw', 'angle') ?? '0').replace(/deg$/, '')) / (/deg/.test(at(g, 'draw', 'angle') ?? '') ? 1 : 10)
        const a = at(g, 'draw', 'start-color') ?? '#fff', b = at(g, 'draw', 'end-color') ?? '#000'
        return /radial|ellipsoid/.test(at(g, 'draw', 'style') ?? '') ? `radial-gradient(${a}, ${b})` : `linear-gradient(${180 - angle}deg, ${a}, ${b})`
      }
    }
    if (p['fill'] === 'solid' || (p['fill-color'] && p['fill'] !== 'none')) return p['fill-color'] ?? ''
    return ''
  }
  // Text properties as CSS.
  const textCss = (p: Props) => {
    const css: string[] = []
    if (p['font-size']) css.push(`font-size:${/%$/.test(p['font-size']) ? p['font-size'] : `${px(p['font-size'])}px`}`)
    if (p['color'] && !p['use-window-font-color']) css.push(`color:${p['color']}`)
    if (p['font-weight']) css.push(`font-weight:${p['font-weight']}`)
    if (p['font-style']) css.push(`font-style:${p['font-style']}`)
    const family = p['font-family'] ?? fonts.get(p['font-name'] ?? '')
    if (family) css.push(`font-family:'${family.replace(/'/g, '')}', sans-serif`)
    if (p['text-underline-style'] && p['text-underline-style'] !== 'none') css.push('text-decoration:underline')
    if (p['text-line-through-style'] && p['text-line-through-style'] !== 'none') css.push('text-decoration:line-through')
    if (p['text-shadow'] && p['text-shadow'] !== 'none') css.push('text-shadow:1px 1px 1px rgba(0,0,0,.3)')
    if (p['text-transform']) css.push(`text-transform:${p['text-transform']}`)
    if (p['background-color'] && p['background-color'] !== 'transparent') css.push(`background:${p['background-color']}`)
    return css.join(';')
  }
  const paraCss = (p: Props) => {
    const css: string[] = [textCss(p)]
    if (p['text-align']) css.push(`text-align:${({ start: 'left', end: 'right' } as Props)[p['text-align']] ?? p['text-align']}`)
    for (const side of ['top', 'bottom', 'left', 'right']) if (p[`margin-${side}`]) css.push(`margin-${side}:${px(p[`margin-${side}`])}px`)
    if (p['text-indent']) css.push(`text-indent:${px(p['text-indent'])}px`)
    if (p['line-height'] && /%$/.test(p['line-height'])) css.push(`line-height:${Number(p['line-height'].slice(0, -1)) / 100}`)
    return css.filter(Boolean).join(';')
  }

  // Text: paragraphs, headings, lists (with the outline's own size at each level), spans, spaces, tabs, links.
  const words: string[] = []
  const inline = (el: Element): string => [...el.childNodes].map(n => {
    if (n.nodeType === 3) { words.push(n.textContent ?? ''); return esc(n.textContent ?? '') }
    if (n.nodeType !== 1) return ''
    const e = n as Element
    switch (e.localName) {
      case 'span': return `<span style="${textCss(props('text', at(e, 'text', 'style-name')))}">${inline(e)}</span>`
      case 's': return '&nbsp;'.repeat(Number(at(e, 'text', 'c') ?? 1))
      case 'tab': return '<span style="display:inline-block;width:2em"></span>'
      case 'line-break': return '<br>'
      case 'a': return `<a href="${esc(e.getAttributeNS(NS.xlink, 'href') ?? '')}" target="_blank" rel="noopener">${inline(e)}</a>`
      default: return inline(e)
    }
  }).join('')
  // Each paragraph of a slide (not of its master) is numbered, so a change typed on the page goes back to it.
  const paras: Element[] = []
  let numbering = false
  const block = (el: Element, outline: string | null, level: number): string => [...el.children].map(c => {
    if (c.localName === 'p' || c.localName === 'h') {
      const body = inline(c)
      words.push('\n')
      const id = numbering ? paras.push(c) - 1 : -1
      return `<p${id >= 0 ? ` data-odp-p="${id}"` : ''} style="${paraCss(props('paragraph', at(c, 'text', 'style-name')))}">${body || '&nbsp;'}</p>`
    }
    if (c.localName === 'list') {
      const items = [...c.children].filter(i => i.localName === 'list-item' || i.localName === 'list-header')
      const levelStyle = outline ? textCss(props('presentation', outline.replace(/1$/, String(level + 1)))) : ''
      const bullet = c.closest('list') && level > 0 ? '–' : '•'
      return `<ul style="list-style:none;padding-left:${level ? 1.2 : 0.2}em;margin:0;${levelStyle}">${items.map(i => {
        const inner = block(i, outline, level + 1)
        const empty = !i.textContent?.trim()
        return `<li style="position:relative">${empty || i.localName === 'list-header' || !outline ? '' : `<span style="position:absolute;left:-0.9em">${bullet}</span>`}${inner}</li>`
      }).join('')}</ul>`
    }
    if (c.localName === 'table') return table(c)
    return ''
  }).join('')
  const table = (t: Element) => `<table style="border-collapse:collapse;width:100%;height:100%">${[...t.getElementsByTagNameNS(NS.table, 'table-row')].map(r =>
    `<tr>${[...r.children].filter(c => c.localName === 'table-cell').map(c => {
      const p = props('table-cell', at(c, 'table', 'style-name'))
      const bg = p['fill-color'] ?? p['background-color']
      return `<td style="border:1px solid ${p['border']?.split(' ').pop() ?? '#999'};padding:2px 6px;vertical-align:top;${bg ? `background:${bg};` : ''}" colspan="${at(c, 'table', 'number-columns-spanned') ?? 1}">${block(c, null, 0)}</td>`
    }).join('')}</tr>`).join('')}</table>`

  // Shapes: where they are (with turning), how they are filled and outlined, and the text in them.
  const place = (el: Element) => {
    const transform = at(el, 'draw', 'transform')
    const w = px(at(el, 'svg', 'width')), h = px(at(el, 'svg', 'height'))
    if (transform) {
      const rotate = Number(transform.match(/rotate\s*\(\s*(-?[\d.e-]+)\s*\)/)?.[1] ?? 0)
      const t = transform.match(/translate\s*\(\s*([^\s)]+)\s+([^\s)]+)\s*\)/)
      return `left:${t ? px(t[1]) : 0}px;top:${t ? px(t[2]) : 0}px;width:${w}px;height:${h}px;transform:rotate(${-rotate}rad);transform-origin:0 0`
    }
    return `left:${px(at(el, 'svg', 'x'))}px;top:${px(at(el, 'svg', 'y'))}px;width:${w}px;height:${h}px`
  }
  const shapeStyle = async (el: Element) => {
    const name = at(el, 'draw', 'style-name'), pres = at(el, 'presentation', 'style-name')
    const p = { ...(pres ? props('presentation', pres) : {}), ...(name ? props('graphic', name) : {}) }
    const css: string[] = []
    const f = await fill(p)
    if (f) css.push(`background:${f}`)
    if (p['stroke'] && p['stroke'] !== 'none') css.push(`border:${Math.max(1, px(p['stroke-width']))}px ${p['stroke'] === 'dash' ? 'dashed' : 'solid'} ${p['stroke-color'] ?? '#000'}`)
    if (p['opacity']) css.push(`opacity:${Number(p['opacity'].replace('%', '')) / 100}`)
    const valign = p['textarea-vertical-align']
    css.push(`display:flex;flex-direction:column;justify-content:${valign === 'middle' ? 'center' : valign === 'bottom' ? 'flex-end' : 'flex-start'}`)
    for (const side of ['top', 'bottom', 'left', 'right']) if (p[`padding-${side}`]) css.push(`padding-${side}:${px(p[`padding-${side}`])}px`)
    // An outline (the body text of a slide) takes each level's size from the master's outline styles.
    const parent = pres ? at(byName.get(`presentation:${pres}`) ?? el, 'style', 'parent-style-name') : null
    const outline = parent?.endsWith('-outline1') ? parent : pres?.endsWith('-outline1') ? pres : null
    return { css: css.join(';'), text: paraCss(p), outline }
  }
  const shape = async (el: Element, master: boolean): Promise<string> => {
    const cls = at(el, 'presentation', 'class')
    // On the master page, only its own drawing: the places for a title or text are filled by each slide.
    if (master && cls) return ''
    switch (el.localName) {
      case 'g': return `<div style="position:absolute;inset:0">${(await Promise.all([...el.children].map(c => shape(c, master)))).join('')}</div>`
      case 'frame': {
        const s = await shapeStyle(el)
        const image = [...el.children].filter(c => c.localName === 'image').find(c => /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(c.getAttributeNS(NS.xlink, 'href') ?? '')) ?? [...el.children].find(c => c.localName === 'image')
        const box = [...el.children].find(c => c.localName === 'text-box')
        const tableEl = [...el.children].find(c => c.localName === 'table')
        let inner = ''
        // A table keeps a picture of itself beside it, for programs that cannot read tables: the table itself is shown.
        if (tableEl) inner = table(tableEl)
        else if (image && !box) {
          const u = await picture(image.getAttributeNS(NS.xlink, 'href') ?? '')
          inner = u ? `<img src="${u}" alt="" style="width:100%;height:100%;object-fit:fill">` : block(image, null, 0)
        } else if (box) inner = block(box, s.outline, 0)
        if (!inner && cls && !master) return ''
        return `<div class="odp-shape" style="position:absolute;${place(el)};${s.css};${s.text}">${inner}</div>`
      }
      // OpenOffice 1 puts a text or a picture straight on the page, with no frame around it.
      case 'text-box': {
        const s = await shapeStyle(el)
        const inner = block(el, s.outline, 0)
        return inner ? `<div class="odp-shape" style="position:absolute;${place(el)};${s.css};${s.text}">${inner}</div>` : ''
      }
      case 'image': {
        const u = await picture((el.getAttributeNS(NS.xlink, 'href') ?? '').replace(/^#/, ''))
        return u ? `<img src="${u}" alt="" style="position:absolute;${place(el)};object-fit:fill">` : ''
      }
      // Drawn by its own outline, in the units its viewBox gives.
      case 'path': case 'polygon': case 'polyline': {
        const p = { ...props('graphic', at(el, 'draw', 'style-name')) }
        const box = at(el, 'svg', 'viewBox') ?? `0 0 ${px(at(el, 'svg', 'width')) || 1} ${px(at(el, 'svg', 'height')) || 1}`
        const paint = el.localName === 'polyline' || p['fill'] === 'none' ? 'none' : p['fill-color'] ?? '#99ccff'
        const line = p['stroke'] === 'none' ? 'none' : p['stroke-color'] ?? '#000'
        const looks = `fill="${esc(paint)}" fill-rule="evenodd" stroke="${esc(line)}" stroke-width="${Math.max(1, px(p['stroke-width']))}" vector-effect="non-scaling-stroke"`
        const outline = el.localName === 'path' ? `<path d="${esc(at(el, 'svg', 'd') ?? '')}" ${looks}/>` : `<${el.localName} points="${esc(at(el, 'draw', 'points') ?? '')}" ${looks}/>`
        const words = block(el, null, 0)
        return `<div class="odp-shape" style="position:absolute;${place(el)}"><svg viewBox="${esc(box)}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible">${outline}</svg>${el.textContent?.trim() ? `<div style="position:relative;${paraCss(p)}">${words}</div>` : ''}</div>`
      }
      case 'rect': case 'ellipse': case 'custom-shape': case 'circle': {
        const s = await shapeStyle(el)
        const kind = el.localName === 'custom-shape' ? at([...el.children].find(c => c.localName === 'enhanced-geometry') ?? el, 'draw', 'type') ?? '' : el.localName
        const round = /ellipse|circle/.test(kind) ? 'border-radius:50%;' : /round/.test(kind) ? 'border-radius:12%;' : ''
        return `<div class="odp-shape" style="position:absolute;${place(el)};${s.css};${round}${s.text}">${block(el, null, 0)}</div>`
      }
      case 'line': case 'connector': {
        const p = props('graphic', at(el, 'draw', 'style-name'))
        const x1 = px(at(el, 'svg', 'x1')), y1 = px(at(el, 'svg', 'y1')), x2 = px(at(el, 'svg', 'x2')), y2 = px(at(el, 'svg', 'y2'))
        const left = Math.min(x1, x2), top = Math.min(y1, y2)
        return `<svg style="position:absolute;left:${left}px;top:${top}px;overflow:visible" width="${Math.abs(x2 - x1) || 1}" height="${Math.abs(y2 - y1) || 1}"><line x1="${x1 - left}" y1="${y1 - top}" x2="${x2 - left}" y2="${y2 - top}" stroke="${p['stroke'] === 'none' ? 'none' : p['stroke-color'] ?? '#000'}" stroke-width="${Math.max(1, px(p['stroke-width']))}"/></svg>`
      }
      default: return ''
    }
  }

  // Page size, from the first master page's layout.
  const masters = new Map(all('master-page').map(m => [at(m, 'style', 'name') ?? '', m]))
  const layoutOf = (m: Element | undefined) => all('page-layout').find(l => at(l, 'style', 'name') === (m ? at(m, 'style', 'page-layout-name') : null)) ?? all('page-layout')[0]
  const layout = own(layoutOf([...masters.values()][0]))
  const width = px(layout['page-width']) || 1058, height = px(layout['page-height']) || 595
  const backgroundOf = async (styleName: string | null) => styleName ? fill(props('drawing-page', styleName)) : ''

  const pages = [...content.getElementsByTagNameNS(NS.draw, 'page')]
  const slides: OdpSlide[] = []
  for (const page of pages) {
    words.length = 0
    const master = masters.get(at(page, 'draw', 'master-page-name') ?? '')
    const masterShapes = master ? (await Promise.all([...master.children].filter(c => c.namespaceURI === NS.draw).map(c => shape(c, true)))).join('') : ''
    words.length = 0
    const background = await backgroundOf(at(page, 'draw', 'style-name')) || (master ? await backgroundOf(at(master, 'draw', 'style-name')) : '') || '#fff'
    numbering = true
    const body = (await Promise.all([...page.children].filter(c => c.namespaceURI === NS.draw).map(c => shape(c, false)))).join('')
    numbering = false
    const text = words.join('').replace(/[ \t]+/g, ' ').trim()
    const notesEl = [...page.children].find(c => c.localName === 'notes')
    const notes = notesEl ? [...notesEl.getElementsByTagNameNS(NS.text, 'p')].map(p => p.textContent ?? '').join('\n').trim() : ''
    slides.push({ name: at(page, 'draw', 'name') ?? '', text, notes, html: `<div class="odp-slide" style="position:relative;overflow:hidden;width:${width}px;height:${height}px;background:${background};color:#000;font-family:'Liberation Sans',Arial,sans-serif;font-size:18pt;line-height:1.2">${masterShapes}${body}</div>` })
  }
  // A paragraph given new text: its one run of text keeps its style; a paragraph of several styled runs becomes one.
  const setText = (para: Element, text: string) => {
    const spans = [...para.getElementsByTagNameNS(NS.text, 'span')]
    const target = spans.length === 1 && (spans[0].textContent ?? '') === (para.textContent ?? '') ? spans[0] : para
    while (target.firstChild) target.removeChild(target.firstChild)
    text.replace(/\n$/, '').split('\n').forEach((line, i) => {
      if (i) target.appendChild(content.createElementNS(NS.text, 'text:line-break'))
      target.appendChild(content.createTextNode(line))
    })
  }
  const save = async (edits: Map<number, string>, order: number[]) => {
    edits.forEach((text, id) => { if (paras[id]) setText(paras[id], text) })
    const after = pages[pages.length - 1]?.nextSibling ?? null
    const parent = pages[0]?.parentNode
    const used = new Set<number>()
    const arranged = order.map(i => {
      if (!used.has(i)) { used.add(i); return pages[i] }
      const copy = pages[i].cloneNode(true) as Element
      copy.setAttributeNS(NS.draw, 'draw:name', `${at(pages[i], 'draw', 'name') ?? 'Slide'} (copy ${Math.random().toString(36).slice(2, 6)})`)
      return copy
    })
    pages.forEach(p => p.parentNode?.removeChild(p))
    arranged.forEach(p => parent?.insertBefore(p, after))
    const xml = new XMLSerializer().serializeToString(content)
    if (!zipped) return new TextEncoder().encode(xml)
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(bytes)
    zip.file('content.xml', xml)
    // OpenDocument asks for its "mimetype" entry first and not squeezed; it keeps its place in the zip.
    const mime = await zip.file('mimetype')?.async('string')
    if (mime) zip.file('mimetype', mime, { compression: 'STORE' })
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: mime })
  }
  return { width, height, slides, save, close: () => urls.forEach(u => URL.revokeObjectURL(u)) }
}
