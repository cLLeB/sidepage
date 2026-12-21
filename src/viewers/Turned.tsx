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
  return shown ? <Suspense fallback={<Frame state="Opening…"><span /></Frame>}><shown.View file={shown.file} page={page} /></Suspense> : <Frame state={state}><span /></Frame>
}

// An .amf file is a shape for 3D printing (Additive Manufacturing Format) or a music module (Asylum, DSMI): which one is
// read from its first bytes, then it goes to that kind's viewer under its own name.
export function AmfView({ file, page }: { file: File; page?: string }) {
  const [View, setView] = useState<{ file: File; View: Viewer } | null>(null)
  useEffect(() => {
    let gone = false
    void (async () => {
      const head = new TextDecoder('latin1').decode(await file.slice(0, 32).arrayBuffer())
      const music = head.startsWith('ASYLUM Music Format') || (/^AMF[\x08-\x0e]/.test(head))
      const { viewerOrAny } = await import('./registry')
      const shown = music ? new File([file], file.name.replace(/\.amf$/i, '.it')) : file
      if (!gone) setView({ file: shown, View: viewerOrAny(music ? 'song.it' : 'shape.stl') as Viewer })
    })()
    return () => { gone = true }
  }, [file])
  return View ? <Suspense fallback={<Frame state="Opening…"><span /></Frame>}><View.View file={View.file} page={page} /></Suspense> : <Frame state="Opening…"><span /></Frame>
}

// A .gbr file is a layer of a circuit board (Gerber) or a GIMP brush: a brush is drawn here as a picture, its grey
// brushes in black on the shades they leave.
export function GbrView({ file, page }: { file: File; page?: string }) {
  const [View, setView] = useState<{ file: File; View: Viewer } | null>(null)
  const [state, setState] = useState('Opening…')
  useEffect(() => {
    let gone = false
    void (async () => {
      const { viewerOrAny } = await import('./registry')
      const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer)
      const brush = bytes.length > 28 && new TextDecoder('latin1').decode(bytes.subarray(20, 24)) === 'GIMP'
      if (!brush) { if (!gone) setView({ file, View: viewerOrAny('board.gtl') as Viewer }); return }
      const at = view.getUint32(0), width = view.getUint32(8), height = view.getUint32(12), depth = view.getUint32(16)
      if (!width || !height || ![1, 4].includes(depth) || at + width * height * depth > bytes.length) throw new Error('This brush is damaged.')
      const rgba = new Uint8ClampedArray(width * height * 4)
      for (let i = 0; i < width * height; i++) {
        if (depth === 1) { rgba[i * 4 + 3] = bytes[at + i] } else rgba.set(bytes.subarray(at + i * 4, at + i * 4 + 4), i * 4)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      canvas.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0)
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('This brush could not be drawn.')), 'image/png'))
      if (!gone) setView({ file: new File([png], file.name.replace(/\.gbr$/i, '.png'), { type: 'image/png' }), View: viewerOrAny('brush.png') as Viewer })
    })().catch(error => { if (!gone) setState(`This file could not be opened. ${plainProblem(error)}`) })
    return () => { gone = true }
  }, [file])
  return View ? <Suspense fallback={<Frame state="Opening…"><span /></Frame>}><View.View file={View.file} page={page} /></Suspense> : <Frame state={state}><span /></Frame>
}
