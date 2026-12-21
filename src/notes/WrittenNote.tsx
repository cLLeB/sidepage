import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { uiLocale } from '../lib/language'
import {
  ALargeSmall, AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, CalendarDays, Heading1, Heading2, Heading3, Highlighter, ImagePlus, Italic, List, ListChecks, ListOrdered, Minus, Pilcrow, Plus, Printer, Quote, Redo2, RemoveFormatting, Strikethrough, Table, Underline, Undo2, AlignVerticalJustifyCenter, SpellCheck, Footprints, Presentation, History as HistoryIcon, Mic, ArrowDown, ArrowUp, ClipboardCopy, CopyPlus, Ellipsis, Trash2, FileType, BookDown, Globe, Link2, Omega, Replace, Square, Subscript, Superscript, Volume2, X, Pause, Play, Sigma, MonitorPlay, FileDown,
} from 'lucide-react'
import { Menu, Tool } from '../ui'
import { Crepe } from '@milkdown/crepe'
import { editorViewCtx } from '@milkdown/kit/core'
import { Selection } from '@milkdown/kit/prose/state'
import type { Node as ProseNode } from '@milkdown/kit/prose/model'
import { imageBlockSchema } from '@milkdown/kit/component/image-block'
import { insert, replaceAll } from '@milkdown/kit/utils'
import { HistoryDialog, keepVersion } from './History'
import PhotoPage from './PhotoPage'
import { Proofread } from './Proofread'
import { SPOKEN } from '../lib/transcribe'
import { uiLanguage } from '../lib/language'
import { addAnchor, anchorsOf, squash as letters } from './anchors'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import {
  baseName, debounce, onPlace, onSaveNow, goToPlace, isMobile, isShown, loadNote, loadNoteFile, noteLink, noteLinks, onClip, saveNoteFile, onFindInNotes, onQuote, openBookByName, parseNoteLink,
  parsePlaceLink, placeLink, saveFileAs, saveNote, shelf,
  keepLectureMarks, lectureMarks, onPlaySound, placeNow, type LectureMark,
} from '../lib/platform'
import {
  FACES, INKS, MARKER_COLOURS, TEXT_COLOURS, TEXT_FACES, TEXT_SIZES, WRITING_SIZES, GAPS, TINTS, addLooks, changeLine, checklist, clearLooks, findNext, insertLine, keepLineInPlace, replaceFound, insertTable, looksAt, redo, setAlign, setBlock,
  setLook, setWriting, toggleLook, undo, useWriting,
  type Writing,
} from './writing'
import { canSpeak, useReadAloud } from '../lib/speech'
import { usePref } from '../lib/prefs'
import { compare as compareCfi } from 'foliate-js/epubcfi.js'
import { BLOCK_STARTS } from './blocks2'
import { takeInsert } from '../lib/noteInsert'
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

