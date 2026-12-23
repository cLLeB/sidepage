// The speaker's notes of a PowerPoint deck, slide by slide, read from the file itself (JSZip, MIT): the order of the
// slides from the presentation, each slide's notes page, and the words in its notes box.
export async function pptNotes(file: File): Promise<string[]> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const read = async (path: string) => { const f = zip.file(path); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null }
  const rels = async (path: string) => {
    const doc = await read(path.replace(/([^/]+)$/, '_rels/$1.rels'))
    return new Map([...(doc?.getElementsByTagName('Relationship') ?? [])].map(r => [r.getAttribute('Id') ?? '', { target: r.getAttribute('Target') ?? '', type: r.getAttribute('Type') ?? '' }]))
  }
  const resolve = (from: string, target: string) => {
    if (target.startsWith('/')) return target.slice(1)
    const parts = from.split('/').slice(0, -1)
    for (const step of target.split('/')) { if (step === '..') parts.pop(); else if (step !== '.') parts.push(step) }
    return parts.join('/')
  }
  const deck = await read('ppt/presentation.xml')
  if (!deck) return []
  const deckRels = await rels('ppt/presentation.xml')
  const out: string[] = []
  for (const id of [...deck.getElementsByTagName('p:sldId')]) {
    const slidePath = resolve('ppt/presentation.xml', deckRels.get(id.getAttribute('r:id') ?? '')?.target ?? '')
    const notesRel = [...(await rels(slidePath)).values()].find(r => r.type.endsWith('/notesSlide'))
    const notes = notesRel ? await read(resolve(slidePath, notesRel.target)) : null
    // The notes box is the shape whose placeholder is the body; the slide's picture and number are left out.
    const body = [...(notes?.getElementsByTagName('p:sp') ?? [])].find(sp => [...sp.getElementsByTagName('p:ph')].some(ph => ph.getAttribute('type') === 'body'))
    out.push(body ? [...body.getElementsByTagName('a:p')].map(p => [...p.getElementsByTagName('a:t')].map(t => t.textContent).join('')).join('\n').trim() : '')
  }
  return out
}
