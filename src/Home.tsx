import { lazy, Suspense, useEffect, useState } from 'react'
import { uiLocale } from './lib/language'
import { BookCheck, Trophy, Ellipsis, Folders, Globe, BookOpenText, CalendarCheck, CalendarClock, Clock, Flame, FolderOpen, LayoutGrid, FolderPlus, Library, NotebookText, Pencil, Quote, Star, Target, Trash2, X } from 'lucide-react'
import { usePref } from './lib/prefs'
import { baseName, extensionOf, loadNote, PICTURE_EXTENSIONS, type Shelved } from './lib/platform'
import { KINDS as FAMILIES } from './lib/kinds'
import { asTime, finishedIn, finishedOn, markFinished, planToday, progressOf, readingDays, readingStats, setPlan, setYearGoal, spentOn, timeLeft, yearGoal, type Plan } from './lib/reading'
const YearInBooks = lazy(() => import('./YearInBooks'))
import { folders } from './lib/folders'
import { Menu, Tool } from './ui'
import { markTried, type Feature } from './lib/features'

// What a book is, said plainly, and the shelves it can be filtered into: from the same families of endings the
// viewers use (lib/kinds.ts), so every kind of file is named for what it is.
const BOOKS: Record<string, string> = {
  pdf: 'PDFs', epub: 'Books', mobi: 'Books', azw: 'Books', azw3: 'Books', kf8: 'Books', fb2: 'Books', fbz: 'Books', djvu: 'Books', djv: 'Books',
  cbz: 'Comics', cbr: 'Comics', cb7: 'Comics', cbt: 'Comics', txt: 'Documents', md: 'Documents', markdown: 'Documents', html: 'Documents', htm: 'Documents',
}
const FAMILY_NAMES: [keyof typeof FAMILIES, string][] = [
  ['document', 'Documents'], ['slides', 'Slides'], ['sheet', 'Spreadsheets'], ['data', 'Spreadsheets'], ['sqlite', 'Spreadsheets'],
  ['audio', 'Recordings'], ['midi', 'Recordings'], ['video', 'Videos'], ['picture', 'Pictures'], ['archive', 'Archives'], ['email', 'Email'],
  ['zim', 'Libraries'], ['map', 'Maps'], ['model', '3D models'], ['font', 'Fonts'], ['diagram', 'Diagrams'], ['dxf', 'Diagrams'],
  ['music', 'Music'], ['molecule', 'Molecules'], ['notebook', 'Notebooks'], ['tex', 'Documents'], ['calendar', 'Calendars'], ['contacts', 'Contacts'],
  ['subtitles', 'Subtitles'], ['references', 'References'], ['kicad', 'Circuit boards'], ['gerber', 'Circuit boards'], ['locked', 'Locked files'],
  ['program', 'Programs'], ['shortcut', 'Shortcuts'], ['savedPage', 'Web pages'], ['torrent', 'Torrents'], ['plist', 'Data'], ['numpy', 'Data'], ['iwork', 'Documents'],
  ['access', 'Spreadsheets'], ['dicom', 'Pictures'], ['hdf', 'Data'], ['guitar', 'Music'], ['abc', 'Music'], ['xps', 'Documents'], ['dwg', 'Diagrams'],
  ['bpmn', 'Diagrams'], ['pgp', 'Locked files'], ['chm', 'Documents'], ['onenote', 'Notebooks'], ['project', 'Plans'], ['odp', 'Slides'], ['cert', 'Locked files'], ['mindmap', 'Diagrams'], ['playlist', 'Music'], ['illustrator', 'Pictures'], ['flash', 'Videos'], ['tracker', 'Music'], ['postscript', 'Documents'], ['pst', 'Email'], ['odg', 'Diagrams'], ['code', 'Code'],
]
// Kinds shown through another kind's viewer (lib/turn.ts), by what they are.
const TURNED_AS: [string, string][] = [
  ['Spreadsheets', 'sav zsav por dta sas7bdat xpt rds rdata rda mat arrow feather ipc sxc stc gsheet ots'], ['Documents', 'wpd wp wp5 wp6 wps pub sxw stw fodt enex htmlz txtz hwp hwpx gdoc gform odf'], ['Slides', 'sxi sti gslides thmx'],
  ['Pictures', 'livp pes dst exp jef emf wmf fig xd afdesign afphoto afpub cdr indd indt pdn idml'], ['Diagrams', 'vsd vss sxd std vsdx vssx vstx vsdm ggb gdraw dwfx'], ['Web pages', 'webarchive'], ['Flashcards', 'apkg colpkg'], ['Maps', 'fit igc osm'],
  ['AI models', 'safetensors gguf'], ['Projects', 'prproj als'],
  ['Code', 'wasm'], ['Email', 'emlx oft'], ['Fonts', 'eot'], ['Books', 'kepub ibooks'], ['Music', 'rmi smf mscz mscx'],
]
const kindOf = (name: string) => {
  const ext = extensionOf(name)
  if ((FAMILIES.turned as readonly string[]).includes(ext)) return TURNED_AS.find(([, endings]) => endings.split(' ').includes(ext))?.[0] ?? '3D models'
  if (BOOKS[ext]) return BOOKS[ext]
  if (PICTURE_EXTENSIONS.includes(ext)) return 'Pictures'
  return FAMILY_NAMES.find(([family]) => (FAMILIES[family] as readonly string[]).includes(ext))?.[1] ?? 'Files'
}
// Only what is read or played through has a place to come back to: a picture or an archive has no "% read".
const GOES_ON = ['PDFs', 'Books', 'Comics', 'Documents', 'Slides', 'Recordings', 'Videos', 'Libraries', 'Notebooks', 'Code']
const goesOn = (name: string) => GOES_ON.includes(kindOf(name))
// Sound and video are played through, not read.
const doneWord = (name: string) => ['Recordings', 'Videos'].includes(kindOf(name)) ? 'played' : 'read'

