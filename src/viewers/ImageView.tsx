import { useEffect, useRef, useState } from 'react'
import { usePinchZoom } from '../lib/pinch'
import { Eraser, ImagePlus, RotateCw, ScanText, SquareDashed, ZoomIn, ZoomOut } from 'lucide-react'
import { PictureCardMaker, addPictureCards } from '../notes/PictureCards'
import { readText } from '../lib/ocr'
import { Tool } from '../ui'
import { baseName, saveFileAs, sendClip, sendQuote } from '../lib/platform'

// A single picture (JPG, PNG, GIF, WebP, …), shown to fit the panel. Tap it to see it at full size and scroll.
export default function ImageView({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  const zoomBody = useRef<HTMLDivElement>(null)
  usePinchZoom(zoomBody, url)
  const [full, setFull] = useState(false)
  const [turn, setTurn] = useState(0)
  const [busy, setBusy] = useState('')
  const [carding, setCarding] = useState(false)
  const words = async () => {
    setBusy('Reading the text…')
    try {
      const text = await readText(file, share => setBusy(`Reading the text… ${Math.round(share * 100)}%`))
      if (text) sendQuote({ text, source: baseName(file.name) })
      setBusy(text ? '' : 'No words found in this picture')
    } catch {
      setBusy('The text reader could not be fetched. It needs the internet the first time.')
    }
    setTimeout(() => setBusy(''), 6000)
  }

  useEffect(() => {
    const made = URL.createObjectURL(file)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])

  // The picture with its background taken away (ISNet, run on this device), to keep as a PNG or put in the notes.
  const [cutOut, setCutOut] = useState('')
  const removeBackground = async () => {
    setBusy('Taking the background away…')
    try {
      const { hfPipeline } = await import('../lib/addons')
      const remover = await hfPipeline<(input: string) => Promise<unknown>>('background-removal', 'onnx-community/ISNet-ONNX', step => setBusy(step))
      setBusy('Taking the background away…')
      const answer = await remover(url)
      const image = (Array.isArray(answer) ? answer[0] : answer) as { toCanvas(): HTMLCanvasElement | OffscreenCanvas }
      const canvas = image.toCanvas()
      const png = canvas instanceof HTMLCanvasElement ? canvas.toDataURL('image/png') : URL.createObjectURL(await canvas.convertToBlob({ type: 'image/png' }))
      setCutOut(png)
      setBusy('')
    } catch (error) {
      const { addonProblem } = await import('../lib/addons')
      setBusy(addonProblem(error)); setTimeout(() => setBusy(''), 6000)
    }
  }
  const saveCutOut = async () => {
    const bytes = new Uint8Array(await (await fetch(cutOut)).arrayBuffer())
    await saveFileAs(`${baseName(file.name)} (no background).png`, bytes)
  }
  // The picture as it is shown (turned or not), sent to the notes like a clip from a page.
  const intoNotes = async () => {
    const picture = await createImageBitmap(file)
    const sideways = turn % 180 !== 0
    const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height))
    const sheet = document.createElement('canvas')
    sheet.width = (sideways ? picture.height : picture.width) * scale
    sheet.height = (sideways ? picture.width : picture.height) * scale
    const ctx = sheet.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.translate(sheet.width / 2, sheet.height / 2)
    ctx.rotate((turn * Math.PI) / 180)
    ctx.drawImage(picture, (-picture.width * scale) / 2, (-picture.height * scale) / 2, picture.width * scale, picture.height * scale)
    sendClip({ image: sheet.toDataURL('image/jpeg', 0.9), source: baseName(file.name), book: file.name, place: 'page=1' })
  }

  return (
    <div className="viewer">
      <div className="viewer-bar">
        <Tool icon={full ? ZoomOut : ZoomIn} label={full ? 'Fit to the panel' : 'Full size'} onClick={() => setFull(!full)} />
        <Tool icon={RotateCw} label="Turn" hint="Turn the picture a quarter" onClick={() => setTurn((turn + 90) % 360)} />
        {busy && <span className="viewer-pos">{busy}</span>}
        <span className="spacer" />
        <Tool icon={SquareDashed} label="Picture cards" hint="Cover the labels on this picture: each one becomes a flashcard" on={carding} onClick={() => setCarding(true)} />
        <Tool icon={ScanText} label="Read text" hint="Put the words in this picture into your notes" onClick={() => void words()} />
        <Tool icon={Eraser} label="Remove background" hint="Take the background away, on this device (ISNet)" onClick={() => void removeBackground()} />
        <Tool icon={ImagePlus} label="Put in my notes" hint="Add this picture to the notes beside it" onClick={() => void intoNotes()} />
      </div>
      <div ref={zoomBody} className={full ? 'viewer-body image-host full' : 'viewer-body image-host'}>
        {carding && url && (
          <PictureCardMaker
            image={url}
            onCancel={() => setCarding(false)}
            onSave={boxes => {
              setCarding(false)
              void addPictureCards(baseName(file.name), file, { source: baseName(file.name), boxes })
              setBusy(`${boxes.length} picture card${boxes.length === 1 ? '' : 's'} made: they come up in Review`)
              setTimeout(() => setBusy(''), 5000)
            }}
          />
        )}
        {cutOut ? <div className="cut-out">
          <img src={cutOut} alt={`${file.name} without its background`} />
          <div className="device-ai-row">
            <button className="soft" onClick={() => setCutOut('')}>Back to the picture</button>
            <button className="soft" onClick={() => void saveCutOut()}>Keep as a PNG</button>
            <button className="primary" onClick={() => sendClip({ image: cutOut, source: baseName(file.name), book: file.name, place: 'page=1' })}>Put in my notes</button>
          </div>
        </div> : url && <img src={url} alt={file.name} style={{ transform: turn ? `rotate(${turn}deg)` : undefined }} onClick={() => setFull(!full)} />}
      </div>
    </div>
  )
}
