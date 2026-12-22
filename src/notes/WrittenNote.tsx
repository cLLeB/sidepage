import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { uiLocale } from '../lib/language'
import {
  ALargeSmall, AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, CalendarDays, Heading1, Heading2, Heading3, Highlighter, ImagePlus, Italic, List, ListChecks, ListOrdered, Minus, Pilcrow, Plus, Printer, Quote, Redo2, RemoveFormatting, Strikethrough, Table, Underline, Undo2, SpellCheck, Footprints, Presentation, History as HistoryIcon, Mic, ArrowDown, ArrowUp, ClipboardCopy, CopyPlus, Ellipsis, Trash2, FileType, BookDown, Globe, Link2, Omega, Replace, Square, Subscript, Superscript, Volume2, X, Pause, Play, Sigma, MonitorPlay, FileDown,
  Brush, CalendarCheck, Camera, Paperclip, Scissors, Clock, Code, FileText, LayoutTemplate, Palette, ScanText, Shapes, Smile, Sparkles, Star, Workflow,
} from 'lucide-react'
import { Menu, Tool } from '../ui'
import { Crepe } from '@milkdown/crepe'
import { editorViewCtx, serializerCtx } from '@milkdown/kit/core'
import { Selection, TextSelection } from '@milkdown/kit/prose/state'
import { Fragment, type Node as ProseNode } from '@milkdown/kit/prose/model'
import { imageBlockSchema } from '@milkdown/kit/component/image-block'
import { insert, replaceAll } from '@milkdown/kit/utils'
import { HistoryDialog, keepVersion } from './History'
import PhotoPage from './PhotoPage'
import { Proofread } from './Proofread'
import { SPOKEN } from '../lib/transcribe'
import { uiLanguage } from '../lib/language'
import { addAnchor, anchorsOf, squash as letters } from './anchors'
import { dayKey, knowNote, metaNow, plainLine, newNote, say, setMeta, sources, titleOf, useNotesVersion, allNotes } from '../lib/notebooks'
import { dateFrom, sayDay } from '../lib/tasks'
import { TEXT_TOOLS } from '../lib/noteTools'
import { AIRS, fillIn, NOTE_COLOURS, inWords, keepTemplate, promptFor, templates } from '../lib/noteTemplates'
import { LinkPeek } from './Connections'
import { addLive, BOXES, foldAll, readable, tidy } from './live'
import { bestOf, EmojiPicker, findEmoji, NoteFoot, NoteHead, Outline, Sketch, TemplateGallery, TypingMenu, typedSign, type Choice, type Heading, type Typed } from './NoteParts'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import '../notes.css'
import {
  baseName, debounce, onPlace, onSaveNow, goToPlace, isMobile, isShown, loadNote, loadNoteFile, noteLink, onClip, saveNoteFile, onFindInNotes, onQuote, openBookByName, openFileNow, fileLink, parseFileLink, parseNoteLink, picturesIn, extensionOf,
  parsePlaceLink, placeLink, saveFileAs, saveNote as keepNote, shelf,
  keepLectureMarks, lectureMarks, onPlaySound, placeNow, type LectureMark,
} from '../lib/platform'
import {
  FACES, INKS, MARKER_COLOURS, TEXT_COLOURS, TEXT_FACES, TEXT_SIZES, WRITING_SIZES, GAPS, TINTS, addLooks, changeLine, checklist, clearLooks, findNext, insertLine, keepLineInPlace, replaceFound, insertTable, looksAt, redo, setAlign, setBlock,
  setLook, setWriting, toggleLook, undo, useWriting,
  type Writing,
} from './writing'
import { canSpeak, useReadAloud } from '../lib/speech'
import { getPref, usePref } from '../lib/prefs'
import { compare as compareCfi } from 'foliate-js/epubcfi.js'
import { BLOCK_STARTS } from './blocks2'
import { takeInsert } from '../lib/noteInsert'
// What is saved is what other Markdown apps read: a box stays a box, a tag a tag (see live.ts).
const saveNote = (notebook: string, file: string, text: string) => keepNote(notebook, file, file === 'notes.md' ? tidy(text) : text)

// The equation editor (MathLive) and the note as slides (Marp), fetched on first use (see NoteExtras.tsx).
const EquationDialog = lazy(() => import('./NoteExtras').then(m => ({ default: m.EquationDialog })))
const SlidesShow = lazy(() => import('./NoteExtras').then(m => ({ default: m.SlidesShow })))

// Characters a keyboard does not have to hand.
const SYMBOLS = '→ ← ↔ ⇒ ≈ ≠ ≤ ≥ ± × ÷ √ ∞ ∑ ∆ π µ θ λ Ω ° ′ ″ ½ ¼ ¾ ² ³ € £ ¥ © § ¶ † • … — ✓ ✗ ★'.split(' ')

// A notebook made before 0.11 had the book's name put on its first line. Nobody wrote that, so it is left out.
const withoutMadeTitle = (note: string, notebook: string) => {
  const [first, ...rest] = note.split('\n')
  return first.startsWith('# ') && first.slice(2).replace(/\\/g, '').trim() === notebook ? rest.join('\n').replace(/^\n+/, '') : note
}

// On a touch screen the device shows its own Cut / Copy / Paste bubble over the selection, right where the
// editor's floating toolbar would be. There the note's own bar does that work instead.
const touch = matchMedia('(pointer: coarse)').matches

// Diagrams to start from (Mermaid): edit the words and the drawing follows.
const DIAGRAMS = {
  'Flowchart': 'flowchart TD\n  A[Question] --> B{Hypothesis}\n  B -->|holds| C[Conclusion]\n  B -->|fails| D[Revise]',
  'Timeline': 'timeline\n  title Key dates\n  1789 : Revolution\n  1804 : Empire\n  1815 : Restoration',
  'Mind map': 'mindmap\n  root((Topic))\n    Idea one\n      Detail\n    Idea two\n    Idea three',
  'Sequence of steps': 'sequenceDiagram\n  Sample->>Sensor: interaction\n  Sensor->>Transducer: signal\n  Transducer->>Reader: information',
  'Pie chart': 'pie title Share of time\n  "Reading" : 50\n  "Notes" : 30\n  "Review" : 20',
}

// Drawn by other open source projects (see writing.ts): a graph of formulas, a molecule, sums worked out.
const DRAWINGS: Record<string, [string, string]> = {
  'Graph of a formula': ['plot', 'y = sin(x)\ny = x^2 / 4'],
  'Molecule (SMILES)': ['smiles', 'CC(=O)Oc1ccccc1C(=O)O'],
  'Molecule by its name': ['molecule', 'caffeine'],
  'Sums and units': ['calc', '# each line is worked out\n2.5 kg * 9.81 m/s^2\n5 cm to inch\nsqrt(2) * 3'],
  'Algebra: solve, differentiate, integrate': ['algebra', '# each line is worked out\nsolve(x^2 - 5x + 6, x)\ndiff(x^3 * sin(x), x)\nintegrate(x * e^x, x)\nfactor(x^2 - 9)'],
  'Chart from a table': ['chart', 'Year, Sales\n2022, 120\n2023, 180\n2024, 260'],
  'Pie chart': ['chart', 'pie Time spent\nReading, 40\nNotes, 25\nReview, 35'],
  'Geometry you can drag': ['geometry', 'A = (0, 0)\nB = (4, 0)\nC = (1, 3)\ntriangle A B C\ncircle A 2'],
  'Music (ABC notation)': ['music', 'X:1\nT:Scale\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c |'],
  'Python you can run': ['python', 'import math\nfor n in range(1, 6):\n    print(n, math.factorial(n))'],
  'R you can run': ['r', 'marks <- c(12, 15, 18, 11, 16, 14)\nsummary(marks)\nhist(marks, col = "steelblue", main = "Marks")'],
  'JavaScript you can run': ['javascript', 'const squares = [1, 2, 3, 4].map(n => n * n)\nconsole.log(squares)'],
  ...BLOCK_STARTS,
}

