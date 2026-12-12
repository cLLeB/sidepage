import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mic, X } from 'lucide-react'
import { addonProblem, addonScript, fromNpm } from '../lib/addons'
import { goToPlace, placeNow } from '../lib/platform'

// Hands-free reading: say "next page", "previous page", "full screen"… Speech is recognised on this device, offline,
// by Vosk (alphacep/vosk, Apache-2.0) through vosk-browser, listening only for these few commands. The small English
// model (about 40 MB) is fetched once. Nothing heard leaves the device.
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const MODEL = 'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz'
const COMMANDS = ['next page', 'next', 'previous page', 'previous', 'back', 'go back', 'full screen', 'leave full screen', 'stop listening', '[unk]']

// One page (or part) on or back, from where the book is open now.
function step(by: number) {
  const here = placeNow()
  if (!here) return
  const page = here.place.match(/^(page|section|slide)=(\d+)/)
  if (page) goToPlace({ book: here.book, place: `${page[1]}=${Math.max(page[1] === 'section' ? 0 : 1, Number(page[2]) + by)}` })
}

export default function VoiceCommands({ onClose }: { onClose(): void }) {
  const [state, setState] = useState('Fetching the speech model, once…')
  const [heard, setHeard] = useState('')
  const stopAll = useRef<() => void>(() => {})
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        await addonScript(fromNpm('vosk-browser@0.0.8', 'dist/vosk.js'))
        const Vosk = (window as unknown as { Vosk: Any }).Vosk
        const model = await Vosk.createModel(MODEL)
        if (gone) { model.terminate(); return }
        const microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
        const audio = new AudioContext()
        const recognizer = new model.KaldiRecognizer(audio.sampleRate, JSON.stringify(COMMANDS))
        recognizer.on('result', (message: Any) => {
          const said = String(message.result?.text ?? '').trim()
          if (!said || said === '[unk]') return
          setHeard(said)
          if (/^next/.test(said)) step(1)
          else if (/previous|back/.test(said)) step(-1)
          else if (said === 'full screen' || said === 'leave full screen') window.dispatchEvent(new Event('sidepage:focus'))
          else if (said === 'stop listening') onClose()
        })
        const source = audio.createMediaStreamSource(microphone)
        const node = audio.createScriptProcessor(4096, 1, 1)
        node.onaudioprocess = event => { try { recognizer.acceptWaveform(event.inputBuffer) } catch { /* between models */ } }
        source.connect(node); node.connect(audio.destination)
        stopAll.current = () => { node.disconnect(); source.disconnect(); microphone.getTracks().forEach(track => track.stop()); void audio.close(); model.terminate() }
        setState('Listening')
      } catch (error) {
        if (!gone) setState(/Permission|NotAllowed|NotFound/i.test(String(error)) ? 'The microphone could not be used.' : addonProblem(error))
      }
    })()
    return () => { gone = true; stopAll.current() }
  }, [onClose])
  return createPortal(
    <div className="voice-commands" role="status">
      <Mic size={16} aria-hidden className={state === 'Listening' ? 'listening' : ''} />
      <span>{state === 'Listening' ? (heard ? `Heard: “${heard}”` : 'Say “next page”, “previous page” or “full screen”') : state}</span>
      <button className="menu-x" aria-label="Stop voice commands" onClick={onClose}><X size={14} aria-hidden /></button>
    </div>,
    document.body,
  )
}