// A file without a cover of its own shows its name on a light sheet, in the colour of its kind: the colour says what it is.
const TINTS: Record<string, string> = {
  PDFs: '#e0483e', Books: '#8a5cf6', Comics: '#e8598b', Documents: '#2f6fed', Slides: '#e8772e', Spreadsheets: '#1f9d61', Recordings: '#d9488b', Music: '#d9488b', Videos: '#7a5af8',
  Pictures: '#0ea5b7', Archives: '#b7791f', Email: '#2b8ae0', Libraries: '#4f6f52', Maps: '#2f9e6e', '3D models': '#6a7bd6', Fonts: '#50525c', Diagrams: '#0f9b8e', Notebooks: '#e8772e', Code: '#5566d8', Data: '#1f9d61', Calendars: '#e0483e', Contacts: '#2b8ae0',
}


function Cover({ name, cover, large }: { name: string; cover?: string; large?: boolean }) {
  return cover
    ? <img className={large ? 'cover large' : 'cover'} src={cover} alt="" />
    : (
      <span className={large ? 'cover large bound' : 'cover bound'} style={{ '--tint': TINTS[kindOf(name)] ?? '#71737d' } as React.CSSProperties}>
        <span className="bound-title">{baseName(name)}</span>
        <span className="bound-kind">{extensionOf(name)}</span>
      </span>
    )
}

