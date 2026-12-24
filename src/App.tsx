import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { DockviewReact, type DockviewApi, type DockviewTheme, type DockviewReadyEvent, type IDockviewHeaderActionsProps, type IDockviewPanelProps } from 'dockview-react'
import { ErrorBoundary } from 'react-error-boundary'
import { ListMusic, SquareSplitHorizontal, QrCode,
  Combine, PanelRight, Coffee, MoonStar, Columns2, FolderCog, FolderOpen, LayoutDashboard, Moon, NotebookPen, Package, PanelTop, PenLine, Rows2, Archive, ArchiveRestore, Highlighter, FileDown, GraduationCap, Maximize2, Minimize2, Share2, Send, Sun, SunMoon, Workflow, Command as CommandIcon, CircleHelp, RefreshCw, MonitorSmartphone, Gauge, ChevronDown, Timer, ChevronLeft, ChevronRight, Folders, MessageCircleQuestion, Network, ArrowLeftRight, BookOpen, CalendarPlus, Globe, BookMarked, BookOpenText, Home as HomeIcon, NotebookText, Ruler, Sparkles, Languages, Brain, Telescope, Users, Settings2, X, FileText, Cpu, Library, SpellCheck2, BookDown, ScanLine, Map as MapIcon, GitBranch, Mic,
  Rss, Code, Sigma, Square, DatabaseZap, FileSearch, Archive as ArchiveIcon, Mail, Type, Image as ImageIcon, Music, FlaskConical, Calculator, ChartColumn, Waypoints, Volume2, Camera, FileUp, Database, Shapes, Table2, LayoutTemplate, Activity, LayoutGrid, Quote, Search, Zap, FilePlus2, ListTodo, Hash, FileImage, Images, ImageDown, GitCompareArrows, Crop, BookCopy, Tags, CopyCheck , Stamp , FileType , ChartPie , PencilLine , Mails , Clapperboard , GalleryVertical , IdCard , MonitorPlay, FileMinus2, Grid2x2, SwatchBook, TableProperties, Metronome, AudioWaveform, Film, Scissors, Contrast, Paperclip, Frame, Grid3x3, ScanFace, ContactRound, Dices, Percent, CalendarRange, StretchHorizontal, CalendarHeart, FileCheck2, TextSearch, Grid2x2Check, Award, Receipt, Diff, Atom, Keyboard, ScanSearch } from 'lucide-react'
import { bookmarksFile } from './lib/reading'
import NotesSearch from './notes/NotesSearch'
import { coverOf } from './lib/reading'
import Home from './Home'
import { canUpdateInPlace, fetchesItself, findUpdate, restart, updatesByThemselves, updatesHere, type Update } from './lib/update'
import { Comfort, FocusClock, LookUp, Palette, SittingCard, Soundscape, StudyTimer, Translator, VoiceSettings, useScreenOn, type Command } from './Extras'
import { beginSitting, endSitting, type Sitting } from './lib/session'
import { ACCENTS, applyAccent, usePref, type Accent, getPref, setPref } from './lib/prefs'
import { OCR_LANGUAGES } from './lib/ocr'
import { LANGUAGES, setLanguage, uiLanguage, type Language } from './lib/language'
import { bibliography, CiteDialog, openCite } from './viewers/Cite'
import { Tool, Menu } from './ui'
import { canBeside, goBeside, onJot, stepBack } from './lib/beside'
import { Atlas, Drawer, FirstTip, MoreSheet, Rail, TabBar, TopTools, useForm } from './Shell'
import { VERBS, isFresh, type Feature, type Verb } from './lib/features'
import { askInsert } from './lib/noteInsert'
import 'dockview-react/dist/styles/dockview.css'
import {
  loadNote, saveNote,
  baseName, finishSaving, moveNotebook, saveWaiting, canPickNotesFolder, chooseNotesFolder, extensionOf, fromShelf, isShown, notesFolder, onClip, onFindInNotes, onGoToPlace, onOpenBookByName, onQuote, sendClip, sendQuote,
  onNotesFolderChange, openOutside, onOpenedFiles, onOpenFileNow, pickFile, placeNow, tellPlace, restoreNotesFolder, saveFileAs, shelf, shelve, unshelve, type Shelved,
  onAskAiRequest,
} from './lib/platform'
import { BUNDLE_EXTENSION, packBundle, unpackBundle } from './lib/bundle'
import { withDetectedType } from './lib/sniff'
import { deviceIsDark, setTheme, THEME_CHOICES, useThemeChoice, type ThemeChoice } from './lib/theme'
import { BACKUP_EXTENSION, packBackup, restoreBackup } from './lib/backup'
import { addReadingTime, addSpent, asTime } from './lib/reading'
import { shareFile } from './lib/share'

// The panels float a little apart, each a sheet of its own.
const PANELS: DockviewTheme = { name: 'sidepage', className: 'dockview-theme-light', gap: 4, dndOverlayMounting: 'absolute', dndPanelOverlay: 'group' }
// Reading side by side: the books meet with a hairline between them.
const PANELS_READING: DockviewTheme = { ...PANELS, name: 'sidepage-reading', gap: 2 }

const isTauriApp = '__TAURI_INTERNALS__' in window

import { viewerFor, viewerOrAny } from './viewers/registry'
import { FileMenu, printFile } from './viewers/FileMenu'
import { KINDS } from './lib/kinds'
import { journalDay, metaNow, newNote, noteList, noteListNow, onNotesChanged, openNoteNow, setMeta, titleOf } from './lib/notebooks'
import { plainProblem } from './lib/problems'
import { Asks } from './Asks'
const WrittenNote = lazy(() => import('./notes/WrittenNote'))
const Desk = lazy(() => import('./notes/Desk'))
const QuickCapture = lazy(() => import('./notes/Capture'))
const DeskPanel = ({ params }: IDockviewPanelProps<{ at?: { tab?: string; tag?: string } }>) => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><Desk at={params.at} /></Suspense></ErrorBoundary>
const CanvasNote = lazy(() => import('./notes/CanvasNote'))
const MindMapNote = lazy(() => import('./notes/MindMapNote'))
const GraphView = lazy(() => import('./notes/GraphView'))
const ReviewView = lazy(() => import('./notes/ReviewView'))
const GuideView = lazy(() => import('./notes/GuideView'))
const GuidePanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><GuideView /></Suspense></ErrorBoundary>

const PAPERS = ['blank', 'lined', 'grid', 'dots'] as const
type Paper = (typeof PAPERS)[number]

const NOTE_KINDS = {
  written: { title: 'Notes', component: WrittenNote },
  canvas: { title: 'Canvas', component: CanvasNote },
  mindmap: { title: 'Mind map', component: MindMapNote },
} as const
type NoteKind = keyof typeof NOTE_KINDS
// A note of its own is called by its title; one beside a book, by what it is and the book.
const noteTabTitle = (kind: NoteKind, notebook: string) => {
  const meta = metaNow(notebook)
  if (!meta.free) return `${NOTE_KINDS[kind].title} · ${notebook}`
  const title = titleOf(notebook)
  return `${meta.icon ? `${meta.icon} ` : ''}${title.length > 34 ? `${title.slice(0, 33)}…` : title}${kind === 'written' ? '' : ` · ${NOTE_KINDS[kind].title}`}`
}


// Side by side on wide screens, stacked on a tablet held upright, one tab strip on a phone.
const LAYOUTS = { auto: 'Automatic', side: 'Side by side', stacked: 'Book above notes', tabs: 'One at a time' } as const
type Layout = keyof typeof LAYOUTS
const LAYOUT_ICONS = { auto: LayoutDashboard, side: Columns2, stacked: Rows2, tabs: PanelTop } as const
const THEME_ICONS = { auto: SunMoon, light: Sun, sepia: Coffee, dark: Moon, black: MoonStar } as const
const THEME_NAMES = { auto: 'Follow the device', light: 'Light', sepia: 'Sepia', dark: 'Dark', black: 'Black' } as const
// The theme button goes round the looks that differ; following the device is chosen in the More menu.
const CYCLE = ['light', 'sepia', 'dark', 'black'] as const
// The choice after this one, going round.
const next = <T,>(all: readonly T[], current: T) => all[(all.indexOf(current) + 1) % all.length]
const chosenLayout = () => (localStorage.getItem('sidepage:layout') as Layout) || 'auto'
// Where notes go relative to the book. "Automatic" follows the screen: beside the book when it is wider than
// tall, below it when held upright, and in the same tab strip on a phone.
const besideBook = () => {
  const layout = chosenLayout()
  if (layout === 'side') return 'right'
  if (layout === 'stacked') return 'below'
  if (layout === 'tabs') return 'within'
  return window.innerWidth < 700 ? 'within' : window.innerWidth < window.innerHeight ? 'below' : 'right'
}
const besideNotes = () => (({ within: 'within', below: 'above', right: 'left' }) as const)[besideBook()]

// One panel failing must not take the rest of the workspace with it.
const Broken = ({ error }: { error: unknown }) => (
  <div className="viewer-message">This panel stopped working. {plainProblem(error)} Closing and opening it again usually helps.</div>
)

const Loading = () => <div className="viewer-message">Loading…</div>

function DocPanel({ params }: IDockviewPanelProps<{ file: File }>) {
  const Viewer = viewerOrAny(params.file.name)
  if (!Viewer) return <div className="viewer-message">Sidepage does not recognise this file, so it cannot open it yet.</div>
  // The mark says which book this panel holds, so its page can be found when the panel is not the first one open.
  return <>
    <span className="viewer-of" data-book={params.file.name} hidden />
    <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><Viewer file={params.file} /></Suspense></ErrorBoundary>
  </>
}

function NotePanel({ params }: IDockviewPanelProps<{ kind: NoteKind; notebook: string }>) {
  const Note = NOTE_KINDS[params.kind].component
  // Reload from the new place when the notes folder changes.
  const [storage, setStorage] = useState(0)
  useEffect(() => onNotesFolderChange(() => setStorage(n => n + 1)), [])
  return <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><Note key={storage} notebook={params.notebook} /></Suspense></ErrorBoundary>
}

const GraphPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><GraphView /></Suspense></ErrorBoundary>

const HighlightsView = lazy(() => import('./notes/HighlightsView'))
const CompareView = lazy(() => import('./notes/CompareView'))
const PapersView = lazy(() => import('./notes/PapersView'))
const AskView = lazy(() => import('./notes/AskView'))
const LinkView = lazy(() => import('./notes/LinkView'))
const PracticeView = lazy(() => import('./notes/PracticeView'))
const MethodsView = lazy(() => import('./notes/MethodsView'))
const ExploreView = lazy(() => import('./notes/ExploreView'))
const DeviceAiView = lazy(() => import('./notes/DeviceAiView'))
const SourcesView = lazy(() => import('./notes/SourcesView'))
const LanguageToolsView = lazy(() => import('./notes/LanguageToolsView'))
const ScanPages = lazy(() => import('./notes/ScanPages'))
const BringIn = lazy(() => import('./notes/BringIn'))
const Stitch = lazy(() => import('./notes/Stitch'))
const ShrinkPictures = lazy(() => import('./notes/Shrink'))
const Duplicates = lazy(() => import('./notes/Duplicates'))
const SheetDiff = lazy(() => import('./viewers/SheetDiff').then(m => ({ default: m.SheetDiff })))
const PictureDiff = lazy(() => import('./viewers/PictureDiff').then(m => ({ default: m.PictureDiff })))
// The tools that open as a sheet over everything (notes/ToolSheet.tsx), by the name they are opened by.
const TOOL_SHEETS = {
  'folder-search': lazy(() => import('./notes/FolderSearch')),
  'folder-sizes': lazy(() => import('./notes/FolderSizes')),
  'folder-compare': lazy(() => import('./notes/FolderCompare')),
  'rename-files': lazy(() => import('./notes/RenameFiles')),
  'mail-merge': lazy(() => import('./notes/MailMerge')),
  'join-tables': lazy(() => import('./notes/JoinTables')),
  'make-gif': lazy(() => import('./notes/MakeGif')),
  'watermark': lazy(() => import('./notes/WatermarkPictures')),
  'long-picture': lazy(() => import('./notes/LongPicture')),
  'id-photo': lazy(() => import('./notes/IdPhoto')),
  'record-screen': lazy(() => import('./notes/RecordScreen')),
  'poster': lazy(() => import('./notes/Poster')),
  'palette': lazy(() => import('./notes/PaletteSheet')),
  'folder-list': lazy(() => import('./notes/FolderList')),
  'labels': lazy(() => import('./notes/Labels')),
  'metronome': lazy(() => import('./notes/Metronome')),
  'tuner': lazy(() => import('./notes/Tuner')),
  'note-site': lazy(() => import('./notes/NoteSite')),
  'slideshow': lazy(() => import('./notes/Slideshow')),
  'split-recording': lazy(() => import('./notes/SplitRecording')),
  'frame-picture': lazy(() => import('./notes/FramePicture')),
  'picture-tiles': lazy(() => import('./notes/PictureTiles')),
  'hide-faces': lazy(() => import('./notes/HideFaces')),
  'table-contacts': lazy(() => import('./notes/TableContacts')),
  'pick-names': lazy(() => import('./notes/PickNames')),
  'marks': lazy(() => import('./notes/MarksSheet')),
  'timetable': lazy(() => import('./notes/Timetable')),
  'paper': lazy(() => import('./notes/PaperSheet')),
  'year-calendar': lazy(() => import('./notes/YearCalendar')),
  'test-paper': lazy(() => import('./notes/TestPaper')),
  'word-search': lazy(() => import('./notes/WordSearch')),
  'bingo': lazy(() => import('./notes/BingoSheet')),
  'certificates': lazy(() => import('./notes/Certificates')),
  'invoice': lazy(() => import('./notes/InvoiceSheet')),
  'picture-change': lazy(() => import('./notes/PictureChange')),
  'elements': lazy(() => import('./notes/PeriodicTable')),
  'type-book': lazy(() => import('./notes/TypeBook')),
  'join-pdfs': lazy(() => import('./notes/JoinPdfs')),
} satisfies Record<string, React.LazyExoticComponent<React.ComponentType<{ onClose(): void }>>>
type ToolSheetName = keyof typeof TOOL_SHEETS
const JoinRecordings = lazy(() => import('./notes/JoinRecordings'))
const MakeQr = lazy(() => import('./notes/MakeQr'))
const Collage = lazy(() => import('./notes/Collage'))
const PackFiles = lazy(() => import('./notes/Pack'))
const DiffView = lazy(() => import('./viewers/DiffView').then(m => ({ default: m.DiffView })))
const GitBackup = lazy(() => import('./notes/GitBackup'))
const VoiceCommands = lazy(() => import('./notes/VoiceCommands'))
const LibraryMapView = lazy(() => import('./notes/LibraryMapView'))
const TogetherView = lazy(() => import('./notes/TogetherView'))
const CarryOn = lazy(() => import('./notes/CarryOn'))
const SpeedRead = lazy(() => import('./notes/SpeedRead'))
const TogetherPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><TogetherView /></Suspense></ErrorBoundary>
const ExplorePanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><ExploreView /></Suspense></ErrorBoundary>
const DeviceAiPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><DeviceAiView /></Suspense></ErrorBoundary>
const LanguageToolsPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><LanguageToolsView /></Suspense></ErrorBoundary>
const LibraryMapPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><LibraryMapView /></Suspense></ErrorBoundary>
const SourcesPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><SourcesView /></Suspense></ErrorBoundary>
const MethodsPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><MethodsView /></Suspense></ErrorBoundary>
const PracticePanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><PracticeView /></Suspense></ErrorBoundary>
const LinkPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><LinkView /></Suspense></ErrorBoundary>
const FilesView = lazy(() => import('./notes/FilesView'))
const FilesPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><FilesView /></Suspense></ErrorBoundary>
const AskPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><AskView /></Suspense></ErrorBoundary>
const PapersPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><PapersView /></Suspense></ErrorBoundary>
const ComparePanel = ({ params }: IDockviewPanelProps<{ older?: string; newer?: string }>) => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><CompareView older={params.older} newer={params.newer} /></Suspense></ErrorBoundary>
const HighlightsPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><HighlightsView /></Suspense></ErrorBoundary>
const ReviewPanel = () => <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><ReviewView /></Suspense></ErrorBoundary>

// Books the reader set in a column of their own, beside the others: the automatic arrangement leaves them there.
const apart = new Set<string>()
// What the buttons at the end of each tab strip do; App fills these in.
const sides = { beside: (_group: string) => {}, openBeside: (_group: string) => {}, read: () => {} }

