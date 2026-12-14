import { KINDS } from './kinds'
import { BookOpen, Compass, GraduationCap, MessageCircleQuestion, NotebookPen, Package, type LucideIcon } from 'lucide-react'

// Everything Sidepage can do, listed once, so it can be found from anywhere: the rail and its drawers on a
// computer, the dock on a tablet, the tabs on a phone, the Atlas, Go to anything, and the tip shown the first
// time a kind of file is opened. Each feature is filed under what you are doing when you want it (a verb), says
// in a line what it does, and may name the kinds of file it is for, so the drawer puts those first.
export const VERBS = {
  read: { name: 'Read', icon: BookOpen, blurb: 'The page in front of you: how it looks, moving through it, hearing it' },
  write: { name: 'Write', icon: NotebookPen, blurb: 'Notes beside the book, and everything that can go in them' },
  study: { name: 'Study', icon: GraduationCap, blurb: 'Cards, exams, guides and methods made from your own reading' },
  find: { name: 'Find', icon: Compass, blurb: 'Books, papers, catalogues and feeds; your library and what links it' },
  ask: { name: 'Ask', icon: MessageCircleQuestion, blurb: 'AI with a key or on this device, dictionaries and other languages' },
  keep: { name: 'Keep', icon: Package, blurb: 'Save, share, cite, back up, and bring things in' },
} as const satisfies Record<string, { name: string; icon: LucideIcon; blurb: string }>
export type Verb = keyof typeof VERBS
export const VERB_ORDER = Object.keys(VERBS) as Verb[]

export type Feature = {
  id: string
  verb: Verb
  name: string
  // What it does, in a line.
  does: string
  icon: LucideIcon
  run(): void
  // The kinds of file it is for (their endings, or 'book' for any book open); without, it is always there.
  kinds?: readonly string[]
  // Shown as new until it has been tried.
  fresh?: boolean
  keys?: string
  // Not shown while nothing is open.
  needsBook?: boolean
}

// Whether a feature fits the file in front: the drawer lists those first, under "For this file".
export const fits = (feature: Feature, ext: string) => !!ext && !!feature.kinds && (feature.kinds.includes(ext) || feature.kinds.includes('book'))

// New features stay marked until tried once.
const TRIED = 'sidepage:tried'
const tried = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(TRIED) ?? '[]') as string[]) } catch { return new Set() } }
export const isFresh = (feature: Feature) => !!feature.fresh && !tried().has(feature.id)
export const markTried = (id: string) => { try { localStorage.setItem(TRIED, JSON.stringify([...tried(), id])) } catch { /* private window: it stays marked */ } }

// The kinds of file a first-time tip has already been shown for.
const TOLD = 'sidepage:told-kinds'
export const toldAbout = (kind: string) => { try { return (JSON.parse(localStorage.getItem(TOLD) ?? '[]') as string[]).includes(kind) } catch { return true } }
export const tell = (kind: string) => { try { localStorage.setItem(TOLD, JSON.stringify([...JSON.parse(localStorage.getItem(TOLD) ?? '[]') as string[], kind])) } catch { /* shown again next time */ } }

// What each kind of file is called in a first-time tip, by its ending.
export const KIND_NAMES: [readonly string[], string][] = [
  [['pdf'], 'a PDF'],
  [['epub', 'mobi', 'azw', 'azw3', 'kf8', 'fb2', 'fbz'], 'an e-book'],
  [['cbz', 'cbr', 'cb7', 'cbt'], 'a comic'],
  [['docx', 'doc', 'rtf', 'odt'], 'a document'],
  [['pptx', 'ppt', 'pps'], 'a slide deck'],
  [['gpx', 'kml', 'kmz', 'tcx', 'geojson', 'topojson'], 'a map'],
  [['mp3', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'weba', 'mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv'], 'a recording'],
  [['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'csv', 'tsv', 'numbers'], 'a spreadsheet'],
  [['web'], 'a web page'],
  [KINDS.zim, 'an offline library'],
  [KINDS.archive, 'an archive'],
  [KINDS.email, 'an email'],
  [KINDS.font, 'a font'],
  [KINDS.picture, 'a picture'],
  [KINDS.data, 'a data file'],
  [KINDS.diagram, 'a diagram'],
  [KINDS.dxf, 'a drawing'],
  [KINDS.midi, 'a MIDI file'],
  [KINDS.sqlite, 'a database'],
  [KINDS.contacts, 'contacts'],
  [KINDS.calendar, 'a calendar'],
  [KINDS.subtitles, 'subtitles'],
  [KINDS.references, 'a reference list'],
  [KINDS.locked, 'a locked file'],
]
export const kindName = (ext: string) => KIND_NAMES.find(([endings]) => endings.includes(ext))?.[1]
