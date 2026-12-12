import { useEffect, useState } from 'react'
import { baseName, openBookByName, shelf } from '../lib/platform'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { stretchesOf, wordsOf } from '../lib/insight'

// Your library as a map: each book placed by what it is about, near the books it resembles. Each book is described
// by its most telling words (TF-IDF over the words Sidepage keeps for search), and UMAP (umap-js, PAIR-code, MIT)
// lays the books out in two dimensions, keeping close what is alike. Groups of books found by k-means get a colour.
type Spot = { book: string; x: number; y: number; group: number; words: string[] }
const COLOURS = ['#3f7fd6', '#d0453b', '#2f8f74', '#d2692c', '#8a5cd0', '#b8860b', '#c2417a', '#4a8a2a']

async function mapOf(onStep: (step: string) => void): Promise<Spot[]> {
  const books = (await shelf()).map(book => book.name)
  onStep('Reading your books…')
  const counts: Map<string, number>[] = []
  const kept: string[] = []
  for (const book of books) {
    const stretches = await stretchesOf(book)
    const words = stretches.flatMap(stretch => wordsOf(stretch.text)).filter(word => word.length > 2)
    if (words.length < 40) continue
    const count = new Map<string, number>()
    for (const word of words) count.set(word, (count.get(word) ?? 0) + 1)
    counts.push(count); kept.push(book)
  }
  if (kept.length < 4) throw new Error('The map needs at least four books whose words Sidepage has read. Open a few more books first.')
  // How many books each word is in: a word in every book tells nothing about any of them.
  const spread = new Map<string, number>()
  for (const count of counts) for (const word of count.keys()) spread.set(word, (spread.get(word) ?? 0) + 1)
  const vocabulary = [...spread].filter(([, n]) => n >= 2 && n <= kept.length * 0.6).map(([word]) => word)
  const weights = counts.map(count => {
    const total = [...count.values()].reduce((a, b) => a + b, 0)
    const vector = vocabulary.map(word => ((count.get(word) ?? 0) / total) * Math.log(kept.length / (spread.get(word) ?? 1)))
    const length = Math.hypot(...vector) || 1
    return vector.map(value => value / length)
  })
  onStep('Laying out the map…')
  const { UMAP } = await addon<{ UMAP: new (options: Record<string, unknown>) => { fit(data: number[][]): number[][] } }>(fromNpm('umap-js@1.4.0'))
  const layout = new UMAP({ nComponents: 2, nNeighbors: Math.min(12, kept.length - 1), minDist: 0.25 }).fit(weights)
  // Groups: k-means on the map itself, about one group per five books.
  const k = Math.max(2, Math.min(COLOURS.length, Math.round(kept.length / 5)))
  let centres = layout.slice(0, k).map(point => [...point])
  let group = layout.map(() => 0)
  for (let round = 0; round < 25; round++) {
    group = layout.map(point => centres.reduce((best, centre, i) => Math.hypot(point[0] - centre[0], point[1] - centre[1]) < Math.hypot(point[0] - centres[best][0], point[1] - centres[best][1]) ? i : best, 0))
    centres = centres.map((centre, i) => { const mine = layout.filter((_, j) => group[j] === i); return mine.length ? [mine.reduce((a, p) => a + p[0], 0) / mine.length, mine.reduce((a, p) => a + p[1], 0) / mine.length] : centre })
  }
  return kept.map((book, i) => ({
    book, x: layout[i][0], y: layout[i][1], group: group[i],
    words: vocabulary.map((word, j) => [word, weights[i][j]] as const).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([word]) => word),
  }))
}

export default function LibraryMapView() {
  const [spots, setSpots] = useState<Spot[] | null>(null)
  const [busy, setBusy] = useState('')
  const [hover, setHover] = useState<Spot | null>(null)
  const draw = () => { setBusy('Starting…'); setSpots(null); void mapOf(setBusy).then(found => { setSpots(found); setBusy('') }).catch(error => setBusy(addonProblem(error))) }
  useEffect(draw, [])
  const xs = spots?.map(s => s.x) ?? [0], ys = spots?.map(s => s.y) ?? [0]
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const at = (spot: Spot) => [40 + ((spot.x - minX) / (maxX - minX || 1)) * 520, 30 + ((spot.y - minY) / (maxY - minY || 1)) * 340]
  return (
    <div className="guide library-map">
      <p className="guide-wait">Your books placed by what they are about: books close together speak of the same things. Colours are groups of alike books. Tap a book to open it.</p>
      {busy && <p className="guide-wait">{busy}</p>}
      {spots && <svg viewBox="0 0 600 400" className="library-map-svg" role="img" aria-label="Map of your library">
        {spots.map(spot => { const [x, y] = at(spot); return (
          <g key={spot.book} className="library-map-spot" onClick={() => openBookByName(spot.book)} onMouseEnter={() => setHover(spot)} onMouseLeave={() => setHover(null)}>
            <circle cx={x} cy={y} r={7} fill={COLOURS[spot.group % COLOURS.length]} />
            <text x={x + 10} y={y + 4}>{baseName(spot.book).slice(0, 26)}</text>
          </g>
        ) })}
      </svg>}
      {hover && <p className="device-ai-where">{baseName(hover.book)}: {hover.words.join(', ')}</p>}
      {spots && <button className="soft" onClick={draw}>Draw the map again</button>}
    </div>
  )
}