// At the end of each tab strip: put this book in its own column (or open another book beside it), and fill the
// window with this side alone, then show every side again.
function SideActions({ group, containerApi }: IDockviewHeaderActionsProps) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const again = () => redraw(n => n + 1)
    const watching = [containerApi.onDidMaximizedGroupChange(again), containerApi.onDidLayoutChange(again), containerApi.onDidActivePanelChange(again)]
    return () => watching.forEach(watch => watch.dispose())
  }, [containerApi])
  const books = group.panels.filter(panel => panel.id.startsWith('doc:'))
  const filled = group.api.isMaximized()
  const wide = window.innerWidth >= 700
  const shown = group.activePanel?.id.startsWith('doc:') ? (group.activePanel.params as { file?: File } | undefined)?.file : undefined
  return (
    <div className="side-actions">
      {shown && <FileMenu file={shown} />}
      {wide && books.length > 0 && !filled && (
        <button
          title={books.length > 1 ? 'Put this book in its own column, beside the others' : 'Open another book beside this one'}
          aria-label={books.length > 1 ? 'Put this book beside' : 'Open a book beside'}
          onClick={() => (books.length > 1 ? sides.beside(group.id) : sides.openBeside(group.id))}
        ><Columns2 size={17} aria-hidden /></button>
      )}
      {wide && !filled && books.length > 0 && containerApi.groups.filter(other => other.panels.some(panel => panel.id.startsWith('doc:'))).length > 1 && (
        <button
          title="Read side by side: the books share the whole screen, with no notes and no bars (Esc to come back)"
          aria-label="Read side by side"
          onClick={() => sides.read()}
        ><BookOpen size={17} aria-hidden /></button>
      )}
      {(filled || containerApi.groups.length > 1) && (
        <button
          title={filled ? 'Show every side again' : 'Fill the window with this side (the full screen button then gives it the whole screen)'}
          aria-label={filled ? 'Show every side' : 'Fill the window with this side'}
          onClick={() => (filled ? containerApi.exitMaximizedGroup() : group.api.maximize())}
        >{filled ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />}</button>
      )}
    </div>
  )
}

// Over the book, when the folder's list is out of sight: the file's place in its folder, and the files either side.
function FolderStepper() {
  const [where, setWhere] = useState<{ index: number; total: number; shown: boolean } | null>(null)
  useEffect(() => {
    const hear = (e: Event) => setWhere((e as CustomEvent<{ index: number; total: number; shown: boolean }>).detail)
    window.addEventListener('sidepage:folder-position', hear)
    return () => window.removeEventListener('sidepage:folder-position', hear)
  }, [])
  // Whether the list of files is really in sight (a panel behind another tab keeps its size): looked at often, it is cheap.
  const [listInSight, setListInSight] = useState(false)
  useEffect(() => {
    const look = () => {
      const list = document.querySelector<HTMLElement>('.note.files')
      const box = list?.getBoundingClientRect()
      setListInSight(!!list && !!box && box.width > 0 && list.contains(document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, 120))))
    }
    look()
    const timer = setInterval(look, 700)
    return () => clearInterval(timer)
  }, [where])
  if (!where || listInSight || where.index < 0 || where.total < 2) return null
  const step = (by: number) => window.dispatchEvent(new CustomEvent('sidepage:folder-step', { detail: by }))
  return (
    <div className="folder-stepper" role="group" aria-label="Files in this folder">
      <button onClick={() => step(-1)} aria-label="The previous file" title="The previous file (Alt+↑)"><ChevronLeft size={18} aria-hidden /></button>
      <span>{`${where.index + 1} of ${where.total}`}</span>
      <button onClick={() => step(1)} aria-label="The next file" title="The next file (Alt+↓)"><ChevronRight size={18} aria-hidden /></button>
    </div>
  )
}

// A new version of Sidepage: looked for a minute after starting (and when asked), fetched in the background on a
// computer when updates may come by themselves, then offered as a small card. Nothing interrupts the reading.
function UpdateCard() {
  const [update, setUpdate] = useState<Update | null>(null)
  const [state, setState] = useState<'offered' | 'fetching' | 'ready' | 'failed' | 'hidden'>('hidden')
  const [share, setShare] = useState(0)
  const look = useCallback(async (asked: boolean) => {
    try {
      const found = await findUpdate()
      if (!found) { if (asked) window.dispatchEvent(new CustomEvent('sidepage:notice', { detail: 'Sidepage is up to date.' })); return }
      setUpdate(found)
      if (canUpdateInPlace && updatesByThemselves() && !asked) {
        setState('fetching')
        await found.install(setShare)
        setState('ready')
      } else setState('offered')
    } catch {
      if (asked) window.dispatchEvent(new CustomEvent('sidepage:notice', { detail: 'Sidepage could not look for updates. It needs the internet.' }))
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => void look(false), 60_000)
    const ask = () => void look(true)
    window.addEventListener('sidepage:check-updates', ask)
    return () => { clearTimeout(timer); window.removeEventListener('sidepage:check-updates', ask) }
  }, [look])
  if (!update || state === 'hidden') return null
  // On Android the new version, once fetched, goes straight to Android's installer (the notes saved first).
  const putInPlace = async () => {
    await finishSaving()
    try { await update.apply?.() } catch { setState('failed') }
  }
  const fetchNow = async () => {
    if (!fetchesItself) return void update.install(() => {}).then(() => setState('hidden'))
    setState('fetching')
    try { await update.install(setShare); setState('ready') } catch { setState('failed'); return }
    if (update.apply) void putInPlace()
  }
  return (
    <div className="update-card" role="status">
      <Sparkles size={18} aria-hidden />
      <div className="update-text">
        <b>{state === 'ready' ? `Sidepage ${update.version} is ready` : `Sidepage ${update.version} is out`}</b>
        <span>{state === 'fetching' ? `Fetching it… ${Math.round(share * 100)}%` : state === 'ready' ? (update.apply ? 'Confirm on Android’s screen to install it. Your notes are saved.' : 'Start again to use it. Your notes are saved.') : state === 'failed' ? 'The download broke off. Try again later.' : canUpdateInPlace ? 'Fetch it now; it is used when Sidepage starts again.' : fetchesItself ? 'Fetch it now; it installs over this one and keeps your notes.' : 'Download it; it installs over this one and keeps your notes.'}</span>
      </div>
      {state === 'ready' && (update.apply
        ? <button className="primary" onClick={() => void putInPlace()}>Install</button>
        : <button className="primary" onClick={() => { void finishSaving().then(() => restart()) }}>Restart now</button>)}
      {(state === 'offered' || state === 'failed') && <button className="primary" onClick={() => void fetchNow()}>{state === 'failed' ? 'Try again' : fetchesItself ? 'Update' : 'Download'}</button>}
      {state !== 'fetching' && <button className="soft" onClick={() => setState('hidden')}>Not now</button>}
    </div>
  )
}

const components = { doc: DocPanel, note: NotePanel, desk: DeskPanel, graph: GraphPanel, review: ReviewPanel, highlights: HighlightsPanel, guide: GuidePanel, compare: ComparePanel, papers: PapersPanel, ai: AskPanel, files: FilesPanel, link: LinkPanel, practice: PracticePanel, methods: MethodsPanel, explore: ExplorePanel, together: TogetherPanel, 'device-ai': DeviceAiPanel, sources: SourcesPanel, 'language-tools': LanguageToolsPanel, 'library-map': LibraryMapPanel }

// The two sides of Home: what there is to read, and what you wrote.
const HomeFaces = ({ face, onFace }: { face: 'library' | 'notes'; onFace(face: 'library' | 'notes'): void }) => (
  <h1 className="home-faces" role="tablist" aria-label="Home">
    {(['library', 'notes'] as const).map(one => <button key={one} role="tab" aria-selected={face === one} className={face === one ? 'on' : ''} onClick={() => onFace(one)}>{one === 'library' ? 'Library' : 'Notes'}</button>)}
  </h1>
)

