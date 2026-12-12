import { useEffect, useState } from 'react'
import { baseName, onPlace, pickFile, placeNow, sendQuote, type Place } from '../lib/platform'
import { usePref } from '../lib/prefs'
import { addonProblem, transformers } from '../lib/addons'
import { placeName } from '../lib/library'

// AI that runs on this device, with no account and no internet once its model is fetched: Hugging Face models
// (Xenova's ONNX builds) run by transformers.js. Nothing read or written leaves the device.
const PARTS = { summary: 'Summary', translate: 'Translate', names: 'Names', answer: 'Answer', handwriting: 'Handwriting', describe: 'Describe' } as const
type Part = keyof typeof PARTS

// Translation pairs, each a small model of its own (Helsinki-NLP's OPUS-MT).
const PAIRS: Record<string, string> = {
  'en-fr': 'English → French', 'fr-en': 'French → English', 'en-es': 'English → Spanish', 'es-en': 'Spanish → English',
  'en-de': 'English → German', 'de-en': 'German → English', 'en-it': 'English → Italian', 'it-en': 'Italian → English',
  'en-ru': 'English → Russian', 'ru-en': 'Russian → English', 'en-ar': 'English → Arabic', 'ar-en': 'Arabic → English',
  'en-zh': 'English → Chinese', 'zh-en': 'Chinese → English', 'mul-en': 'Any language → English',
}

// One pipeline per model, kept while the app is open.
type Run = (...args: unknown[]) => Promise<unknown>
const made = new Map<string, Promise<Run>>()
function model(task: string, name: string, onStep: (step: string) => void): Promise<Run> {
  const key = `${task}|${name}`
  let found = made.get(key)
  if (!found) {
    found = (async () => {
      const { pipeline } = await transformers()
      const seen = new Map<string, number>()
      return await pipeline(task as never, name, {
        dtype: 'q8',
        progress_callback: (update: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (update.status !== 'progress' || !update.file || !update.total) return
          seen.set(update.file, (update.loaded ?? 0) / update.total)
          const share = [...seen.values()].reduce((a, b) => a + b, 0) / seen.size
          onStep(`Fetching the model, once… ${Math.round(share * 100)}%`)
        },
      } as never) as unknown as Run
    })()
    found.catch(() => made.delete(key))
    made.set(key, found)
  }
  return found
}

// The words of the page being read (or of the whole part around it).
async function pageText(here: Place | null): Promise<string> {
  if (!here) return ''
  const { stretchesOf } = await import('../lib/insight')
  const all = await stretchesOf(here.book)
  return (all.find(stretch => stretch.place === here.place) ?? all[0])?.text ?? ''
}
// Long text in pieces a small model can take (about 2,000 letters, cut at sentences).
const pieces = (text: string, size = 2000) => {
  const out: string[] = []
  let piece = ''
  for (const sentence of text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/)) {
    if (piece && piece.length + sentence.length > size) { out.push(piece); piece = '' }
    piece = piece ? `${piece} ${sentence}` : sentence
  }
  if (piece.trim()) out.push(piece)
  return out
}

