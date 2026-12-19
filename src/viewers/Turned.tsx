import { Suspense, useEffect, useState, type ComponentType } from 'react'
import { plainProblem } from '../lib/problems'
import { Frame } from './MoreViews'

// A file turned into a kind Sidepage already shows (lib/turn.ts), then given to that kind's own viewer. The tab, its notes and
// its place keep the file's own name.
type Viewer = ComponentType<{ file: File; page?: string }>
export default function TurnedView({ file, page }: { file: File; page?: string }) {
  const [shown, setShown] = useState<{ file: File; View: Viewer } | null>(null)
  const [state, setState] = useState('Opening…')
  useEffect(() => {
    let gone = false
    setShown(null)
    setState('Opening…')
    void (async () => {
      const [{ turn }, { viewerOrAny }] = await Promise.all([import('../lib/turn'), import('./registry')])
      const made = await turn(file)
      if (!gone) { setShown({ file: made, View: viewerOrAny(made.name) as Viewer }); setState('') }
    })().catch(error => { if (!gone) setState(`This file could not be opened. ${plainProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  return shown ? <Suspense fallback={null}><shown.View file={shown.file} page={page} /></Suspense> : <Frame state={state}><span /></Frame>
}
