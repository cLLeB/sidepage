import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type Ask = { id: number; kind: 'microphone' | 'camera' | 'location' | 'notifications' }
const WORDS: Record<Ask['kind'], string> = {
  microphone: 'Sidepage would like to use the microphone',
  camera: 'Sidepage would like to use the camera',
  location: 'Sidepage would like to know where you are',
  notifications: 'Sidepage would like to show notifications',
}

// In Sidepage for Windows, what needs a person's leave is asked for by Sidepage itself. The web view's own question names
// the app's inner address (http://tauri.localhost), which tells nobody who is asking (src-tauri/src/asks.rs). "Allow" is
// remembered; a refusal is not, so that it can be asked again.
export function Asks() {
  const [asks, setAsks] = useState<Ask[]>([])
  useEffect(() => {
    let gone = false, stop = () => {}
    void import('@tauri-apps/api/event').then(({ listen }) => listen<Ask>('ask-leave', e => setAsks(list => [...list, e.payload]))).then(off => { if (gone) off(); else stop = off })
    return () => { gone = true; stop() }
  }, [])
  const ask = asks[0]
  if (!ask) return null
  const answer = (allow: boolean) => {
    setAsks(list => list.filter(a => a.id !== ask.id))
    void import('@tauri-apps/api/core').then(({ invoke }) => invoke('leave_answer', { id: ask.id, allow }))
  }
  return createPortal(
    <div className="palette-shade asks" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') answer(false) }}>
      <div key={ask.id} className="palette asks-sheet" role="alertdialog" aria-label={WORDS[ask.kind]}>
        <b>{WORDS[ask.kind]}</b>
        <div className="asks-go"><button className="soft" onClick={() => answer(false)}>Don’t allow</button><button className="primary" autoFocus onClick={() => answer(true)}>Allow</button></div>
      </div>
    </div>, document.body)
}