// Ready-made layouts for a note. "Question and answer" lines become flashcards (see lib/review.ts).
const TEMPLATES = {
  'Cornell notes': '\n## Cornell notes\n\n**Cues and questions**\n\n- \n\n**Notes**\n\n- \n\n**Summary**\n\n\n',
  'Question and answer': '\nQ: \n\nA: \n\n',
  'Chapter summary': '\n## Summary\n\n**Main idea**\n\n\n**Key points**\n\n- \n- \n- \n\n**What I still do not understand**\n\n- \n\n',
  'Key terms': '\n| Term | Meaning |\n| --- | --- |\n|  |  |\n|  |  |\n\n',
} as const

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
  // Typing [[ starts a link to another book's notes: a list of books opens at the cursor and narrows as you type.
  const [linking, setLinking] = useState<{ query: string; from: number; to: number; x: number; y: number; at: number } | null>(null)
  const linkingNow = useRef(linking)
  linkingNow.current = linking
  const othersNow = useRef(others)
  othersNow.current = others
  const linkChoices = (query: string) => othersNow.current.filter(name => baseName(name).toLowerCase().includes(query.toLowerCase())).slice(0, 8)
  const watchForLink = (editor: Crepe) => editor.editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    // The editor tells of a selection once while it is still being made, before it has a view.
    if (!view.state) return
    const { $from, empty } = view.state.selection
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼')
    const typed = empty ? before.match(/\[\[([^\]\n]{0,40})$/) : null
    if (!typed) return setLinking(null)
    const spot = view.coordsAtPos($from.pos)
    setLinking(old => ({ query: typed[1], from: $from.pos - typed[0].length, to: $from.pos, x: spot.left, y: spot.bottom, at: old?.query === typed[1] ? old.at : 0 }))
  })
  const placeLinkTo = (name: string) => {
    const open = linkingNow.current
    if (!open) return
    editorRef.current?.editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      const mark = view.state.schema.marks.link?.create({ href: noteLink(name) })
      if (!mark) return
      // The [[ and what follows it, as they stand now (the list may lag a keystroke behind).
      const { $from } = view.state.selection
      const typed = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼').match(/\[\[([^\]\n]{0,40})$/)
      const [from, to] = typed ? [$from.pos - typed[0].length, $from.pos] : [open.from, open.to]
      view.dispatch(view.state.tr.replaceWith(from, to, [view.state.schema.text(baseName(name), [mark]), view.state.schema.text(' ')]).scrollIntoView())
      view.focus()
    })
    setLinking(null)
  }
  const placeLinkNow = useRef(placeLinkTo)
  placeLinkNow.current = placeLinkTo
  const [backlinks, setBacklinks] = useState<string[]>([])

  const refreshLinks = async () => {
    const [books, links] = await Promise.all([shelf(), noteLinks()])
    setOthers(books.map(book => book.name).filter(name => baseName(name) !== notebook))
    setBacklinks([...new Set(links.filter(link => baseName(link.to) === notebook && baseName(link.from) !== notebook).map(link => link.from))])
  }
  useEffect(() => { void refreshLinks() }, [notebook]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let crepe: Crepe | undefined
    let cancelled = false
    let stopQuotes = () => {}
    let stopSaveNow = () => {}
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
      // …and the note as it was found, before anything is changed in this sitting.
      if (saved) void keepVersion(notebook, saved, true)
      if (cancelled || !host.current) return
      const editor = new Crepe({
        root: host.current,
        defaultValue: withoutMadeTitle(saved ?? '', notebook),
        features: { [Crepe.Feature.Toolbar]: !touch },
        featureConfigs: {
          [Crepe.Feature.Placeholder]: { text: uiLanguage() === 'fr' ? 'Écrivez ici…' : 'Write here…' },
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
                if (picture) shown.set(url, URL.createObjectURL(picture))
              }
              return shown.get(url) ?? url
            },
          },
        },
      })
      addLooks(editor)
      // While the list of books is open, the arrow keys and Enter belong to it.
      host.current?.addEventListener('keydown', e => {
        const open = linkingNow.current
        if (!open) return
        const choices = linkChoices(open.query)
        if (e.key === 'Escape') { e.preventDefault(); setLinking(null) }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setLinking({ ...open, at: Math.max(0, Math.min(choices.length - 1, open.at + (e.key === 'ArrowDown' ? 1 : -1))) }) }
        else if ((e.key === 'Enter' || e.key === 'Tab') && choices.length) { e.preventDefault(); e.stopPropagation(); placeLinkNow.current(choices[open.at] ?? choices[0]) }
      }, true)
      // A count still waiting when the note closes is let go: the editor it would read is gone.
      const count = debounce(() => {
        if (cancelled) return
        setWords(host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0)
        setBoxes(checklist(editor))
      }, 400)
      editor.on(listener => listener
        .markdownUpdated((_, markdown) => {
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
          watchForLink(editor)
          if (typewriterNow.current && host.current) keepLineInPlace(editor, host.current)
        }))
      await editor.create()
      if (cancelled) return void editor.destroy()
      crepe = editor
      lastSaved = editor.getMarkdown()
      // Closing the app saves the page as it stands, even mid-word.
      stopSaveNow = onSaveNow(() => {
        const markdown = editor.getMarkdown()
        if (markdown !== lastSaved) { lastSaved = markdown; void saveNote(notebook, 'notes.md', markdown) }
      })
      if (import.meta.env.DEV) Object.assign(window, { __crepe: editor })
      editorRef.current = editor
      setReady(true)
      count()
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
      if (!place && !book) return
      e.preventDefault()
      e.stopPropagation()
      if (place) goToPlace(place)
      else if (book) openBookByName(book)
    }
    root?.addEventListener('click', follow, true)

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
      stopFinding()
      stopClips()
      root?.removeEventListener('click', follow, true)
      void crepe?.destroy()
      shown.forEach(url => URL.revokeObjectURL(url))
    }
  }, [notebook])

  // The rules of the paper are laid where the writing actually falls: one rule to each row of text, just under
  // the letters. A hidden row of the same writing is measured for that, so it holds for any typeface and size,
  // and on devices that scale text themselves.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const page = host.current, sample = probe.current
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
      else if (name in TEMPLATES) putRef.current(TEMPLATES[name as keyof typeof TEMPLATES])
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
      style={{ '--rule': `${rule}px`, '--note-size': `${writing.size}px`, '--note-face': FACES[writing.face].css } as React.CSSProperties}
    >
      {/* A button pressed in the bar must not take the cursor out of the note. */}
      <div className="note-bar" onMouseDown={e => { if (!(e.target as HTMLElement).closest('select, input')) e.preventDefault() }}>
        <Tool quiet icon={Undo2} label="Undo" onClick={() => undo(crepe())} />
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
        <Tool quiet icon={Underline} label="Underline" on={has.underline} onClick={() => toggleLook(crepe(), 'underline')} />
        <Menu quiet icon={Baseline} label="Text colour" hint="Colour the selected words">
          <span className="swatches">
            {Object.entries(TEXT_COLOURS).map(([name, colour]) => (
              <button key={name} className="swatch" style={{ background: colour }} title={name} aria-label={`${name} text`} onClick={() => setLook(crepe(), 'ink', colour)} />
            ))}
          </span>
          <button className="menu-item" onClick={() => setLook(crepe(), 'ink', null)}>The page's own ink</button>
        </Menu>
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
            <Tool icon={Strikethrough} label="Strike through" on={has.strike_through} onClick={() => toggleLook(crepe(), 'strike_through')} />
          </div>
          <div className="menu-line">
            <Tool icon={Superscript} label="Raised" on={has.sup} onClick={() => toggleLook(crepe(), 'sup')} />
            <Tool icon={Subscript} label="Lowered" on={has.sub} onClick={() => toggleLook(crepe(), 'sub')} />
          </div>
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
        <span className="divider" />
        <Menu quiet icon={Plus} label="Insert" hint="Put a picture, a table, a layout or a link into the note">
          <Tool icon={ImagePlus} label="Picture" onClick={() => picker.current?.click()} />
          <Tool icon={Table} label="Table" onClick={() => insertTable(crepe())} />
          <Tool icon={Minus} label="Dividing line" onClick={() => insertLine(crepe())} />
          <Tool icon={Sigma} label="Equation" hint="Write maths with a visual editor (MathLive)" onClick={() => setEquation(true)} />
          <Tool icon={CalendarDays} label="Today's date" onClick={() => type(new Date().toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))} />
          <Tool icon={Link2} label="Link to this page of the book" hint="A link back to where the book is open now" onClick={() => void linkToPage()} />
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
          <p className="menu-head">From paper</p>
          <button className="menu-item" onClick={() => setPhoto(true)}>Text from a photo of a page</button>
          <p className="menu-head">Layouts</p>
          {Object.keys(TEMPLATES).map(name => (
            <button key={name} className="menu-item" onClick={() => put(TEMPLATES[name as keyof typeof TEMPLATES])}>{name}</button>
          ))}
          {others.length > 0 && <p className="menu-head">Link to another book's notes</p>}
          <div className="menu-scroll">
            {others.map(name => (
              <button key={name} className="menu-item" onClick={() => put(`[${baseName(name)}](${noteLink(name)})`, true)}>{baseName(name)}</button>
            ))}
          </div>
        </Menu>
        <input
          ref={picker} type="file" accept="image/*" hidden
          onChange={e => { const picture = e.target.files?.[0]; e.target.value = ''; if (picture) void addPicture(picture) }}
        />
        <Menu quiet icon={Ellipsis} label="More for this note" wide>
          <p className="menu-head">Writing</p>
          <div className="menu-tiles">
            <Tool icon={Redo2} label="Redo" onClick={() => redo(crepe())} />
            <Tool icon={Replace} label="Find" hint="Find and replace" on={finding} onClick={() => setFinding(!finding)} />
            <Tool icon={SpellCheck} label="Spelling" hint="Mistakes and suggestions from LanguageTool, in the note's own language" onClick={() => setProofing(true)} />
            <Tool icon={HistoryIcon} label="Versions" hint="See how the note looked before, and bring a version back" onClick={openHistory} />
            <Tool icon={MonitorPlay} label="Present as slides" hint="Show the note full screen as slides, one heading each (Marp)" onClick={() => setSlides(editorRef.current?.getMarkdown() ?? '')} />
            <Tool icon={FileDown} label="Save as PowerPoint" hint="Save the note as a .pptx file, a slide per heading (PptxGenJS)" onClick={() => void import('./NoteExtras').then(m => m.saveAsPowerPoint(editorRef.current?.getMarkdown() ?? '', notebook))} />
            <Tool icon={AlignVerticalJustifyCenter} label="Typewriter" hint="Keep the line you are writing at the same height" on={typewriter} onClick={() => setTypewriter(!typewriter)} />
            {canSpeak && <Tool icon={voice.speaking ? Square : Volume2} label={voice.speaking ? 'Stop reading' : 'Read aloud'} hint="Read this note aloud" on={voice.speaking} onClick={readAloud} />}
            {voice.speaking && <Tool icon={voice.paused ? Play : Pause} label={voice.paused ? 'Resume reading' : 'Pause reading'} on={voice.paused} onClick={voice.paused ? voice.resume : voice.pause} />}
          </div>
          <p className="menu-head">With the book</p>
          <div className="menu-tiles">
            <Tool icon={Mic} label={recording ? 'Stop recording' : 'Record sound'} hint="Record a lecture or yourself; lines you write meanwhile are stamped with their moment, and the slides you turn are followed" on={!!recording} onClick={() => void record()} />
            <Tool icon={Presentation} label="Heading per slide" hint="Lecture notes: turn to a slide and the note goes to that slide's heading, made when first needed" on={byPage} onClick={() => setByPage(!byPage)} />
            <Tool icon={Footprints} label="Keep pace" hint="As you turn the pages of the book, show what you quoted or clipped from there" on={pace} onClick={() => setPace(!pace)} />
          </div>
          <p className="menu-head">Save and share</p>
          <div className="menu-tiles">
            <Tool icon={ClipboardCopy} label="Copy all" hint="Copy the whole note" onClick={() => void navigator.clipboard?.writeText(host.current?.querySelector<HTMLElement>('.ProseMirror')?.innerText ?? '')} />
            <Tool icon={FileType} label="Word" hint="Save as a Word document" onClick={() => void saveAs('docx')} />
            <Tool icon={Globe} label="Web page" hint="Save as a web page" onClick={() => void saveAs('html')} />
            <Tool icon={BookDown} label="E-book" hint="Your notes and highlights as an EPUB, to read on a Kindle, Kobo or any e-reader" onClick={() => void saveAs('epub')} />
            {!isMobile && <Tool icon={Printer} label="Print" hint="Print this note" onClick={print} />}
          </div>
          <p className="menu-head">Headings in this note</p>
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
          <p className="menu-head">Paper and writing</p>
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
          <p className="menu-note">The lines of the paper follow the size you choose.</p>
        </Menu>
        <span className={saved === 'failed' ? 'viewer-pos save-state failed' : 'viewer-pos save-state'} title="Notes save themselves as you write">{saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved' : 'Not saved: storage refused'}</span>
        {boxes.all > 0 && <span className="viewer-pos" title="Checklist boxes ticked">{boxes.done} of {boxes.all} done</span>}
        {words > 0 && <span className="viewer-pos" title="Words on this page">{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</span>}
        {backlinks.length > 0 && <span className="viewer-pos">Linked from</span>}
        {backlinks.map(name => <button key={name} onClick={() => openBookByName(name)}>{baseName(name)}</button>)}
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
      {linking && (
        <div className="link-picker" style={{ left: Math.min(linking.x, window.innerWidth - 270), top: linking.y + 6 }} onMouseDown={e => e.preventDefault()}>
          <p className="menu-head">Link to the notes of</p>
          {linkChoices(linking.query).map((name, i) => (
            <button key={name} className={i === linking.at ? 'palette-item on' : 'palette-item'} onClick={() => placeLinkTo(name)}>{baseName(name)}</button>
          ))}
          {!linkChoices(linking.query).length && <p className="menu-note">No book by that name.</p>}
        </div>
      )}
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
      <div ref={host} className="written-note paper" />
      <div ref={probe} className="rule-probe" aria-hidden><i />x<br />x</div>
    </div>
  )
}