export default function DeviceAiView() {
  const [here, setHere] = useState<Place | null>(placeNow)
  useEffect(() => { const stop = onPlace(setHere); setHere(placeNow()); return stop }, [])
  const [part, setPart] = usePref<Part>('device-ai-part', 'summary')
  const [pair, setPair] = usePref('device-ai-pair', 'en-fr')
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState('')
  const [picture, setPicture] = useState('')
  const where = here ? `${baseName(here.book)}${placeName(here.place) ? `, ${placeName(here.place)}` : ''}` : ''
  useEffect(() => { setResult('') }, [part])

  const run = async (work: (step: (s: string) => void) => Promise<string>) => {
    setResult('')
    setBusy('Starting…')
    try { setResult(await work(step => setBusy(step))) } catch (error) { console.warn('On this device:', error); setResult(addonProblem(error)) }
    setBusy('')
  }
  const summarise = () => run(async step => {
    const text = await pageText(here)
    if (!text.trim()) return 'This page has no text to read. Make it searchable first, or open a page with words.'
    const summarizer = await model('summarization', 'Xenova/distilbart-cnn-6-6', step)
    const parts = pieces(text, 2400).slice(0, 4)
    const out: string[] = []
    for (const [i, piece] of parts.entries()) {
      step(`Summing up… ${i + 1} of ${parts.length}`)
      const [answer] = await summarizer(piece, { max_new_tokens: 120 }) as { summary_text: string }[]
      out.push(answer.summary_text.trim())
    }
    return out.join('\n\n')
  })
  const translate = () => run(async step => {
    const text = await pageText(here)
    if (!text.trim()) return 'This page has no text to read.'
    const translator = await model('translation', `Xenova/opus-mt-${pair}`, step)
    const parts = pieces(text, 450)
    const out: string[] = []
    for (const [i, piece] of parts.entries()) {
      step(`Translating… ${i + 1} of ${parts.length}`)
      const [answer] = await translator(piece) as { translation_text: string }[]
      out.push(answer.translation_text.trim())
    }
    return out.join(' ')
  })
  // People, places and organisations named on the page, each once.
  const names = () => run(async step => {
    const text = await pageText(here)
    if (!text.trim()) return 'This page has no text to read.'
    const finder = await model('token-classification', 'Xenova/bert-base-NER', step)
    const found = { PER: new Set<string>(), LOC: new Set<string>(), ORG: new Set<string>(), MISC: new Set<string>() }
    for (const piece of pieces(text, 1200)) {
      const tokens = await finder(piece) as { entity: string; word: string }[]
      let current = '', kind = ''
      const flush = () => { if (current && kind in found) found[kind as keyof typeof found].add(current.replace(/ ##/g, '').replace(/##/g, '')); current = ''; kind = '' }
      for (const token of tokens) {
        const [edge, type] = token.entity.split('-')
        if (edge === 'B' || type !== kind) { flush(); current = token.word; kind = type }
        else current += token.word.startsWith('##') ? token.word : ` ${token.word}`
      }
      flush()
    }
    const line = (title: string, set: Set<string>) => set.size ? `${title}: ${[...set].filter(n => n.length > 1).join(', ')}` : ''
    return [line('People', found.PER), line('Places', found.LOC), line('Organisations', found.ORG), line('Other names', found.MISC)].filter(Boolean).join('\n\n') || 'No names were found on this page.'
  })
  const answer = () => run(async step => {
    const text = await pageText(here)
    if (!text.trim() || !question.trim()) return text.trim() ? 'Write a question first.' : 'This page has no text to read.'
    const reader = await model('question-answering', 'Xenova/distilbert-base-cased-distilled-squad', step)
    let best = { answer: '', score: 0, piece: '' }
    for (const piece of pieces(text, 1500)) {
      const found = await reader(question, piece) as { answer: string; score: number }
      if (found.score > best.score) best = { ...found, piece }
    }
    if (!best.answer || best.score < 0.05) return 'The page does not seem to answer that.'
    const sentence = best.piece.split(/(?<=[.!?])\s+/).find(s => s.includes(best.answer)) ?? ''
    return `${best.answer}\n\n${sentence ? `“${sentence.trim()}”` : ''}`
  })
  const choosePicture = async () => {
    const file = await pickFile()
    if (file) setPicture(URL.createObjectURL(file))
  }
  const thisPage = async () => {
    if (!here) return
    const { pagePicture } = await import('../lib/directai')
    const shot = await pagePicture(here.book)
    if (shot) setPicture(URL.createObjectURL(shot))
  }
  // Handwriting is read line by line (the model reads one line at a time): the picture is cut where the ink stops.
  const handwriting = () => run(async step => {
    if (!picture) return 'Choose a picture of handwriting first.'
    const reader = await model('image-to-text', 'Xenova/trocr-small-handwritten', step)
    const lines = await linesOf(picture)
    const out: string[] = []
    for (const [i, line] of lines.entries()) {
      step(`Reading line ${i + 1} of ${lines.length}…`)
      const [answer] = await reader(line) as { generated_text: string }[]
      if (answer.generated_text.trim()) out.push(answer.generated_text.trim())
    }
    return out.join('\n') || 'No handwriting was found.'
  })
  const describe = () => run(async step => {
    if (!picture) return 'Choose a picture first.'
    const captioner = await model('image-to-text', 'Xenova/vit-gpt2-image-captioning', step)
    const [answer] = await captioner(picture) as { generated_text: string }[]
    const text = answer.generated_text.trim()
    return text ? text[0].toUpperCase() + text.slice(1) : 'Nothing could be made out.'
  })

  const needsPage = part === 'summary' || part === 'translate' || part === 'names' || part === 'answer'
  return (
    <div className="guide device-ai">
      <div className="practice-tabs" role="tablist">
        {(Object.keys(PARTS) as Part[]).map(key => <button key={key} role="tab" aria-selected={part === key} className={part === key ? 'chip on' : 'chip'} onClick={() => setPart(key)}>{PARTS[key]}</button>)}
      </div>
      <p className="guide-wait">Runs on this device: nothing you read leaves it. Each model is fetched once, the first time.</p>
      {needsPage && (here ? <p className="device-ai-where">{where}</p> : <p className="guide-wait">Open a book first.</p>)}
      {part === 'summary' && <button className="primary" disabled={!here || !!busy} onClick={() => void summarise()}>Sum up this page</button>}
      {part === 'translate' && <div className="device-ai-row">
        <select value={pair} onChange={e => setPair(e.target.value)} aria-label="Languages">{Object.entries(PAIRS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
        <button className="primary" disabled={!here || !!busy} onClick={() => void translate()}>Translate this page</button>
      </div>}
      {part === 'names' && <button className="primary" disabled={!here || !!busy} onClick={() => void names()}>Find the people, places and organisations</button>}
      {part === 'answer' && <form className="device-ai-row" onSubmit={e => { e.preventDefault(); void answer() }}>
        <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="A question this page answers" aria-label="Question" />
        <button className="primary" disabled={!here || !!busy || !question.trim()}>Find the answer</button>
      </form>}
      {(part === 'handwriting' || part === 'describe') && <>
        <div className="device-ai-row">
          <button className="soft" onClick={() => void choosePicture()}>Choose a picture</button>
          {here && <button className="soft" onClick={() => void thisPage()}>This page</button>}
          <button className="primary" disabled={!picture || !!busy} onClick={() => void (part === 'handwriting' ? handwriting() : describe())}>{part === 'handwriting' ? 'Read the handwriting' : 'Describe it'}</button>
        </div>
        {picture && <img className="device-ai-picture" src={picture} alt="" />}
      </>}
      {busy && <p className="guide-wait">{busy}</p>}
      {result && <>
        <div className="device-ai-result">{result}</div>
        <button className="soft" onClick={() => sendQuote({ text: result, source: here ? baseName(here.book) : 'Sidepage', book: here?.book })}>Into my notes</button>
      </>}
    </div>
  )
}

// The lines of writing in a picture: rows with ink, found by how dark each row is, each cut out as its own picture.
async function linesOf(url: string): Promise<string[]> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url })
  const scale = Math.min(1, 1600 / image.naturalWidth)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const ink: number[] = []
  let total = 0
  for (let y = 0; y < height; y++) {
    let dark = 0
    for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; if (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 < 140) dark++ }
    ink.push(dark); total += dark
  }
  const enough = Math.max(2, (total / height) * 0.25)
  const rows: [number, number][] = []
  let start = -1
  for (let y = 0; y <= height; y++) {
    const on = y < height && ink[y] > enough
    if (on && start < 0) start = y
    if (!on && start >= 0) { if (y - start > 8) rows.push([start, y]); start = -1 }
  }
  if (!rows.length) return [url]
  return rows.slice(0, 40).map(([top, bottom]) => {
    const pad = Math.round((bottom - top) * 0.25)
    const y0 = Math.max(0, top - pad), y1 = Math.min(height, bottom + pad)
    const line = document.createElement('canvas')
    line.width = width; line.height = y1 - y0
    line.getContext('2d')!.drawImage(canvas, 0, y0, width, y1 - y0, 0, 0, width, y1 - y0)
    return line.toDataURL('image/png')
  })
}
