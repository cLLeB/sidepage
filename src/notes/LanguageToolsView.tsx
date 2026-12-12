import { useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { baseName, onPlace, placeNow, type Place } from '../lib/platform'
import { usePref } from '../lib/prefs'
import { addon, addonProblem, addonScript, fromNpm } from '../lib/addons'
import { placeName } from '../lib/library'

// Help with the language a page is written in, from established language projects fetched on first use:
// which language it is (franc), its grammar in colour (compromise), pinyin over Chinese (pinyin-pro), how a
// Chinese character is written stroke by stroke (Hanzi Writer), and furigana over Japanese (kuromoji).
const PARTS = { grammar: 'Grammar', chinese: 'Chinese', japanese: 'Japanese' } as const
type Part = keyof typeof PARTS
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

async function pageText(here: Place | null) {
  if (!here) return ''
  const { stretchesOf } = await import('../lib/insight')
  const all = await stretchesOf(here.book)
  return ((all.find(stretch => stretch.place === here.place) ?? all[0])?.text ?? '').slice(0, 4000)
}
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

// The language of a text, by its name (franc gives ISO 639-3 codes).
const NAMES: Record<string, string> = { eng: 'English', fra: 'French', spa: 'Spanish', deu: 'German', ita: 'Italian', por: 'Portuguese', nld: 'Dutch', rus: 'Russian', cmn: 'Chinese', jpn: 'Japanese', kor: 'Korean', arb: 'Arabic', hin: 'Hindi', tur: 'Turkish', pol: 'Polish', swe: 'Swedish', ukr: 'Ukrainian', vie: 'Vietnamese', ind: 'Indonesian', ell: 'Greek', heb: 'Hebrew', twi: 'Twi', aka: 'Akan', hau: 'Hausa', yor: 'Yoruba', swh: 'Swahili' }

export default function LanguageToolsView() {
  const [here, setHere] = useState<Place | null>(placeNow)
  useEffect(() => { const stop = onPlace(setHere); setHere(placeNow()); return stop }, [])
  const [part, setPart] = usePref<Part>('language-tools-part', 'grammar')
  const [own, setOwn] = useState('')
  const [busy, setBusy] = useState('')
  const [html, setHtml] = useState('')
  const [language, setLanguage] = useState('')
  const [character, setCharacter] = useState('学')
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => { setHtml(''); setLanguage('') }, [part])
  const text = async () => own.trim() || await pageText(here)

  const grammar = async () => {
    setBusy('Reading the grammar…'); setHtml('')
    try {
      const source = await text()
      const { franc } = await addon<{ franc(text: string): string }>(fromNpm('franc-min@6.2.0'))
      const code = franc(source)
      setLanguage(code === 'und' ? 'Not sure which language' : NAMES[code] ?? code)
      if (code !== 'eng' && code !== 'und') { setHtml(''); setBusy('Colouring the grammar works for English.'); return }
      const { default: nlp } = await addon<{ default: (text: string) => Any }>(fromNpm('compromise@14.21.0'))
      const terms: Any[] = nlp(source).json({ terms: { tags: true } }).flatMap((s: Any) => s.terms)
      const kind = (tags: string[]) => tags.includes('Verb') ? 'verb' : tags.includes('Adjective') ? 'adjective' : tags.includes('Adverb') ? 'adverb' : tags.includes('ProperNoun') ? 'name' : tags.includes('Noun') ? 'noun' : tags.includes('Preposition') || tags.includes('Conjunction') ? 'joiner' : ''
      setHtml(terms.map(t => `${escape(t.pre ?? '')}<span class="gram-${kind(t.tags ?? [])}" title="${escape((t.tags ?? []).join(', '))}">${escape(t.text)}</span>${escape(t.post ?? '')}`).join(''))
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  const pinyin = async () => {
    setBusy('Adding pinyin…'); setHtml('')
    try {
      const source = await text()
      const { html: ruby } = await addon<{ html(text: string, options?: Record<string, unknown>): string }>(fromNpm('pinyin-pro@3.29.5'))
      setHtml(DOMPurify.sanitize(ruby(source.slice(0, 2500), { tonetype: 'symbol' })))
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  const strokes = async () => {
    setBusy('Fetching the strokes…')
    try {
      const { default: HanziWriter } = await addon<{ default: { create(el: HTMLElement, char: string, options: Record<string, unknown>): { loopCharacterAnimation(): void } } }>(fromNpm('hanzi-writer@3.7.3'))
      if (!stage.current) return
      stage.current.replaceChildren()
      const writer = HanziWriter.create(stage.current, character.trim().slice(0, 1), {
        width: 220, height: 220, padding: 10, showOutline: true, strokeAnimationSpeed: 1, delayBetweenStrokes: 250,
        strokeColor: getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#333',
        charDataLoader: (char: string, done: (data: unknown) => void, fail: (error: unknown) => void) => {
          fetch(fromNpm('hanzi-writer-data@2.0.1', `${char}.json`)).then(answer => answer.json()).then(done).catch(fail)
        },
      })
      writer.loopCharacterAnimation()
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }
  // Furigana: the reading of each word with kanji, in small hiragana above it, from kuromoji's analysis of the
  // sentence (the dictionary, about 17 MB, is fetched once).
  const furigana = async () => {
    setBusy('Fetching the Japanese dictionary, once…'); setHtml('')
    try {
      const source = await text()
      await addonScript(fromNpm('kuromoji@0.1.2', 'build/kuromoji.js'))
      const kuromoji = (window as unknown as { kuromoji: Any }).kuromoji
      const tokenizer: Any = await new Promise((resolve, reject) => kuromoji.builder({ dicPath: fromNpm('kuromoji@0.1.2', 'dict/') }).build((error: unknown, made: Any) => error ? reject(error) : resolve(made)))
      setBusy('Adding furigana…')
      const hiragana = (katakana: string) => katakana.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
      const kanji = /[\u4e00-\u9fff\u3400-\u4dbf]/
      setHtml(tokenizer.tokenize(source.slice(0, 2500)).map((t: Any) => {
        const word = escape(t.surface_form)
        return kanji.test(t.surface_form) && t.reading && t.reading !== '*' ? `<ruby>${word}<rt>${escape(hiragana(t.reading))}</rt></ruby>` : word
      }).join(''))
      setBusy('')
    } catch (error) { setBusy(addonProblem(error)) }
  }

  const where = here ? `${baseName(here.book)}${placeName(here.place) ? `, ${placeName(here.place)}` : ''}` : ''
  return (
    <div className="guide language-tools">
      <div className="practice-tabs" role="tablist">
        {(Object.keys(PARTS) as Part[]).map(key => <button key={key} role="tab" aria-selected={part === key} className={part === key ? 'chip on' : 'chip'} onClick={() => setPart(key)}>{PARTS[key]}</button>)}
      </div>
      <p className="guide-wait">{own.trim() ? 'Your own text' : where ? `This page: ${where}` : 'Open a book, or write some text below.'}</p>
      <textarea className="sources-input" rows={3} value={own} onChange={e => setOwn(e.target.value)} placeholder="Or write or paste some text here" aria-label="Text" />
      {part === 'grammar' && <button className="primary" disabled={!!busy && !busy.startsWith('Colouring')} onClick={() => void grammar()}>Find the language and colour the grammar</button>}
      {part === 'chinese' && <>
        <button className="primary" onClick={() => void pinyin()}>Pinyin over the text</button>
        <div className="device-ai-row">
          <input value={character} onChange={e => setCharacter(e.target.value)} maxLength={2} aria-label="A character" />
          <button className="soft" onClick={() => void strokes()}>How it is written</button>
        </div>
        <div ref={stage} className="hanzi-stage" />
      </>}
      {part === 'japanese' && <button className="primary" onClick={() => void furigana()}>Furigana over the text</button>}
      {language && <p className="device-ai-where">Language: {language}</p>}
      {part === 'grammar' && html && <p className="gram-key"><span className="gram-noun">noun</span> <span className="gram-name">name</span> <span className="gram-verb">verb</span> <span className="gram-adjective">adjective</span> <span className="gram-adverb">adverb</span> <span className="gram-joiner">joining word</span></p>}
      {busy && <p className="guide-wait">{busy}</p>}
      {html && <div className="language-out" lang={part === 'japanese' ? 'ja' : part === 'chinese' ? 'zh' : undefined} dangerouslySetInnerHTML={{ __html: html }} />}
    </div>
  )
}