// Typed notes in Markdown (Milkdown Crepe), saved as notes.md.
export default function WrittenNote({ notebook }: { notebook: string }) {
  const host = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  // How many words are on the page, and which looks the words under the cursor have.
  const [words, setWords] = useState(0)
  const [, look] = useState(0)
  const editorRef = useRef<Crepe | null>(null)
  const writing = useWriting()
  const rule = Math.round(writing.size * writing.gap)
  const voice = useReadAloud()
  const [typewriter, setTypewriter] = usePref('typewriter', false)
  const typewriterNow = useRef(typewriter)
  typewriterNow.current = typewriter
  // Find and replace: its own strip under the bar while it is in use.
  const [finding, setFinding] = useState(false)
  const [wanted, setWanted] = useState('')
  const [swap, setSwap] = useState('')
  const [found, setFound] = useState('')
  const [boxes, setBoxes] = useState({ done: 0, all: 0 })
  const [outline, setOutline] = useState<Heading[]>([])
  const [headingNow, setHeadingNow] = useState(0)
  // Lecture notes: a heading for each page or slide. Turn to a slide and the note goes to its heading, making it
  // at the end if it is not there yet; a heading left empty when you move on is taken away again.
  const [byPage, setByPage] = usePref('by-page', false)
  useEffect(() => {
    if (!byPage) return
    return onPlace(({ book, place }) => {
      const number = place.match(/^(page|slide)=(\d+)/)
      if (!number || baseName(book) !== notebook) return
      editorRef.current?.editor.action(ctx => {
        const view = ctx.get(editorViewCtx)
        if (!view.state) return
        const { doc, schema } = view.state
        const linkTo = (node: ProseNode) => {
          let href = ''
          node.descendants(child => { const mark = child.marks.find(found => found.type.name === 'link'); if (mark) href = mark.attrs.href })
          return parsePlaceLink(href)
        }
        // A heading already made for this place: go to the end of what is written under it.
        let found = -1, end = doc.content.size
        doc.forEach((node, at) => {
          if (found >= 0 && end === doc.content.size && node.type.name === 'heading' && at > found) end = at
          if (found < 0 && node.type.name === 'heading' && linkTo(node)?.place === place && linkTo(node)?.book === book) found = at
        })
        let tr = view.state.tr
        if (found < 0) {
          // The last heading, if it is one of these and nothing was written under it, makes way for the new one.
          const last = doc.lastChild, beforeLast = doc.childCount > 1 ? doc.child(doc.childCount - 2) : null
          const lastIsEmptyLine = last?.type.name === 'paragraph' && !last.textContent.trim()
          const heading = lastIsEmptyLine ? beforeLast : last
          if (heading?.type.name === 'heading' && linkTo(heading) && /^(page|slide)=/.test(linkTo(heading)!.place)) {
            const from = doc.content.size - (last!.nodeSize + (lastIsEmptyLine ? beforeLast!.nodeSize : 0))
            tr = tr.delete(from, doc.content.size)
          }
          const label = `${number[1] === 'slide' ? 'Slide' : 'Page'} ${number[2]}`
          const mark = schema.marks.link.create({ href: placeLink({ book, place }) })
          const at = tr.doc.content.size
          tr = tr.insert(at, [schema.nodes.heading.create({ level: 3 }, schema.text(label, [mark])), schema.nodes.paragraph.create()])
          end = tr.doc.content.size
        }
        tr = tr.setSelection(Selection.near(tr.doc.resolve(Math.max(1, end - 1)), -1))
        view.dispatch(tr.scrollIntoView())
      })
    })
  }, [byPage, notebook])

  // Keeping pace: as the book's pages turn, the note moves to what was written about that page.
  const [pace, setPace] = usePref('pace', false)
  useEffect(() => {
    if (!pace || byPage) return
    let latest = 0
    return onPlace(async ({ book, place, cfi }) => {
      if (baseName(book) !== notebook) return
      // Pages can turn faster than the note is searched: only the newest turn moves the note.
      const mine = ++latest
      const page = place.match(/^page=(\d+)/)?.[1]
      const part = place.match(/^section=(\d+)/)?.[1]
      // Each quote or clip, with where it came from: from the record kept beside the note, and from source links
      // that notes made by earlier versions still carry.
      const blocks = [...(host.current?.querySelectorAll<HTMLElement>('.ProseMirror > *') ?? [])]
      const found: { link: HTMLElement; at: string }[] = []
      for (const anchor of (await anchorsOf(notebook)).filter(anchor => anchor.book === book)) {
        const block = anchor.kind === 'picture'
          ? blocks.find(found => [...found.querySelectorAll('img')].some(img => img.dataset.src === anchor.key || img.getAttribute('src') === anchor.key)) ?? pictureBlock(anchor.key)
          : blocks.find(found => letters(found.textContent ?? '').includes(anchor.key.slice(0, 40)))
        if (block) found.push({ link: block, at: anchor.place })
      }
      const links = [...found, ...[...(host.current?.querySelectorAll<HTMLAnchorElement>('a[href^="#sidepage-open"]') ?? [])]
        .map(link => ({ link: link as HTMLElement, at: parsePlaceLink(link.getAttribute('href') ?? '')?.place ?? '' }))]
      let first: HTMLElement | undefined
      if (page) first = links.find(({ at }) => at.match(/^page=(\d+)/)?.[1] === page)?.link
      if (!first && place.startsWith('slide=')) first = links.find(({ at }) => at === place)?.link
      else if (part) {
        // A book of flowing text: a quote's place names its part of the book (the step after "/6/") and the
        // exact spot in it. Of the quotes from this part, the one wanted is the last at or before where the
        // reader is; before any of them, the first.
        const inPart = links.filter(({ at }) => Number(at.match(/^epubcfi\(\/6\/(\d+)/)?.[1]) / 2 - 1 === Number(part))
        const order = (a: string, b: string) => { try { return compareCfi(a, b) as number } catch { return 0 } }
        inPart.sort((a, b) => order(a.at, b.at))
        first = (cfi ? inPart.filter(({ at }) => order(at, cfi) <= 0).pop() : undefined)?.link ?? inPart[0]?.link
      }
      const block = first?.closest('.ProseMirror > *') as HTMLElement | null | undefined
      if (!block || mine !== latest) return
      block.scrollIntoView({ block: 'center', behavior: 'smooth' })
      block.animate([{ backgroundColor: 'color-mix(in srgb, var(--accent) 22%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 1600 })
    })
  }, [pace, notebook, byPage])
  // The block of the note that shows a given picture file (its picture is shown through a temporary address, so
  // it is found through the editor's own record of the note).
  const pictureBlock = (file: string): HTMLElement | undefined => {
    let block: HTMLElement | undefined
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      if (!view.state) return
      view.state.doc.forEach((node, at) => {
        if (!block && node.type.name === 'image-block' && node.attrs.src === file) block = view.nodeDOM(at) as HTMLElement
      })
    })
    return block
  }

  // Sound: a lecture or your own voice recorded beside the note. While it records, each new line you start is
  // stamped with the moment it was written; tap a stamp later to hear what was being said just then.
  const [recording, setRecording] = useState<{ name: string; started: number; stop(): void } | null>(null)
  const recordingNow = useRef(recording)
  recordingNow.current = recording
  const [elapsed, setElapsed] = useState(0)
  const [player, setPlayer] = useState<{ url: string; at: number; name: string; sound: Blob } | null>(null)
  const [writingOut, setWritingOut] = useState('')
  // The language the recording is in: chosen here, or told from what the note is written in.
  const [spoken, setSpoken] = usePref('spoken-language', 'auto')
  const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`
  useEffect(() => {
    if (!recording) return
    const tick = setInterval(() => setElapsed((Date.now() - recording.started) / 1000), 500)
    return () => clearInterval(tick)
  }, [recording])
  // A stamp: a small link at the start of the line (or where the cursor is) that knows its moment.
  const stamp = (lineStart: boolean) => {
    const now = recordingNow.current
    if (!now) return
    const seconds = Math.max(0, Math.round((Date.now() - now.started) / 1000) - 2)
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      const { schema, selection } = view.state
      const link = schema.marks.link?.create({ href: `#sidepage-sound?file=${now.name}&t=${seconds}` })
      if (!link) return
      const at = lineStart ? selection.$from.start() : selection.from
      view.dispatch(view.state.tr.insert(at, [schema.text(`▸ ${clock(seconds)}`, [link]), schema.text(' ')]))
    })
  }
  const record = async () => {
    if (recording) return recording.stop()
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { setSoundNote('The microphone is not available to Sidepage on this device.'); return }
    const recorder = new MediaRecorder(stream)
    const name = `sound-${Date.now().toString(36)}.${recorder.mimeType.includes('mp4') ? 'm4a' : recorder.mimeType.includes('ogg') ? 'ogg' : 'webm'}`
    const parts: Blob[] = []
    recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    // The pages turned while it records, each with its moment (see platform.ts, lecture marks).
    const turned: LectureMark[] = []
    const started = Date.now()
    const mark = (place: string) => {
      if (turned.at(-1)?.place === place) return
      turned.push({ sound: name, place, t: Math.max(0, Math.round((Date.now() - started) / 1000) - 1) })
    }
    const here = placeNow()
    if (here && baseName(here.book) === notebook) mark(here.place)
    const stopFollowing = onPlace(place => { if (baseName(place.book) === notebook) mark(place.place) })
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop())
      stopFollowing()
      void saveNoteFile(notebook, name, new Blob(parts, { type: recorder.mimeType }))
      if (turned.length) void lectureMarks(notebook).then(old => keepLectureMarks(notebook, [...old, ...turned]))
      setRecording(null)
    }
    recorder.start(1000)
    setElapsed(0)
    setSoundNote('')
    const mine = { name, started: Date.now(), stop: () => recorder.stop() }
    recordingNow.current = mine
    setRecording(mine)
    stamp(false)
  }
  const [soundNote, setSoundNote] = useState('')
  // "Hear the lecture from this slide", from the book's bar.
  useEffect(() => onPlaySound(asked => { if (asked.notebook === notebook) void play(asked.sound, asked.t) }))
  const [proofing, setProofing] = useState(false)
  const [equation, setEquation] = useState(false)
  const [slides, setSlides] = useState<string | null>(null)
  // Whether what is on the page has reached storage: shown in the bar, so there is never a doubt.
  const [saved, setSaved] = useState<'saved' | 'saving' | 'failed'>('saved')
  const [history, setHistory] = useState<string | null>(null)
  // Text from a photo of a printed page (see PhotoPage.tsx).
  const [photo, setPhoto] = useState(false)
  const openHistory = () => setHistory(editorRef.current?.getMarkdown() ?? '')
  const play = async (name: string, at: number) => {
    const sound = await loadNoteFile(notebook, name)
    if (!sound) return setSoundNote('That recording is not in this notebook any more.')
    setPlayer(old => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(sound), at, name, sound } })
  }
  // The recording written out as text (Whisper, on the device), at the end of the note, each passage starting
  // with the stamp of its moment so a tap plays it from there.
  const writeItOut = async () => {
    if (!player || writingOut) return
    const { writeOut } = await import('../lib/transcribe')
    const { languageOf } = await import('../lib/speech')
    const noteText = host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText ?? ''
    const language = spoken !== 'auto' ? spoken : noteText.split(/\s+/).length > 12 ? languageOf(noteText) : uiLanguage()
    try {
      const passages = await writeOut(player.sound, language, setWritingOut)
      setWritingOut('')
      if (!passages.length) return setSoundNote('No speech was heard in this recording.')
      editorRef.current?.editor.action(ctx => {
        const view = ctx.get(editorViewCtx)
        const { schema } = view.state
        const link = (seconds: number) => schema.marks.link.create({ href: `#sidepage-sound?file=${player.name}&t=${seconds}` })
        const blocks = passages.map(passage => schema.nodes.paragraph.create(null, [schema.text(`▸ ${clock(passage.from)}`, [link(passage.from)]), schema.text(` ${passage.text}`)]))
        const tr = view.state.tr.insert(view.state.doc.content.size, blocks)
        view.dispatch(tr.scrollIntoView())
      })
    } catch (error) {
      console.warn('Writing out the recording failed', error)
      if (import.meta.env.DEV) Object.assign(window, { __writeOutError: String((error as Error)?.stack ?? error) })
      setWritingOut('')
      setSoundNote('The speech recogniser could not be fetched. It needs the internet the first time.')
    }
  }
  const playNow = useRef(play)
  playNow.current = play
  const stampNow = useRef(stamp)
  stampNow.current = stamp
  // Other books to link to, and the books whose notes link here.
  const [others, setOthers] = useState<string[]>([])
  // What opens as you type (see NoteParts.tsx): / for anything, [[ for another note, # for a tag, @ for a day, : for an emoji.
  const [typed, setTyped] = useState<Typed | null>(null)
  const [choices, setChoices] = useState<Choice[]>([])
  const [choiceAt, setChoiceAt] = useState(0)
  // Closed with Escape, it stays closed until something else is typed.
  const refused = useRef('')
  const typing = useRef({ typed, choices, choiceAt })
  typing.current = { typed, choices, choiceAt }
  const watchTyping = (editor: Crepe) => editor.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    // The editor tells of a selection once while it is still being made, before it has a view.
    if (!view.state) return
    const { $from, empty } = view.state.selection
    const found = empty && !$from.parent.type.spec.code ? typedSign($from.parent.textBetween(0, $from.parentOffset, undefined, '￼')) : null
    if (!found) { refused.current = ''; return setTyped(null) }
    if (refused.current === found.sign) return
    const spot = view.coordsAtPos($from.pos)
    setTyped(old => (old?.sign === found.sign && old.query === found.query ? old : { sign: found.sign, query: found.query, x: spot.left, top: spot.top, bottom: spot.bottom }))
  })
  // The sign and what follows it, as they stand now, are taken out before the choice is carried out.
  const takeTyped = () => editorRef.current?.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    const { $from } = view.state.selection
    const found = typedSign($from.parent.textBetween(0, $from.parentOffset, undefined, '￼'))
    if (found) view.dispatch(view.state.tr.delete($from.pos - found.length, $from.pos))
    view.focus()
  })
  const pickChoice = (choice: Choice) => { takeTyped(); setTyped(null); choice.run() }
  const pickNow = useRef(pickChoice)
  const anythingNow = useRef<() => Choice[]>(() => [])
  pickNow.current = pickChoice
  const placeLinkTo = (name: string, label: string) => {
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      const mark = view.state.schema.marks.link?.create({ href: noteLink(name) })
      if (!mark) return
      const tr = view.state.tr.replaceSelectionWith(view.state.schema.text(label, [mark]), false)
      // The words after it are not part of the link.
      tr.insert(tr.selection.from, view.state.schema.text(' '))
      view.dispatch(tr.setSelection(TextSelection.create(tr.doc, tr.selection.from)).setStoredMarks([]).scrollIntoView())
      view.focus()
    })
  }
  const titles = useRef(new Map<string, string>())
  const [knownTags, setKnownTags] = useState<string[]>([])
  const refreshLinks = async () => {
    const [all, notes] = await Promise.all([sources(), allNotes()])
    titles.current = new Map(all.map(source => [source.name, titleOf(source.notebook)]))
    setOthers(all.filter(source => source.notebook !== notebook).map(source => source.name))
    const count = new Map<string, number>()
    for (const note of notes) for (const tag of note.tags) count.set(tag, (count.get(tag) ?? 0) + 1)
    setKnownTags([...count].sort((a, b) => b[1] - a[1]).map(([tag]) => tag))
  }
  const calledOnScreen = (name: string) => titles.current.get(name) ?? baseName(name)
  useEffect(() => { void refreshLinks() }, [notebook]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let crepe: Crepe | undefined
    let cancelled = false
    let stopQuotes = () => {}
    let stopSaveNow = () => {}
    let stopOutside = () => {}
    const shown = new Map<string, string>()
    let lastSaved: string | null = null
    const save = debounce((markdown: string) => {
      if (markdown === lastSaved) return setSaved('saved')
      lastSaved = markdown
      void saveNote(notebook, 'notes.md', markdown).then(() => setSaved('saved'), () => setSaved('failed'))
      // Every ten minutes or so of writing, the note as it stands is kept as an earlier version.
      void keepVersion(notebook, markdown)
    }, 500)
    loadNote(notebook, 'notes.md').then(async saved => {
      knowNote(notebook, saved ?? '')
      // …and the note as it was found, before anything is changed in this sitting.
      if (saved) void keepVersion(notebook, saved, true)
      if (cancelled || !host.current) return
      const editor = new Crepe({
        root: host.current,
        defaultValue: readable(withoutMadeTitle(saved ?? '', notebook)),
        features: { [Crepe.Feature.Toolbar]: !touch },
        featureConfigs: {
          [Crepe.Feature.Placeholder]: { text: metaNow(notebook).day ? promptFor(metaNow(notebook).mood) : uiLanguage() === 'fr' ? 'Écrivez ici, ou tapez / pour tout le reste' : 'Write here, or type / for anything', mode: metaNow(notebook).day ? 'doc' : 'block' },
          // Sidepage's own list opens at "/" (NoteParts.tsx): the editor's would be a second one.
          [Crepe.Feature.BlockEdit]: { textGroup: null, listGroup: null, advancedGroup: null },
          [Crepe.Feature.ImageBlock]: {
            // A picture put into the note is kept in the notebook, and the note refers to it by its file name.
            onUpload: async picture => {
              const name = `picture-${Date.now().toString(36)}.${picture.name.split('.').pop() || 'png'}`
              await saveNoteFile(notebook, name, picture)
              return name
            },
            // …and that name is turned back into the picture whenever the note is shown.
            proxyDomURL: async url => {
              if (!/^(clip|picture)-[\w.-]+$/.test(url)) return url
              if (!shown.has(url)) {
                const picture = await loadNoteFile(notebook, url)
                // A sketch read back from a file has to say that it is one, or it is not drawn.
                if (picture) shown.set(url, URL.createObjectURL(url.endsWith('.svg') ? new Blob([picture], { type: 'image/svg+xml' }) : picture))
              }
              return shown.get(url) ?? url
            },
          },
        },
      })
      addLooks(editor)
      addLive(editor)
      // While a list is open at the cursor, the arrow keys and Enter belong to it.
      host.current?.addEventListener('keydown', e => {
        const { typed: open, choices: list, choiceAt: at } = typing.current
        // Typed faster than the list is drawn, Enter still means what was typed.
        if (e.key === 'Enter' && !e.shiftKey && (!open || open.sign === '/')) {
          const now = editor.editor.action(ctx => {
            const { $from, empty } = ctx.get(editorViewCtx).state.selection
            return empty && !$from.parent.type.spec.code ? typedSign($from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc')) : null
          })
          const first = now?.sign === '/' && now.query && now.query !== open?.query && refused.current !== '/' ? bestOf(anythingNow.current(), now.query, 1)[0] : undefined
          if (first) { e.preventDefault(); e.stopPropagation(); return pickNow.current(first) }
        }
        if (!open || !list.length) return
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); refused.current = open.sign; setTyped(null) }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setChoiceAt((at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length) }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); pickNow.current(list[at] ?? list[0]) }
      }, true)
      // The + beside a line opens the same list as typing "/" there.
      host.current?.addEventListener('pointerup', e => {
        const handle = (e.target as HTMLElement).closest('.milkdown-block-handle')
        if (!handle || (e.target as HTMLElement).closest('.operation-item') !== handle.querySelector('.operation-item')) return
        setTimeout(() => editor.editor.action(ctx => { const view = ctx.get(editorViewCtx); view.focus(); view.dispatch(view.state.tr.insertText('/')) }), 30)
      })
      // A count still waiting when the note closes is let go: the editor it would read is gone.
      let touched = false
      const count = debounce(() => {
        if (cancelled) return
        // From the note itself, not from the screen: a page still fading in has no words on it.
        const said = editor.editor.action(ctx => { const { doc } = ctx.get(editorViewCtx).state; return doc.textBetween(0, doc.content.size, '\n', ' ') })
        setWords(said.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0)
        setBoxes(checklist(editor))
        const page = host.current, all = [...(page?.querySelectorAll<HTMLElement>('.ProseMirror :is(h1, h2, h3, h4)') ?? [])]
        setOutline(all.map((heading, at) => ({ text: heading.textContent?.trim() ?? '', level: Number(heading.tagName[1]), at })).filter(heading => heading.text))
      }, 400)
      editor.on(listener => listener
        .markdownUpdated((_, markdown) => {
          // Opening a note is not writing in it: until something is changed there is nothing to save.
          if (!touched && (lastSaved === null || tidy(markdown).trim() === tidy(lastSaved).trim())) return count()
          touched = true
          setSaved('saving')
          save(markdown)
          count()
          // While sound is recording, the first letter of a new line stamps that line with its moment.
          if (!recordingNow.current) return
          const line = editor.editor.action(ctx => ctx.get(editorViewCtx).state.selection.$from.parent)
          if (line.type.name === 'paragraph' && line.textContent.length === 1) setTimeout(() => stampNow.current(true), 0)
        })
        .selectionUpdated(() => {
          look(n => n + 1)
          // Told of before the letter is on the page: looked at just after.
          setTimeout(() => { if (!cancelled) watchTyping(editor) }, 0)
          if (typewriterNow.current && host.current) keepLineInPlace(editor, host.current.parentElement!)
        }))
      await editor.create()
      if (cancelled) return void editor.destroy()
      crepe = editor
      lastSaved = editor.getMarkdown()
      // A note just begun is ready to be written in; a day of the journal goes on where it ends.
      const { free, day } = metaNow(notebook)
      if (free && (!saved?.trim() || day) && !document.querySelector('.palette-shade')) editor.editor.action(ctx => {
        const view = ctx.get(editorViewCtx)
        const last = view.state.doc.lastChild
        const tr = view.state.tr
        if (day && last?.textContent && /\*\*$/.test(saved?.trim() ?? '')) tr.insert(tr.doc.content.size, view.state.schema.nodes.paragraph.create())
        view.dispatch(tr.setSelection(Selection.atEnd(tr.doc)))
        view.focus()
      })
      // Closing the app saves the page as it stands, even mid-word.
      stopSaveNow = onSaveNow(() => {
        const markdown = editor.getMarkdown()
        if (markdown !== lastSaved) { lastSaved = markdown; void saveNote(notebook, 'notes.md', markdown) }
      })
      if (import.meta.env.DEV) Object.assign(window, { __crepe: editor })
      editorRef.current = editor
      setReady(true)
      count()
      // Words put into this note from elsewhere (quick capture), and changes made to it there (a task ticked).
      const append = (e: Event) => {
        const { notebook: to, markdown } = (e as CustomEvent<{ notebook: string; markdown: string }>).detail
        if (to !== notebook || cancelled) return
        e.preventDefault()
        editor.editor.action(ctx => { const view = ctx.get(editorViewCtx); view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc))) })
        editor.editor.action(insert(`\n${readable(markdown)}\n\n`))
      }
      const changed = (e: Event) => {
        const { notebook: to, text } = (e as CustomEvent<{ notebook: string; text: string }>).detail
        if (to !== notebook || cancelled) return
        editor.editor.action(replaceAll(readable(text), false))
        lastSaved = editor.getMarkdown()
      }
      window.addEventListener('sidepage:note-append', append)
      window.addEventListener('sidepage:note-changed', changed)
      stopOutside = () => { window.removeEventListener('sidepage:note-append', append); window.removeEventListener('sidepage:note-changed', changed) }
      stopQuotes = onQuote(({ text, book, place, table }) => {
        // Each book's quotes go to its own notebook.
        if (book && baseName(book) !== notebook) return
        // Only the words themselves: no source line, no page, no link (as asked).
        const quoted = table ? text : text.split(/\n+/).map(line => line.trim()).filter(Boolean).join('\n\n')
        // Quotes are added at the end of the page, like the next line in a notebook.
        editor.editor.action(ctx => {
          const view = ctx.get(editorViewCtx)
          view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)))
        })
        editor.editor.action(insert(`\n${quoted}\n\n`))
        // Where it came from is remembered beside the note, out of sight.
        if (book && place && !table) void addAnchor(notebook, { kind: 'text', key: letters(quoted).slice(0, 80), book, place })
      })
    })

    // A clip from a page goes in the same way as a quote: at the end, the picture alone.
    const stopClips = onClip(async ({ image, book, place }) => {
      if (baseName(book) !== notebook || !crepe) return
      // With the Canvas in front and this note behind it, the clip is the Canvas's to take.
      if (!isShown(host.current) && [...document.querySelectorAll('.canvas-page')].some(isShown)) return
      const name = `clip-${Date.now().toString(36)}.jpg`
      await saveNoteFile(notebook, name, await (await fetch(image)).blob())
      void addAnchor(notebook, { kind: 'picture', key: name, book, place })
      // The picture goes in on its own, as a picture block at the end of the note, with an empty line after it
      // to write on.
      crepe.editor.action(ctx => {
        const view = ctx.get(editorViewCtx)
        const { schema } = view.state
        const picture = imageBlockSchema.type(ctx).create({ src: name })
        const tr = view.state.tr.insert(view.state.doc.content.size, [picture, schema.nodes.paragraph.create()])
        view.dispatch(tr.setSelection(Selection.atEnd(tr.doc)).scrollIntoView())
      })
    })

    // Clicking a source link travels to that place in the book instead of leaving the app.
    const root = host.current
    const follow = (e: MouseEvent) => {
      const href = (e.target as HTMLElement).closest('a')?.getAttribute('href') ?? ''
      const place = parsePlaceLink(href)
      const book = parseNoteLink(href)
      const sound = href.match(/^#sidepage-sound\?file=(sound-[\w.-]+)&t=(\d+)/)
      if (sound) { e.preventDefault(); e.stopPropagation(); return void playNow.current(sound[1], Number(sound[2])) }
      const kept = parseFileLink(href)
      if (kept) {
        e.preventDefault(); e.stopPropagation()
        return void loadNoteFile(notebook, kept.file).then(data => (data ? openFileNow(new File([data], kept.name)) : say('That file is not in this note any more.')))
      }
      if (!place && !book) return
      e.preventDefault()
      e.stopPropagation()
      if (place) goToPlace(place)
      else if (book) openBookByName(book)
    }
    root?.addEventListener('click', follow, true)
    // A web address pasted over chosen words becomes their link.
    const pasted = (e: ClipboardEvent) => {
      const address = e.clipboardData?.getData('text/plain').trim() ?? ''
      if (!/^https?:\/\/\S+$/.test(address)) return
      const done = crepe?.editor.action(ctx => {
        const view = ctx.get(editorViewCtx), { from, to, empty, $from, $to } = view.state.selection
        const words = view.state.doc.textBetween(from, to)
        if (empty || !$from.sameParent($to) || $from.parent.type.spec.code || /^https?:/.test(words)) return false
        view.dispatch(view.state.tr.addMark(from, to, view.state.schema.marks.link.create({ href: address })))
        return true
      })
      if (done) { e.preventDefault(); e.stopPropagation() }
    }
    root?.addEventListener('paste', pasted, true)

    // Coming the other way: a highlight clicked in the book shows the note that quotes it.
    const squash = (text: string) => text.replace(/\s+/g, ' ').trim()
    const stopFinding = onFindInNotes(({ text }) => {
      const start = squash(text).slice(0, 60)
      const blocks = [...(root?.querySelectorAll<HTMLElement>('.ProseMirror > *') ?? [])]
      const block = blocks.find(part => part.matches('blockquote') && squash(part.textContent ?? '').includes(start))
        ?? blocks.find(part => squash(part.textContent ?? '').includes(start))
      if (!block) return
      block.scrollIntoView({ block: 'center', behavior: 'smooth' })
      // An animation, not a class: the editor owns this element's attributes and would strip one.
      block.animate([{ backgroundColor: '#ffd84d' }, { backgroundColor: 'transparent' }], { duration: 2000 })
    })

    return () => {
      cancelled = true
      stopQuotes()
      stopSaveNow()
      stopOutside()
      stopFinding()
      stopClips()
      root?.removeEventListener('click', follow, true)
      root?.removeEventListener('paste', pasted, true)
      void crepe?.destroy()
      shown.forEach(url => URL.revokeObjectURL(url))
    }
  }, [notebook])

  // The rules of the paper are laid where the writing actually falls: one rule to each row of text, just under
  // the letters. A hidden row of the same writing is measured for that, so it holds for any typeface and size,
  // and on devices that scale text themselves.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const page = host.current?.parentElement, sample = probe.current
    if (!page || !sample) return
    const lay = () => {
      const sheet = page.querySelector<HTMLElement>('.ProseMirror')
      const box = sample.getBoundingClientRect()
      if (!sheet || !box.height) return
      const step = box.height / 2
      const baseline = sample.firstElementChild!.getBoundingClientRect().bottom - box.top
      const first = sheet.getBoundingClientRect().top + parseFloat(getComputedStyle(sheet).paddingTop) - (page.getBoundingClientRect().top - page.scrollTop)
      page.style.setProperty('--step', `${step}px`)
      // How far a letter's foot sits below the middle of its row, as a share of the letter's size: headings,
      // being larger, are lifted by this much to stand on the rule too.
      page.style.setProperty('--foot', String((baseline - step / 2) / parseFloat(getComputedStyle(sample).fontSize)))
      page.style.setProperty('--paper-y', `${(first + baseline + 2) % step}px`)
    }
    lay()
    const watch = new ResizeObserver(lay)
    watch.observe(sample)
    watch.observe(page)
    void document.fonts.ready.then(lay)
    document.fonts.addEventListener('loadingdone', lay)
    return () => { watch.disconnect(); document.fonts.removeEventListener('loadingdone', lay) }
  }, [ready, writing])

  const crepe = () => editorRef.current
  const has = looksAt(editorRef.current)
  // Plain words, typed where the cursor is.
  const type = (text: string) => editorRef.current?.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(text).scrollIntoView())
    view.focus()
  })
  const put = (markdown: string, inline = false) => editorRef.current?.editor.action(insert(markdown, inline))
  // A block asked for from a drawer, the Atlas or Go to anything, by its name in the Insert menu.
  const putRef = useRef(put)
  putRef.current = put
  useEffect(() => {
    let tries = 0, timer = 0
    const take = () => {
      if (!editorRef.current) { if (tries++ < 40) timer = window.setTimeout(take, 250); return }
      const name = takeInsert(notebook)
      if (!name) return
      if (name in DIAGRAMS) putRef.current(`\n\`\`\`mermaid\n${DIAGRAMS[name as keyof typeof DIAGRAMS]}\n\`\`\`\n`)
      else if (name in DRAWINGS) { const [kind, text] = DRAWINGS[name]; putRef.current('\n```' + kind + '\n' + text + '\n```\n') }
      else if (name === 'Cornell notes') putRef.current(`\n${fillIn(templates().find(template => template.id === 'cornell')!.body)}\n`)
    }
    take()
    window.addEventListener('sidepage:note-insert', take)
    return () => { clearTimeout(timer); window.removeEventListener('sidepage:note-insert', take) }
  }, [notebook])
  // A link to wherever the book is open just now: tap it later to come back to this page.
  const linkToPage = async () => {
    const book = (await shelf()).map(entry => entry.name).find(name => baseName(name) === notebook)
    const where = book && localStorage.getItem(`sidepage:place:${book}`)
    if (!book || !where) return put('*Open the book to a page first, then link to it.*')
    const page = /^\d+$/.test(where)
    put(`[${page ? `${notebook}, p. ${where}` : `${notebook}, where I was reading`}](${placeLink({ book, place: page ? `page=${where}` : where })})`, true)
  }
  // Read the note aloud, once through.
  const readAloud = () => {
    if (voice.speaking) return voice.stop()
    let told = false
    void voice.start(async () => (told ? null : (told = true, host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText ?? '')))
  }
  // The note as a document other programs open: a Word file, or a web page. Pictures go inside it.
  const saveAs = async (kind: 'docx' | 'html' | 'epub') => {
    const live = host.current?.querySelector<HTMLElement>('.ProseMirror')
    if (live && kind === 'docx') {
      // A real Word document, pictures and all.
      const { noteAsWord } = await import('../lib/word')
      const font = { sans: 'Calibri', serif: 'Georgia', hand: 'Segoe Print', mono: 'Courier New' }[writing.face]
      return saveFileAs(`${notebook} notes.docx`, await noteAsWord(live, notebook, font))
    }
    const page = live?.cloneNode(true) as HTMLElement | undefined
    if (!page) return
    page.querySelectorAll('.ProseMirror-widget, [data-decoration], button, input').forEach(extra => extra.remove())
    for (const picture of page.querySelectorAll('img')) {
      try {
        const blob = await (await fetch(picture.src)).blob()
        picture.src = await new Promise<string>(resolve => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(blob) })
      } catch { /* a picture that cannot be read stays as its link */ }
    }
    if (kind === 'epub') {
      const { notesAsEbook } = await import('../lib/ebook')
      return saveFileAs(`${notebook} notes.epub`, await notesAsEbook(notebook, page))
    }
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${notebook}</title><style>
      body { font: 12pt/1.6 ${FACES[writing.face].css}; color: #111; max-width: 46em; margin: 2em auto; padding: 0 1.2em; }
      h1, h2, h3 { line-height: 1.25; } img { max-width: 100%; } a { color: inherit; }
      blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #bbb; color: #333; }
      table { border-collapse: collapse; } td, th { border: 1px solid #999; padding: 4px 8px; }
    </style></head><body>${page.innerHTML}</body></html>`
    await saveFileAs(`${notebook} notes.${kind}`, new TextEncoder().encode(html))
  }
  const seek = () => { const spot = findNext(crepe(), wanted); setFound(spot.of ? `${spot.at} of ${spot.of}` : wanted ? 'Not in this note' : '') }

  // A picture chosen from the device is kept in the notebook and set where the cursor is.
  const addPicture = async (picture: File) => {
    const name = `picture-${Date.now().toString(36)}.${picture.name.split('.').pop() || 'png'}`
    await saveNoteFile(notebook, name, picture)
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(view.state.tr.replaceSelectionWith(imageBlockSchema.type(ctx).create({ src: name })).scrollIntoView())
    })
  }

  // Any other file is kept in the note too, as a link that opens it in Sidepage; a picture is shown.
  const attach = useRef<HTMLInputElement>(null)
  const addFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.type.startsWith('image/')) { await addPicture(file); continue }
      const name = `file-${Date.now().toString(36)}.${extensionOf(file.name).replace(/[^\w]/g, '') || 'bin'}`
      await saveNoteFile(notebook, name, file)
      editorRef.current?.editor.action(ctx => {
        const view = ctx.get(editorViewCtx), { schema } = view.state
        const tr = view.state.tr.replaceSelectionWith(schema.text(file.name, [schema.marks.link.create({ href: fileLink(name, file.name) })]), false)
        tr.insert(tr.selection.from, schema.text(' '))
        view.dispatch(tr.setStoredMarks([]).scrollIntoView())
        view.focus()
      })
    }
  }
  // The chosen words, or the part of the note the cursor is in (its heading and what is under it), as a note of their
  // own, with a link left in their place.
  const splitOff = async () => {
    const taken = editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx), { doc, selection, schema } = view.state
      let from = selection.empty ? -1 : selection.$from.before(1), to = selection.empty ? -1 : selection.$to.after(1)
      if (selection.empty) {
        let level = 0
        doc.forEach((node, at) => {
          const heading = node.type.name === 'heading' ? Number(node.attrs.level) : 0
          if (heading && at <= selection.from) { from = at; to = doc.content.size; level = heading }
          else if (heading && to === doc.content.size && heading <= level) to = at
        })
        if (from < 0 && selection.$from.depth) { from = selection.$from.before(1); to = selection.$from.after(1) }
      }
      const part = from < 0 ? Fragment.empty : doc.slice(from, to).content
      if (!part.size || !part.textBetween(0, part.size, ' ').trim()) return null
      return { from, to, markdown: tidy(ctx.get(serializerCtx)(schema.topNodeType.create(null, part))).trim() }
    })
    if (!taken) return say('Put the cursor in the part to move, or choose some words first.')
    const [first, ...rest] = taken.markdown.split('\n'), heading = first.match(/^#{1,6}\s+(.+)$/)
    const title = heading ? plainLine(first).slice(0, 90) : ''
    const name = await newNote('', { ...(title ? { title } : {}), ...(meta.group ? { group: meta.group } : {}) })
    for (const file of picturesIn(taken.markdown)) { const data = await loadNoteFile(notebook, file); if (data) await saveNoteFile(name, file, data) }
    await keepNote(name, 'notes.md', `${(title ? rest.join('\n') : taken.markdown).trim()}\n`)
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx), { schema } = view.state
      const link = schema.text(titleOf(name).slice(0, 60), [schema.marks.link.create({ href: noteLink(name) })])
      view.dispatch(view.state.tr.replaceWith(taken.from, taken.to, schema.nodes.paragraph.create(null, link)).scrollIntoView())
    })
    void refreshLinks()
    say('Moved to a note of its own.')
  }
  // The note as a picture, to send or post: the page as it looks, in its colours, without the tools round it.
  const asPicture = async () => {
    const page = host.current?.parentElement
    if (!page) return
    say('Making the picture…')
    try {
      const { noteAsPicture } = await import('./NotePicture')
      const picture = await noteAsPicture(page, titleOf(notebook))
      const { shareFile } = await import('../lib/share')
      say({ sheet: '', copied: 'The picture is copied. Paste it where you want it.', saved: 'The picture is saved.' }[await shareFile(picture)])
    } catch (error) { console.warn('The picture could not be made', error); say('The picture could not be made. It needs the internet the first time.') }
  }

  // ── What the lists offer ──
  const [gallery, setGallery] = useState(false)
  const [emoji, setEmoji] = useState(false)
  const [sketch, setSketch] = useState<{ start?: string; file?: string } | null>(null)
  // The cursor goes into the box, ready to write; on an empty line the box takes its place.
  const box = (kind: string) => editorRef.current?.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    const { schema, selection: { $from } } = view.state
    const { blockquote, paragraph } = schema.nodes
    const made = blockquote.create(null, [paragraph.create(null, schema.text(`[!${kind}] `)), paragraph.create()])
    const empty = $from.depth === 1 && $from.parent.type === paragraph && !$from.parent.content.size
    const from = $from.depth ? (empty ? $from.before(1) : $from.after(1)) : view.state.doc.content.size
    const tr = view.state.tr.replaceWith(from, empty ? $from.after(1) : from, made)
    if (from + made.nodeSize >= tr.doc.content.size) tr.insert(tr.doc.content.size, paragraph.create())
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + made.nodeSize - 2)).scrollIntoView())
    view.focus()
  })
  const anything = (): Choice[] => {
    const lines: Choice[] = ([
      ['text', Pilcrow, 'Plain text', 'Back to ordinary writing'], ['h1', Heading1, 'Large heading', '# at the start of a line'], ['h2', Heading2, 'Heading', '## at the start of a line'], ['h3', Heading3, 'Small heading', '### at the start of a line'],
      ['bullets', List, 'Bullet list', '- at the start of a line'], ['numbers', ListOrdered, 'Numbered list', '1. at the start of a line'], ['checklist', ListChecks, 'Checklist', 'Boxes to tick; they show in To do'], ['quote', Quote, 'Quote', '> at the start of a line'],
    ] as const).map(([style, Icon, name, about]) => ({ id: style, group: 'Lines', icon: <Icon size={17} />, name, about, run: () => setBlock(crepe(), style) }))
    const tool = (group: string, id: string, Icon: typeof Plus, name: string, about: string, run: () => void, extra = ''): Choice => ({ id, group, icon: <Icon size={17} />, name, about, run, words: extra })
    return [
      ...lines,
      tool('Put in', 'picture', ImagePlus, 'Picture', 'From this device', () => picker.current?.click(), 'image photo'),
      tool('Put in', 'file', Paperclip, 'File', 'Any file, kept in this note and opened from it', () => attach.current?.click(), 'attach pdf joindre'),
      tool('Put in', 'sketch', Brush, 'Sketch', 'Draw with a finger, a pen or the mouse', () => setSketch({}), 'draw handwriting dessin'),
      tool('Put in', 'table', Table, 'Table', 'Rows and columns', () => insertTable(crepe())),
      tool('Put in', 'line', Minus, 'Dividing line', 'Between two parts', () => insertLine(crepe()), 'divider hr'),
      tool('Put in', 'equation', Sigma, 'Equation', 'Maths with a visual editor', () => setEquation(true), 'math latex formula'),
      tool('Put in', 'code', Code, 'Code', 'A block of code in its colours', () => put('\n```\n\n```\n')),
      tool('Put in', 'today', CalendarDays, "Today's date", 'Written out in full', () => type(new Date().toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))),
      tool('Put in', 'now', Clock, 'The time now', 'Hours and minutes', () => type(new Date().toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' }))),
      tool('Put in', 'due', CalendarCheck, 'Due today', 'Marks this line with a day; change it with @', () => type(`📅 ${dayKey()} `), 'deadline task'),
      tool('Put in', 'emoji', Smile, 'Emoji', 'Or type : and its name', () => setEmoji(true), 'smiley'),
      tool('Put in', 'page', Link2, 'Link to this page of the book', 'A link back to where the book is open now', () => void linkToPage()),
      tool('Put in', 'photo', ScanText, 'Text from a photo of a page', 'Read on this device', () => setPhoto(true), 'ocr scan'),
      tool('Put in', 'record', Mic, 'Record sound', 'Each line you write is stamped with its moment', () => void record(), 'audio voice'),
      tool('Put in', 'prompt', Sparkles, 'Something to write about', 'A question for this hour', () => put(`\n*${promptFor(undefined, Math.floor(Math.random() * 20))}*\n\n`), 'prompt idea journal'),
      ...Object.entries(BOXES).map(([kind, { icon, name, also }]) => ({ id: `box-${kind}`, group: 'Coloured boxes', icon, name: inWords(name), about: uiLanguage() === 'fr' ? 'Un encadré de couleur' : 'A coloured box', words: `box callout encadré ${kind} ${also?.join(' ') ?? ''}`, run: () => box(kind) })),
      ...Object.entries(DIAGRAMS).map(([name, text]) => tool('Diagrams', `diagram-${name}`, Workflow, name, 'Drawn from a few lines of text', () => put(`\n\`\`\`mermaid\n${text}\n\`\`\`\n`), 'diagram')),
      ...Object.entries(DRAWINGS).map(([name, [kind, text]]) => tool('Graphs, sums, code and music', `drawn-${name}`, Shapes, name, 'Worked out or drawn from what you type', () => put('\n```' + kind + '\n' + text + '\n```\n'), kind)),
      ...templates().map(template => ({ id: `layout-${template.id}`, group: 'Layouts', icon: template.icon, name: template.name, about: template.about, words: `template layout ${template.group}`, run: () => put(`\n${readable(fillIn(template.body))}\n`) })),
    ]
  }
  anythingNow.current = anything
  useEffect(() => {
    if (!typed) return setChoices([])
    setChoiceAt(0)
    const { sign, query } = typed
    let gone = false
    if (sign === '/') setChoices(bestOf(anything(), query, query ? 30 : 200))
    else if (sign === '[[') {
      const found = bestOf(others.map(name => ({ id: name, icon: <FileText size={17} />, name: calledOnScreen(name), run: () => placeLinkTo(name, calledOnScreen(name)) })), query, 12)
      const title = query.trim()
      setChoices(title && !found.some(choice => choice.name.toLowerCase() === title.toLowerCase())
        ? [...found, { id: 'new', icon: <Plus size={17} />, name: uiLanguage() === 'fr' ? `Nouvelle note « ${title} »` : `New note “${title}”`, run: () => void newNote('', { title }).then(name => { placeLinkTo(name, title); void refreshLinks() }) }] : found)
    } else if (sign === '#') {
      const mine = knownTags.filter(tag => tag.toLowerCase() !== query.toLowerCase())
      setChoices(bestOf(mine.map(tag => ({ id: tag, icon: '#', name: tag, run: () => type(`#${tag} `) })), query, 8))
    } else if (sign === '@') {
      const day = (key: string): Choice => ({ id: key, icon: <CalendarDays size={17} />, name: sayDay(key), about: key, run: () => type(`📅 ${key} `) })
      const ahead = (n: number) => { const date = new Date(); date.setDate(date.getDate() + n); return dayKey(date) }
      if (!query) setChoices([0, 1, 2, 3, 7, 14].map(n => day(ahead(n))))
      else void dateFrom(query).then(key => { if (!gone) setChoices(key ? [day(key)] : []) })
    } else void findEmoji(query).then(found => { if (!gone) setChoices(found.map(one => ({ id: one.unicode, icon: one.unicode, name: one.annotation, run: () => type(`${one.unicode} `) }))) })
    return () => { gone = true }
  }, [typed, others, knownTags]) // eslint-disable-line react-hooks/exhaustive-deps

  // The chosen words (or the paragraph the cursor is in), changed line by line (see noteTools.ts).
  const changeWords = (run: (lines: string[]) => string[]) => editorRef.current?.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    const { selection, schema, doc } = view.state
    const { $from, $to } = selection
    if (!selection.empty && $from.sameParent($to)) {
      // Words inside one paragraph stay inside it.
      const lines = run(doc.textBetween(selection.from, selection.to, '\n', '\n').split('\n'))
      view.dispatch(view.state.tr.insertText(lines.join(lines.length > 1 ? ' ' : '\n'), selection.from, selection.to))
      return view.focus()
    }
    // Several paragraphs or list items: each is a line, and the block keeps its kind.
    const spots: { from: number; to: number; text: string }[] = []
    doc.nodesBetween($from.start(), $to.end(), (node, at) => { if (node.isTextblock) spots.push({ from: at, to: at + node.nodeSize, text: node.textBetween(0, node.content.size, '\n', '\n') }) })
    if (!spots.length) return
    const lines = run(spots.flatMap(spot => spot.text.split('\n')))
    let tr = view.state.tr
    if (lines.length === spots.length) for (const [i, spot] of [...spots.entries()].reverse()) tr = tr.replaceWith(spot.from + 1, spot.to - 1, lines[i] ? schema.text(lines[i]) : [])
    else {
      const range = $from.blockRange($to)
      const items = lines.map(line => schema.nodes.paragraph.create(null, line ? schema.text(line) : null))
      const list = range?.parent.type.name === 'list_item' ? null : range
      if (list) tr = tr.replaceWith(list.start, list.end, items)
      else tr = tr.replaceWith($from.before(1), $to.after(1), items)
    }
    view.dispatch(tr.scrollIntoView())
    view.focus()
  })
  const [air, setAir] = usePref('note-air', 'none')
  const [spotlight, setSpotlight] = usePref('note-spotlight', false)
  const [, setSound] = usePref('sound', 'off')
  const keepSketch = async (svg: Blob) => {
    const file = `picture-sketch-${Date.now().toString(36)}.svg`
    await saveNoteFile(notebook, file, svg)
    const old = sketch?.file
    setSketch(null)
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      let at = -1
      if (old) view.state.doc.forEach((node, spot) => { if (node.type.name === 'image-block' && node.attrs.src === old) at = spot })
      view.dispatch(at >= 0 ? view.state.tr.setNodeMarkup(at, undefined, { ...view.state.doc.nodeAt(at)!.attrs, src: file }) : view.state.tr.replaceSelectionWith(imageBlockSchema.type(ctx).create({ src: file })).scrollIntoView())
    })
  }
  // A double tap on a sketch opens it to draw on again.
  const reopenSketch = async (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('.milkdown-image-block')) return
    let file = ''
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      view.state.doc.forEach((node, at) => { if (node.type.name === 'image-block' && (view.nodeDOM(at) as HTMLElement | null)?.contains(e.target as Node)) file = node.attrs.src as string })
    })
    if (!file.startsWith('picture-sketch-')) return
    const svg = await loadNoteFile(notebook, file)
    if (svg) setSketch({ start: await svg.text(), file })
  }
  const goToHeading = (at: number) => host.current?.querySelectorAll<HTMLElement>('.ProseMirror :is(h1, h2, h3, h4)')[at]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  const intoWriting = () => editorRef.current?.editor.action(ctx => ctx.get(editorViewCtx).focus())
  useNotesVersion()
  const meta = metaNow(notebook)

  // The note's headings, to jump by.
  const headings = () => [...(host.current?.querySelectorAll<HTMLElement>('.ProseMirror :is(h1, h2, h3, h4)') ?? [])]
    .filter(heading => heading.textContent?.trim())

  // Print the note as it reads, on plain paper, without the app round it.
  const print = () => {
    const page = host.current?.querySelector('.ProseMirror')
    if (!page) return
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'
    document.body.append(frame)
    const sheet = frame.contentDocument!
    sheet.open()
    sheet.write(`<!doctype html><title>${notebook}</title><style>
      body { font: 12pt/1.55 Georgia, 'Times New Roman', serif; color: #111; margin: 18mm; }
      h1, h2, h3 { font-family: system-ui, sans-serif; line-height: 1.25; }
      blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #bbb; color: #333; }
      img { max-width: 100%; } table { border-collapse: collapse; } td, th { border: 1px solid #999; padding: 4px 8px; }
      a { color: inherit; text-decoration: none; }
    </style>${page.innerHTML}`)
    sheet.close()
    frame.contentWindow!.onafterprint = () => frame.remove()
    setTimeout(() => { frame.contentWindow!.focus(); frame.contentWindow!.print() }, 300)
    setTimeout(() => frame.remove(), 120_000)
  }

  return (
    <div
      className="note written-wrap"
      data-ink={writing.ink}
      data-tint={writing.tint}
      data-air={air}
      data-colour={meta.colour}
      data-spotlight={spotlight || undefined}
      data-free={meta.free || undefined}
      style={{ '--rule': `${rule}px`, '--note-size': `${writing.size}px`, '--note-face': FACES[writing.face].css } as React.CSSProperties}
    >
      {/* A button pressed in the bar must not take the cursor out of the note. */}
      <div className="note-bar" onMouseDown={e => { if (!(e.target as HTMLElement).closest('select, input')) e.preventDefault() }}>
        <Tool quiet icon={Undo2} label="Undo" onClick={() => undo(crepe())} />
        <Tool quiet icon={Redo2} label="Redo" onClick={() => redo(crepe())} />
        <span className="divider" />
        <Menu quiet icon={Pilcrow} label="Kind of line" hint="Make this line a heading, a list or a quote">
          <Tool icon={Pilcrow} label="Plain text" onClick={() => setBlock(crepe(), 'text')} />
          <Tool icon={Heading1} label="Large heading" onClick={() => setBlock(crepe(), 'h1')} />
          <Tool icon={Heading2} label="Heading" onClick={() => setBlock(crepe(), 'h2')} />
          <Tool icon={Heading3} label="Small heading" onClick={() => setBlock(crepe(), 'h3')} />
          <Tool icon={List} label="Bullet list" onClick={() => setBlock(crepe(), 'bullets')} />
          <Tool icon={ListOrdered} label="Numbered list" onClick={() => setBlock(crepe(), 'numbers')} />
          <Tool icon={ListChecks} label="Checklist" onClick={() => setBlock(crepe(), 'checklist')} />
          <Tool icon={Quote} label="Quote" onClick={() => setBlock(crepe(), 'quote')} />
          <p className="menu-head">Coloured boxes</p>
          <div className="box-picks">{Object.entries(BOXES).map(([name, { icon, name: called, colour }]) => <button key={name} style={{ '--box': colour } as React.CSSProperties} title={inWords(called)} aria-label={inWords(called)} onClick={() => box(name)}>{icon}</button>)}</div>
          <p className="menu-head">This line</p>
          <div className="menu-line">
            <button className="tool stay" title="Move up" aria-label="Move the line up" onClick={() => changeLine(crepe(), 'up')}><ArrowUp size={18} aria-hidden /></button>
            <button className="tool stay" title="Move down" aria-label="Move the line down" onClick={() => changeLine(crepe(), 'down')}><ArrowDown size={18} aria-hidden /></button>
            <button className="tool stay" title="Make a copy under it" aria-label="Copy the line" onClick={() => changeLine(crepe(), 'copy')}><CopyPlus size={18} aria-hidden /></button>
            <button className="tool stay" title="Remove" aria-label="Remove the line" onClick={() => changeLine(crepe(), 'remove')}><Trash2 size={18} aria-hidden /></button>
          </div>
        </Menu>
        <Tool quiet icon={Bold} label="Bold" on={has.strong} onClick={() => toggleLook(crepe(), 'strong')} />
        <Tool quiet icon={Italic} label="Italic" on={has.emphasis} onClick={() => toggleLook(crepe(), 'emphasis')} />
        <Menu quiet icon={Highlighter} label="Marker" hint="Run a marker over the selected words">
          <span className="swatches">
            {Object.entries(MARKER_COLOURS).map(([name, colour]) => (
              <button key={name} className="swatch" style={{ background: colour }} title={name} aria-label={`${name} marker`} onClick={() => setLook(crepe(), 'marker', colour)} />
            ))}
          </span>
          <button className="menu-item" onClick={() => setLook(crepe(), 'marker', null)}>No marker</button>
        </Menu>
        <Menu quiet icon={ALargeSmall} label="Format" hint="Strike through, raised and lowered, size, typeface and alignment">
          <div className="menu-line">
            <Tool icon={Underline} label="Underline" on={has.underline} onClick={() => toggleLook(crepe(), 'underline')} />
            <Tool icon={Strikethrough} label="Strike through" on={has.strike_through} onClick={() => toggleLook(crepe(), 'strike_through')} />
          </div>
          <div className="menu-line">
            <Tool icon={Superscript} label="Raised" on={has.sup} onClick={() => toggleLook(crepe(), 'sup')} />
            <Tool icon={Subscript} label="Lowered" on={has.sub} onClick={() => toggleLook(crepe(), 'sub')} />
          </div>
          <p className="menu-head">Text colour</p>
          <span className="swatches">
            <button className="swatch own-ink" title="The page's own ink" aria-label="The page's own ink" onClick={() => setLook(crepe(), 'ink', null)} />
            {Object.entries(TEXT_COLOURS).map(([name, colour]) => (
              <button key={name} className="swatch" style={{ background: colour }} title={name} aria-label={`${name} text`} onClick={() => setLook(crepe(), 'ink', colour)} />
            ))}
          </span>
          <p className="menu-head">Size</p>
          <button className="menu-item" onClick={() => setLook(crepe(), 'size', null)}>Normal</button>
          {Object.entries(TEXT_SIZES).map(([name, size]) => (
            <button key={name} className="menu-item" onClick={() => setLook(crepe(), 'size', size)}><span style={{ fontSize: size }}>{name}</span></button>
          ))}
          <p className="menu-head">Typeface</p>
          <button className="menu-item" onClick={() => setLook(crepe(), 'face', null)}>The page's own</button>
          {Object.entries(TEXT_FACES).map(([name, face]) => (
            <button key={name} className="menu-item" onClick={() => setLook(crepe(), 'face', face)}><span data-face={face}>{name}</span></button>
          ))}
          <p className="menu-head">Alignment</p>
          <div className="menu-line">
            <Tool icon={AlignLeft} label="Left" onClick={() => setAlign(crepe(), 'left')} />
            <Tool icon={AlignCenter} label="Centre" onClick={() => setAlign(crepe(), 'center')} />
            <Tool icon={AlignRight} label="Right" onClick={() => setAlign(crepe(), 'right')} />
            <Tool icon={AlignJustify} label="Fill the line" onClick={() => setAlign(crepe(), 'justify')} />
          </div>
          <Tool icon={RemoveFormatting} label="Plain writing" hint="Take the colour, size and other looks off the selected words" onClick={() => clearLooks(crepe())} />
        </Menu>
        <Tool quiet icon={ListChecks} label="Checklist" hint="A box to tick on this line" onClick={() => setBlock(crepe(), 'checklist')} />
        <span className="divider" />
        <Menu quiet icon={Plus} label="Insert" hint="Pictures, sketches, layouts and more. Typing / in the note opens the same things.">
          <div className="menu-tiles">
            <Tool icon={ImagePlus} label="Picture" onClick={() => picker.current?.click()} />
            <Tool icon={Paperclip} label="File" hint="Any file, kept in this note and opened from it" onClick={() => attach.current?.click()} />
            <Tool icon={Brush} label="Sketch" hint="Draw with a finger, a pen or the mouse" onClick={() => setSketch({})} />
            <Tool icon={Table} label="Table" onClick={() => insertTable(crepe())} />
            <Tool icon={LayoutTemplate} label="Layouts" hint="Ready-made pages: a plan, a recipe, a lecture, a hard day…" onClick={() => setGallery(true)} />
            <Tool icon={Sigma} label="Equation" hint="Write maths with a visual editor (MathLive)" onClick={() => setEquation(true)} />
            <Tool icon={Smile} label="Emoji" onClick={() => setEmoji(true)} />
            <Tool icon={ScanText} label="Photo to text" hint="Text from a photo of a page" onClick={() => setPhoto(true)} />
            <Tool icon={Minus} label="Dividing line" onClick={() => insertLine(crepe())} />
            <Tool icon={CalendarDays} label="Today's date" onClick={() => type(new Date().toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))} />
            <Tool icon={Link2} label="Link to page" hint="A link back to where the book is open now" onClick={() => void linkToPage()} />
          </div>
          <p className="menu-head"><Omega size={12} aria-hidden /> Symbols</p>
          <div className="symbols">{SYMBOLS.map(symbol => <button key={symbol} onClick={() => type(symbol)}>{symbol}</button>)}</div>
          <p className="menu-head">Diagrams (drawn from a few lines of text)</p>
          {Object.entries(DIAGRAMS).map(([name, text]) => (
            <button key={name} className="menu-item" onClick={() => put(`\n\`\`\`mermaid\n${text}\n\`\`\`\n`)}>{name}</button>
          ))}
          <p className="menu-head">Graphs, molecules, sums, code and music</p>
          {Object.entries(DRAWINGS).map(([name, [kind, text]]) => (
            <button key={name} className="menu-item" onClick={() => put('\n```' + kind + '\n' + text + '\n```\n')}>{name}</button>
          ))}
        </Menu>
        <Tool quiet icon={Mic} label={recording ? 'Stop recording' : 'Record sound'} hint="Record a lecture or yourself; lines you write meanwhile are stamped with their moment, and the slides you turn are followed" on={!!recording} onClick={() => void record()} />
        <span className="spacer" />
        <Menu quiet icon={Palette} label="Page and mood" hint="The light, the paper and the pen you write with" on={air !== 'none'}>
          <p className="menu-head">A light to write in</p>
          <div className="airs">{AIRS.map(one => <button key={one.id} className={air === one.id ? 'air stay on' : 'air stay'} data-air={one.id} aria-pressed={air === one.id} onClick={() => { setAir(one.id); if (one.id === 'none') setSound('off') }}><span aria-hidden>{one.icon}</span><small className="note-name">{inWords(one.name)}</small></button>)}</div>
          {AIRS.find(one => one.id === air)?.sound && <button className="menu-item stay" onClick={() => setSound(getPref('sound', 'off') === 'off' ? AIRS.find(one => one.id === air)!.sound! : 'off')}><Volume2 size={15} aria-hidden /> <span>{getPref('sound', 'off') === 'off' ? 'Play its sound' : 'Quiet the sound'}</span></button>}
          <p className="menu-head">Attention</p>
          <label className="menu-row stay">Light only the line I write<input type="checkbox" checked={spotlight} onChange={e => setSpotlight(e.target.checked)} /></label>
          <label className="menu-row stay">Keep it at the same height<input type="checkbox" checked={typewriter} onChange={e => setTypewriter(e.target.checked)} /></label>
          <p className="menu-head">Colour of this note</p>
          <span className="swatches">{['', ...NOTE_COLOURS].map(colour => <button key={colour} className={(meta.colour ?? '') === colour ? 'swatch stay on' : 'swatch stay'} data-colour={colour || 'none'} title={colour || 'No colour'} aria-label={colour || 'No colour'} onClick={() => void setMeta(notebook, { colour: colour || undefined })} />)}</span>
          <p className="menu-head">Paper and pen</p>
          <label className="menu-row">Typeface
            <select value={writing.face} onChange={e => setWriting({ face: e.target.value as Writing['face'] })}>
              {Object.entries(FACES).map(([id, face]) => <option key={id} value={id}>{face.name}</option>)}
            </select>
          </label>
          <label className="menu-row">Size
            <select value={writing.size} onChange={e => setWriting({ size: Number(e.target.value) })}>
              {Object.entries(WRITING_SIZES).map(([name, size]) => <option key={name} value={size}>{name}</option>)}
            </select>
          </label>
          <label className="menu-row">Ink
            <select value={writing.ink} onChange={e => setWriting({ ink: e.target.value as Writing['ink'] })}>
              {Object.entries(INKS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="menu-row">Lines
            <select value={writing.gap} onChange={e => setWriting({ gap: Number(e.target.value) })}>
              {Object.entries(GAPS).map(([name, gap]) => <option key={name} value={gap}>{name}</option>)}
            </select>
          </label>
          <label className="menu-row">Paper
            <select value={writing.tint} onChange={e => setWriting({ tint: e.target.value as Writing['tint'] })}>
              {Object.entries(TINTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </Menu>
        <input
          ref={picker} type="file" accept="image/*" hidden
          onChange={e => { const picture = e.target.files?.[0]; e.target.value = ''; if (picture) void addPicture(picture) }}
        />
        <input ref={attach} type="file" multiple hidden onChange={e => { const files = [...e.target.files ?? []]; e.target.value = ''; void addFiles(files) }} />
        <Menu quiet icon={Ellipsis} label="More for this note" wide>
          <p className="menu-head">Writing</p>
          <div className="menu-tiles">
            <Tool icon={Scissors} label="Own note" hint="Move the chosen words, or this heading and what is under it, to a note of its own" onClick={() => void splitOff()} />
            <Tool icon={Replace} label="Find" hint="Find and replace" on={finding} onClick={() => setFinding(!finding)} />
            <Tool icon={SpellCheck} label="Spelling" hint="Mistakes and suggestions from LanguageTool, in the note's own language" onClick={() => setProofing(true)} />
            <Tool icon={HistoryIcon} label="Versions" hint="See how the note looked before, and bring a version back" onClick={openHistory} />
            <Tool icon={MonitorPlay} label="Present as slides" hint="Show the note full screen as slides, one heading each (Marp)" onClick={() => setSlides(editorRef.current?.getMarkdown() ?? '')} />
            <Tool icon={FileDown} label="Save as PowerPoint" hint="Save the note as a .pptx file, a slide per heading (PptxGenJS)" onClick={() => void import('./NoteExtras').then(m => m.saveAsPowerPoint(editorRef.current?.getMarkdown() ?? '', notebook))} />
            {canSpeak && <Tool icon={voice.speaking ? Square : Volume2} label={voice.speaking ? 'Stop reading' : 'Read aloud'} hint="Read this note aloud" on={voice.speaking} onClick={readAloud} />}
            {voice.speaking && <Tool icon={voice.paused ? Play : Pause} label={voice.paused ? 'Resume reading' : 'Pause reading'} on={voice.paused} onClick={voice.paused ? voice.resume : voice.pause} />}
          </div>
          <p className="menu-head">With the book</p>
          <div className="menu-tiles">
            <Tool icon={Presentation} label="Heading per slide" hint="Lecture notes: turn to a slide and the note goes to that slide's heading, made when first needed" on={byPage} onClick={() => setByPage(!byPage)} />
            <Tool icon={Footprints} label="Keep pace" hint="As you turn the pages of the book, show what you quoted or clipped from there" on={pace} onClick={() => setPace(!pace)} />
          </div>
          <details className="menu-more"><summary className="menu-item">Change the chosen words</summary>
          <div className="menu-scroll text-tools">
            {Object.entries(TEXT_TOOLS).map(([group, tools]) => <div key={group}><small>{group}</small>{tools.map(tool => <button key={tool.name} className="menu-item" title={tool.about} onClick={() => changeWords(tool.run)}>{tool.name}</button>)}</div>)}
          </div>
          </details>
          <p className="menu-head">Save and share</p>
          <div className="menu-tiles">
            <Tool icon={Star} label="Keep as a layout" hint="Start other notes from this one" onClick={() => { keepTemplate(titleOf(notebook), tidy(editorRef.current?.getMarkdown() ?? ''), meta.icon); window.dispatchEvent(new CustomEvent('sidepage:notice', { detail: 'Kept with the layouts.' })) }} />
            <Tool icon={Camera} label="Picture of it" hint="This note as a picture, to send or post" onClick={() => void asPicture()} />
            <Tool icon={FileText} label="Markdown" hint="Copy the note as Markdown" onClick={() => void navigator.clipboard?.writeText(tidy(editorRef.current?.getMarkdown() ?? ''))} />
            <Tool icon={ClipboardCopy} label="Copy all" hint="Copy the whole note" onClick={() => void navigator.clipboard?.writeText(host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText ?? '')} />
            <Tool icon={FileType} label="Word" hint="Save as a Word document" onClick={() => void saveAs('docx')} />
            <Tool icon={Globe} label="Web page" hint="Save as a web page" onClick={() => void saveAs('html')} />
            <Tool icon={BookDown} label="E-book" hint="Your notes and highlights as an EPUB, to read on a Kindle, Kobo or any e-reader" onClick={() => void saveAs('epub')} />
            {!isMobile && <Tool icon={Printer} label="Print" hint="Print this note" onClick={print} />}
          </div>
          <p className="menu-head">Headings in this note</p>
          <div className="menu-line"><button className="menu-item" onClick={() => foldAll(crepe(), true)}>Fold all</button><button className="menu-item" onClick={() => foldAll(crepe(), false)}>Open all</button></div>
          {(() => {
            const found = headings()
            return found.length
              ? <div className="menu-scroll">{found.map((heading, i) => (
                  <button key={i} className="menu-item" style={{ paddingLeft: 10 + (Number(heading.tagName[1]) - 1) * 14 }} onClick={() => heading.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
                    {heading.textContent}
                  </button>
                ))}</div>
              : <p className="menu-note">Headings you write in this note are listed here.</p>
          })()}
        </Menu>
      </div>
      {(recording || player || soundNote) && (
        <div className="find-strip" onMouseDown={e => { if (!(e.target as HTMLElement).closest('audio')) e.preventDefault() }}>
          {recording && <>
            <span className="rec-dot" aria-hidden />
            <span className="viewer-pos">Recording {clock(elapsed)}</span>
            <button onClick={() => stamp(false)}>Mark this moment</button>
            <button onClick={() => recording.stop()}>Stop</button>
          </>}
          {player && !recording && <>
            <audio
              key={player.url + player.at} src={player.url} controls autoPlay
              onLoadedMetadata={e => { e.currentTarget.currentTime = player.at }}
            />
            {!writingOut && (
              <select value={spoken} onChange={e => setSpoken(e.target.value)} title="The language spoken in the recording">
                <option value="auto">Language of the note</option>
                {Object.entries(SPOKEN).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            )}
            {writingOut ? <span className="viewer-pos">{writingOut}</span> : <button onClick={() => void writeItOut()} title="Turn the speech in this recording into text in the note (on this device)">Write it out</button>}
            <Tool quiet icon={X} label="Close the player" onClick={() => setPlayer(null)} />
          </>}
          {soundNote && <span className="viewer-pos">{soundNote}</span>}
        </div>
      )}
      {photo && <PhotoPage onPut={markdown => put(`
${markdown}

`)} onClose={() => setPhoto(false)} />}
      {proofing && <Proofread crepe={editorRef.current} onClose={() => setProofing(false)} />}
      {equation && <Suspense fallback={null}><EquationDialog onClose={() => setEquation(false)} onInsert={latex => put(`\n$$\n${latex}\n$$\n`)} /></Suspense>}
      {slides !== null && <Suspense fallback={null}><SlidesShow markdown={slides} title={notebook} onClose={() => setSlides(null)} /></Suspense>}
      {history !== null && (
        <HistoryDialog
          notebook={notebook} current={history} onClose={() => setHistory(null)}
          onRestore={text => {
            // The note as it is now is kept first, so bringing back an old version can itself be undone.
            void keepVersion(notebook, history, true)
            editorRef.current?.editor.action(replaceAll(text, true))
            // A note put back whole is not an edit the editor reports, so it is saved here.
            void saveNote(notebook, 'notes.md', text)
          }}
        />
      )}
      {typed && choices.length > 0 && <TypingMenu typed={typed} choices={choices} at={choiceAt} onAt={setChoiceAt} onPick={pickChoice} />}
      {gallery && <TemplateGallery inNote onClose={() => setGallery(false)} onPick={(_, body) => { setGallery(false); put(`\n${readable(body)}\n`) }} />}
      {emoji && <EmojiPicker onClose={() => setEmoji(false)} onPick={picked => { setEmoji(false); type(picked) }} />}
      {sketch && <Sketch start={sketch.start} onClose={() => setSketch(null)} onKeep={svg => void keepSketch(svg)} />}
      {finding && (
        <div className="find-strip" onMouseDown={e => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault() }}>
          <input autoFocus value={wanted} placeholder="Find in this note" onChange={e => { setWanted(e.target.value); setFound('') }} onKeyDown={e => { if (e.key === 'Enter') seek(); if (e.key === 'Escape') setFinding(false) }} />
          <input value={swap} placeholder="Replace with" onChange={e => setSwap(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setFinding(false) }} />
          <button onClick={seek}>Next</button>
          <button onClick={() => { replaceFound(crepe(), wanted, swap, false); seek() }}>Replace</button>
          <button onClick={() => { const changed = replaceFound(crepe(), wanted, swap, true); setFound(changed ? `${changed} replaced` : 'Not in this note') }}>Replace all</button>
          <span className="viewer-pos">{found}</span>
          <span className="spacer" />
          <Tool quiet icon={X} label="Close find and replace" onClick={() => setFinding(false)} />
        </div>
      )}
      <div className="note-page paper" onDoubleClick={e => void reopenSketch(e)}
        onScroll={e => { const top = e.currentTarget.getBoundingClientRect().top + 80; const all = outline.filter(heading => (host.current?.querySelectorAll('.ProseMirror :is(h1, h2, h3, h4)')[heading.at]?.getBoundingClientRect().top ?? 0) < top); setHeadingNow(Math.max(0, all.length - 1)) }}>
        <NoteHead notebook={notebook} onEnter={intoWriting} />
        <div ref={host} className="written-note" />
      </div>
      <LinkPeek within={host} />
      <Outline headings={outline} current={headingNow} onGo={goToHeading} />
      <NoteFoot notebook={notebook} words={words} boxes={boxes} saved={saved}  textNow={() => host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText ?? ''} />
      <div ref={probe} className="rule-probe" aria-hidden><i />x<br />x</div>
    </div>
  )
}
