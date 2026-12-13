import { useCallback, useEffect, useState } from 'react'
import { BookOpen, ClipboardCheck, FileDown, Headphones, Repeat, RotateCcw, TriangleAlert } from 'lucide-react'
import { Tool } from '../ui'
import { baseName, goToPlace, openBookByName, saveFileAs } from '../lib/platform'
import { allCards, dueCards, grade, Rating, type Flashcard } from '../lib/review'
import { PictureCard } from './PictureCards'
import LearningProgress from './LearningProgress'
import Exam from './Exam'
import { ForgottenCards, ListenToCards } from './ReviewExtras'
import { AnkiDecks, AnkiFace } from './AnkiDecks'

// Every card as an Anki deck (.apkg): Anki, AnkiDroid and AnkiMobile open it as it is, picture cards included.
const exportCards = async () => {
  const { ankiDeck } = await import('../lib/anki')
  const { bytes } = await ankiDeck()
  await saveFileAs('Sidepage flashcards.apkg', bytes)
}

const focusHere = (card: HTMLDivElement | null) => card?.focus({ preventScroll: true })

const GRADES = [
  { rating: Rating.Again, name: 'Again', hint: 'I did not remember' },
  { rating: Rating.Hard, name: 'Hard', hint: 'I remembered with effort' },
  { rating: Rating.Good, name: 'Good', hint: 'I remembered' },
  { rating: Rating.Easy, name: 'Easy', hint: 'I knew it at once' },
] as const

// Go through the flashcards that are due, one at a time: read the front, recall, turn it over, say how it went.
export default function ReviewView() {
  const [cards, setCards] = useState<Flashcard[] | null>(null)
  const [total, setTotal] = useState(0)
  const [turned, setTurned] = useState(false)
  const [done, setDone] = useState(0)
  // Practice: every card in a shuffled pile, without touching when each is next due.
  const [practice, setPractice] = useState(false)
  const [exam, setExam] = useState(false)
  const practise = () => void allCards().then(all => {
    setPractice(true)
    setTurned(false)
    setCards(all.filter(card => card.back || card.picture).sort(() => Math.random() - 0.5))
  })

  const load = useCallback(() => {
    setCards(null)
    setDone(0)
    setPractice(false)
    void dueCards().then(found => {
      setCards(found.due)
      setTotal(found.total)
      setTurned(false)
    })
  }, [])
  useEffect(load, [load])

  // Listening to the cards hands free, and the cards forgotten again and again (see ReviewExtras.tsx).
  const [listening, setListening] = useState<Flashcard[] | null>(null)
  const [forgotten, setForgotten] = useState(false)
  const listen = () => void (cards?.length ? Promise.resolve(cards) : allCards().then(all => all.sort(() => Math.random() - 0.5))).then(setListening)
  if (exam) return <div className="note review"><Exam onLeave={() => { setExam(false); load() }} /></div>
  if (listening) return <div className="note review"><ListenToCards cards={listening} onLeave={() => setListening(null)} /></div>
  if (forgotten) return <div className="note review"><ForgottenCards onLeave={() => setForgotten(false)} /></div>
  if (!cards) return <div className="note review"><p className="review-note">Gathering your cards…</p></div>

  const card = cards[0]
  if (!card) {
    return (
      <div className="note review">
        <div className="review-empty">
          <h2>{total ? 'All caught up' : 'No cards yet'}</h2>
          <p>
            {total
              ? `You went through ${done} card${done === 1 ? '' : 's'}. ${total} in all; each comes back when it is time.`
              : 'Cards make themselves from your reading: highlight a passage and comment on it; write a “Q:” line with an “A:” line under it; run the marker over words in your notes (they are hidden on the card); or cover the labels of a diagram with Picture cards. You can also bring in a deck made in Anki.'}
          </p>
          <Tool icon={RotateCcw} label="Check again" onClick={load} />
          {total > 0 && <LearningProgress key={done} />}
          {total > 0 && <Tool icon={ClipboardCheck} label="Mock exam" hint="A timed test of four-answer questions from the books you choose" onClick={() => setExam(true)} />}
          {total > 0 && <Tool icon={Headphones} label="Listen to my cards" hint="Hands free: each card read aloud, a pause to answer in your head, then its answer" onClick={listen} />}
          {total > 0 && <Tool icon={TriangleAlert} label="Cards I keep forgetting" hint="The cards forgotten again and again, with the pages to read again" onClick={() => setForgotten(true)} />}
          {total > 0 && <Tool icon={Repeat} label="Practise every card anyway" hint="Go through all your cards now, without changing when they are due" onClick={practise} />}
          {total > 0 && <Tool icon={FileDown} label="Save the cards for Anki" hint="An Anki deck (.apkg), one sub-deck for each book, picture cards included. Saving it again updates the cards already in Anki." onClick={() => void exportCards()} />}
          <AnkiDecks onChange={load} />
        </div>
      </div>
    )
  }

  const answer = async (rating: (typeof GRADES)[number]['rating']) => {
    if (!practice) await grade(card, rating)
    setDone(done + 1)
    setTurned(false)
    // "Again" comes round once more at the end of this sitting.
    setCards(rating === Rating.Again ? [...cards.slice(1), card] : cards.slice(1))
  }

  const openInBook = () => {
    openBookByName(card.book)
    if (card.place) for (const delay of [800, 2200]) setTimeout(() => goToPlace({ book: card.book, place: card.place! }), delay)
  }

  return (
    <div
      className="note review" tabIndex={0} ref={focusHere}
      onKeyDown={e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setTurned(true) }
        const picked = GRADES[Number(e.key) - 1]
        if (turned && picked) void answer(picked.rating)
      }}
    >
      <p className="review-count">{`${practice ? 'Practice · ' : ''}${cards.length} to go · ${baseName(card.book)}`}</p>
      <div className="review-card">
        {card.picture
          ? <>
              <PictureCard {...card.picture} turned={turned} />
              <p className="review-note">{turned && card.back ? card.back : `What is under the marked box? · ${card.front}`}</p>
            </>
          : card.html
            ? <>
                <AnkiFace key={`${card.id}-front`} className="review-front" html={card.html.front} />
                {turned && <AnkiFace key={`${card.id}-back`} className="review-back" html={card.html.back} />}
              </>
            : <>
                <div className="review-front">{card.front}</div>
                {turned && <div className="review-back">{card.back || 'You have not added a comment to this passage yet.'}</div>}
              </>}
      </div>
      {turned
        ? <div className="review-grades">
            {GRADES.map(option => <button key={option.name} title={option.hint} onClick={() => void answer(option.rating)}>{option.name}</button>)}
          </div>
        : <button className="primary" onClick={() => setTurned(true)}>Show the other side</button>}
      <div className="review-grades">
        {!card.html && <Tool icon={BookOpen} label="Open in the book" onClick={openInBook} />}
        <Tool icon={FileDown} label="Save the cards for Anki" hint="An Anki deck (.apkg), one sub-deck for each book, picture cards included. Saving it again updates the cards already in Anki." onClick={() => void exportCards()} />
        <Tool icon={ClipboardCheck} label="Mock exam" onClick={() => setExam(true)} />
        <Tool icon={Headphones} label="Listen to my cards" hint="Hands free: each card read aloud, a pause to answer in your head, then its answer" onClick={listen} />
        <Tool icon={TriangleAlert} label="Cards I keep forgetting" hint="The cards forgotten again and again, with the pages to read again" onClick={() => setForgotten(true)} />
        <AnkiDecks compact onChange={load} />
      </div>
      <p className="review-note keys">Space turns the card · 1 to 4 say how it went</p>
    </div>
  )
}
