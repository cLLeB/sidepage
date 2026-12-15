import { useEffect, useRef, useState } from 'react'
import { openFileNow, pickFile, sendQuote, isTauri } from '../lib/platform'
import { usePref } from '../lib/prefs'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { openLink } from '../lib/links'
import Catalogs from './Catalogs'

// Free books and papers, and references: Project Gutenberg's free e-books (through Gutendex), arXiv's papers,
// Open Library's catalogue (with an ISBN scanner, ZXing), any OPDS catalogue (Catalogs.tsx), and references in any citation style (citation-js).
const PARTS = { books: 'Free books', catalogs: 'Catalogs', papers: 'arXiv', library: 'Open Library', references: 'References', feeds: 'Feeds', zotero: 'Zotero' } as const
type Part = keyof typeof PARTS

const fetchSome = async (url: string) => {
  const { webFetch } = await import('../lib/net')
  const answer = await webFetch(url)
  if (!answer.ok) throw new Error(`The service answered ${answer.status}.`)
  return answer
}
const openFetched = async (url: string, name: string, setBusy: (s: string) => void) => {
  setBusy('Fetching…')
  try {
    const blob = await (await fetchSome(url)).blob()
    openFileNow(new File([blob], name.replace(/[\\/:*?"<>|]+/g, ' ').trim()))
    setBusy('')
  } catch (error) { setBusy(addonProblem(error)) }
}

export default function SourcesView() {
  const [part, setPart] = usePref<Part>('sources-part', 'books')
  return (
    <div className="guide sources">
      <div className="practice-tabs" role="tablist">
        {(Object.keys(PARTS) as Part[]).map(key => <button key={key} role="tab" aria-selected={part === key} className={part === key ? 'chip on' : 'chip'} onClick={() => setPart(key)}>{PARTS[key]}</button>)}
      </div>
      {part === 'books' && <FreeBooks />}
      {part === 'catalogs' && <Catalogs />}
      {part === 'papers' && <Arxiv />}
      {part === 'library' && <OpenLibrary />}
      {part === 'references' && <References />}
      {part === 'feeds' && <Feeds />}
      {part === 'zotero' && <Zotero />}
    </div>
  )
}

// ── Project Gutenberg, through Gutendex (garethbjohnson/gutendex) ──
type GBook = { id: number; title: string; authors: { name: string }[]; formats: Record<string, string>; download_count: number; languages: string[]; summaries?: string[] }
// Gutendex first (it has summaries); when it is slow or down, Project Gutenberg's own catalogue feed (OPDS).
async function gutenberg(query: string): Promise<GBook[]> {
  const q = encodeURIComponent(query)
  try {
    const data = await Promise.race([
      fetchSome(`https://gutendex.com/books/?search=${q}`).then(r => r.json()),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 3000)),
    ])
    if (Array.isArray(data?.results)) return data.results
  } catch { /* the feed below */ }
  const xml = new DOMParser().parseFromString(await (await fetchSome(`https://www.gutenberg.org/ebooks/search.opds/?query=${q}`)).text(), 'application/xml')
  return [...xml.querySelectorAll('entry')].flatMap(entry => {
    const n = Number(/\/ebooks\/(\d+)\.opds$/.exec(entry.querySelector('id')?.textContent ?? '')?.[1])
    if (!n) return []
    const author = entry.querySelector('content')?.textContent?.trim() ?? ''
    return [{
      id: n, title: entry.querySelector('title')?.textContent?.trim() ?? '', authors: author ? [{ name: author }] : [], download_count: 0, languages: [],
      formats: { 'application/epub+zip': `https://www.gutenberg.org/ebooks/${n}.epub3.images`, 'image/jpeg': `https://www.gutenberg.org/cache/epub/${n}/pg${n}.cover.medium.jpg` },
    }]
  })
}
function FreeBooks() {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<GBook[] | null>(null)
  const [busy, setBusy] = useState('')
  const search = async () => {
    setBusy('Searching Project Gutenberg…')
    try {
      setFound(await gutenberg(query))
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  return <>
    <p className="guide-wait">More than 75,000 free e-books whose copyright has ended.</p>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (query.trim()) void search() }}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Title or author" aria-label="Title or author" />
      <button className="primary" disabled={!query.trim() || !!busy}>Search</button>
    </form>
    {busy && <p className="guide-wait">{busy}</p>}
    {found && !found.length && <p className="guide-wait">Nothing found.</p>}
    <ul className="sources-list">
      {found?.map(book => {
        const epub = book.formats['application/epub+zip']
        const author = book.authors.map(a => a.name).join('; ')
        return <li key={book.id}>
          {book.formats['image/jpeg'] && <img src={book.formats['image/jpeg']} alt="" />}
          <div>
            <strong>{book.title}</strong>
            <span>{author}{book.languages?.length ? `, ${book.languages.join(', ')}` : ''}</span>
            {book.summaries?.[0] && <small>{book.summaries[0].slice(0, 220)}…</small>}
            {epub && <button className="soft" onClick={() => void openFetched(epub, `${book.title.split(/[;:]/)[0]}.epub`, setBusy)}>Read it</button>}
          </div>
        </li>
      })}
    </ul>
  </>
}

// ── arXiv's papers (its open API) ──
type Paper = { id: string; title: string; authors: string; summary: string; published: string; pdf: string }
function Arxiv() {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Paper[] | null>(null)
  const [busy, setBusy] = useState('')
  const search = async () => {
    setBusy('Searching arXiv…')
    try {
      const xml = await (await fetchSome(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&max_results=25&sortBy=relevance`)).text()
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      const text = (node: Element, tag: string) => node.getElementsByTagName(tag)[0]?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      setFound([...doc.getElementsByTagName('entry')].map(entry => {
        const id = text(entry, 'id')
        return {
          id, title: text(entry, 'title'), summary: text(entry, 'summary'), published: text(entry, 'published').slice(0, 10),
          authors: [...entry.getElementsByTagName('author')].map(a => text(a, 'name')).join(', '),
          pdf: [...entry.getElementsByTagName('link')].find(l => l.getAttribute('title') === 'pdf')?.getAttribute('href') ?? id.replace('/abs/', '/pdf/'),
        }
      }))
      setBusy('')
    } catch (error) { setBusy(isTauri ? addonProblem(error) : 'arXiv does not let other web pages search it: use the installed app.') }
  }
  return <>
    <p className="guide-wait">Open preprints in physics, mathematics, computer science, engineering, biology and more.</p>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (query.trim()) void search() }}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Topic, title or author" aria-label="Topic" />
      <button className="primary" disabled={!query.trim() || !!busy}>Search</button>
    </form>
    {busy && <p className="guide-wait">{busy}</p>}
    {found && !found.length && <p className="guide-wait">Nothing found.</p>}
    <ul className="sources-list">
      {found?.map(paper => <li key={paper.id}><div>
        <strong>{paper.title}</strong>
        <span>{paper.authors}, {paper.published}</span>
        <small>{paper.summary.slice(0, 260)}…</small>
        <button className="soft" onClick={() => void openFetched(paper.pdf, `${paper.title.slice(0, 90)}.pdf`, setBusy)}>Read it</button>
      </div></li>)}
    </ul>
  </>
}

// ── Open Library: any book by title, author or ISBN, with a barcode scanner (zxing-js) ──
type OLDoc = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number; isbn?: string[]; ia?: string[]; public_scan_b?: boolean; number_of_pages_median?: number; subject?: string[] }
function OpenLibrary() {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<OLDoc[] | null>(null)
  const [busy, setBusy] = useState('')
  const [scanning, setScanning] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const stop = useRef<(() => void) | null>(null)
  const search = async (q = query) => {
    setBusy('Searching Open Library…')
    try {
      const isbn = q.replace(/[-\s]/g, '')
      const url = /^\d{10}(\d{3})?$/.test(isbn) ? `https://openlibrary.org/search.json?isbn=${isbn}` : `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=20`
      const data = await (await fetch(url)).json()
      setFound(data.docs ?? [])
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  const scan = async () => {
    setScanning(true)
    try {
      const { BrowserMultiFormatReader } = await addon<{ BrowserMultiFormatReader: new () => { decodeFromVideoDevice(id: undefined, el: HTMLVideoElement, done: (result: { getText(): string } | undefined) => void): Promise<{ stop(): void }> } }>(fromNpm('@zxing/browser@0.2.1'))
      const reader = new BrowserMultiFormatReader()
      const controls = await reader.decodeFromVideoDevice(undefined, video.current!, result => {
        if (!result) return
        const code = result.getText()
        if (!/^(97[89])?\d{9}[\dX]$/.test(code)) return
        controls.stop(); setScanning(false); setQuery(code); void search(code)
      })
      stop.current = () => controls.stop()
    } catch (error) { setScanning(false); setBusy(/Permission|NotAllowed|NotFound/i.test(String(error)) ? 'The camera could not be used. Type the ISBN instead.' : addonProblem(error)) }
  }
  useEffect(() => () => stop.current?.(), [])
  return <>
    <p className="guide-wait">Any book: its editions, cover and details. Scan the barcode on the back, or type a title or ISBN.</p>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (query.trim()) void search() }}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Title, author or ISBN" aria-label="Title, author or ISBN" />
      <button className="primary" disabled={!query.trim() || !!busy}>Search</button>
      <button type="button" className="soft" onClick={() => scanning ? (stop.current?.(), setScanning(false)) : void scan()}>{scanning ? 'Stop' : 'Scan a barcode'}</button>
    </form>
    <video ref={video} className="sources-camera" hidden={!scanning} muted playsInline />
    {busy && <p className="guide-wait">{busy}</p>}
    {found && !found.length && <p className="guide-wait">Nothing found.</p>}
    <ul className="sources-list">
      {found?.map(doc => <li key={doc.key}>
        {doc.cover_i && <img src={`https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`} alt="" />}
        <div>
          <strong>{doc.title}</strong>
          <span>{doc.author_name?.join(', ')}{doc.first_publish_year ? `, ${doc.first_publish_year}` : ''}{doc.number_of_pages_median ? `, ${doc.number_of_pages_median} pages` : ''}</span>
          {doc.subject && <small>{doc.subject.slice(0, 6).join(' · ')}</small>}
          <div className="device-ai-row">
            <button className="soft" onClick={() => openLink(`https://openlibrary.org${doc.key}`)}>See it</button>
            {doc.public_scan_b && doc.ia?.[0] && <button className="soft" onClick={() => openLink(`https://archive.org/details/${doc.ia![0]}`)}>Read the scan</button>}
            <button className="soft" onClick={() => sendQuote({ text: `${doc.title}${doc.author_name ? `, ${doc.author_name.join(', ')}` : ''}${doc.first_publish_year ? ` (${doc.first_publish_year})` : ''}${doc.isbn?.[0] ? `, ISBN ${doc.isbn[0]}` : ''}`, source: 'Open Library' })}>Into my notes</button>
          </div>
        </div>
      </li>)}
    </ul>
  </>
}

// ── References: BibTeX, RIS, Zotero or Mendeley exports and DOIs, in any citation style (citation-js, with the
// Citation Style Language's 10,000 styles) ──
const STYLES: Record<string, string> = {
  apa: 'APA', 'modern-language-association': 'MLA', 'chicago-author-date': 'Chicago (author-date)', 'chicago-note-bibliography': 'Chicago (notes)',
  ieee: 'IEEE', 'harvard-cite-them-right': 'Harvard', vancouver: 'Vancouver', nature: 'Nature', 'american-chemical-society': 'ACS',
  'american-medical-association': 'AMA', 'iso690-author-date-fr': 'ISO 690 (French)', 'elsevier-harvard': 'Elsevier Harvard',
}
type Styles = { add(name: string, xml: string): void; has(name: string): boolean }
type Citer = { default: { async(input: string): Promise<{ format(kind: string, options: Record<string, unknown>): string }> }; plugins: { config: { get(name: string): { styles?: Styles; templates?: Styles } } } }
function References() {
  const [input, setInput] = useState('')
  const [style, setStyle] = usePref('references-style', 'apa')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState('')
  const format = async () => {
    setBusy('Formatting…'); setResult('')
    try {
      // citation-js gives its Cite as the module's default, with its plugins beside it.
      const { default: Cite, plugins } = await addon<Citer>(fromNpm('citation-js@0.9.0'))
      // The style register (called templates in older versions of citation-js).
      const csl = plugins.config.get('@csl')
      const templates = (csl.styles ?? csl.templates)!
      if (!templates.has(style)) {
        const xml = await (await fetch(`https://raw.githubusercontent.com/citation-style-language/styles/master/${style}.csl`)).text()
        templates.add(style, xml)
      }
      const cite = await Cite.async(input)
      setResult(cite.format('bibliography', { format: 'text', template: style, lang: 'en-GB' }).trim())
      setBusy('')
    } catch (error) { setBusy(/fetch|import/i.test(String(error)) ? addonProblem(error) : 'These references could not be read. Paste BibTeX, RIS, CSL JSON, DOIs or ISBNs.') }
  }
  const load = async () => { const file = await pickFile(); if (file) setInput(await file.text()) }
  return <>
    <p className="guide-wait">Paste references from Zotero, Mendeley or a reference list (BibTeX, RIS, CSL JSON), or DOIs, one per line. They come back in the style you choose.</p>
    <textarea className="sources-input" value={input} onChange={e => setInput(e.target.value)} placeholder={'@article{...}\n10.1038/nature14539'} aria-label="References" rows={6} />
    <div className="device-ai-row">
      <button className="soft" onClick={() => void load()}>From a file</button>
      <select value={style} onChange={e => setStyle(e.target.value)} aria-label="Style">{Object.entries(STYLES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
      <button className="primary" disabled={!input.trim() || !!busy} onClick={() => void format()}>Format</button>
    </div>
    {busy && <p className="guide-wait">{busy}</p>}
    {result && <>
      <div className="device-ai-result">{result}</div>
      <button className="soft" onClick={() => sendQuote({ text: result.split('\n').filter(Boolean).join('\n\n'), source: 'References', table: true })}>Into my notes</button>
    </>}
  </>
}

// ── Feeds: any site's RSS, Atom or JSON feed (blogs, journals, news), read by Rowan Manning's feed-parser ──
type FeedItem = { title: string; url: string; published: string; source: string; summary: string; audio?: string }
type Parsed = { title?: string; items: { title?: string; url?: string; published?: Date | null; description?: string; content?: string; media?: { url?: string; mimeType?: string; type?: string }[] }[] }
function Feeds() {
  const [feeds, setFeeds] = usePref<string[]>('feeds', [])
  const [adding, setAdding] = useState('')
  const [items, setItems] = useState<FeedItem[]>([])
  const [busy, setBusy] = useState('')
  const load = async (list = feeds) => {
    if (!list.length) { setItems([]); return }
    setBusy('Reading your feeds…')
    try {
      const { parseFeed } = await addon<{ parseFeed(xml: string): Parsed }>(fromNpm('@rowanmanning/feed-parser@2.1.5'))
      const all: FeedItem[] = []
      const problems: string[] = []
      await Promise.all(list.map(async url => {
        try {
          const feed = parseFeed(await (await fetchSome(url)).text())
          for (const item of feed.items.slice(0, 30)) if (item.url || item.media?.length) all.push({
            audio: item.media?.find(m => /^(audio|video)/.test(m.mimeType ?? '') || m.type === 'audio' || /\.(mp3|m4a|aac|ogg|opus|mp4)(\?|$)/i.test(m.url ?? ''))?.url,
            title: item.title ?? item.url ?? '', url: item.url ?? item.media?.[0]?.url ?? '', source: feed.title ?? new URL(url).hostname,
            published: item.published ? new Date(item.published).toISOString() : '',
            summary: (item.description ?? item.content ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240),
          })
        } catch { problems.push(new URL(url).hostname) }
      }))
      setItems(all.sort((a, b) => b.published.localeCompare(a.published)))
      setBusy(problems.length ? `These could not be read: ${problems.join(', ')}.` : '')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  useEffect(() => { void load() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Podcasts: found in Apple's open podcast directory (no account), followed as feeds, played in Sidepage.
  const [podcastQuery, setPodcastQuery] = useState('')
  const [shows, setShows] = useState<{ name: string; by: string; feed: string; art: string }[]>([])
  const findShows = async () => {
    setBusy('Looking for podcasts…')
    try {
      const data = await (await fetchSome(`https://itunes.apple.com/search?media=podcast&limit=12&term=${encodeURIComponent(podcastQuery)}`)).json() as { results: { collectionName: string; artistName: string; feedUrl?: string; artworkUrl100: string }[] }
      setShows(data.results.filter(r => r.feedUrl).map(r => ({ name: r.collectionName, by: r.artistName, feed: r.feedUrl!, art: r.artworkUrl100 })))
      setBusy(data.results.length ? '' : 'No podcast by that name.')
    } catch { setBusy('The podcast directory could not be reached.') }
  }
  const follow = (feed: string) => { const next = [...new Set([...feeds, feed])]; setFeeds(next); setShows([]); setPodcastQuery(''); void load(next) }
  const listen = async (item: FeedItem) => {
    setBusy(`Fetching “${item.title}”…`)
    try {
      const blob = await (await fetchSome(item.audio!)).blob()
      const ext = item.audio!.split('?')[0].match(/\.(mp3|m4a|aac|ogg|opus|mp4)$/i)?.[1] ?? 'mp3'
      openFileNow(new File([blob], `${item.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 90)}.${ext}`, { type: blob.type }))
      setBusy('')
    } catch { setBusy('This episode could not be fetched.') }
  }
  const add = () => {
    const url = /^https?:\/\//.test(adding.trim()) ? adding.trim() : `https://${adding.trim()}`
    const next = [...new Set([...feeds, url])]
    setFeeds(next); setAdding(''); void load(next)
  }
  return <>
    <p className="guide-wait">Follow blogs, journals, news and podcasts: paste a feed's address (RSS, Atom or JSON Feed), or find a podcast by name. New posts come first; tap one to read it, or listen to an episode here.</p>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (adding.trim()) add() }}>
      <input value={adding} onChange={e => setAdding(e.target.value)} placeholder="https://example.org/feed.xml" aria-label="Feed address" inputMode="url" />
      <button className="primary" disabled={!adding.trim()}>Follow</button>
      {feeds.length > 0 && <button type="button" className="soft" onClick={() => void load()}>Refresh</button>}
    </form>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); if (podcastQuery.trim()) void findShows() }}>
      <input value={podcastQuery} onChange={e => setPodcastQuery(e.target.value)} placeholder="Find a podcast by name" aria-label="Find a podcast" />
      <button className="soft" disabled={!podcastQuery.trim()}>Find</button>
    </form>
    {shows.length > 0 && <ul className="podcast-shows">{shows.map(show => <li key={show.feed}><img src={show.art} alt="" /><span><b>{show.name}</b><small>{show.by}</small></span>
      <button className="soft" onClick={() => follow(show.feed)}>{feeds.includes(show.feed) ? 'Following' : 'Follow'}</button></li>)}</ul>}
    {feeds.length > 0 && <div className="feeds-chips">{feeds.map(url => <span key={url} className="chip">{new URL(url).hostname}<button aria-label={`Stop following ${url}`} onClick={() => { const next = feeds.filter(f => f !== url); setFeeds(next); void load(next) }}>×</button></span>)}</div>}
    {busy && <p className="guide-wait">{busy}</p>}
    <ul className="sources-list">
      {items.slice(0, 120).map(item => <li key={item.url}><div>
        <strong>{item.title}</strong>
        <span>{item.source}{item.published ? `, ${new Date(item.published).toLocaleDateString()}` : ''}</span>
        {item.summary && <small>{item.summary}…</small>}
        <div className="device-ai-row">
          {item.audio && <button className="primary" onClick={() => void listen(item)}>Listen</button>}
          {item.url && !/\.(mp3|m4a|aac|ogg|opus)(\?|$)/i.test(item.url) && <button className="soft" onClick={() => openLink(item.url)}>Read it</button>}
          <button className="soft" onClick={() => sendQuote({ text: `[${item.title}](${item.url})`, source: item.source, table: true })}>Into my notes</button>
        </div>
      </div></li>)}
    </ul>
  </>
}

// ── Zotero: the reader's own library, through Zotero's web API (their key, kept on this device) ──
type ZItem = { key: string; data: { title?: string; itemType: string; date?: string; creators?: { lastName?: string; name?: string }[]; DOI?: string; url?: string }; bib?: string; meta?: { numChildren?: number } }
function Zotero() {
  const [account, setAccount] = usePref<{ user: string; key: string } | null>('zotero', null)
  const [user, setUser] = useState(account?.user ?? '')
  const [key, setKey] = useState(account?.key ?? '')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<ZItem[] | null>(null)
  const [busy, setBusy] = useState('')
  const api = async (path: string) => {
    const { webFetch } = await import('../lib/net')
    const answer = await webFetch(`https://api.zotero.org/users/${account!.user}${path}`, { headers: { 'Zotero-API-Key': account!.key, 'Zotero-API-Version': '3' } })
    if (answer.status === 403) throw new Error('Zotero refused the key. Check the user ID and the key, and that the key may read your library.')
    if (!answer.ok) throw new Error(`Zotero answered ${answer.status}.`)
    return answer
  }
  const search = async () => {
    setBusy('Looking in your Zotero library…')
    try {
      const found = await (await api(`/items/top?format=json&include=data,bib&style=apa&limit=50&sort=dateModified${query.trim() ? `&q=${encodeURIComponent(query.trim())}` : ''}`)).json()
      setItems(found); setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  const openPdf = async (item: ZItem) => {
    setBusy('Fetching the PDF…')
    try {
      const children: ZItem[] = await (await api(`/items/${item.key}/children?format=json`)).json()
      const pdf = children.find(child => (child.data as { contentType?: string }).contentType === 'application/pdf')
      if (!pdf) { setBusy('This item has no PDF stored in Zotero.'); return }
      const blob = await (await api(`/items/${pdf.key}/file`)).blob()
      openFileNow(new File([blob], `${(item.data.title ?? 'Zotero item').slice(0, 100).replace(/[\\/:*?"<>|]+/g, ' ')}.pdf`, { type: 'application/pdf' }))
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  if (!account) return <>
    <p className="guide-wait">See your Zotero library here and open its PDFs beside your notes. Make a key at zotero.org/settings/keys (allow it to read your library); your user ID is shown on the same page. The key stays on this device.</p>
    <form className="sources-form" onSubmit={e => { e.preventDefault(); if (user.trim() && key.trim()) setAccount({ user: user.trim(), key: key.trim() }) }}>
      <input value={user} onChange={e => setUser(e.target.value)} placeholder="Your user ID (a number)" aria-label="Zotero user ID" inputMode="numeric" />
      <input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="Your key" aria-label="Zotero key" autoComplete="off" />
      <div className="device-ai-row">
        <button className="soft" type="button" onClick={() => openLink('https://www.zotero.org/settings/keys')}>Make a key</button>
        <button className="primary" disabled={!user.trim() || !key.trim()}>Connect</button>
      </div>
    </form>
  </>
  return <>
    <form className="device-ai-row" onSubmit={e => { e.preventDefault(); void search() }}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your library (or leave empty for the latest)" aria-label="Search Zotero" />
      <button className="primary" disabled={!!busy}>Show</button>
      <button type="button" className="soft" onClick={() => { setAccount(null); setItems(null) }}>Forget the key</button>
    </form>
    {busy && <p className="guide-wait">{busy}</p>}
    {items && !items.length && <p className="guide-wait">Nothing found.</p>}
    <ul className="sources-list">
      {items?.map(item => <li key={item.key}><div>
        <strong>{item.data.title ?? 'Untitled'}</strong>
        <span>{(item.data.creators ?? []).slice(0, 3).map(c => c.lastName ?? c.name).filter(Boolean).join(', ')}{item.data.date ? `, ${item.data.date}` : ''}</span>
        <div className="device-ai-row">
          {(item.meta?.numChildren ?? 0) > 0 && <button className="soft" onClick={() => void openPdf(item)}>Read the PDF</button>}
          {item.bib && <button className="soft" onClick={() => sendQuote({ text: new DOMParser().parseFromString(item.bib!, 'text/html').body.textContent!.trim(), source: 'Zotero', table: true })}>Reference into my notes</button>}
          {(item.data.DOI || item.data.url) && <button className="soft" onClick={() => openLink(item.data.DOI ? `https://doi.org/${item.data.DOI}` : item.data.url!)}>See it</button>}
        </div>
      </div></li>)}
    </ul>
  </>
}