export default function App() {
  const api = useRef<DockviewApi | null>(null)
  const [notebook, setNotebook] = useState('My notebook')
  const [paper, setPaper] = useState<Paper>(() => (localStorage.getItem('sidepage:paper') as Paper) || 'blank')
  const [empty, setEmpty] = useState(true)
  const theme = useThemeChoice()
  // A short message after something has been done out of sight (a backup made, notes restored).
  const [notice, setNotice] = useState('')
  // Settings in a window of their own, by subject (they were at the foot of More).
  const [settings, setSettings] = useState(false)
  const [settingsTab, setSettingsTab] = usePref<'look' | 'reading' | 'voice' | 'general'>('settings-tab', 'look')
  // A link to the reader's other device, made now or before (it can carry on from where that one was reading).
  const [linkCode] = usePref('link-code', '')
  // Speed reading, over everything (see notes/SpeedRead.tsx).
  const [speeding, setSpeeding] = useState(false)
  useEffect(() => { const open = () => setSpeeding(true); window.addEventListener('sidepage:speed', open); return () => window.removeEventListener('sidepage:speed', open) }, [])
  // Messages from out of the way (a voice being fetched): the latest one shown, an empty one clears it.
  useEffect(() => {
    const show = (e: Event) => setNotice((e as CustomEvent<string>).detail)
    window.addEventListener('sidepage:notice', show)
    return () => window.removeEventListener('sidepage:notice', show)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 6000)
    return () => clearTimeout(timer)
  }, [notice])
  const [palette, setPalette] = useState(false)
  // Paper pages into a PDF with the camera or photos (see notes/ScanPages.tsx).
  const [scanning, setScanning] = useState(false)
  // All notes backed up to a git repository of the reader's own (see notes/GitBackup.tsx).
  const [gitting, setGitting] = useState(false)
  const [bringing, setBringing] = useState(false)
  const [stitching, setStitching] = useState<string[] | null>(null)
  const [shrinking, setShrinking] = useState(false)
  const [picturing, setPicturing] = useState<[File, File] | null>(null)
  // Two files side by side: pictures one over the other, anything else line by line.
  const compareTwo = useCallback(async (a: File, b: File) => {
    const picture = (file: File) => /^image\/(?!svg)/.test(file.type) || /^(png|jpe?g|gif|webp|bmp|avif)$/.test(extensionOf(file.name)) || (KINDS.picture as readonly string[]).includes(extensionOf(file.name))
    if (picture(a) && picture(b)) { setPicturing([a, b]); return }
    const table = (file: File) => (KINDS.sheet as readonly string[]).includes(extensionOf(file.name)) && extensionOf(file.name) !== 'numbers'
    if (table(a) && table(b)) { setTabling([a, b]); return }
    const { textOf } = await import('./lib/encoding')
    setDiffing({ older: await textOf(a), newer: await textOf(b), olderName: a.name, newerName: b.name })
  }, [])
  useEffect(() => { const hear = (e: Event) => { const [a, b] = (e as CustomEvent<[File, File]>).detail; void compareTwo(a, b) }; window.addEventListener('sidepage:compare-files', hear); return () => window.removeEventListener('sidepage:compare-files', hear) }, [compareTwo])
  const [toolSheet, setToolSheet] = useState<ToolSheetName | null>(null)
  const [joining, setJoining] = useState(false)
  const [qring, setQring] = useState(false)
  const [collaging, setCollaging] = useState(false)
  const [doubles, setDoubles] = useState(false)
  const [packing, setPacking] = useState(false)
  const [tabling, setTabling] = useState<[File, File] | null>(null)
  const [diffing, setDiffing] = useState<{ older: string; newer: string; olderName: string; newerName: string } | null>(null)
  // A slim strip beside other apps (a computer only), and a note caught from one of them.
  const [strip, setStrip] = useState(false)
  const caughtAway = useRef(false)
  // Hands-free page turning by voice, recognised on this device (see notes/VoiceCommands.tsx).
  const [listening, setListening] = useState(false)
  const stopListening = useCallback(() => setListening(false), [])
  // Reading a web page: an address asked for, the article taken from it and opened like a book.
  const [asking, setAsking] = useState<null | { address: string; busy: boolean; problem: string }>(null)
  // Reading plans and the coming flashcard reviews, as a calendar file for any calendar app.
  const toCalendar = async () => {
    const { calendarFile } = await import('./lib/calendar')
    const { text, count } = await calendarFile()
    if (!count) return setNotice('Nothing to put in a calendar yet: set a plan for a book, or make some flashcards.')
    await saveFileAs('Sidepage reading.ics', new TextEncoder().encode(text))
    setNotice('Calendar saved. Open it (or import it in Google Calendar, Outlook or Apple Calendar) to get the reminders.')
  }
  // Highlights made on a Kindle or a Kobo, each book's as a document in the library (see lib/importHighlights.ts).
  const importReaderHighlights = async () => {
    try { const said = await (await import('./lib/importHighlights')).importHighlights(); if (said) setNotice(said) } catch (error) { setNotice(String((error as Error)?.message ?? error)) }
  }
  // A link clicked (quiet) opens at once, with no box in between; the box is only for an address typed in it.
  const readWebPage = async (address: string, quiet = false) => {
    if (!quiet) setAsking({ address, busy: true, problem: '' })
    try {
      const { articleFrom } = await import('./lib/webpage')
      const { webFile } = await import('./viewers/WebView')
      const url = new URL(/^https?:\/\//i.test(address.trim()) ? address.trim() : `https://${address.trim()}`).href
      // In the app the page opens live in a tab of its own, its article read in beside for search and Ask AI
      // (a page with no article to read still opens). In the web version, the article.
      const { liveWeb } = await import('./lib/webTabs')
      // The live page opens straight away; its article is read in by the tab itself, in the background.
      if (liveWeb) {
        setAsking(null)
        void openFile(webFile(url, new URL(url).hostname.replace(/^www\./, ''), ''))
        return
      }
      const article = await articleFrom(url)
      setAsking(null)
      void openFile(webFile(url, article.name.replace(/\.md$/, ''), await article.text()))
    } catch (error) {
      if (quiet) { setNotice('That page could not be read here. Open it in your browser.'); return }
      setAsking({ address, busy: false, problem: isTauriApp ? String((error as Error)?.message ?? error) : 'In the browser version, most sites do not let other pages read them. The installed app can.' })
    }
  }
  // A web link clicked anywhere opens as a tab (see lib/links.ts and main.tsx); the desktop app's web view sends the
  // same for any page that asks for a window of its own.
  const openFileNow = useRef<(file: File) => unknown>(() => {})
  const readWebPageNow = useRef(readWebPage)
  readWebPageNow.current = readWebPage
  useEffect(() => {
    // A link straight to a file (a PDF, slides, an e-book) opens as a book; any other link as a web page.
    const isFile = (url: string) => { try { return /\.(pdf|epub|djvu|docx|pptx|mobi|azw3|fb2|cbz)$/i.test(new URL(url).pathname) } catch { return false } }
    const open = (e: Event) => { const url = (e as CustomEvent<string>).detail; if (isTauriApp && isFile(url)) void fetchBook(url); else void readWebPageNow.current(url, true) }
    window.addEventListener('sidepage:open-web', open)
    let stop = () => {}
    let gone = false
    // A link to a PDF or an e-book in a web tab: fetched and opened as a book (kept in Downloads if that fails).
    const fetchBook = async (url: string, name = '', mime = '') => {
      setNotice('Fetching the file…')
      const { webTab } = await import('./lib/webTabs')
      const fetched = await webTab.fetchFile(url, name).catch(() => null)
      if (fetched) {
        let called = fetched.name
        if (fetched.type === 'application/pdf' && !/\.pdf$/i.test(called)) called += '.pdf'
        setNotice('')
        void openFileNow.current(new File([fetched], called))
        return
      }
      try {
        const { webFetch } = await import('./lib/net')
        const answer = await webFetch(url)
        if (!answer.ok) throw new Error(String(answer.status))
        name = name || decodeURIComponent(new URL(url).pathname.split('/').pop() || 'download')
        name = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'download'
        if (/application\/pdf/i.test(answer.headers.get('content-type') ?? '') && !/\.pdf$/i.test(name)) name += '.pdf'
        setNotice('')
        void openFileNow.current(new File([await answer.blob()], name))
      } catch {
        if (name && webTab.save(url, name, mime)) setNotice(`${name} is being saved in your Downloads folder.`)
        else setNotice('That file could not be fetched. Open it in your browser.')
      }
    }
    if (isTauriApp) void import('./lib/webTabs').then(({ hear, webTab }) => {
      if (gone) return
      stop = hear(news => {
        // A page asking for a window of its own (in a web tab, or Sidepage's own): a new tab.
        if (news.kind === 'open') { if (isFile(news.url)) void fetchBook(news.url); else void readWebPageNow.current(news.url) }
        else if (news.kind === 'book') void fetchBook(news.url)
        // Android: a download the page started. What Sidepage reads opens; the rest goes to Downloads.
        else if (news.kind === 'download') {
          if (viewerFor(news.name) || /pdf|epub/i.test(news.mime)) void fetchBook(news.url, news.name, news.mime)
          else setNotice(webTab.save(news.url, news.name, news.mime) ? `${news.name} is being saved in your Downloads folder.` : 'That file could not be saved. Open the page in your browser.')
        }
        // A computer: a download landed in Downloads; what Sidepage can read is opened too.
        // The button (or Escape) inside a web page that leaves Sidepage's full screen.
        else if (news.kind === 'leave-focus') setFocus(false)
        else if (news.kind === 'saved') void (async () => {
          const path = news.path
          const name = path.replace(/^.*[\\/]/, '')
          if (!viewerFor(name)) return setNotice(`${name} is in your Downloads folder.`)
          const { invoke } = await import('@tauri-apps/api/core')
          const bytes = await invoke<ArrayBuffer>('read_path', { path })
          void openFileNow.current(new File([bytes], name))
        })()
      })
    })
    return () => { gone = true; window.removeEventListener('sidepage:open-web', open); stop() }
  }, [])
  const [sitting, setSitting] = useState<Sitting | null>(null)
  const [accent, setAccent] = usePref<Accent>('accent', 'graphite')
  const [warmth, setWarmth] = usePref('warmth', 0)
  const [dim, setDim] = usePref('dim', 0)
  const [ruler, setRuler] = usePref('ruler', false)
  const [awake, setAwake] = usePref('awake', true)
  const [ocrLanguage, setOcrLanguage] = usePref('ocr-language', 'eng')

  // Reading time: a half-minute is counted whenever a book is open, the app is in view and the reader has
  // touched it in the last two minutes.
  const touched = useRef(Date.now())
  useEffect(() => {
    const touch = () => { touched.current = Date.now() }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach(name => window.addEventListener(name, touch, { capture: true, passive: true }))
    const timer = setInterval(() => {
      const reading = !!api.current?.panels.some(panel => panel.id.startsWith('doc:'))
      if (!reading || document.visibilityState !== 'visible' || Date.now() - touched.current >= 120_000) return
      addReadingTime(0.5)
      // …and to the book in front (or the only one open).
      const files = [api.current?.activePanel, ...(api.current?.panels ?? [])].map(panel => (panel?.params as { file?: File } | undefined)?.file).filter(Boolean)
      if (files[0]) addSpent(files[0].name, 0.5)
    }, 30_000)
    return () => {
      events.forEach(name => window.removeEventListener(name, touch, { capture: true }))
      clearInterval(timer)
    }
  }, [])
  const [folder, setFolder] = useState(notesFolder)
  const [books, setBooks] = useState<Shelved[]>([])
  // On narrow screens the less-used controls fold into a "More" menu, so nothing runs off the edge.
  // Finding one's way (Shell.tsx): which verb's drawer is open, the Atlas, a phone's More, a tablet's dock tucked
  // away while reading, and the kind of file in front (its tools come first).
  const form = useForm()
  const [verb, setVerb] = useState<Verb | null>(null)
  const [atlas, setAtlas] = useState(false)
  const [phoneMore, setPhoneMore] = useState(false)
  const [tucked, setTucked] = useState(false)
  const [ext, setExt] = useState('')
  const openVerb = (next: Verb) => { setPhoneMore(false); setVerb(verb === next ? null : next) }
  const [layout, setLayout] = useState<Layout>(chosenLayout)
  // Covers for the home screen, by book.
  const [covers, setCovers] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!empty) return
    let cancelled = false
    void Promise.all(books.map(async book => [book.name, await coverOf(book.name)] as const)).then(found => {
      if (!cancelled) setCovers(Object.fromEntries(found.filter(([, cover]) => cover)) as Record<string, string>)
    })
    return () => { cancelled = true }
  }, [books, empty])

  // Focus: nothing on screen but the page and the notes. Escape, or the corner button, brings the bars back.
  const [focus, setFocus] = useState(false)
  // On Android, Back (the button or the swipe from the edge) then leaves Focus instead of the app.
  useEffect(() => { (window as unknown as { SidepageWeb?: { setFocus?(on: boolean): void } }).SidepageWeb?.setFocus?.(focus) }, [focus])
  // A reader's own Full screen button (the PDF viewer has one) means Focus.
  useEffect(() => {
    const enter = () => setFocus(on => !on)
    window.addEventListener('sidepage:focus', enter)
    return () => window.removeEventListener('sidepage:focus', enter)
  }, [])
  // Reading two books side by side, full screen (see readSideBySide).
  const [reading, setReading] = useState(false)
  const [autoUpdate, setAutoUpdate] = usePref('auto-update', true)
  const [notesWithBook, setNotesWithBook] = usePref('notes-with-book', true)
  useEffect(() => { if (!focus) setReading(false) }, [focus])
  // The books refit themselves once the room has settled, on the way in and on the way out.
  useEffect(() => {
    const timers = [150, 600, 1300].map(delay => setTimeout(() => window.dispatchEvent(new Event('sidepage:reading')), delay))
    return () => timers.forEach(clearTimeout)
  }, [reading])
  useScreenOn(awake && !empty)
  // Notes save themselves a moment after you stop writing. Closing the app, or putting it in the background, saves
  // at once whatever is still waiting, so nothing typed is lost and there is nothing to be asked about.
  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') saveWaiting() }
    window.addEventListener('pagehide', saveWaiting)
    window.addEventListener('beforeunload', saveWaiting)
    document.addEventListener('visibilitychange', hidden)
    let stop: (() => void) | undefined
    if ('__TAURI_INTERNALS__' in window) {
      void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow()
        stop = await win.onCloseRequested(async event => {
          event.preventDefault()
          await finishSaving()
          await win.destroy()
        })
      }).catch(() => {})
    }
    return () => {
      window.removeEventListener('pagehide', saveWaiting)
      window.removeEventListener('beforeunload', saveWaiting)
      document.removeEventListener('visibilitychange', hidden)
      stop?.()
    }
  }, [])
  // Focus also takes the whole screen, where the device lets an app do that.
  // Entering or leaving Focus changes the room the panels have: they are laid out again once the bars are gone
  // (or back) and the screen has settled, so the notes sit beside the book and never over it.
  useEffect(() => {
    const relayout = () => {
      const room = document.querySelector<HTMLElement>('.workspace')
      if (room && api.current) api.current.layout(room.clientWidth, room.clientHeight, true)
    }
    const timers = [50, 300, 900].map(delay => setTimeout(relayout, delay))
    document.addEventListener('fullscreenchange', relayout)
    return () => { timers.forEach(clearTimeout); document.removeEventListener('fullscreenchange', relayout) }
  }, [focus])
  useEffect(() => {
    if (focus || !hiddenForReading.current.length) return
    for (const id of hiddenForReading.current) api.current?.groups.find(group => group.id === id)?.api.setVisible(true)
    hiddenForReading.current = []
    shareNow.current()
  }, [focus])
  useEffect(() => {
    if (!focus) return
    void document.documentElement.requestFullscreen?.().catch(() => {})
    const left = () => { if (!document.fullscreenElement) setFocus(false) }
    document.addEventListener('fullscreenchange', left)
    return () => {
      document.removeEventListener('fullscreenchange', left)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [focus])
  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFocus(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus])

  // Put the open panels where the layout says: every book in one group, every note in another, and the notes
  // beside the books, below them, or in the same tab strip. Turning a tablet does this by itself, and the Layout
  // control does it on request, since tabs cannot be dragged about with a finger.
  const arrange = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const books = dock.panels.filter(p => p.id.startsWith('doc:'))
    // The folders panel keeps its own column, to the left.
    const notes = dock.panels.filter(p => !p.id.startsWith('doc:') && p.id !== 'files')
    if (!books.length || !notes.length) return
    const shown = [dock.activePanel, ...dock.groups.map(group => group.activePanel)]
    const home = books[0].group
    for (const book of books.slice(1)) if (book.group !== home && !apart.has(book.id)) book.api.moveTo({ group: home, position: 'center' })
    const where = besideBook()
    notes[0].api.moveTo({ group: home, position: where === 'right' ? 'right' : where === 'below' ? 'bottom' : 'center' })
    for (const note of notes.slice(1)) note.api.moveTo({ group: notes[0].group, position: 'center' })
    // Keep in front what the reader was looking at.
    for (const panel of shown.reverse()) panel?.api.setActive()
  }, [])

  const placed = useRef(besideBook())
  useEffect(() => {
    localStorage.setItem('sidepage:layout', layout)
    placed.current = besideBook()
    arrange()
  }, [layout, arrange])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (besideBook() === placed.current) return
        placed.current = besideBook()
        arrange()
      }, 250)
    }
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); clearTimeout(timer) }
  }, [arrange])

  useEffect(() => {
    void restoreNotesFolder()
    return onNotesFolderChange(() => setFolder(notesFolder()))
  }, [])

  useEffect(() => {
    document.documentElement.dataset.paper = paper
    localStorage.setItem('sidepage:paper', paper)
  }, [paper])

  const openNote = useCallback((kind: NoteKind, book: string) => {
    const dock = api.current
    if (!dock) return
    const id = `note:${kind}:${book}`
    const existing = dock.getPanel(id)
    if (existing) return existing.api.setActive()
    // Notes stack together in one group, to the right of the book.
    const sibling = dock.panels.find(p => p.id.startsWith('note:'))
    const reference = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({
      id,
      component: 'note',
      title: noteTabTitle(kind, book),
      params: { kind, notebook: book },
      position: sibling
        ? { referencePanel: sibling.id, direction: 'within' }
        : reference ? { referencePanel: reference.id, direction: besideBook() } : undefined,
    })
    // Calm and focused: the page leads. Notes first opened beside it take about a third of the width, not half; the
    // divider between them still moves wherever the reader drags it.
    if (!sibling && reference && besideBook() === 'right' && window.innerWidth >= 900) setTimeout(() => {
      const room = document.querySelector<HTMLElement>('.workspace')?.clientWidth ?? window.innerWidth
      dock.getPanel(id)?.group.api.setSize({ width: Math.max(340, Math.round(room * 0.34)) })
    }, 50)
  }, [])

  // Every note in one place (notes/Desk.tsx): the other face of Home, or beside what is open.
  const [face, setFace] = usePref<'library' | 'notes'>('home-face', 'library')
  const [deskAt, setDeskAt] = useState<{ tab?: string; tag?: string }>({})
  const [capturing, setCapturing] = useState(false)
  const openDeskAt = useCallback((at: { tab?: string; tag?: string } = {}) => {
    const dock = api.current
    if (!dock) return
    setFace('notes')
    setDeskAt(at)
    if (!dock.panels.length) return
    const existing = dock.getPanel('desk')
    if (existing) { existing.api.updateParameters({ at }); return existing.api.setActive() }
    const sibling = dock.panels.find(p => p.id.startsWith('note:')), reference = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({ id: 'desk', component: 'desk', title: uiLanguage() === 'fr' ? 'Toutes les notes' : 'All notes', params: { at }, position: sibling ? { referencePanel: sibling.id, direction: 'within' } : reference ? { referencePanel: reference.id, direction: besideBook() } : undefined })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void noteList()
    const note = (e: Event) => {
      const { notebook: name, kind } = (e as CustomEvent<{ notebook: string; kind: NoteKind }>).detail
      void shelf().then(async kept => {
        // A note beside a book brings its book with it, if that is not open yet.
        const book = kept.find(found => baseName(found.name) === name)
        const file = book && !api.current?.getPanel(`doc:${book.name}`) ? await fromShelf(book.name) : null
        if (file) await openFileNow.current(file)
        void setMeta(name, { opened: Date.now() })
        openNote(kind, name)
      })
    }
    const desk = (e: Event) => openDeskAt((e as CustomEvent<{ tab?: string; tag?: string }>).detail)
    const capture = () => setCapturing(true)
    const bring = () => setBringing(true)
    const stitch = (e: Event) => setStitching((e as CustomEvent<string[]>).detail ?? [])
    const beside = (e: Event) => setStrip((e as CustomEvent<boolean>).detail)
    const stopJot = onJot(away => { caughtAway.current = away; setCapturing(true) })
    window.addEventListener('sidepage:open-note', note)
    window.addEventListener('sidepage:notes-desk', desk)
    window.addEventListener('sidepage:capture', capture)
    window.addEventListener('sidepage:import-notes', bring)
    window.addEventListener('sidepage:stitch', stitch)
    window.addEventListener('sidepage:beside', beside)
    // A title changed in the note shows on its tab.
    const stop = onNotesChanged(() => { for (const panel of api.current?.panels ?? []) { const params = panel.params as { kind?: NoteKind; notebook?: string } | undefined; if (panel.id.startsWith('note:') && params?.notebook && params.kind) { const title = noteTabTitle(params.kind, params.notebook); if (panel.title !== title) panel.api.setTitle(title) } } })
    // Asked for as the app was started (its icon's own menu, or a link).
    if (location.hash === '#new-note') setCapturing(true)
    if (location.hash === '#journal') void journalDay().then(name => openNoteNow(name))
    return () => { stop(); stopJot(); window.removeEventListener('sidepage:import-notes', bring); window.removeEventListener('sidepage:stitch', stitch); window.removeEventListener('sidepage:beside', beside); window.removeEventListener('sidepage:open-note', note); window.removeEventListener('sidepage:notes-desk', desk); window.removeEventListener('sidepage:capture', capture) }
  }, [openNote, openDeskAt])
  // A phone's keyboard takes half the screen: the writing tools sit on it, and the tabs make room.
  useEffect(() => {
    const seen = window.visualViewport, root = document.documentElement
    if (!seen || form !== 'phone') return
    let tallest = seen.height, wide = seen.width
    const look = () => {
      if (Math.abs(seen.width - wide) > 40) { wide = seen.width; tallest = seen.height }
      tallest = Math.max(tallest, seen.height)
      root.toggleAttribute('data-typing', seen.scale < 1.05 && seen.height < tallest * 0.78)
      root.style.setProperty('--keyboard', `${Math.max(0, Math.round(innerHeight - seen.height - seen.offsetTop))}px`)
    }
    seen.addEventListener('resize', look)
    seen.addEventListener('scroll', look)
    return () => { seen.removeEventListener('resize', look); seen.removeEventListener('scroll', look); root.removeAttribute('data-typing'); root.style.removeProperty('--keyboard') }
  }, [form])
  const freshNote = () => void newNote().then(name => openNoteNow(name))
  const today = () => void journalDay().then(name => openNoteNow(name))

  // The group a book about to be opened goes beside (set by the side-by-side button, used once).
  const besideNext = useRef('')
  const shareNow = useRef<() => void>(() => {})
  const readNow = useRef<() => void>(() => {})
  // Note columns put out of sight while reading side by side.
  const hiddenForReading = useRef<string[]>([])
  const openBook = useCallback((file: File, withNotes = true) => {
    const dock = api.current
    if (!dock) return
    const book = baseName(file.name)
    setNotebook(book)
    const id = `doc:${file.name}`
    const existing = dock.getPanel(id)
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => p.id.startsWith('doc:'))
    const note = dock.panels.find(p => p.id.startsWith('note:'))
    // Asked for beside a book: a column of its own to the right of that book.
    const besideGroup = besideNext.current ? dock.groups.find(group => group.id === besideNext.current) : undefined
    besideNext.current = ''
    if (besideGroup) apart.add(id)
    dock.addPanel({
      id,
      component: 'doc',
      title: file.name,
      params: { file },
      position: besideGroup
        ? { referenceGroup: besideGroup, direction: 'right' }
        : sibling
        ? { referencePanel: sibling.id, direction: 'within' }
        : note ? { referencePanel: note.id, direction: besideNotes() }
        : dock.getPanel('files') && window.innerWidth >= 700 ? { referencePanel: 'files', direction: 'right' } : undefined,
    })
    // The book's notes open beside it, unless the reader chose to open them only when asked (Settings, Look).
    if (withNotes && getPref('notes-with-book', true)) openNote('written', book)
    dock.getPanel(id)?.api.setActive()
    // The folder's files stay a narrow column beside the book.
    const files = dock.getPanel('files')
    if (files && window.innerWidth >= 700 && files.group.width > 360) setTimeout(() => {
      const narrow = Math.min(340, Math.max(260, Math.round(window.innerWidth * 0.2)))
      files.group.api.setSize({ width: narrow })
      // What is left goes mostly to the book.
      const room = (document.querySelector<HTMLElement>('.workspace')?.clientWidth ?? window.innerWidth) - narrow
      if (besideBook() === 'right') dock.getPanel(id)?.group.api.setSize({ width: Math.round(room * 0.56) })
    }, 50)
    if (besideGroup) shareNow.current()
  }, [openNote])

  // A .sidepage file is unpacked into its book and notes first; every opened book goes on the shelf.
  const openFile = useCallback(async (given: File) => {
    // Only a file that came from the disk just now may be saved back there; one of the same name from anywhere else
    // (an archive, an email, the web) is not.
    void import('./lib/disk').then(({ cameFromDisk, forgetPath }) => { if (!cameFromDisk(given)) forgetPath(given.name) })
    // A book is known by its file name alone. Earlier versions on Windows kept the whole path as the name; such a
    // book is opened under its own name and its old entry in the library is taken away.
    const pathed = /[\\/]/.test(given.name) ? given.name : ''
    const picked = pathed ? new File([given], pathed.replace(/^.*[\\/]/, ''), { type: given.type }) : given
    if (pathed) {
      void unshelve(pathed)
      await moveNotebook(pathed.replace(/\.[^.]+$/, ''), baseName(picked.name))
    }
    // A file whose name does not say what it is (usual on phones) is recognised by its contents.
    // A zip may be a backup, a bundle, an e-book or an Office file under another name: its contents say which.
    const file = await withDetectedType(picked, ext => ext !== 'zip' && (ext === BUNDLE_EXTENSION || !!viewerFor(`x.${ext}`)))
    if (extensionOf(file.name) === BACKUP_EXTENSION) {
      const { restored, kept } = await restoreBackup(file)
      return setNotice(`Backup restored: ${restored} file${restored === 1 ? '' : 's'} put back${kept ? `, ${kept} already here and left as they were` : ''}. A book's notes show up when you open that book.`)
    }
    const made = extensionOf(file.name) === BUNDLE_EXTENSION
      ? await unpackBundle(file).catch(error => { console.warn('A .sidepage file could not be opened', error); return null })
      : { book: file, cover: undefined }
    if (!made) return setNotice('This .sidepage file is damaged or did not finish downloading. Get it again and try once more.')
    const book = made.book
    // Several stitched together open on their page of contents, the first file beside it.
    if (made.cover) {
      if (book) { openBook(book, false); await shelve(book) }
      setBooks(await shelf())
      return openNoteNow(made.cover)
    }
    if (!book) return setNotice('There is no file inside this one.')
    openBook(book)
    await shelve(book)
    setBooks(await shelf())
  }, [openBook])
  openFileNow.current = openFile

  useEffect(() => { void shelf().then(setBooks) }, [])

  // A link in a note leads to its place in the book, reopening the book from the shelf if it was closed.
  useEffect(() => onGoToPlace(async ({ book, place }) => {
    const panel = api.current?.getPanel(`doc:${book}`)
    if (panel) return panel.api.setActive()
    const file = await fromShelf(book)
    if (!file) return
    localStorage.setItem(`sidepage:place:${book}`, (place.match(/^page=(\d+)/)?.[1] ?? place))
    void openFile(file)
  }), [openFile])

  // A link between notebooks, or a dot in the graph, opens that book with its notes.
  useEffect(() => onOpenBookByName(async name => {
    const panel = api.current?.getPanel(`doc:${name}`)
    if (panel) {
      panel.api.setActive()
      return openNote('written', baseName(name))
    }
    const file = await fromShelf(name)
    if (file) void openFile(file)
    // Not a book: a note of its own.
    else openNote('written', name)
  }), [openFile, openNote])

  const openGraph = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel('graph')
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => p.id.startsWith('note:'))
    dock.addPanel({ id: 'graph', component: 'graph', title: 'Graph', position: sibling ? { referencePanel: sibling.id, direction: 'within' } : undefined })
  }, [])

  // Two books compared word by word. With two books side by side, those two: the left one as the earlier.
  const openCompare = useCallback(() => {
    const dock = api.current
    if (!dock) return
    dock.getPanel('compare')?.api.close()
    const columns = dock.groups.map(group => group.activePanel).filter(panel => panel?.id.startsWith('doc:'))
    const [older, newer] = columns.length >= 2 ? [columns[0]!.id.slice(4), columns[1]!.id.slice(4)] : [undefined, undefined]
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    dock.addPanel({ id: 'compare', component: 'compare', title: 'Compare', params: { older, newer }, position: sibling ? { referencePanel: sibling.id, direction: 'within' } : undefined })
  }, [])
  // A folder's files, to the left of the book (or in the same tab strip on a phone).
  const openFiles = useCallback((folderId?: string) => {
    const dock = api.current
    if (!dock) return
    if (folderId) setPref('folder-current', folderId)
    const existing = dock.getPanel('files')
    if (existing) return existing.api.setActive()
    const book = dock.panels.find(p => p.id.startsWith('doc:'))
    const narrow = window.innerWidth < 700
    dock.addPanel({
      id: 'files', component: 'files', title: 'Files',
      position: book ? { referenceGroup: book.group, direction: narrow ? 'within' : 'left' } : undefined,
      initialWidth: narrow ? undefined : Math.min(340, Math.max(260, Math.round(window.innerWidth * 0.2))),
    })
  }, [])
  // Ask AI: the reader's own AI subscription, beside the book, in place of the notes.
  const openAsk = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel('ai')
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    const book = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({ id: 'ai', component: 'ai', title: 'Ask AI', position: sibling ? { referencePanel: sibling.id, direction: 'within' } : book ? { referencePanel: book.id, direction: besideBook() } : undefined })
  }, [])
  // A panel beside the book, among the notes: opened once, brought to the front after that.
  const openSide = useCallback((id: string, title: string) => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel(id)
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    const book = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({ id, component: id, title, position: sibling ? { referencePanel: sibling.id, direction: 'within' } : book ? { referencePanel: book.id, direction: besideBook() } : undefined })
  }, [])
  // Linking this device with the reader's other one (see lib/link.ts): a link made earlier is joined again.
  const openLink = useCallback(() => openSide('link', 'Link devices'), [openSide])
  // Practising a language on the page being read (see notes/PracticeView.tsx).
  const openPractice = useCallback(() => openSide('practice', 'Language practice'), [openSide])
  // Study methods worked on the book being read (see notes/MethodsView.tsx).
  const openMethods = useCallback(() => openSide('methods', 'Study methods'), [openSide])
  // The book from above: its people, mood, phrases, places and style (see notes/ExploreView.tsx).
  const openExplore = useCallback(() => openSide('explore', 'Explore this book'), [openSide])
  // A room for a study group (see notes/TogetherView.tsx).
  const openTogether = useCallback(() => openSide('together', 'Study together'), [openSide])
  // AI that runs on this device (see notes/DeviceAiView.tsx), and free books, papers and references (notes/SourcesView.tsx).
  const openDeviceAi = useCallback(() => openSide('device-ai', 'On this device'), [openSide])
  const openSources = useCallback(() => openSide('sources', 'Free books and papers'), [openSide])
  const openLanguageTools = useCallback(() => openSide('language-tools', 'Language tools'), [openSide])
  const openLibraryMap = useCallback(() => openSide('library-map', 'Map of your library'), [openSide])
  useEffect(() => {
    window.addEventListener('sidepage:link', openLink)
    if (getPref('link-code', '')) void import('./lib/link').then(link => link.resumeLink())
    return () => window.removeEventListener('sidepage:link', openLink)
  }, [openLink])
  // A question sent to Ask AI from the book opens the panel.
  useEffect(() => onAskAiRequest(() => openAsk()), [openAsk])
  // The paper explorer (OpenAlex), beside the notes.
  const openPapers = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel('papers')
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    const book = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({ id: 'papers', component: 'papers', title: 'Papers', position: sibling ? { referencePanel: sibling.id, direction: 'within' } : book ? { referencePanel: book.id, direction: besideBook() } : undefined })
  }, [])
  const openHighlights = useCallback(() => {
    const dock = api.current
    if (!dock) return
    // Closed and opened again, so it always shows what has been highlighted since.
    dock.getPanel('highlights')?.api.close()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    dock.addPanel({ id: 'highlights', component: 'highlights', title: 'Highlights', position: sibling ? { referencePanel: sibling.id, direction: 'within' } : undefined })
  }, [])

  const openGuide = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel('guide')
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    const reference = dock.panels.find(p => p.id.startsWith('doc:'))
    dock.addPanel({
      id: 'guide', component: 'guide', title: 'Study guide',
      position: sibling ? { referencePanel: sibling.id, direction: 'within' } : reference ? { referencePanel: reference.id, direction: besideBook() } : undefined,
    })
  }, [])

  // Home: favourite books come first; the rest in the order chosen. A daily reading goal, if one is set.
  const [favourites, setFavourites] = useState<string[]>(() => JSON.parse(localStorage.getItem('sidepage:favourites') ?? '[]'))
  const toggleFavourite = (name: string) => {
    const now = favourites.includes(name) ? favourites.filter(f => f !== name) : [...favourites, name]
    setFavourites(now)
    localStorage.setItem('sidepage:favourites', JSON.stringify(now))
  }
  const [goal, setGoal] = useState(() => Number(localStorage.getItem('sidepage:goal')) || 0)

  const openReview = useCallback(() => {
    const dock = api.current
    if (!dock) return
    const existing = dock.getPanel('review')
    if (existing) return existing.api.setActive()
    const sibling = dock.panels.find(p => !p.id.startsWith('doc:') && p.id !== 'files')
    dock.addPanel({ id: 'review', component: 'review', title: 'Review', position: sibling ? { referencePanel: sibling.id, direction: 'within' } : undefined })
  }, [])

  // The open book's notes on their own, as one Markdown file: what was written, then the highlights with their
  // comments, then the bookmarks.
  const exportNotes = useCallback(async () => {
    const dock = api.current
    const file = (dock?.activePanel?.params as { file?: File } | undefined)?.file
      ?? dock?.panels.map(p => (p.params as { file?: File } | undefined)?.file).find(f => f && baseName(f.name) === notebook)
    const parts = [(await loadNote(notebook, 'notes.md'))?.trim() || `# ${notebook}`]
    const highlights: { text: string; note?: string }[] = JSON.parse((await loadNote(notebook, 'highlights.json')) ?? '[]')
    if (highlights.length) parts.push('## Highlights', ...highlights.map(mark => `> ${mark.text.replace(/\n+/g, ' ')}${mark.note?.trim() ? `\n\n${mark.note.trim()}` : ''}`))
    const bookmarks: { label: string }[] = file ? JSON.parse((await loadNote(notebook, bookmarksFile(file.name))) ?? '[]') : []
    if (bookmarks.length) parts.push('## Bookmarks', bookmarks.map(mark => `- ${mark.label}`).join('\n'))
    await saveFileAs(`${notebook} notes.md`, new TextEncoder().encode(parts.join('\n\n') + '\n'))
  }, [notebook])

  // A quote or a clip needs somewhere to land. If that book's written notes are closed (and, for a clip, no
  // Canvas is in front to take it), they are opened and the quote or clip is sent once more.
  useEffect(() => {
    const landing = (book: string | undefined) => `note:written:${book ? baseName(book) : notebook}`
    const stopQuotes = onQuote(quote => {
      if (quote.again || api.current?.getPanel(landing(quote.book))) return
      openNote('written', quote.book ? baseName(quote.book) : notebook)
      setTimeout(() => sendQuote({ ...quote, again: true }), 1500)
    })
    const stopClips = onClip(clip => {
      if (clip.again || api.current?.getPanel(landing(clip.book)) || [...document.querySelectorAll('.canvas-page')].some(isShown)) return
      openNote('written', baseName(clip.book))
      setTimeout(() => sendClip({ ...clip, again: true }), 1500)
    })
    return () => { stopQuotes(); stopClips() }
  }, [notebook, openNote])

  // Keyboard shortcuts, for the desktop. (Opening a book is reached through a ref: it is defined further down.)
  const browseNow = useRef<() => void>(() => {})
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const key = e.key.toLowerCase()
      const act = (action: () => void) => { e.preventDefault(); action() }
      if (key === 'o' && !e.shiftKey) act(() => browseNow.current())
      else if (key === 'n' && e.shiftKey) act(() => setCapturing(true))
      else if (key === 'j' && e.shiftKey) act(() => void journalDay().then(name => openNoteNow(name)))
      else if (key === '0' && !e.shiftKey) act(() => openDeskAt())
      else if (key === '1' && !e.shiftKey) act(() => openNote('written', notebook))
      else if (key === '2' && !e.shiftKey) act(() => openNote('canvas', notebook))
      else if (key === '3' && !e.shiftKey) act(() => openNote('mindmap', notebook))
      else if (key === 'l' && e.shiftKey) act(() => setLayout(current => next(Object.keys(LAYOUTS) as Layout[], current)))
      else if (key === 'd' && e.shiftKey) act(() => setTheme(next(CYCLE, theme === 'auto' ? (deviceIsDark() ? 'dark' : 'light') : theme)))
      else if (key === '.' && !e.shiftKey) act(() => setFocus(on => !on && !empty))
      else if (key === 'k' && !e.shiftKey) act(() => setPalette(on => !on))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openNote, notebook, theme, empty])

  // A highlight clicked in the book brings its notebook forward.
  useEffect(() => onFindInNotes(() => api.current?.getPanel(`note:written:${notebook}`)?.api.setActive()), [notebook])

  // A study pack for the book in front: everything kept about it as one document to print or keep.
  const makeStudyPack = useCallback(async () => {
    const dock = api.current
    const file = (dock?.activePanel?.params as { file?: File } | undefined)?.file
      ?? dock?.panels.map(p => (p.params as { file?: File } | undefined)?.file).find(f => f && baseName(f.name) === notebook)
    if (!file) return setNotice('Open the book first: the study pack is made for the book in front.')
    setNotice('Making the study pack…')
    const { studyPack } = await import('./lib/studypack')
    const html = await studyPack(file.name)
    await saveFileAs(`${baseName(file.name)} study pack.html`, new TextEncoder().encode(html))
    setNotice('Study pack saved. Open it in a browser to read it, or print it (or print to PDF).')
  }, [notebook])

  // The book and everything written beside it, saved together as one .sidepage file.
  const saveWhole = useCallback(async () => {
    const dock = api.current
    const active = dock?.activePanel?.params as { file?: File } | undefined
    const file = active?.file
      ?? (dock?.panels.map(p => (p.params as { file?: File } | undefined)?.file).find(f => f && baseName(f.name) === notebook))
    if (!file) return
    // Let the last keystrokes reach storage before packing.
    await new Promise(resolve => setTimeout(resolve, 1000))
    await saveFileAs(`${baseName(file.name)}.${BUNDLE_EXTENSION}`, await packBundle(file))
  }, [notebook])

  // Sharing the book in front with WhatsApp, an email or any other app (see lib/share.ts).
  const shareBook = useCallback(async () => {
    const dock = api.current
    const file = (dock?.activePanel?.params as { file?: File } | undefined)?.file
      ?? (dock?.panels.map(p => (p.params as { file?: File } | undefined)?.file).find(f => f && baseName(f.name) === notebook))
    if (!file) return setNotice('Open the book first: Share sends the book in front.')
    try {
      const how = await shareFile(file)
      const paste = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'
      if (how === 'copied') setNotice(`${file.name.replace(/^.*[\\/]/, '')} is copied. Paste it (${paste}) into WhatsApp, an email or a chat to send it.`)
      if (how === 'saved') setNotice('The book is saved in your downloads: attach it from there.')
    } catch {
      setNotice('The book could not be shared. Save as one file, then send that file instead.')
    }
  }, [notebook])

  const browse = useCallback(async () => {
    const file = await pickFile()
    if (file) void openFile(file)
  }, [openFile])
  browseNow.current = () => void browse()
  // Two books side by side, each in a tall column with its own bars.
  sides.openBeside = groupId => { besideNext.current = groupId; void browse().finally(() => { setTimeout(() => { besideNext.current = '' }, 2000) }) }
  sides.beside = groupId => {
    const group = api.current?.groups.find(found => found.id === groupId)
    const book = group?.activePanel
    if (!group || !book?.id.startsWith('doc:')) return
    apart.add(book.id)
    book.api.moveTo({ group, position: 'right' })
    shareWidth()
  }
  // With books side by side the books take most of the width, shared equally; the notes keep a narrower column.
  const shareWidth = (delay = 60) => setTimeout(() => {
    const dock = api.current
    if (!dock) return
    const room = document.querySelector<HTMLElement>('.workspace')?.clientWidth ?? window.innerWidth
    const bookGroups = dock.groups.filter(group => group.panels.some(panel => panel.id.startsWith('doc:')))
    const noteGroups = dock.groups.filter(group => !bookGroups.includes(group) && group.api.isVisible && !group.panels.some(panel => panel.id === 'files'))
    const filesWidth = dock.groups.filter(group => group.api.isVisible && group.panels.some(panel => panel.id === 'files')).reduce((sum, group) => sum + group.width, 0)
    if (bookGroups.length < 2 || (noteGroups.length && besideBook() !== 'right')) return
    const notes = noteGroups.length ? Math.max(340, Math.round(room * 0.26)) : 0
    for (const group of noteGroups) group.api.setSize({ width: notes })
    for (const group of bookGroups) group.api.setSize({ width: Math.floor((room - notes - filesWidth) / bookGroups.length) })
  }, delay)
  shareNow.current = shareWidth

  // Reading two books side by side and nothing else: the notes are put out of sight (not closed), the books share
  // the screen equally, and the screen is taken whole with every bar hidden. Leaving it brings the notes back.
  const readSideBySide = () => {
    const dock = api.current
    if (!dock) return
    if (dock.hasMaximizedGroup()) dock.exitMaximizedGroup()
    const withBooks = () => dock.groups.filter(group => group.panels.some(panel => panel.id.startsWith('doc:')))
    // Two books in one tab strip are first set in columns of their own.
    if (withBooks().length < 2) {
      const crowded = withBooks().find(group => group.panels.filter(panel => panel.id.startsWith('doc:')).length > 1)
      if (!crowded) return setNotice('Open a second book first (the columns button at the end of the tab strip opens one beside).')
      sides.beside(crowded.id)
    }
    for (const group of dock.groups) {
      if (withBooks().includes(group) || !group.api.isVisible) continue
      group.api.setVisible(false)
      hiddenForReading.current.push(group.id)
    }
    // Each book is told which side it is on, so its pages can sit against the middle.
    const columns = withBooks().sort((a, b) => a.element.getBoundingClientRect().left - b.element.getBoundingClientRect().left)
    columns.forEach((group, i) => {
      const side = i === 0 ? 'left' : i === columns.length - 1 ? 'right' : 'middle'
      for (const panel of group.panels) panel.view.content.element.querySelector<HTMLElement>('.viewer')?.setAttribute('data-side', side)
    })
    setReading(true)
    setFocus(true)
    for (const delay of [100, 500, 1200]) shareWidth(delay)
  }
  readNow.current = readSideBySide
  sides.read = readSideBySide

  // Dev helper: open a file by URL from the console, e.g. __open('/samples/sample.pdf').
  useEffect(() => {
    if (!import.meta.env.DEV) return
    Object.assign(window, {
      __open: async (url: string) => openFile(new File([await (await fetch(url)).blob()], url.split('/').pop()!)),
    })
  }, [openFile])

  const goHome = () => { for (const panel of [...(api.current?.panels ?? [])]) panel.api.close() }
  useEffect(() => onOpenFileNow(file => void openFile(file)), [openFile])
  // Ctrl+P prints the file in front, as its own app would, not the whole window.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'p' || e.shiftKey || e.altKey) return
      const book = placeNow()?.book
      const file = book ? (api.current?.getPanel(`doc:${book}`)?.params as { file?: File } | undefined)?.file : undefined
      if (!file) return
      e.preventDefault()
      void printFile(file)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  // An Excalidraw file carried on in the canvas beside it: its drawing becomes that file's canvas, unless one is already drawn.
  useEffect(() => {
    const take = async (e: Event) => {
      const { name, data } = (e as CustomEvent<{ name: string; data: string }>).detail
      const kept = await loadNote(name, 'canvas.excalidraw')
      const drawn = (() => { try { return !!kept && !!JSON.parse(kept).elements?.length } catch { return !!kept } })()
      if (drawn) setNotice('This file already has a canvas beside it: it is opened as it was.')
      else await saveNote(name, 'canvas.excalidraw', data)
      openNote('canvas', name)
    }
    window.addEventListener('sidepage:canvas-import', take)
    return () => window.removeEventListener('sidepage:canvas-import', take)
  }, [openNote])
  useEffect(() => {
    let stop = () => {}
    void onOpenedFiles(file => void openFile(file)).then(off => { stop = off })
    return () => stop()
  }, [openFile])
  const openFromShelf = (name: string) => void fromShelf(name).then(file => { if (file) void openFile(file) })

  // Everything the palette can do. Built when it opens, so the list of books is the current one.
  // Everything Sidepage can do, once (lib/features.ts): the rail, the dock, the tabs, the Atlas, Go to anything
  // and the first-time tips all draw from this list.
  const pdfTool = (detail: string) => () => window.dispatchEvent(new CustomEvent('sidepage:pdf-tool', { detail }))
  const insertBlock = (name: string) => () => { openNote('written', notebook); askInsert(notebook, name) }
  const sourcesAt = (part: string) => () => { setPref('sources-part', part); openSources() }
  const PDF = ['pdf'] as const, BOOK = ['book'] as const
  const pickAndOpen = (name: string, extensions: readonly string[]) => () => void pickFile({ name, extensions: [...extensions] }).then(file => { if (file) void openFile(file) })
  const TABLES = [...KINDS.sheet, ...KINDS.data] as const
  const features: Feature[] = [
    // Read
    { id: 'open', verb: 'read', name: 'Open a file', does: 'Any file at all: books, documents, slides, pictures, email, archives, fonts, data, maps, models, music, code and more', icon: FolderOpen, keys: 'Ctrl+O', run: () => void browse() },
    { id: 'folders', verb: 'read', name: 'Your folders', does: 'Your folders: open any file, and move to the next or previous one (Alt+↓, Alt+↑)', icon: Folders, run: () => openFiles() },
    { id: 'web-page', verb: 'read', name: 'Read a web page', does: 'Only the article is kept, and it opens like a book with your notes beside it', icon: Globe, run: () => setAsking({ address: '', busy: false, problem: '' }) },
    { id: 'beside', verb: 'read', name: 'Open a book beside this one', does: 'Two books side by side, each in its own column', icon: Columns2, needsBook: true, run: () => { const book = api.current?.panels.find(p => p.id.startsWith('doc:') && p.api.isActive) ?? api.current?.panels.find(p => p.id.startsWith('doc:')); if (book) sides.openBeside(book.group.id); else void browse() } },
    { id: 'side-by-side', verb: 'read', name: 'Read side by side, full screen', does: 'The books alone on the whole screen, pages meeting in the middle', icon: BookOpen, needsBook: true, run: () => readNow.current() },
    { id: 'focus', verb: 'read', name: 'Focus', does: 'Hide everything but the page and your notes (Ctrl+.)', icon: Maximize2, keys: 'Ctrl+.', needsBook: true, run: () => setFocus(true) },
    { id: 'speed', verb: 'read', name: 'Speed reading', does: 'Read the book from this page one word at a time, at the pace you set', icon: Gauge, kinds: BOOK, needsBook: true, run: () => setSpeeding(true) },
    { id: 'aloud', verb: 'read', name: 'Read aloud from this page', does: 'The page read to you, the sentence lit as it is spoken', icon: Volume2, kinds: PDF, run: pdfTool('read-aloud') },
    { id: 'pacer', verb: 'read', name: 'Pacer', does: 'A soft shade moves word to word, to keep your eyes going', icon: Gauge, kinds: PDF, run: pdfTool('pacer') },
    { id: 'all-pages', verb: 'read', name: 'See all the pages', does: 'Every page as a small picture, to jump by eye', icon: LayoutGrid, kinds: PDF, run: pdfTool('all-pages') },
    { id: 'two-pages', verb: 'read', name: 'Two pages side by side', does: 'Like an open book', icon: Columns2, kinds: PDF, run: pdfTool('two-pages') },
    { id: 'flowing', verb: 'read', name: 'Read as flowing text', does: 'The PDF as text that fits the screen, larger or smaller', icon: FileText, kinds: PDF, run: pdfTool('flowing') },
    { id: 'paper', verb: 'read', name: 'Turn pages like paper', does: 'A paper curl as each page turns', icon: BookOpenText, kinds: PDF, run: pdfTool('paper') },
    { id: 'fit-width', verb: 'read', name: 'Fit the page to the width', does: 'The page as wide as the panel', icon: FileText, kinds: PDF, run: pdfTool('fit-width') },
    { id: 'hard-pages', verb: 'read', name: 'Shade the hard pages', does: 'The pages that read hardest, marked on the page map', icon: Activity, kinds: PDF, run: pdfTool('hard-pages') },
    { id: 'searchable', verb: 'read', name: 'Make the whole book searchable', does: 'Read the text of every scanned page, so search and Ask find it', icon: ScanLine, kinds: PDF, run: pdfTool('searchable') },
    { id: 'offline-library', verb: 'read', name: 'Offline Wikipedia', does: 'Wikipedia, Wiktionary, Gutenberg and the rest of the Kiwix library as one .zim file: search and read with no internet', icon: Library, fresh: true, run: pickAndOpen('Offline libraries', KINDS.zim) },
    { id: 'archive', verb: 'read', name: 'Look inside an archive', does: 'Zip, 7z, RAR, tar and more, opened like a folder; any file inside opens in Sidepage', icon: ArchiveIcon, fresh: true, run: pickAndOpen('Archives', KINDS.archive) },
    { id: 'email', verb: 'read', name: 'Read an email file', does: 'Saved emails (.eml, Outlook .msg) and whole mailboxes (.mbox), attachments and all', icon: Mail, fresh: true, run: pickAndOpen('Emails', KINDS.email) },
    { id: 'font', verb: 'read', name: 'See a font', does: 'A font file shown as a font book shows it: every size, every letter, who made it', icon: Type, fresh: true, run: pickAndOpen('Fonts', KINDS.font) },
    { id: 'pictures-more', verb: 'read', name: 'Photos from phones, cameras and Photoshop', does: 'HEIC, camera RAW, Photoshop (with its layers), TIFF, JPEG XL, Targa', icon: ImageIcon, fresh: true, run: pickAndOpen('Pictures', KINDS.picture) },
    { id: 'diagrams', verb: 'read', name: 'Diagrams and drawings', does: 'draw.io, Excalidraw, Mermaid and Graphviz diagrams, and CAD drawings (DXF) with their layers', icon: Waypoints, fresh: true, run: pickAndOpen('Diagrams and drawings', [...KINDS.diagram, ...KINDS.dxf]) },
    { id: 'database', verb: 'read', name: 'Look inside a database', does: 'An SQLite database: its tables to browse, sort and filter, and SQL to ask it', icon: Database, fresh: true, run: pickAndOpen('Databases', KINDS.sqlite) },
    { id: 'contacts-calendar', verb: 'read', name: 'Contacts and calendars', does: 'Contact cards (.vcf) as an address book, and calendars (.ics) as an agenda and a month', icon: CalendarPlus, fresh: true, run: pickAndOpen('Contacts and calendars', [...KINDS.contacts, ...KINDS.calendar]) },
    { id: 'midi', verb: 'read', name: 'Play a MIDI file', does: 'Played with a piano, its notes drawn as a piano roll, a score or falling notes', icon: Music, fresh: true, run: pickAndOpen('MIDI', KINDS.midi) },
    { id: 'subtitles', verb: 'read', name: 'Subtitles as a transcript', does: 'SRT, VTT and ASS subtitles to read and search, shift in time or stop from drifting, and save again', icon: Quote, fresh: true, run: pickAndOpen('Subtitles', KINDS.subtitles) },
    { id: 'present', verb: 'read', name: 'Present the slides', does: 'The deck on the whole screen, one slide at a time (F5)', icon: BookOpen, kinds: ['pptx', 'ppt', 'pps'], fresh: true, run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5' })) },
    { id: 'ruler', verb: 'read', name: ruler ? 'Put the reading ruler away' : 'Reading ruler', does: 'A band across the screen that shades the rest of the page', icon: Ruler, run: () => setRuler(!ruler) },
    { id: 'voice', verb: 'read', name: 'Voice commands', does: 'Turn pages by saying “next page” or “previous page”, recognised on this device (Vosk)', icon: Mic, run: () => setListening(on => !on) },
    { id: 'scan', verb: 'read', name: 'Scan pages', does: 'Photos of paper pages, or the camera, into one straightened PDF', icon: Camera, run: () => setScanning(true) },
    // Write
    { id: 'notes', verb: 'write', name: 'Written notes', does: 'Notes for this book, beside it', icon: NotebookPen, keys: 'Ctrl+1', run: () => openNote('written', notebook) },
    { id: 'all-notes', verb: 'write', name: 'All my notes', does: 'Every note in one place, with or without a file: cards, list or board, tags and search', icon: LayoutGrid, keys: 'Ctrl+0', fresh: true, run: () => openDeskAt({ tab: 'notes' }) },
    { id: 'quick-note', verb: 'write', name: 'Quick note', does: 'Catch a thought without leaving what is open', icon: Zap, keys: 'Ctrl+Shift+N', fresh: true, run: () => setCapturing(true) },
    { id: 'new-note', verb: 'write', name: 'New note', does: 'A page of its own, beside no book', icon: FilePlus2, fresh: true, run: freshNote },
    { id: 'journal', verb: 'write', name: 'Today’s journal', does: 'How the day feels, and what there is to say about it', icon: Sparkles, keys: 'Ctrl+Shift+J', fresh: true, run: today },
    { id: 'to-do', verb: 'write', name: 'To do', does: 'Every box to tick, from every note, by when it is due', icon: ListTodo, fresh: true, run: () => openDeskAt({ tab: 'tasks' }) },
    ...(canBeside ? [{ id: 'beside', verb: 'write' as const, name: strip ? 'Back to its own size' : 'Beside other apps', does: 'A slim strip at the edge of the screen, above the other windows, to write while you work elsewhere', icon: PanelRight, fresh: true, run: () => void goBeside(!strip) }] : []),
    { id: 'canvas', verb: 'write', name: 'Canvas', does: 'Draw and handwrite (Ctrl+2)', icon: PenLine, keys: 'Ctrl+2', run: () => openNote('canvas', notebook) },
    { id: 'mindmap', verb: 'write', name: 'Mind map', does: 'Branches you can grow from the book’s terms or your notes', icon: Workflow, keys: 'Ctrl+3', run: () => openNote('mindmap', notebook) },
    { id: 'quick-notes', verb: 'write', name: 'Quick notes', does: 'A notebook that belongs to no book', icon: NotebookText, run: () => openNoteNow('Quick notes') },
    { id: 'clip', verb: 'write', name: 'Clip a picture into my notes', does: 'Drag a box over a figure or a formula', icon: Shapes, kinds: PDF, run: pdfTool('clip') },
    { id: 'table', verb: 'write', name: 'A table into my notes', does: 'Drag a box over a table on the page', icon: Table2, kinds: PDF, run: pdfTool('table') },
    { id: 'text-box', verb: 'write', name: 'Read the text in a box', does: 'The words in a scanned part of the page, into your notes', icon: ScanLine, kinds: PDF, run: pdfTool('text-box') },
    { id: 'page-text', verb: 'write', name: 'The text of this page into my notes', does: 'The whole page as text', icon: FileText, kinds: PDF, run: pdfTool('page-text') },
    { id: 'draw', verb: 'write', name: 'Draw on the page', does: 'Pen and highlighter on the PDF itself, kept with it', icon: PenLine, kinds: PDF, run: pdfTool('draw') },
    { id: 'python', verb: 'write', name: 'Python you can run', does: 'Code in a note, run on this device, with its output and plots', icon: Code, run: insertBlock('Python you can run') },
    { id: 'r', verb: 'write', name: 'R you can run', does: 'Statistics in a note, run on this device (webR), with its plots', icon: ChartColumn, fresh: true, run: insertBlock('R you can run') },
    { id: 'typst', verb: 'write', name: 'Typeset with Typst', does: 'Headings, maths and tables typeset on this device', icon: Sigma, fresh: true, run: insertBlock('Typeset with Typst') },
    { id: 'diagram', verb: 'write', name: 'Diagram from text', does: 'A flowchart drawn from a few lines (Mermaid)', icon: Waypoints, run: insertBlock('Flowchart') },
    { id: 'graph-formula', verb: 'write', name: 'Graph of a formula', does: 'y = sin(x), drawn in the note', icon: Activity, run: insertBlock('Graph of a formula') },
    { id: 'algebra', verb: 'write', name: 'Algebra and sums', does: 'Solve, differentiate, integrate, convert units', icon: Calculator, run: insertBlock('Algebra: solve, differentiate, integrate') },
    { id: 'chart', verb: 'write', name: 'Chart from a table', does: 'A few rows of numbers, drawn as a chart', icon: ChartColumn, run: insertBlock('Chart from a table') },
    { id: 'molecule', verb: 'write', name: 'Molecule', does: 'Drawn from its name or its SMILES', icon: FlaskConical, run: insertBlock('Molecule by its name') },
    { id: 'circuit', verb: 'write', name: 'Circuit you can run', does: 'A circuit that simulates as you watch (CircuitJS)', icon: Activity, run: insertBlock('Circuit you can run (CircuitJS)') },
    { id: 'music', verb: 'write', name: 'Music', does: 'A tune written in ABC, shown as a score and played', icon: Music, run: insertBlock('Music (ABC notation)') },
    { id: 'geometry', verb: 'write', name: 'Geometry you can drag', does: 'Points, lines and circles you can move', icon: Shapes, run: insertBlock('Geometry you can drag') },
    { id: 'cornell', verb: 'write', name: 'Cornell notes', does: 'Cues, notes and a summary, ready to fill', icon: LayoutTemplate, run: insertBlock('Cornell notes') },
    { id: 'paper', verb: 'write', name: 'Paper to print', does: 'Lines, squares, dots, graph paper, music staves and more, to write on by hand', icon: StretchHorizontal, fresh: true, run: () => setToolSheet('paper') },
    // Study
    { id: 'guide', verb: 'study', name: 'Guide', does: 'The gist of this page, the book\'s key terms, a quiz, and kindred places in your other books', icon: Sparkles, kinds: BOOK, run: openGuide },
    { id: 'review', verb: 'study', name: 'Review flashcards', does: 'Go through the flashcards made from your highlights and notes', icon: GraduationCap, run: openReview },
    { id: 'test-paper', verb: 'study', name: 'A test to print', does: 'From your flashcards or questions you type: a choice of four, written answers or matching, with the answers', icon: FileCheck2, fresh: true, run: () => setToolSheet('test-paper') },
    { id: 'word-search', verb: 'study', name: 'Word search', does: 'Your words hidden in a square of letters, to print, with where they are', icon: TextSearch, fresh: true, run: () => setToolSheet('word-search') },
    { id: 'bingo', verb: 'study', name: 'Bingo cards', does: 'From your own words or numbers, no two alike, with a list to call', icon: Grid2x2Check, fresh: true, run: () => setToolSheet('bingo') },
    { id: 'anki-in', verb: 'study', name: 'Bring in an Anki deck', does: 'Its cards join yours, pictures and sounds included', icon: FileUp, fresh: true, run: openReview },
    { id: 'picture-cards', verb: 'study', name: 'Picture cards from a diagram', does: 'Cover a diagram’s labels; each becomes a card', icon: Shapes, kinds: PDF, run: pdfTool('picture-cards') },
    { id: 'methods', verb: 'study', name: 'Study methods', does: 'Memorise a passage, blurt it out, questions before reading, learn in order, mnemonics, past exam papers', icon: Brain, run: openMethods },
    { id: 'type-book', verb: 'study', name: 'Type the book', does: 'Learn to type on the page you are reading, with your speed and what you get right', icon: Keyboard, fresh: true, run: () => setToolSheet('type-book') },
    { id: 'explore', verb: 'study', name: 'Explore this book', does: 'Its people and who meets whom, its mood from start to end, the phrases it repeats, its places on a map, how it is written', icon: Telescope, kinds: BOOK, needsBook: true, run: openExplore },
    { id: 'next-to-learn', verb: 'study', name: 'Next page I do not know yet', does: 'Skip to the next page your cards say you have not learnt', icon: GraduationCap, kinds: PDF, run: pdfTool('next-to-learn') },
    { id: 'study-pack', verb: 'study', name: 'Make a study pack', does: 'Notes, highlights, glossary and questions for this book, as one document to print', icon: BookMarked, needsBook: true, run: () => void makeStudyPack() },
    { id: 'timer', verb: 'study', name: 'Study timer', does: 'Study for a stretch, then take a break', icon: Timer, run: () => setTimeout(() => window.dispatchEvent(new Event('sidepage:timer')), 0) },
    { id: 'marks', verb: 'study', name: 'My marks', does: 'What each course comes to, and what you need in the exam to end where you want', icon: Percent, fresh: true, run: () => setToolSheet('marks') },
    { id: 'timetable', verb: 'study', name: 'Timetable', does: 'Your lessons in a week, to print or to put into your calendar with a reminder', icon: CalendarRange, fresh: true, run: () => setToolSheet('timetable') },
    { id: 'year-calendar', verb: 'study', name: 'A calendar to print', does: 'A month on each page or the year on one, with your own days in it', icon: CalendarHeart, fresh: true, run: () => setToolSheet('year-calendar') },
    { id: 'metronome', verb: 'study', name: 'Metronome', does: 'A steady beat to practise with, set by the slider or by tapping along', icon: Metronome, fresh: true, run: () => setToolSheet('metronome') },
    { id: 'elements', verb: 'study', name: 'Periodic table', does: 'Every element, and what a formula weighs in grams for a mole', icon: Atom, fresh: true, run: () => setToolSheet('elements') },
    { id: 'tuner', verb: 'study', name: 'Tuner', does: 'Tune a guitar, a violin or a voice: the note heard, how far it is from true, and each string to listen to', icon: AudioWaveform, fresh: true, run: () => setToolSheet('tuner') },
    { id: 'together', verb: 'study', name: 'Study together', does: 'A room for your study group: see where each is reading, follow someone, send a few words, play a quiz duel', icon: Users, run: openTogether },
    { id: 'pick-names', verb: 'study', name: 'Pick a name, make groups', does: 'Someone drawn fairly from a list, or the list made into groups, for a class or a game', icon: Dices, fresh: true, run: () => setToolSheet('pick-names') },
    { id: 'compare-files', verb: 'read', name: 'Compare two files', does: 'Two versions of a text or code file line by line, two spreadsheets cell by cell, or two pictures one over the other: what changed', icon: GitCompareArrows, fresh: true,
      run: () => void import('./lib/pdfTools').then(async ({ pickFiles }) => {
        const files = await pickFiles(['*'], 'Two files')
        if (files.length !== 2) { if (files.length) setNotice('Pick the two files to compare together, the older first by name.'); return }
        const [a, b] = [...files].sort((x, y) => x.lastModified - y.lastModified || x.name.localeCompare(y.name))
        void compareTwo(a, b)
      }) },
    { id: 'folder-compare', verb: 'keep', name: 'Compare two folders', does: 'Which files are only in one, and which are not the same, by what is in them: a folder and its copy, or two versions of your work', icon: GitCompareArrows, fresh: true, run: () => setToolSheet('folder-compare') },
    { id: 'compare', verb: 'study', name: 'Compare two books', does: 'What changed between two versions, word by word', icon: ArrowLeftRight, run: openCompare },
    // Find
    { id: 'catalogs', verb: 'find', name: 'Library catalogues', does: 'Browse Gutenberg, Open Library, Standard Ebooks or your own Calibre server, and open a book here', icon: Library, fresh: true, run: sourcesAt('catalogs') },
    { id: 'free-books', verb: 'find', name: 'Free books', does: 'Project Gutenberg’s e-books, searched by title or subject', icon: BookDown, run: sourcesAt('books') },
    { id: 'papers', verb: 'find', name: 'Papers', does: 'What this paper cites, what cites it, and related work, with free PDFs to open (OpenAlex)', icon: Network, run: openPapers },
    { id: 'arxiv', verb: 'find', name: 'arXiv papers', does: 'New and searched preprints, opened straight in Sidepage', icon: FileText, run: sourcesAt('papers') },
    { id: 'open-library', verb: 'find', name: 'Any book on Open Library', does: 'Find a book by its title, or scan its barcode', icon: BookOpenText, run: sourcesAt('library') },
    { id: 'feeds', verb: 'find', name: 'Feeds', does: 'Blogs, news and journals (RSS, Atom, JSON), read like articles', icon: Rss, run: sourcesAt('feeds') },
    { id: 'zotero', verb: 'find', name: 'Zotero library', does: 'Your Zotero items and their PDFs', icon: Database, run: sourcesAt('zotero') },
    { id: 'sql', verb: 'find', name: 'Ask a table with SQL', does: 'Questions over a spreadsheet, CSV or Parquet file, answered on this device in an instant (DuckDB)', icon: DatabaseZap, kinds: TABLES, fresh: true,
      run: () => { const ext = extensionOf(placeNow()?.book ?? ''); if ((KINDS.sheet as readonly string[]).includes(ext)) window.dispatchEvent(new Event('sidepage:sheet-sql')); else pickAndOpen('Tables', TABLES)() } },
    { id: 'podcasts', verb: 'find', name: 'Podcasts', does: 'Find a show by name, follow it, and listen to its episodes here with chapters, speed and notes', icon: Mic, fresh: true, run: sourcesAt('feeds') },
    { id: 'highlights', verb: 'find', name: 'All highlights', does: 'Every highlight from every book', icon: Highlighter, run: openHighlights },
    { id: 'graph', verb: 'find', name: 'Graph of your notes', does: 'How your books\' notes link to each other', icon: Share2, run: openGraph },
    { id: 'library-map', verb: 'find', name: 'Map of your library', does: 'Your books placed by what they are about, alike books close together (UMAP)', icon: MapIcon, run: openLibraryMap },
    { id: 'ask-books', verb: 'find', name: 'Ask your books', does: 'The passages across your library that best answer a question', icon: Search, run: () => { openGuide(); setTimeout(() => document.querySelector<HTMLInputElement>('.ask input')?.focus(), 600) } },
    // Ask
    { id: 'ask-ai', verb: 'ask', name: 'Ask AI', does: 'Ask an AI (Gemini, Claude, ChatGPT or your own) about the book', icon: MessageCircleQuestion, run: openAsk },
    { id: 'device-ai', verb: 'ask', name: 'On this device', does: 'AI that runs on this device, with nothing sent anywhere: sum up, translate, find names, answer, read handwriting, describe pictures', icon: Cpu, run: openDeviceAi },
    { id: 'language-tools', verb: 'ask', name: 'Language tools', does: 'Which language a page is in, its grammar in colour, pinyin and stroke order for Chinese, furigana for Japanese', icon: SpellCheck2, run: openLanguageTools },
    { id: 'practice', verb: 'ask', name: 'Language practice', does: 'Learn the language a book is written in: new words, translation, dictation, saying it back', icon: Languages, kinds: BOOK, needsBook: true, run: openPractice },
    // Keep
    { id: 'print', verb: 'keep', name: 'Print', does: 'The file in front, printed as its own app prints it (Ctrl+P)', icon: FileText, keys: 'Ctrl+P', needsBook: true, fresh: true, run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true })) },
    { id: 'share', verb: 'keep', name: 'Share', does: 'Send this book to WhatsApp, an email or another app', icon: Send, needsBook: true, run: () => void shareBook() },
    { id: 'stitch', verb: 'keep', name: 'Stitch files and notes into one', does: 'Several files and notes of any kind in one .sidepage file, in your order, with a page of contents', icon: Combine, fresh: true,
      run: () => setStitching([...new Set((api.current?.panels ?? []).flatMap(panel => { const params = panel.params as { file?: File; notebook?: string } | undefined; return panel.id.startsWith('doc:') && params?.file ? [params.file.name] : panel.id.startsWith('note:') && params?.notebook && metaNow(params.notebook).free ? [params.notebook] : [] }))]) },
    { id: 'note-site', verb: 'keep', name: 'Notes as a website', does: 'A page for each note you choose, linked as they are, with tags and a search, to put online or hand on', icon: Globe, fresh: true, run: () => setToolSheet('note-site') },
    { id: 'one-file', verb: 'keep', name: 'Save as one file', does: 'Save the book and all its notes together as one .sidepage file', icon: Package, needsBook: true, run: () => void saveWhole() },
    { id: 'export', verb: 'keep', name: 'Export notes', does: 'Save this book\'s notes, highlights and bookmarks as one Markdown file', icon: FileDown, needsBook: true, run: () => void exportNotes() },
    { id: 'cite', verb: 'keep', name: 'Cite this book', does: 'APA, MLA, Chicago, BibTeX or any of thousands of styles', icon: Quote, kinds: BOOK, needsBook: true, run: () => { const here = placeNow(); if (here) openCite({ book: here.book, place: here.place }) } },
    { id: 'pdf-form', verb: 'write', name: 'Fill in a form', does: 'Type into the PDF’s own fields, tick its boxes, and save it filled in', icon: Table2, kinds: PDF, fresh: true, run: pdfTool('form') },
    { id: 'pdf-sign', verb: 'write', name: 'Sign', does: 'Draw, type or upload your signature and place it on the page', icon: PenLine, kinds: PDF, fresh: true, run: pdfTool('sign') },
    { id: 'pdf-text', verb: 'write', name: 'Add text to the page', does: 'Type anywhere on a page, as on paper', icon: Type, kinds: PDF, fresh: true, run: pdfTool('add-text') },
    { id: 'pdf-image', verb: 'write', name: 'Add a picture to the page', does: 'A photo, a logo or a stamp, placed and sized on a page', icon: ImageIcon, kinds: PDF, fresh: true, run: pdfTool('add-image') },
    { id: 'pdf-redact', verb: 'keep', name: 'Black out', does: 'Cover words or areas for good before sharing (redaction)', icon: Square, kinds: PDF, fresh: true, run: pdfTool('redact') },
    { id: 'pdf-redact-find', verb: 'keep', name: 'Find and black out', does: 'Every email address, phone, card number or name marked in the whole PDF, to look over and cover for good', icon: ScanSearch, kinds: PDF, fresh: true, run: pdfTool('redact-find') },
    { id: 'pdf-measure', verb: 'read', name: 'Measure', does: 'Distances, perimeters and areas on a drawing, to its scale', icon: Ruler, kinds: PDF, fresh: true, run: pdfTool('measure') },
    { id: 'pdf-pages', verb: 'keep', name: 'Arrange pages', does: 'Move, turn, copy, take out or delete pages, and add blank ones', icon: LayoutGrid, kinds: PDF, fresh: true, run: pdfTool('edit-pages') },
    { id: 'pdf-insert', verb: 'keep', name: 'Add pages from another PDF', does: 'Put another PDF’s pages into this one', icon: FileUp, kinds: PDF, fresh: true, run: pdfTool('insert-file') },
    { id: 'pdf-word', verb: 'keep', name: 'PDF into Word', does: 'A document to go on writing in: its paragraphs, headings, lists, tables and pictures (for an e-book or Markdown, see ⋯, Convert to…)', icon: FileType, kinds: PDF, fresh: true, run: pdfTool('word') },
    { id: 'pdf-tables', verb: 'keep', name: 'Tables of a PDF into Excel', does: 'Every table found in its pages, a sheet for each, with its numbers as numbers', icon: Table2, kinds: PDF, fresh: true, run: pdfTool('tables') },
    { id: 'pdf-stamp', verb: 'keep', name: 'Page numbers, header and watermark', does: 'Numbers, words at the top and foot, and DRAFT across every page, written into a copy', icon: Hash, kinds: PDF, fresh: true, run: pdfTool('stamp') },
    { id: 'pdf-crop', verb: 'keep', name: 'Crop the white margins', does: 'The words made to fill a phone or an e-reader, every page alike or each to its own (as Briss does)', icon: Crop, kinds: PDF, fresh: true, run: pdfTool('crop-margins') },
    { id: 'pdf-sheets', verb: 'keep', name: 'Booklet, or several pages on a sheet', does: 'A copy to print and fold into a booklet, or with 2, 4, 6 or 9 pages on each sheet of paper', icon: BookCopy, kinds: PDF, fresh: true, run: pdfTool('sheets') },
    { id: 'pdf-halves', verb: 'keep', name: 'Cut double pages in two', does: 'A book scanned open, two pages at a time, made into single pages in a copy', icon: SquareSplitHorizontal, kinds: PDF, fresh: true, run: pdfTool('halves') },
    { id: 'pdf-blank', verb: 'keep', name: 'Take out empty pages', does: 'The empty backs of sheets in a scan, found and left out of a copy', icon: FileMinus2, kinds: PDF, fresh: true, run: pdfTool('blank') },
    { id: 'pdf-details', verb: 'keep', name: 'Title, author and keywords', does: 'What the PDF says about itself, changed or emptied in a copy', icon: Tags, kinds: PDF, fresh: true, run: pdfTool('details') },
    { id: 'pdf-attached', verb: 'keep', name: 'Files inside a PDF', does: 'What was put in it as with a paper clip: open or save it, put files in, or leave them out of a copy', icon: Paperclip, kinds: PDF, fresh: true, run: pdfTool('attached') },
    { id: 'pdf-contents', verb: 'keep', name: 'Contents of a PDF', does: 'The list of chapters beside the pages: found from the headings, mended or typed, and written into a copy', icon: BookMarked, kinds: PDF, fresh: true, run: pdfTool('contents') },
    { id: 'pdf-split', verb: 'keep', name: 'Split into several PDFs', does: 'At its chapters, every few pages, at the pages you name, or into single pages', icon: Shapes, kinds: PDF, fresh: true, run: pdfTool('split') },
    { id: 'pdf-take', verb: 'keep', name: 'Take the pictures out of a PDF', does: 'Every photo and figure in it as a file of its own, just as it was put in', icon: ImageDown, kinds: PDF, fresh: true, run: pdfTool('take-pictures') },
    { id: 'pdf-final', verb: 'keep', name: 'Make a filled-in PDF final', does: 'Its answers, signatures, highlights and notes made part of the page, so nobody can change them', icon: Stamp, kinds: PDF, fresh: true, run: pdfTool('flatten') },
    { id: 'pdf-protect', verb: 'keep', name: 'Lock a PDF with a password', does: 'A copy that asks for a password before it opens (AES-256)', icon: FileSearch, kinds: PDF, fresh: true, run: pdfTool('protect') },
    { id: 'pdf-unprotect', verb: 'keep', name: 'Take a PDF’s password off', does: 'A copy that opens without one, if you know the password', icon: FileSearch, kinds: PDF, fresh: true, run: pdfTool('unprotect') },
    { id: 'pdf-compress', verb: 'keep', name: 'Make a PDF smaller', does: 'Packed tighter with nothing taken out, or its photos and scans made lighter, for print or for a screen', icon: Package, kinds: PDF, fresh: true, run: pdfTool('compress') },
    { id: 'pdf-grey', verb: 'keep', name: 'PDF in shades of grey', does: 'A copy without its colours, to print without using up the colour ink', icon: Contrast, kinds: PDF, fresh: true, run: pdfTool('grey') },
    { id: 'folder-search', verb: 'find', name: 'Find words in a folder', does: 'Inside every text, PDF, Word, PowerPoint, Excel, e-book and email of a folder, with the page or line they are on', icon: FileSearch, fresh: true, run: () => setToolSheet('folder-search') },
    { id: 'folder-sizes', verb: 'keep', name: 'What takes up the room', does: 'A folder drawn as tiles as large as its files, to see at a glance what fills it', icon: ChartPie, fresh: true, run: () => setToolSheet('folder-sizes') },
    { id: 'folder-list', verb: 'keep', name: 'List the files of a folder', does: 'A spreadsheet of every file in it: its name, kind, size and when it was last changed', icon: TableProperties, fresh: true, run: () => setToolSheet('folder-list') },
    { id: 'duplicates', verb: 'keep', name: 'Find files kept twice', does: 'The files of a folder with the very same contents, whatever they are called, and the room they take', icon: CopyCheck, fresh: true, run: () => setDoubles(true) },
    { id: 'rename-files', verb: 'keep', name: 'Rename many files', does: 'Numbered, dated by the day a photo was taken, or with some words replaced: copies under their new names', icon: PencilLine, fresh: true, run: () => setToolSheet('rename-files') },
    { id: 'data-convert', verb: 'keep', name: 'Convert a data file', does: 'JSON, YAML, TOML, XML, CSV and Excel, one into another: open it, then ⋯, Convert to…', icon: ArrowLeftRight, kinds: ['json', 'yaml', 'yml', 'toml', 'xml', 'jsonl', ...TABLES], fresh: true, run: () => pickAndOpen('Data', ['json', 'yaml', 'yml', 'toml', 'xml', 'jsonl', ...TABLES])() },
    { id: 'mail-merge', verb: 'keep', name: 'Letters from a list', does: 'Mail merge: a Word letter filled in for everyone on a spreadsheet, each in a file of its own', icon: Mails, fresh: true, run: () => setToolSheet('mail-merge') },
    { id: 'labels', verb: 'keep', name: 'Labels, badges and cards', does: 'Sticky labels, name badges or cards on the sheets sold for them, filled in from a list or all the same', icon: Tags, fresh: true, run: () => setToolSheet('labels') },
    { id: 'certificates', verb: 'keep', name: 'Certificates', does: 'One for everyone on a list, with a frame or a design of your own, on a page each', icon: Award, fresh: true, run: () => setToolSheet('certificates') },
    { id: 'invoice', verb: 'keep', name: 'Invoice or receipt', does: 'With your logo, a discount and tax added up, and the next number ready', icon: Receipt, fresh: true, run: () => setToolSheet('invoice') },
    { id: 'table-contacts', verb: 'keep', name: 'A spreadsheet into contacts', does: 'A class, a club or customers in a list, made into one file your phone adds to its contacts', icon: ContactRound, fresh: true, run: () => setToolSheet('table-contacts') },
    { id: 'zip', verb: 'keep', name: 'Pack files into a zip or 7z', does: 'Pick files; they are packed together into one zip or 7z to send or keep, locked with a password if you like', icon: ArchiveIcon, fresh: true,
      run: () => setPacking(true) },
    { id: 'pictures-jpeg', verb: 'keep', name: 'Convert pictures to JPEG', does: 'Many at once: iPhone photos (HEIC), camera RAW, Photoshop, TIFF, PNG and more', icon: ImageIcon, fresh: true,
      run: () => void import('./lib/batch').then(({ convertPictures }) => convertPictures('jpeg', setNotice)).then(said => { if (said) setNotice(said) }) },
    { id: 'pictures-png', verb: 'keep', name: 'Convert pictures to PNG', does: 'Many at once, see-through parts kept', icon: ImageIcon, fresh: true,
      run: () => void import('./lib/batch').then(({ convertPictures }) => convertPictures('png', setNotice)).then(said => { if (said) setNotice(said) }) },
    { id: 'pictures-smaller', verb: 'keep', name: 'Make pictures smaller', does: 'Many at once, to send or to post: no side longer than you choose, packed tighter', icon: ImageDown, fresh: true, run: () => setShrinking(true) },
    { id: 'collage', verb: 'keep', name: 'Pictures on one sheet', does: 'A collage, a before and after, or a contact sheet with names, saved as one picture', icon: LayoutGrid, fresh: true, run: () => setCollaging(true) },
    { id: 'make-gif', verb: 'keep', name: 'Make an animated GIF', does: 'From photos, drawings or screenshots one after another, at the speed you choose', icon: Clapperboard, fresh: true, run: () => setToolSheet('make-gif') },
    { id: 'slideshow', verb: 'keep', name: 'Photos into a video', does: 'A slideshow with a title and music, each photo melting into the next, saved as an MP4', icon: Film, fresh: true, run: () => setToolSheet('slideshow') },
    { id: 'watermark', verb: 'keep', name: 'Put your mark on pictures', does: 'Your name or your logo over many pictures at once, in the corner or all across', icon: Stamp, fresh: true, run: () => setToolSheet('watermark') },
    { id: 'long-picture', verb: 'keep', name: 'Join screenshots into a long one', does: 'A whole page or chat from screenshots that overlap, joined where they meet', icon: GalleryVertical, fresh: true, run: () => setToolSheet('long-picture') },
    { id: 'id-photo', verb: 'keep', name: 'Passport or ID photo', does: 'Your photo at the exact size a passport, a visa or a form asks for, alone or as a sheet to print', icon: IdCard, fresh: true, run: () => setToolSheet('id-photo') },
    { id: 'poster', verb: 'keep', name: 'A picture as a wall poster', does: 'Large, over several sheets of A4 or A3, to print, cut and glue into one', icon: Grid2x2, fresh: true, run: () => setToolSheet('poster') },
    { id: 'palette', verb: 'keep', name: 'The colours of a picture', does: 'The few colours a photo or a logo is made of, to copy or to save for a web page, GIMP or Photoshop', icon: SwatchBook, fresh: true, run: () => setToolSheet('palette') },
    { id: 'picture-change', verb: 'keep', name: 'Compare two pictures', does: 'Two versions of a poster, a plan or a screenshot, with what changed marked', icon: Diff, fresh: true, run: () => setToolSheet('picture-change') },
    { id: 'frame-picture', verb: 'keep', name: 'A frame round a picture', does: 'A screenshot or a photo on a ground of its own, with round corners and a shadow, to post or put in slides', icon: Frame, fresh: true, run: () => setToolSheet('frame-picture') },
    { id: 'picture-tiles', verb: 'keep', name: 'Cut a picture into tiles', does: 'For a grid of posts, a puzzle or a map in pieces, numbered row by row', icon: Grid3x3, fresh: true, run: () => setToolSheet('picture-tiles') },
    { id: 'hide-faces', verb: 'keep', name: 'Hide faces in a photo', does: 'Found on this device and hidden for good, before you post or send it', icon: ScanFace, fresh: true, run: () => setToolSheet('hide-faces') },
    { id: 'make-qr', verb: 'keep', name: 'Make a QR code or a barcode', does: 'From a link, any words, your Wi-Fi network, a contact, an event or a product’s number, made on this device, to print or send', icon: QrCode, fresh: true, run: () => setQring(true) },
    { id: 'pdf-pictures', verb: 'keep', name: 'Pages as pictures', does: 'Every page of the PDF as a JPEG, together in a zip', icon: FileImage, kinds: PDF, fresh: true, run: pdfTool('pictures') },
    { id: 'pictures-pdf', verb: 'keep', name: 'Pictures into one PDF', does: 'Photos, scans or screenshots as the pages of a single PDF, in name order', icon: Images, fresh: true,
      run: () => void import('./lib/batch').then(({ picturesToPdf }) => picturesToPdf(setNotice)).then(said => { if (said) setNotice(said) }) },
    { id: 'pdf-merge', verb: 'keep', name: 'Join PDFs into one', does: 'In the order you put them, or the fronts and backs of a scanned pile shuffled into place', icon: Combine, fresh: true, run: () => setToolSheet('join-pdfs') },
    { id: 'join-tables', verb: 'keep', name: 'Join spreadsheets', does: 'Several Excel or CSV files in one: their rows one under another, or a sheet for each', icon: Table2, fresh: true, run: () => setToolSheet('join-tables') },
    { id: 'record-screen', verb: 'write', name: 'Record the screen', does: 'The screen, a window or a tab, with your voice if you like, to show someone how or to keep a lesson', icon: MonitorPlay, fresh: true, run: () => setToolSheet('record-screen') },
    { id: 'join-recordings', verb: 'keep', name: 'Join recordings', does: 'Voice notes, lectures or videos put end to end in one MP3 or MP4', icon: ListMusic, fresh: true, run: () => setJoining(true) },
    { id: 'split-recording', verb: 'keep', name: 'Cut a recording into parts', does: 'Every so many minutes, into equal parts, or wherever it falls silent, together in a zip', icon: Scissors, fresh: true, run: () => setToolSheet('split-recording') },
    { id: 'new-pdf', verb: 'keep', name: 'New PDF from some pages', does: 'Pick pages; save them as a PDF of their own', icon: FileText, kinds: PDF, run: pdfTool('new-pdf') },
    { id: 'searchable-copy', verb: 'keep', name: 'Save a searchable copy', does: 'A scanned PDF with its words laid invisibly under each page, so any reader can search and select them', icon: FileSearch, kinds: PDF, fresh: true, run: pdfTool('searchable-copy') },
    { id: 'with-marks', verb: 'keep', name: 'Save a copy with my marks', does: 'The PDF with your highlights and drawings in it', icon: FileDown, kinds: PDF, run: pdfTool('with-marks') },
    { id: 'bibliography', verb: 'keep', name: 'Bibliography of every book', does: 'Your whole library as a .bib file', icon: FileDown, run: () => void bibliography('BibTeX').then(text => saveFileAs('Sidepage library.bib', new TextEncoder().encode(text + '\n'))) },
    { id: 'calendar', verb: 'keep', name: 'Into your calendar', does: 'Reading plans and the coming reviews as a calendar file (.ics)', icon: CalendarPlus, run: () => void toCalendar() },
    { id: 'import-notes', verb: 'keep', name: 'Bring in notes from another app', does: 'Obsidian, Notion, Google Keep, Evernote or plain files: titles, tags, lists, pictures and dates come along', icon: FileUp, fresh: true, run: () => setBringing(true) },
    { id: 'kindle', verb: 'keep', name: 'Kindle or Kobo highlights', does: 'Bring in the highlights from a Kindle (My Clippings.txt) or a Kobo (KoboReader.sqlite)', icon: BookDown, run: () => void importReaderHighlights() },
    { id: 'backup', verb: 'keep', name: 'Back up all notes', does: 'Save the notes, drawings, highlights and bookmarks of every book as one file', icon: Archive, run: () => void packBackup().then(async ({ data, notebooks }) => { await saveFileAs(`Sidepage backup ${new Date().toLocaleDateString('en-CA')}.zip`, data); setNotice(`Backed up ${notebooks} ${notebooks === 1 ? 'set' : 'sets'} of notes.`) }) },
    { id: 'restore', verb: 'keep', name: 'Restore a backup', does: 'Put back notes from a backup file. Nothing already here is overwritten.', icon: ArchiveRestore, run: () => void browse() },
    { id: 'github', verb: 'keep', name: 'Back up to GitHub', does: 'Every note to a repository of your own, each backup a commit in its history', icon: GitBranch, run: () => setGitting(true) },
    { id: 'link', verb: 'keep', name: 'Link devices', does: 'Link your phone or tablet with your computer: ask the computer\'s AI from the phone, send books and notes across', icon: MonitorSmartphone, run: openLink },
    ...(canPickNotesFolder ? [{ id: 'notes-folder', verb: 'keep' as const, name: !folder.name ? 'Choose notes folder' : folder.locked ? `Reconnect notes folder: ${folder.name}` : `Notes folder: ${folder.name}`, does: 'Where your notes are saved as files', icon: FolderCog, run: () => void chooseNotesFolder() }] : []),
  ]

  // Go to anything: every feature, the looks to choose between, and every book.
  const commands = (): Command[] => [
    { group: 'Go to', name: 'Home: your library', icon: HomeIcon, run: goHome },
    { group: 'Go to', name: 'Atlas: everything Sidepage can do', icon: LayoutGrid, run: () => setAtlas(true) },
    { group: 'Go to', name: 'Help: how to do anything in Sidepage', icon: CircleHelp, run: () => void openOutside('https://clleb.github.io/sidepage/docs/') },
    { group: 'Go to', name: 'Next file in the folder', hint: 'Alt+↓', icon: Folders, run: () => { openFiles(); setTimeout(() => window.dispatchEvent(new CustomEvent('sidepage:folder-step', { detail: 1 })), 400) } },
    { group: 'Go to', name: 'Previous file in the folder', hint: 'Alt+↑', icon: Folders, run: () => { openFiles(); setTimeout(() => window.dispatchEvent(new CustomEvent('sidepage:folder-step', { detail: -1 })), 400) } },
    ...features.map(feature => ({ group: VERBS[feature.verb].name, name: feature.name, about: feature.does, hint: feature.keys, icon: feature.icon, run: feature.run })),
    { group: 'PDF', name: 'Fit the whole page', icon: FileText, run: pdfTool('whole-page') },
    { group: 'PDF', name: 'Turn the pages a quarter', icon: FileText, run: pdfTool('turn') },
    { group: 'PDF', name: 'Cite this book', icon: FileText, run: pdfTool('cite') },
    { group: 'Settings', name: 'Settings', icon: Settings2, run: () => setSettings(true) },
    ...(Object.keys(LAYOUTS) as Layout[]).map(key => ({ group: 'Settings', name: `Layout: ${LAYOUTS[key]}`, icon: LAYOUT_ICONS[key], run: () => setLayout(key) })),
    ...THEME_CHOICES.map(choice => ({ group: 'Settings', name: `Theme: ${THEME_NAMES[choice]}`, icon: THEME_ICONS[choice], run: () => setTheme(choice) })),
    ...PAPERS.map(kind => ({ group: 'Settings', name: `Paper: ${kind}`, icon: NotebookPen, run: () => setPaper(kind) })),
    // The file first: bars that float and step aside, or bars that stay (lib/quietBars.ts).
    { group: 'Settings', name: 'Bars: step aside while I read', about: 'Each file’s bar floats over it and fades when not in use', icon: Maximize2, run: () => void import('./lib/quietBars').then(({ setBarsAlways }) => setBarsAlways(false)) },
    { group: 'Settings', name: 'Bars: always show', about: 'Each file’s bar stays above it', icon: PanelTop, run: () => void import('./lib/quietBars').then(({ setBarsAlways }) => setBarsAlways(true)) },
    { group: 'Keep', name: 'Save a reading list of every book (APA)', icon: FileDown, run: () => void bibliography('APA').then(text => saveFileAs('Reading list.md', new TextEncoder().encode('# Reading list\n\n' + text.split('\n\n').map(line => `- ${line}`).join('\n') + '\n'))) },
    ...Object.entries(noteListNow()).filter(([, meta]) => meta.free && !meta.trashed).map(([name, meta]) => ({ group: 'Your notes', name: `${meta.icon ? `${meta.icon} ` : ''}${titleOf(name)}`, icon: NotebookPen, run: () => openNoteNow(name) })),
    ...books.map(book => ({ group: 'Your books', name: baseName(book.name), icon: BookOpenText, run: () => openFromShelf(book.name) })),
  ]

  const onReady = (event: DockviewReadyEvent) => {
    api.current = event.api
    const sync = () => setEmpty(event.api.panels.length === 0)
    // A panel squeezed by the divider stops at a width that still reads (a third of a narrow screen at most),
    // instead of shrinking to a sliver.
    const roomy = (group: { api: { setConstraints(value: { minimumWidth?: number; minimumHeight?: number }): void } }) =>
      group.api.setConstraints({ minimumWidth: Math.min(280, Math.round(window.innerWidth / 3)), minimumHeight: Math.min(320, Math.round(window.innerHeight / 3)) })
    for (const group of event.api.groups) roomy(group)
    event.api.onDidAddGroup(roomy)
    event.api.onDidAddPanel(panel => {
      sync()
      if (panel.id.startsWith('doc:')) { beginSitting(panel.id.slice(4)); setTucked(true) }
    })
    event.api.onDidRemovePanel(panel => {
      sync()
      // A book closed: what that sitting with it came to.
      apart.delete(panel.id)
      if (!panel.id.startsWith('doc:')) shareNow.current()
      if (panel.id.startsWith('doc:')) void endSitting(panel.id.slice(4)).then(found => { if (found) setSitting(found) })
    })
    event.api.onDidActivePanelChange(() => {
      // A reader brought to the front tells the guide and the notes where it is.
      event.api.activePanel?.view.content.element.querySelector('.viewer')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      const book = (event.api.activePanel?.params as { notebook?: string; file?: File } | undefined)
      // Readers without pages (a picture, a text file) still say which book is in front.
      const front = event.api.activePanel?.id.startsWith('doc:') ? event.api.activePanel.id.slice(4) : ''
      if (front) setExt(extensionOf(front))
      if (front && placeNow()?.book !== front) tellPlace({ book: front, place: '' })
      if (book?.notebook) setNotebook(book.notebook)
      else if (book?.file) setNotebook(baseName(book.file.name))
    })
  }

  return (
    <div
      className={`app ${form}${focus ? ' focus' : ''}${reading ? ' reading' : ''}`}
      // Dropped files are books for Sidepage; they stop here so PDF.js does not also try to paste them into a page.
      onDragOver={e => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.stopPropagation()
      }}
      onDrop={e => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        e.stopPropagation()
        for (const file of e.dataTransfer.files) void openFile(file)
      }}
    >
      <header className="topbar">
        <button className="brand" title="Home: your library" aria-label="Home" onClick={goHome}>
          <img className="brand-mark" src="./favicon.svg" alt="" />
          <strong className="brand-name">Sidepage</strong>
        </button>
        <Tool icon={FolderOpen} label="Open" hint="Open a book, document, deck or picture (Ctrl+O)" onClick={() => void browse()} />
        <div className="segment" role="group" aria-label="Beside the book">
          <span className="split">
            <Tool icon={NotebookPen} label="Notes" hint={empty ? 'All your notes (Ctrl+0)' : 'Written notes (Ctrl+1)'} onClick={() => (empty ? openDeskAt({ tab: 'notes' }) : openNote('written', notebook))} />
            <Menu quiet icon={ChevronDown} label="Other ways of writing" hint="All your notes, a quick note, the journal, canvas and mind map">
              {!empty && <Tool icon={NotebookPen} label="Written notes" hint="Ctrl+1" onClick={() => openNote('written', notebook)} />}
              <Tool icon={LayoutGrid} label="All my notes" hint="Ctrl+0" onClick={() => openDeskAt({ tab: 'notes' })} />
              <Tool icon={Zap} label="Quick note" hint="Ctrl+Shift+N" onClick={() => setCapturing(true)} />
              <Tool icon={FilePlus2} label="New note" onClick={freshNote} />
              <Tool icon={Sparkles} label="Today’s journal" hint="Ctrl+Shift+J" onClick={today} />
              <Tool icon={ListTodo} label="To do" onClick={() => openDeskAt({ tab: 'tasks' })} />
              <Tool icon={PenLine} label="Canvas" hint="Draw and handwrite (Ctrl+2)" onClick={() => openNote('canvas', notebook)} />
              <Tool icon={Workflow} label="Mind map" hint="Mind map (Ctrl+3)" onClick={() => openNote('mindmap', notebook)} />
            </Menu>
          </span>
          <Tool icon={MessageCircleQuestion} label="Ask AI" hint="Ask an AI (Gemini, Claude, ChatGPT or your own) about the book" onClick={openAsk} />
        </div>
        {/* On a computer the search for anything sits in the middle of the bar, the tools after it (Shell.tsx). */}
        <span className="spacer" />
        <button className="jump" title="Go to anything (Ctrl+K)" onClick={() => setPalette(true)}><CommandIcon size={15} aria-hidden /><span>{form === 'desktop' ? 'Search or go to anything' : 'Go to…'}</span><kbd>Ctrl K</kbd></button>
        <span className="spacer" />
        {form === 'desktop' && !focus && <TopTools verb={verb} onVerb={openVerb} onAtlas={() => { setVerb(null); setAtlas(true) }} onSettings={() => { setVerb(null); setSettings(true) }} onHelp={() => void openOutside('https://clleb.github.io/sidepage/docs/')} />}
        <NotesSearch />
        <StudyTimer onNotice={setNotice} />
        {strip && <Tool quiet icon={PanelRight} label="Own size" hint="Back to a window of its own size" on onClick={() => void goBeside(false)} />}
        <Tool quiet icon={Maximize2} label="Focus" hint="Hide everything but the page and your notes (Ctrl+.)" disabled={empty} onClick={() => setFocus(true)} />
      </header>
      {/* Finding one's way: a rail on a computer, a dock on a tablet, tabs on a phone (Shell.tsx). */}
      {!focus && form === 'tablet' && <Rail form={form} verb={verb} tucked={tucked && !empty && !verb} onVerb={openVerb} onAtlas={() => { setVerb(null); setAtlas(true) }} onSettings={() => { setVerb(null); setSettings(true) }} onHelp={() => void openOutside('https://clleb.github.io/sidepage/docs/')} onUntuck={() => setTucked(false)} />}
      {!focus && form === 'phone' && <TabBar verb={verb} more={phoneMore} at={empty ? face : undefined} onHome={() => { setVerb(null); setPhoneMore(false); setFace('library'); goHome() }} onNotes={() => { setVerb(null); setPhoneMore(false); openDeskAt() }} onCapture={() => { setVerb(null); setPhoneMore(false); setCapturing(true) }} onVerb={openVerb} onMore={() => { setVerb(null); setPhoneMore(!phoneMore) }} />}
      {phoneMore && <MoreSheet onVerb={next => { setPhoneMore(false); setVerb(next) }} onAtlas={() => { setPhoneMore(false); setAtlas(true) }} onSettings={() => { setPhoneMore(false); setSettings(true) }} onHelp={() => { setPhoneMore(false); void openOutside('https://clleb.github.io/sidepage/docs/') }} onClose={() => setPhoneMore(false)} />}
      {verb && <Drawer key={verb} verb={verb} features={features} ext={empty ? '' : ext} empty={empty} form={form} onClose={() => setVerb(null)} onAtlas={() => setAtlas(true)} />}
      {atlas && <Atlas features={features} empty={empty} onClose={() => setAtlas(false)} />}
      {!empty && !focus && !verb && <FirstTip ext={ext} features={features} onMore={() => setVerb('read')} />}
      {focus && <FocusClock />}
      {focus && <button className="focus-exit" title="Leave full screen (Esc)" aria-label="Leave full screen" onClick={() => setFocus(false)}><X size={20} aria-hidden /></button>}
      <Comfort />
      <Soundscape />
      {sitting && <SittingCard sitting={sitting} onClose={() => setSitting(null)} />}
      {speeding && <ErrorBoundary FallbackComponent={Broken}><Suspense fallback={null}><SpeedRead onClose={() => setSpeeding(false)} /></Suspense></ErrorBoundary>}
      <LookUp />
      <Translator />
      <CiteDialog />
      {asking && (
        <div className="palette-shade" onClick={() => setAsking(null)}>
          <form className="palette lookup" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); if (asking.address.trim()) void readWebPage(asking.address) }}>
            <h2><Globe size={20} aria-hidden /> Read a web page</h2>
            <p className="menu-note">Paste the address of an article. Only the article is kept (no menus or adverts), and it opens like a book, with your notes beside it.</p>
            <input className="menu-input" autoFocus value={asking.address} placeholder="https://…" onChange={e => setAsking({ ...asking, address: e.target.value, problem: '' })} />
            {asking.problem && <p className="menu-note">{asking.problem}</p>}
            <div className="lookup-actions">
              <button type="button" className="soft" onClick={() => setAsking(null)}>Cancel</button>
              {asking.problem && asking.address.trim() && <button type="button" className="soft" onClick={() => { void openOutside(/^https?:\/\//i.test(asking.address.trim()) ? asking.address.trim() : `https://${asking.address.trim()}`); setAsking(null) }}>Open in your browser</button>}
              <button className="primary" disabled={asking.busy || !asking.address.trim()}>{asking.busy ? 'Fetching the article…' : 'Read it'}</button>
            </div>
          </form>
        </div>
      )}
      <FolderStepper />
      <UpdateCard />
      {capturing && <Suspense fallback={null}><QuickCapture onClose={() => { setCapturing(false); if (caughtAway.current) { caughtAway.current = false; stepBack() } }} /></Suspense>}
      {palette && <Palette commands={commands()} onClose={() => setPalette(false)} />}
      {scanning && <Suspense fallback={null}><ScanPages onClose={() => setScanning(false)} /></Suspense>}
      {stitching && <Suspense fallback={null}><Stitch start={stitching} onClose={() => setStitching(null)} /></Suspense>}
      {diffing && <div className="palette-shade" onClick={() => setDiffing(null)}><div className="palette diff-sheet" role="dialog" aria-label="Compare two files" onClick={e => e.stopPropagation()}>
        <button className="menu-x diff-close" aria-label="Close" onClick={() => setDiffing(null)}><X size={16} aria-hidden /></button>
        <Suspense fallback={null}><DiffView {...diffing} /></Suspense>
      </div></div>}
      {packing && <Suspense fallback={null}><PackFiles onClose={() => setPacking(false)} onGo={pack => { setPacking(false); void import('./lib/batch').then(({ zipFiles }) => zipFiles(setNotice, pack)).then(said => { if (said) setNotice(said) }, error => setNotice(String((error as Error)?.message ?? error))) }} /></Suspense>}
      {doubles && <Suspense fallback={null}><Duplicates onClose={() => setDoubles(false)} /></Suspense>}
      {tabling && <div className="palette-shade" onClick={() => setTabling(null)}><div className="palette diff-sheet" role="dialog" aria-label="Compare two spreadsheets" onClick={e => e.stopPropagation()}>
        <button className="menu-x diff-close" aria-label="Close" onClick={() => setTabling(null)}><X size={16} aria-hidden /></button>
        <Suspense fallback={null}><SheetDiff older={tabling[0]} newer={tabling[1]} /></Suspense>
      </div></div>}
      {picturing && <div className="palette-shade" onClick={() => setPicturing(null)}><div className="palette diff-sheet" role="dialog" aria-label="Compare two pictures" onClick={e => e.stopPropagation()}>
        <button className="menu-x diff-close" aria-label="Close" onClick={() => setPicturing(null)}><X size={16} aria-hidden /></button>
        <Suspense fallback={null}><PictureDiff older={picturing[0]} newer={picturing[1]} /></Suspense>
      </div></div>}
      {toolSheet && (() => { const Sheet = TOOL_SHEETS[toolSheet]; return <Suspense fallback={null}><Sheet onClose={() => setToolSheet(null)} /></Suspense> })()}
      {joining && <Suspense fallback={null}><JoinRecordings onClose={() => setJoining(false)} /></Suspense>}
      {qring && <Suspense fallback={null}><MakeQr onClose={() => setQring(false)} /></Suspense>}
      {collaging && <Suspense fallback={null}><Collage onClose={() => setCollaging(false)} /></Suspense>}
      {shrinking && <Suspense fallback={null}><ShrinkPictures onClose={() => setShrinking(false)} onGo={shrink => { setShrinking(false); void import('./lib/batch').then(async ({ shrinkPictures }) => { const { pickFiles } = await import('./lib/pdfTools'); const files = await pickFiles(['*'], 'Pictures'); if (files.length) setNotice(await shrinkPictures(files, shrink, setNotice)) }).catch(error => setNotice(String((error as Error)?.message ?? error))) }} /></Suspense>}
      {bringing && <Suspense fallback={null}><BringIn onClose={() => setBringing(false)} /></Suspense>}
      {gitting && <Suspense fallback={null}><GitBackup onClose={() => setGitting(false)} /></Suspense>}
      {isTauriApp && <Asks />}
      {listening && <Suspense fallback={null}><VoiceCommands onClose={stopListening} /></Suspense>}
      {settings && (
        <div className="palette-shade" onClick={() => setSettings(false)}>
          <div className="palette settings-window" role="dialog" aria-label="Settings" onClick={e => e.stopPropagation()}>
            <div className="study-sheet-head"><b>Settings</b><button className="menu-x" aria-label="Close" onClick={() => setSettings(false)}><X size={16} aria-hidden /></button></div>
            <div className="practice-tabs" role="tablist">
              {(['look', 'reading', 'voice', 'general'] as const).map(tab => <button key={tab} role="tab" aria-selected={settingsTab === tab} className={settingsTab === tab ? 'chip on' : 'chip'} onClick={() => setSettingsTab(tab)}>{({ look: 'Look', reading: 'Reading', voice: 'Voices', general: 'General' })[tab]}</button>)}
            </div>
            <div className="settings-body">
              {settingsTab === 'look' && <>
                <div className="menu-row">Accent
                  <span className="swatches">
                    {(Object.keys(ACCENTS) as Accent[]).map(name => (
                      <button key={name} className={accent === name ? 'swatch stay on' : 'swatch stay'} style={{ background: ACCENTS[name] || 'var(--muted)' }} title={name[0].toUpperCase() + name.slice(1)} aria-label={`${name} accent`} onClick={() => { setAccent(name); applyAccent(name) }} />
                    ))}
                  </span>
                </div>
                <label className="menu-row">Warmth<input type="range" min={0} max={100} step={5} value={warmth} onChange={e => setWarmth(Number(e.target.value))} /></label>
                <label className="menu-row">Dim<input type="range" min={0} max={60} step={5} value={dim} onChange={e => setDim(Number(e.target.value))} /></label>
                <label className="menu-row">Reading ruler<input type="checkbox" checked={ruler} onChange={e => setRuler(e.target.checked)} /></label>
                <label className="menu-row">Keep the screen on<input type="checkbox" checked={awake} onChange={e => setAwake(e.target.checked)} /></label>
                <label className="menu-row">
                  Theme
                  <select value={theme} onChange={e => setTheme(e.target.value as ThemeChoice)}>
                    {THEME_CHOICES.map(t => <option key={t} value={t}>{t === 'auto' ? `Follow the device (${deviceIsDark() ? 'dark' : 'light'} now)` : THEME_NAMES[t]}</option>)}
                  </select>
                </label>
                <label className="menu-row">
                  Paper
                  <select value={paper} onChange={e => setPaper(e.target.value as Paper)}>
                    {PAPERS.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
                  </select>
                </label>
                <label className="menu-row">
                  Layout
                  <select value={layout} onChange={e => setLayout(e.target.value as Layout)}>
                    {(Object.keys(LAYOUTS) as Layout[]).map(key => <option key={key} value={key}>{LAYOUTS[key]}</option>)}
                  </select>
                </label>
                <label className="menu-row stay" title="When off, a book opens alone; open its notes with Notes in the top bar">Open notes with each book
                  <input type="checkbox" checked={notesWithBook} onChange={e => setNotesWithBook(e.target.checked)} />
                </label>
              </>}
              {settingsTab === 'reading' && <>
                <label className="menu-row">Text in pictures
                  <select value={ocrLanguage} onChange={e => setOcrLanguage(e.target.value)} title="The language “Read text” looks for in scans and pictures">
                    {Object.entries(OCR_LANGUAGES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
                <label className="menu-row">
                  Daily goal
                  <select value={goal} onChange={e => { setGoal(Number(e.target.value)); localStorage.setItem('sidepage:goal', e.target.value) }}>
                    <option value={0}>None</option>
                    {[15, 30, 45, 60, 90, 120].map(minutes => <option key={minutes} value={minutes}>{asTime(minutes)}</option>)}
                  </select>
                </label>
              </>}
              {settingsTab === 'voice' && <VoiceSettings />}
              {settingsTab === 'general' && <>
                <label className="menu-row">Language
                  <select value={uiLanguage()} onChange={e => { setLanguage(e.target.value as Language); setSettings(false) }}>
                    {(Object.keys(LANGUAGES) as Language[]).map(code => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
                  </select>
                </label>
                {updatesHere && <Tool icon={RefreshCw} label="Check for updates" hint="See whether a newer Sidepage is out" onClick={() => window.dispatchEvent(new Event('sidepage:check-updates'))} />}
                {canUpdateInPlace && <label className="menu-row stay">Update by itself
                  <input type="checkbox" checked={autoUpdate} onChange={e => setAutoUpdate(e.target.checked)} />
                </label>}
                <div className="menu-foot">
                  <span>Sidepage {__APP_VERSION__}</span>
                  <button className="menu-link" onClick={() => void openOutside('https://clleb.github.io/sidepage/docs/')}><CircleHelp size={15} aria-hidden /> Help and how to</button>
                </div>
              </>}
            </div>
          </div>
        </div>
      )}
      {notice && <div className="notice" role="status" onClick={() => setNotice('')}>{notice}</div>}
      {/* Carrying on from the linked device, where it was reading (see notes/CarryOn.tsx). */}
      {linkCode && <Suspense fallback={null}><CarryOn /></Suspense>}
      <main className="workspace" onPointerDown={() => { if (form === 'tablet' && !empty) setTucked(true) }}>
        <DockviewReact components={components} onReady={onReady} theme={reading ? PANELS_READING : PANELS} defaultRenderer="always" rightHeaderActionsComponent={SideActions} />
        {empty && face === 'notes' && <div className="home calm"><ErrorBoundary FallbackComponent={Broken}><Suspense fallback={<Loading />}><Desk at={deskAt} switcher={form === 'phone' ? undefined : <HomeFaces face={face} onFace={setFace} />} /></Suspense></ErrorBoundary></div>}
        {empty && face !== 'notes' && (
          <Home
            switcher={form === 'phone' ? undefined : <HomeFaces face={face} onFace={setFace} />}
            books={books} covers={covers} favourites={favourites} goal={goal}
            onOpen={openFromShelf} onBrowse={() => void browse()} onFavourite={toggleFavourite}
            onRemove={name => void unshelve(name).then(shelf).then(setBooks)}
            onQuickNotes={freshNote}
            onWebPage={() => setAsking({ address: '', busy: false, problem: '' })}
            onFolder={id => openFiles(id)}
            starts={[...features.filter(isFresh), ...['catalogs', 'review', 'ask-ai', 'web-page', 'scan', 'quick-notes'].map(id => features.find(feature => feature.id === id)!)].filter((feature, i, all) => all.indexOf(feature) === i).slice(0, 6)}
            total={features.length}
            onAtlas={() => setAtlas(true)}
          />
        )}
      </main>
    </div>
  )
}