export default function Home({ switcher, books, covers, favourites, goal, onOpen, onBrowse, onRemove, onFavourite, onQuickNotes, onWebPage, onFolder, starts, total, onAtlas }: {
  // Library and Notes, side by side in the title's place (App.tsx).
  switcher?: React.ReactNode
  books: Shelved[]
  covers: Record<string, string>
  favourites: string[]
  goal: number
  onOpen(name: string): void
  onBrowse(): void
  onRemove(name: string): void
  onFavourite(name: string): void
  onQuickNotes(): void
  onWebPage(): void
  onFolder(id?: string): void
  // A few things to try, new ones first, and the Atlas with every tool (Shell.tsx).
  starts: Feature[]
  total: number
  onAtlas(): void
}) {
  const folderList = folders()
  const [wanted, setWanted] = useState('')
  const [shelfName, setShelfName] = useState('All')
  const [order, setOrder] = useState(() => localStorage.getItem('sidepage:order') ?? 'recent')
  const stats = readingStats()
  // Books read this year against the year's goal; marking one read or not shows at once.
  const [, setMarked] = useState(0)
  useEffect(() => { const again = () => setMarked(n => n + 1); addEventListener('sidepage:finished', again); return () => removeEventListener('sidepage:finished', again) }, [])
  const thisYear = new Date().getFullYear()
  const readThisYear = finishedIn(thisYear).length
  const goalBooks = yearGoal()
  const [telling, setTelling] = useState(false)
  const readDay = (name: string) => { const date = finishedOn(name); return date ? new Date(`${date}T12:00`).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', year: date.startsWith(String(thisYear)) ? undefined : 'numeric' }) : '' }
  // Plans: re-read whenever one is set, so the list below follows.
  const [planned] = usePref<Record<string, Plan>>('plans', {})
  const plannedBooks = books.filter(book => planned[book.name])
  const pickDate = (name: string) => {
    const input = document.createElement('input')
    input.type = 'date'
    input.min = new Date().toLocaleDateString('en-CA')
    input.value = planned[name]?.by ?? new Date(Date.now() + 14 * 86_400_000).toLocaleDateString('en-CA')
    input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:50%;top:50%'
    document.body.append(input)
    input.addEventListener('change', () => { if (input.value) setPlan(name, input.value); input.remove() })
    input.addEventListener('blur', () => setTimeout(() => input.remove(), 400))
    try { input.showPicker() } catch { input.focus(); input.click() }
  }
  // One of your own highlights, a different one each day, to meet again.
  const [remembered, setRemembered] = useState<{ text: string; book: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const all: { text: string; book: string }[] = []
      for (const book of books) {
        const marks: { text: string }[] = JSON.parse((await loadNote(baseName(book.name), 'highlights.json')) ?? '[]')
        all.push(...marks.filter(mark => mark.text?.trim().length > 20).map(mark => ({ text: mark.text.replace(/\s+/g, ' ').trim(), book: book.name })))
      }
      if (!cancelled) setRemembered(all.length ? all[Math.floor(Date.now() / 86_400_000) % all.length] : null)
    })()
    return () => { cancelled = true }
  }, [books])
  const days = readingDays(84)
  const most = Math.max(30, ...days.map(day => day.minutes))
  const last = [...books].sort((a, b) => b.opened - a.opened)[0]

  // Shelves of your own ("Semester 1 — Biology"): a book can stand on several.
  const [mine, setMine] = usePref<Record<string, string[]>>('collections', {})
  const [placing, setPlacing] = useState<string | null>(null)
  // On a touch screen a book's own actions wait behind one button on its cover, as Apple Books and Play Books keep them.
  const [acting, setActing] = useState<string | null>(null)
  const [newShelf, setNewShelf] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const toggleOn = (shelf: string, book: string) => setMine({ ...mine, [shelf]: (mine[shelf] ?? []).includes(book) ? mine[shelf].filter(name => name !== book) : [...(mine[shelf] ?? []), book] })
  const shelves = ['All', 'Favourites', 'Reading', 'Finished', ...Object.keys(mine).sort((a, b) => a.localeCompare(b)), ...new Set(books.map(book => kindOf(book.name)))]
    .filter(name => name === 'All' || name in mine || books.some(book => onShelf(book, name)))
  function onShelf(book: Shelved, name: string) {
    const read = progressOf(book.name)
    if (name === 'All') return true
    if (name in mine) return mine[name].includes(book.name)
    if (name === 'Favourites') return favourites.includes(book.name)
    if (name === 'Reading') return read > 0.01 && read < 0.97
    if (name === 'Finished') return read >= 0.97
    return kindOf(book.name) === name
  }
  const shown = [...books]
    .filter(book => onShelf(book, shelves.includes(shelfName) ? shelfName : 'All') && book.name.toLowerCase().includes(wanted.trim().toLowerCase()))
    .sort((a, b) =>
      Number(favourites.includes(b.name)) - Number(favourites.includes(a.name))
      || (order === 'title' ? baseName(a.name).localeCompare(baseName(b.name)) : order === 'progress' ? progressOf(b.name) - progressOf(a.name) : b.opened - a.opened))

  return (
    <div className="home calm">
      <div className="home-inner">
        {/* Calm: the library first. The tools are in the top bar; Home is what you read. */}
        <header className="home-top">
          <div>
            {switcher ?? <h1>Library</h1>}
            {books.length > 0 && <p className="home-day">{books.length} {books.length === 1 ? 'file' : 'files'}{stats.today ? ` · ${asTime(stats.today)} read today` : ''}</p>}
          </div>
          <div className="home-actions">
            <Menu icon={Ellipsis} label="More ways to start" quiet>
              <Tool icon={Globe} label="Read a web page" hint="Read an article from the web beside your notes" onClick={onWebPage} />
              <Tool icon={NotebookText} label="New note" hint="A page of its own, beside no book" onClick={onQuickNotes} />
            </Menu>
            <button className="soft" onClick={() => onFolder()} title="Open a folder of files and move through them"><Folders size={18} aria-hidden /> Folder</button>
            <button className="primary" onClick={onBrowse}><FolderOpen size={18} aria-hidden /> Open a book</button>
          </div>
        </header>

        {/* No library yet: a few ways in, so the first visit is not an empty page. */}
        {!books.length && (
          <section className="home-starts" aria-label="Starting points">
            {starts.slice(0, 4).map(feature => (
              <button key={feature.id} className="home-start" title={feature.does} onClick={() => { markTried(feature.id); feature.run() }}>
                <feature.icon size={17} aria-hidden />
                <span>{feature.name}</span>
              </button>
            ))}
            <button className="home-start all" onClick={onAtlas}><LayoutGrid size={17} aria-hidden /><span>{`All ${total} tools`}</span></button>
          </section>
        )}

        {!books.length && (
          <button className="home-empty" onClick={onBrowse}>
            <img src="./favicon.svg" alt="" />
            <strong>Read on one side, think on the other.</strong>
            <span>Open a book, a document, a slide deck or a picture, or drop one here. Your notes open beside it.</span>
            <span className="home-formats">PDF · EPUB · MOBI · DJVU · comics · Word · slides · spreadsheets · email · archives · offline Wikipedia · fonts · data · maps · 3D models · music · molecules · notebooks · code · audio · video · pictures · and any other file</span>
          </button>
        )}

        {last && (
          <div className="home-row">
            <button className="hero" onClick={() => onOpen(last.name)}>
              <Cover name={last.name} cover={covers[last.name]} large />
              <span className="hero-text">
                <span className="eyebrow">Continue reading</span>
                <span className="hero-title">{baseName(last.name)}</span>
                <span className="hero-meta">{kindOf(last.name).replace(/s$/, '')}{finishedOn(last.name) ? ` · read on ${readDay(last.name)}` : goesOn(last.name) ? ` · ${Math.round(progressOf(last.name) * 100)}% ${doneWord(last.name)}${timeLeft(last.name) ? ` · about ${asTime(timeLeft(last.name))} left` : ''}` : ''}</span>
                {goesOn(last.name) && <span className="meter"><i style={{ width: `${Math.round(progressOf(last.name) * 100)}%` }} /></span>}
                <span className="hero-go"><BookOpenText size={17} aria-hidden /> {goesOn(last.name) ? 'Pick up where you left off' : 'Open it again'}</span>
                {goesOn(last.name) && !planned[last.name] && <span className="hero-plan" role="button" tabIndex={0} onClick={e => { e.stopPropagation(); pickDate(last.name) }}><CalendarClock size={14} aria-hidden /> Set a day to finish it by</span>}
              </span>
            </button>
            <details className="reading-line" aria-label="Your reading">
              <summary>
                <span><Clock size={15} aria-hidden /> {goal > 0 ? `${asTime(stats.today)} of ${asTime(goal)} today` : `${asTime(stats.today)} today`}</span>
                <span><Target size={15} aria-hidden /> {`${asTime(stats.week)} this week`}</span>
                <span><Flame size={15} aria-hidden /> {`${stats.streak} ${stats.streak === 1 ? 'day' : 'days'} in a row`}</span>
                {(goalBooks > 0 || readThisYear > 0) && <span><Trophy size={15} aria-hidden /> {goalBooks > 0 ? `${readThisYear} of ${goalBooks} books in ${thisYear}` : `${readThisYear} ${readThisYear === 1 ? 'book' : 'books'} read in ${thisYear}`}</span>}
              </summary>
              <div className="tile wide year-goal">
                <span className="eyebrow">{thisYear} reading challenge</span>
                <span className="year-goal-line">
                  <b>{readThisYear}</b> of
                  <input type="number" min={0} max={999} value={goalBooks || ''} placeholder="?" aria-label={`Books to read in ${thisYear}`} onChange={e => setYearGoal(Number(e.target.value))} />
                  books{goalBooks > 0 && readThisYear >= goalBooks ? ': done!' : goalBooks > 0 ? `, ${Math.max(0, Math.ceil((goalBooks - readThisYear) / Math.max(1, 12 - new Date().getMonth())))} a month to get there` : ''}
                </span>
                {goalBooks > 0 && <span className="meter"><i style={{ width: `${Math.min(100, Math.round((readThisYear / goalBooks) * 100))}%` }} /></span>}
                <button className="soft" onClick={() => setTelling(true)}><BookCheck size={15} aria-hidden /> Your year in books</button>
              </div>
              <div className="tile wide">
                <span className="eyebrow">Last twelve weeks</span>
                <div className="heat" role="img" aria-label="Minutes read on each of the last 84 days">
                  {days.map(({ date, minutes }) => (
                    <i
                      key={date.toDateString()}
                      title={`${date.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' })}: ${minutes ? asTime(minutes) : 'nothing read'}`}
                      style={{ opacity: minutes ? 0.25 + 0.75 * Math.min(1, minutes / most) : undefined }}
                      className={minutes ? 'read' : undefined}
                    />
                  ))}
                </div>
              </div>
            </details>
          </div>
        )}

        {folderList.length > 0 && (
          <section className="home-folders" aria-label="Your folders">
            <h2 className="shelf-title"><Folders size={16} aria-hidden /> Your folders</h2>
            <div className="home-folder-row">
              {folderList.map(folder => (
                <button key={folder.id} className="home-folder" onClick={() => onFolder(folder.id)}>
                  <FolderOpen size={22} aria-hidden />
                  <span className="home-folder-name">{folder.name}</span>
                  <span className="home-folder-kind">{folder.kind === 'kept' ? 'Kept in Sidepage' : folder.kind === 'path' ? 'On this computer' : folder.kind === 'tree' ? 'On this device' : 'In this browser'}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {plannedBooks.length > 0 && (
          <section className="plans" aria-label="Reading plans">
            <h2 className="shelf-title"><CalendarClock size={16} aria-hidden /> Today's reading</h2>
            {plannedBooks.map(book => {
              const today = planToday(book.name)!
              const left = Math.max(0, today.target - today.read)
              return (
                <div key={book.name} className={today.done ? 'plan done' : today.late ? 'plan late' : 'plan'}>
                  <button className="plan-book" onClick={() => onOpen(book.name)}>
                    <span className="plan-name">{baseName(book.name)}</span>
                    <span className="book-meta">
                      {today.late ? 'The finish day has passed' : `Finish by ${today.by.toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short' })} · ${today.daysLeft} day${today.daysLeft === 1 ? '' : 's'} left`}
                    </span>
                    <span className="meter plan-meter">
                      <i style={{ width: `${Math.round(today.read * 100)}%` }} />
                      <b style={{ left: `${Math.round(today.target * 100)}%` }} title="Today's mark" />
                    </span>
                  </button>
                  <span className="plan-state">
                    {today.done ? <><CalendarCheck size={16} aria-hidden /> Done for today</> : `Read to ${Math.round(today.target * 100)}% today · ${Math.max(1, Math.round(left * 100))}% to go`}
                  </span>
                  <button className="tool" title="Change the finish day" aria-label="Change the finish day" onClick={() => pickDate(book.name)}><CalendarClock size={16} aria-hidden /></button>
                  <button className="tool" title="Drop this plan" aria-label="Drop this plan" onClick={() => setPlan(book.name, null)}><X size={16} aria-hidden /></button>
                </div>
              )
            })}
          </section>
        )}


        {books.length > 0 && <>
          <div className="shelf-head">
            <h2 className="shelf-title"><Library size={16} aria-hidden /> Your library</h2>
            <span className="spacer" />
            {books.length > 6 && <input className="shelf-search" value={wanted} placeholder={`Search ${books.length} books`} onChange={e => setWanted(e.target.value)} />}
            <select className="shelf-order" value={order} onChange={e => { setOrder(e.target.value); localStorage.setItem('sidepage:order', e.target.value) }} title="Order of the books">
              <option value="recent">Recently opened</option>
              <option value="title">By title</option>
              <option value="progress">Furthest read</option>
            </select>
          </div>
          {shelves.length > 1 && (
            <div className="chips" role="group" aria-label="Shelves">
              {shelves.map(name => (
                <button key={name} className={[(shelves.includes(shelfName) ? shelfName : 'All') === name ? 'chip on' : 'chip', name in mine ? 'own' : ''].join(' ')} onClick={() => setShelfName(name)}>
                  {name} <span>{books.filter(book => onShelf(book, name)).length}</span>
                </button>
              ))}
            </div>
          )}
          {shelfName in mine && (
            <div className="shelf-tools">
              {renaming !== null
                ? <form className="ask" onSubmit={e => {
                    e.preventDefault()
                    const name = renaming.trim()
                    setRenaming(null)
                    if (!name || name === shelfName || name in mine) return
                    const next = { ...mine, [name]: mine[shelfName] }
                    delete next[shelfName]
                    setMine(next)
                    setShelfName(name)
                  }}>
                    <input autoFocus value={renaming} onChange={e => setRenaming(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setRenaming(null) }} />
                    <button className="primary">Rename</button>
                  </form>
                : <button className="soft" onClick={() => setRenaming(shelfName)}><Pencil size={15} aria-hidden /> Rename the shelf</button>}
              <button className={sure ? 'soft danger' : 'soft'} onClick={() => {
                // Asked twice: the first tap only says what a second tap will do.
                if (!sure) { setSure(true); setTimeout(() => setSure(false), 3500); return }
                const next = { ...mine }
                delete next[shelfName]
                setMine(next)
                setShelfName('All')
                setSure(false)
              }}><Trash2 size={15} aria-hidden /> {sure ? 'Tap again: the books stay in your library' : 'Take the shelf down'}</button>
            </div>
          )}
          <ul className="bookcase">
            {shown.map(book => (
              <li key={book.name} className={acting === book.name ? 'acting' : undefined}>
                <button className="book-more" aria-label="This book's actions" aria-expanded={acting === book.name} onClick={() => setActing(acting === book.name ? null : book.name)}><Ellipsis size={16} aria-hidden /></button>
                <button className="book" onClick={() => onOpen(book.name)}>
                  <Cover name={book.name} cover={covers[book.name]} />
                  <span className="book-name">{baseName(book.name)}</span>
                  <span className="book-meta">{finishedOn(book.name) ? `Read · ${readDay(book.name)}` : goesOn(book.name) ? `${Math.round(progressOf(book.name) * 100)}% ${doneWord(book.name)}` : kindOf(book.name).replace(/s$/, '')}{spentOn(book.name) >= 1 ? ` · ${asTime(Math.round(spentOn(book.name)))}` : ''}</span>
                  {goesOn(book.name) && <span className="meter"><i style={{ width: `${Math.round(progressOf(book.name) * 100)}%` }} /></span>}
                </button>
                <button
                  className={favourites.includes(book.name) ? 'book-star on' : 'book-star'}
                  title={favourites.includes(book.name) ? 'No longer a favourite' : 'Keep at the front as a favourite'}
                  aria-label="Favourite" aria-pressed={favourites.includes(book.name)} onClick={() => onFavourite(book.name)}
                ><Star size={15} aria-hidden /></button>
                <button className={planned[book.name] ? 'book-plan on' : 'book-plan'} title={planned[book.name] ? `Finish by ${planned[book.name].by}` : 'Set a day to finish it by'} aria-label="Plan" onClick={() => pickDate(book.name)}><CalendarClock size={15} aria-hidden /></button>
                <button className={Object.values(mine).some(list => list.includes(book.name)) ? 'book-shelve on' : 'book-shelve'} title="Put on a shelf of your own" aria-label="Shelves" onClick={() => { setPlacing(placing === book.name ? null : book.name); setNewShelf('') }}><FolderPlus size={15} aria-hidden /></button>
                {placing === book.name && <>
                  <div className="menu-backdrop" onClick={() => setPlacing(null)} />
                  <div className="menu shelf-picker">
                    <p className="menu-head">Shelves</p>
                    {Object.keys(mine).sort((a, b) => a.localeCompare(b)).map(shelf => (
                      <label key={shelf} className="menu-row"><span>{shelf}</span><input type="checkbox" checked={mine[shelf].includes(book.name)} onChange={() => toggleOn(shelf, book.name)} /></label>
                    ))}
                    <form className="ask" onSubmit={e => { e.preventDefault(); const name = newShelf.trim(); if (!name) return; setMine({ ...mine, [name]: [...(mine[name] ?? []).filter(other => other !== book.name), book.name] }); setNewShelf('') }}>
                      <input value={newShelf} placeholder="A new shelf, e.g. Semester 1" onChange={e => setNewShelf(e.target.value)} />
                      <button className="primary" disabled={!newShelf.trim()}>Add</button>
                    </form>
                  </div>
                </>}
                {goesOn(book.name) && <button className={finishedOn(book.name) ? 'book-done on' : 'book-done'} title={finishedOn(book.name) ? `Read on ${readDay(book.name)}: mark it not read` : 'Mark it read, for this year’s count'} aria-label="Read" aria-pressed={!!finishedOn(book.name)} onClick={() => markFinished(book.name, !finishedOn(book.name))}><BookCheck size={15} aria-hidden /></button>}
                <button className="book-remove" title="Remove from the library" aria-label="Remove from the library" onClick={() => onRemove(book.name)}><X size={15} aria-hidden /></button>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="home-none">No book here matches.</p>}
        </>}

        {remembered && (
          <button className="remembered" onClick={() => onOpen(remembered.book)}>
            <Quote size={18} aria-hidden />
            <span><q>{remembered.text.length > 320 ? `${remembered.text.slice(0, 320)}…` : remembered.text}</q><small>You highlighted this in {baseName(remembered.book)}</small></span>
          </button>
        )}
      </div>
      {telling && <Suspense fallback={null}><YearInBooks covers={covers} onClose={() => setTelling(false)} onOpen={name => { setTelling(false); onOpen(name) }} /></Suspense>}
    </div>
  )
}
