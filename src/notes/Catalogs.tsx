import { useEffect, useState } from 'react'
import { getFeed, getOpenSearch, getSearch, REL, SYMBOL } from 'foliate-js/opds.js'
import { openFileNow, isTauri } from '../lib/platform'
import { usePref } from '../lib/prefs'
import { openLink } from '../lib/links'
import { checkAnswer } from '../lib/problems'

// Catalogs: any OPDS catalogue, the open standard e-book libraries publish their shelves in (Project Gutenberg,
// Open Library, Standard Ebooks, a home Calibre, Calibre-Web, Kavita or Komga server…). Atom catalogues (OPDS 1) are
// read by foliate-js's own OPDS module into the shape of OPDS 2, whose JSON catalogues are read as they come.
// A catalogue may carry its search address, for one whose search description a web page may not read (Gutenberg's).
type Catalog = { name: string; url: string; user?: string; password?: string; search?: string }
const KNOWN: Catalog[] = [
  { name: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks.opds/', search: 'https://www.gutenberg.org/ebooks/search.opds/?query={searchTerms}' },
  { name: 'Open Library', url: 'https://openlibrary.org/opds/' },
  { name: 'Wolne Lektury', url: 'https://wolnelektury.pl/opds/' },
  { name: 'Standard Ebooks (Patrons Circle)', url: 'https://standardebooks.org/feeds/opds' },
]

type Link = { href: string; rel?: string | string[]; type?: string; title?: string; templated?: boolean; properties?: { numberOfItems?: string } }
type Publication = { metadata: { title: string; author?: ({ name: string } | string)[] | { name: string } | string; description?: string; published?: string; language?: string | string[]; [SYMBOL.CONTENT]?: { value: string; type: string } }; links: Link[]; images?: Link[] }
type Navigation = Link & { title: string; [SYMBOL.SUMMARY]?: string }
type Group = { metadata: { title: string }; links?: Link[]; publications?: Publication[]; navigation?: Navigation[] }
type Feed = { metadata: { title?: string; subtitle?: string }; links: Link[]; publications?: Publication[]; navigation?: Navigation[]; groups?: Group[]; facets?: { metadata: { title: string }; links: Link[] }[] }
type Search = { title: string; params: string[]; search(terms: string): string }

// A catalogue that cannot be reached: offline, or (in a web page) one that does not let other sites read it.
const problem = (error: unknown) => error instanceof TypeError && /fetch/i.test(error.message)
  ? isTauri ? 'The catalogue could not be reached. Check the address and the internet.' : 'The catalogue could not be reached, or does not let web pages read it: the installed app can.'
  : String((error as Error)?.message ?? error)
const rels = (link: Link) => [link.rel ?? []].flat()
const plain = (html = '') => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim()
const authors = (p: Publication) => [p.metadata.author ?? []].flat().map(a => typeof a === 'string' ? a : a.name).filter(Boolean).join(', ')
// What Sidepage opens, best first, with the ending its file is given.
const KINDS: [RegExp, string][] = [[/epub/, 'epub'], [/pdf/, 'pdf'], [/x-cbz|comicbook\+zip|cbz/, 'cbz'], [/x-cbr|cbr/, 'cbr'], [/mobipocket|x-mobi/, 'mobi'], [/azw/, 'azw3'], [/fb2/, 'fb2'], [/djvu/, 'djvu'], [/text\/plain/, 'txt']]
const ending = (type = '') => KINDS.find(([test]) => test.test(type))?.[1]
function downloads(p: Publication) {
  return p.links
    .filter(link => rels(link).some(rel => rel.startsWith(REL.ACQ)) && !rels(link).some(rel => /borrow|buy|subscribe|sample/.test(rel)) && ending(link.type))
    .sort((a, b) => KINDS.findIndex(([t]) => t.test(a.type ?? '')) - KINDS.findIndex(([t]) => t.test(b.type ?? '')))
    // Gutenberg offers an EPUB with pictures and one without, and an older EPUB 2: the first of each kind is enough,
    // and a Kindle file only when there is no EPUB.
    .filter((link, i, all) => all.findIndex(other => ending(other.type) === ending(link.type)) === i)
    .filter((link, _, all) => !/mobi|azw3/.test(ending(link.type)!) || !all.some(other => ending(other.type) === 'epub'))
}
const elsewhere = (p: Publication) => p.links.find(link => rels(link).some(rel => /borrow|buy|alternate/.test(rel)) || link.type === 'text/html')

export default function Catalogs() {
  const [mine, setMine] = usePref<Catalog[]>('opds-catalogs', [])
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [trail, setTrail] = useState<string[]>([])
  const [feed, setFeed] = useState<Feed | null>(null)
  const [search, setSearch] = useState<Search | null>(null)
  const [terms, setTerms] = useState('')
  const [busy, setBusy] = useState('')
  const [adding, setAdding] = useState<Catalog | null>(null)
  const here = trail[trail.length - 1]

  // Every request carries the catalogue's sign-in, when it has one (Calibre, Kavita, Komga, Standard Ebooks).
  const ask = async (url: string) => {
    const { webFetch } = await import('../lib/net')
    const headers: Record<string, string> = { Accept: 'application/opds+json, application/atom+xml;q=0.9, */*;q=0.5' }
    if (catalog?.user) headers.Authorization = `Basic ${btoa(unescape(encodeURIComponent(`${catalog.user}:${catalog.password ?? ''}`)))}`
    const answer = await webFetch(url, { headers })
    if (answer.status === 401 || answer.status === 403) throw new Error('This catalogue asks for a sign-in. Add it again with your name and password.')
    checkAnswer(answer, 'The catalogue')
    return answer
  }
  const resolve = (base: string, list: Link[] = []) => list.map(link => ({ ...link, href: link.href && !link.href.startsWith('data:') ? new URL(link.href, base).href : link.href }))

  useEffect(() => {
    if (!here) { setFeed(null); setSearch(null); return }
    let gone = false
    setBusy('Reading the catalogue…')
    void (async () => {
      try {
        const answer = await ask(here)
        const text = await answer.text()
        let found: Feed
        if (/^\s*[{[]/.test(text)) found = JSON.parse(text)
        else {
          const doc = new DOMParser().parseFromString(text, 'application/xml')
          if (doc.querySelector('parsererror')) throw new Error('This address is not a catalogue (OPDS).')
          found = getFeed(doc)
        }
        // Every address made whole, so that a tap on one goes to the right place.
        const pubs = (list?: Publication[]) => list?.map(p => ({ ...p, links: resolve(here, p.links), images: resolve(here, p.images) }))
        found = {
          ...found, links: resolve(here, found.links), publications: pubs(found.publications), navigation: resolve(here, found.navigation) as Navigation[],
          groups: found.groups?.map(g => ({ ...g, links: resolve(here, g.links), publications: pubs(g.publications), navigation: resolve(here, g.navigation) as Navigation[] })),
          facets: found.facets?.map(f => ({ ...f, links: resolve(here, f.links) })),
        }
        // Search: an OPDS 2 template, an Atom template, or an OpenSearch description to fetch.
        const link = found.links.find(l => rels(l).includes('search'))
        let searching: Search | null = null
        const known = catalog?.search
        // A search that cannot be worked out leaves the catalogue to browse.
        try {
          if (known) searching = { title: 'Search', params: ['searchTerms'], search: (t: string) => known.replace('{searchTerms}', encodeURIComponent(t)) }
          else if (link && /opensearchdescription/.test(link.type ?? '')) {
            const description = new DOMParser().parseFromString(await (await ask(link.href)).text(), 'application/xml')
            const open = getOpenSearch(description)
            searching = { title: open.metadata.title ?? 'Search', params: ['searchTerms'], search: (t: string) => open.search(new Map([[null, new Map([['searchTerms', t]])]])) }
          } else if (link) {
            const template = await getSearch(link)
            const names = template.params.map((p: { name: string }) => p.name)
            const key = names.find((n: string) => /^(query|searchTerms|q|term)$/.test(n)) ?? names[0]
            searching = { title: link.title ?? 'Search', params: names, search: (t: string) => new URL(template.search(new Map([[null, new Map([[key, t]])]])), here).href }
          }
        } catch { searching = null }
        if (gone) return
        setFeed(found); setSearch(searching); setBusy('')
      } catch (error) { if (!gone) setBusy(problem(error)) }
    })()
    return () => { gone = true }
  }, [here]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (url: string) => setTrail(list => [...list, url])
  const open = (c: Catalog) => { setCatalog(c); setTrail([c.url]); setTerms('') }
  const read = async (p: Publication, link: Link) => {
    setBusy('Fetching the book…')
    try {
      const blob = await (await ask(link.href)).blob()
      const name = `${p.metadata.title.split(/[:;]/)[0].slice(0, 90).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Book'}.${ending(link.type)}`
      openFileNow(new File([blob], name, { type: link.type }))
      setBusy('')
    } catch (error) {
      // A web page may not read some libraries' files (Gutenberg's): the browser downloads it instead, to open from there.
      if (!isTauri && !catalog?.user && error instanceof TypeError) { openLink(link.href); setBusy('The library does not let web pages fetch its books, so your browser is downloading it: open it in Sidepage from there.') }
      else setBusy(problem(error))
    }
  }

  const shelf = (pubs?: Publication[]) => pubs?.length ? <ul className="sources-list">{pubs.map((p, i) => {
    const files = downloads(p)
    const cover = p.images?.find(image => image.href)?.href
    const about = plain(p.metadata.description ?? p.metadata[SYMBOL.CONTENT]?.value)
    const away = !files.length && elsewhere(p)
    return <li key={`${p.metadata.title}${i}`}>
      {cover && !catalog?.user && <img src={cover} alt="" loading="lazy" />}
      <div>
        <strong>{p.metadata.title}</strong>
        <span>{[authors(p), p.metadata.published?.slice(0, 4)].filter(Boolean).join(', ')}</span>
        {about && <small>{about.length > 240 ? `${about.slice(0, 240)}…` : about}</small>}
        <div className="device-ai-row">
          {files.map(link => <button key={link.href} className="soft" disabled={!!busy && busy.startsWith('Fetching')} onClick={() => void read(p, link)}>{`Read it (${ending(link.type)!.toUpperCase()})`}</button>)}
          {away && <button className="soft" onClick={() => openLink(away.href)}>On the site</button>}
        </div>
      </div>
    </li>
  })}</ul> : null
  const shelves = (nav?: Navigation[]) => nav?.length ? <ul className="catalog-nav">{nav.map((n, i) => <li key={`${n.href}${i}`}>
    <button onClick={() => go(n.href)}><strong>{n.title}</strong>{n[SYMBOL.SUMMARY] && <small>{plain(n[SYMBOL.SUMMARY])}</small>}</button>
  </li>)}</ul> : null

  if (!catalog) return <>
    <p className="guide-wait">Libraries that publish their shelves as a catalogue (OPDS): browse them, search them, and open a book straight into Sidepage. Your own Calibre, Calibre-Web, Kavita or Komga library can be added too.</p>
    <ul className="catalog-nav">
      {[...KNOWN, ...mine].map(c => <li key={c.url}>
        <button onClick={() => open(c)}><strong>{c.name}</strong><small>{new URL(c.url).hostname}{c.user ? ', signed in' : ''}</small></button>
        {mine.includes(c) && <button className="menu-x" aria-label="Remove this catalogue" title={c.name} onClick={() => setMine(mine.filter(other => other !== c))}>×</button>}
      </li>)}
    </ul>
    {adding ? <form className="sources-form" onSubmit={e => {
      e.preventDefault()
      const url = /^https?:\/\//.test(adding.url.trim()) ? adding.url.trim() : `https://${adding.url.trim()}`
      setMine([...mine.filter(c => c.url !== url), { ...adding, url, name: adding.name.trim() || new URL(url).hostname }])
      setAdding(null)
    }}>
      <input value={adding.url} onChange={e => setAdding({ ...adding, url: e.target.value })} placeholder="Catalogue address, such as http://192.168.1.20:8083/opds" aria-label="Catalogue address" inputMode="url" required />
      <input value={adding.name} onChange={e => setAdding({ ...adding, name: e.target.value })} placeholder="Its name (optional)" aria-label="Name" />
      <input value={adding.user ?? ''} onChange={e => setAdding({ ...adding, user: e.target.value })} placeholder="User name, if it asks for one" aria-label="User name" autoComplete="username" />
      <input value={adding.password ?? ''} onChange={e => setAdding({ ...adding, password: e.target.value })} placeholder="Password" aria-label="Password" type="password" autoComplete="current-password" />
      <div className="device-ai-row"><button className="primary" disabled={!adding.url.trim()}>Add</button><button type="button" className="soft" onClick={() => setAdding(null)}>Cancel</button></div>
    </form> : <button className="soft" onClick={() => setAdding({ name: '', url: '' })}>Add a catalogue</button>}
    <p className="guide-wait">The sign-in stays on this device. Standard Ebooks gives its catalogue to its Patrons Circle: add it with your e-mail as the user name and no password.</p>
  </>

  const next = feed?.links.find(l => rels(l).includes('next'))
  const previous = feed?.links.find(l => rels(l).includes('previous') || rels(l).includes('prev'))
  return <>
    <div className="device-ai-row">
      <button className="soft" onClick={() => trail.length > 1 ? setTrail(trail.slice(0, -1)) : setCatalog(null)}>← Back</button>
      <button className="soft" onClick={() => setCatalog(null)}>All catalogues</button>
    </div>
    <h3 className="catalog-title">{feed?.metadata.title ?? catalog.name}</h3>
    {feed?.metadata.subtitle && <p className="guide-wait">{feed.metadata.subtitle}</p>}
    {search && <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (terms.trim()) go(search.search(terms.trim())) }}>
      <input value={terms} onChange={e => setTerms(e.target.value)} placeholder="Search this catalogue" aria-label="Search the catalogue" />
      <button className="primary" disabled={!terms.trim()}>Search</button>
    </form>}
    {busy && <p className="guide-wait">{busy}</p>}
    {/* A few choices as chips; a long list (every language) as a drop-down. */}
    {feed?.facets?.map(facet => facet.links.length > 8
      ? <select key={facet.metadata.title} className="catalog-facet-list" aria-label={facet.metadata.title} value={facet.links.find(link => rels(link).includes('self'))?.href ?? ''} onChange={e => e.target.value && go(e.target.value)}>
        <option value="">{facet.metadata.title}</option>
        {facet.links.map(link => <option key={link.href} value={link.href}>{link.title}</option>)}
      </select>
      : <div key={facet.metadata.title} className="catalog-facets">{facet.links.map(link => <button key={link.href} className={rels(link).includes('self') ? 'chip on' : 'chip'} onClick={() => go(link.href)}>{link.title}</button>)}</div>)}
    {shelves(feed?.navigation)}
    {shelf(feed?.publications)}
    {feed?.groups?.map((group, i) => <section key={`${group.metadata.title}${i}`} className="catalog-group">
      <h4>{group.metadata.title}{group.links?.[0] && <button className="soft" onClick={() => go(group.links![0].href)}>More</button>}</h4>
      {shelves(group.navigation)}
      {shelf(group.publications)}
    </section>)}
    {feed && !feed.navigation?.length && !feed.publications?.length && !feed.groups?.length && !busy && <p className="guide-wait">Nothing here.</p>}
    {(previous || next) && <div className="device-ai-row">
      {previous && <button className="soft" onClick={() => go(previous.href)}>Earlier</button>}
      {next && <button className="soft" onClick={() => go(next.href)}>More</button>}
    </div>}
  </>
}
