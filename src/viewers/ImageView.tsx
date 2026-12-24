import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { usePinchZoom } from '../lib/pinch'
import { Info, Eraser, ImagePlus, RotateCw, ScanText, SquareDashed, QrCode, ZoomIn, ZoomOut, SlidersHorizontal, FlipHorizontal2, FlipVertical2, Copy, Download, Crop, PenTool , WandSparkles, Contrast , Shapes, SwatchBook } from 'lucide-react'
import { PictureCardMaker, addPictureCards } from '../notes/PictureCards'
import { readText } from '../lib/ocr'
import { Menu, Tool } from '../ui'
import { WithAside, useAsideOpen } from './Aside'
import { PhotoInfoAside } from './PhotoInfo'
import { ColourTool, useColourPick } from './ColourPick'
import PaletteSheet from '../notes/PaletteSheet'
import { CodesFound } from './Codes'
import type { Code } from '../lib/codes'
import { baseName, saveFileAs, sendClip, sendQuote } from '../lib/platform'
import { iconBytes, openPicture, pictureBytes, toSize, underWeight } from '../lib/pictures'
import { autoTone, sharpen, tiltClip, tilted } from '../lib/pictureTone'

// A single picture (JPG, PNG, GIF, WebP, …), shown to fit the panel. Tap it to see it at full size and scroll.
// extra: a tool a viewer that shows its pictures here adds to the bar (developing a camera RAW file, say).
const PLAIN = { light: 100, contrast: 100, colour: 100, crisp: 0, tilt: 0 }
const PictureMarkup = lazy(() => import('./PictureMarkup'))
// original: the file as it came (an iPhone photo, a camera's RAW) when what is shown was made from it, for its Info.
export default function ImageView({ file, extra, original }: { file: File; extra?: React.ReactNode; original?: File }) {
  // A picture marked up becomes the picture shown: crop, adjust and save then work on it, marks and all.
  const [edited, setEdited] = useState<File | null>(null)
  useEffect(() => setEdited(null), [file])
  return <PicturePane key={edited ? edited.lastModified : 'first'} file={edited ?? file} original={original ?? file} extra={extra} onEdited={setEdited} />
}
function PicturePane({ file, original, extra, onEdited }: { file: File; original: File; extra?: React.ReactNode; onEdited(next: File): void }) {
  const [info, setInfo] = useAsideOpen('photo-info', false)
  const colour = useColourPick()
  const [marking, setMarking] = useState<HTMLCanvasElement | null>(null)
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

  // QR codes and barcodes in the picture (lib/codes.ts), as Google Lens reads them.
  const [codes, setCodes] = useState<Code[] | null>(null)
  const findCodes = async () => {
    setBusy('Looking for codes…')
    try {
      const found = await (await import('../lib/codes')).readCodes(await drawn(3000, '#fff'))
      setCodes(found.length ? found : null)
      setBusy(found.length ? '' : 'No QR code or barcode found in this picture')
    } catch (error) { setBusy((await import('../lib/problems')).plainProblem(error)) }
    setTimeout(() => setBusy(''), 6000)
  }

  useEffect(() => {
    // A file opened from the disk comes with no type, and an SVG is only drawn as a picture when it says what it is
    // (other pictures are known by their first bytes).
    let made = '', gone = false
    void (async () => {
      // An .svgz is an SVG squeezed with gzip: unpacked before it is drawn.
      const source = /\.svgz$/i.test(file.name) ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : file
      if (gone) return
      made = URL.createObjectURL(!file.type && /\.svgz?$/i.test(file.name) ? new Blob([source], { type: 'image/svg+xml' }) : source)
      setUrl(made)
      // The library shows the picture itself, once it has been opened: a small copy kept as its cover.
      void import('../lib/reading').then(async ({ coverOf, saveCover }) => { if (!(await coverOf(file.name))) await saveCover(file.name, source) })
    })()
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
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
  // A photo app's everyday changes: mirrored, flipped, lighter or darker, more or less contrast and colour. They are
  // drawn over the picture as it is shown, and put into it when it is saved, copied or sent to the notes.
  const [flip, setFlip] = useState({ x: false, y: false })
  const [tone, setTone] = useState(PLAIN)
  const setTo = (key: keyof typeof PLAIN) => (e: React.ChangeEvent<HTMLInputElement>) => setTone({ ...tone, [key]: +e.target.value })
  const [size, setSize] = useState('')
  const [shape, setShape] = useState({ w: 1, h: 1 })
  const crispId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const filter = tone.light === 100 && tone.contrast === 100 && tone.colour === 100 ? '' : `brightness(${tone.light}%) contrast(${tone.contrast}%) saturate(${tone.colour}%)`
  const crisp = tone.crisp > 0 ? ` url(#${crispId})` : ''
  const shownAs = [turn && `rotate(${turn}deg)`, flip.x && 'scaleX(-1)', flip.y && 'scaleY(-1)'].filter(Boolean).join(' ') || undefined
  useEffect(() => { void createImageBitmap(file).then(p => { setSize(`${p.width} × ${p.height}`); setShape({ w: p.width, h: p.height }); p.close() }).catch(() => {}) }, [file])
  // The picture as it is shown (turned, flipped, toned), as a canvas.
  // Cropped, as a photo app crops: a box dragged over the picture, kept as fractions of it.
  const [crop, setCrop] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [cropping, setCropping] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const startCrop = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = (ev: { clientX: number; clientY: number }) => ({ x: Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height)) })
    const from = at(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => { const to = at(ev); setCropping({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(to.x - from.x), h: Math.abs(to.y - from.y) }) }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const drawn = async (most = Infinity, background = '') => {
    const whole = await createImageBitmap(file)
    let picture: ImageBitmap | HTMLCanvasElement = crop ? await createImageBitmap(whole, Math.round(crop.x * whole.width), Math.round(crop.y * whole.height), Math.max(1, Math.round(crop.w * whole.width)), Math.max(1, Math.round(crop.h * whole.height))) : whole
    const sideways = turn % 180 !== 0
    const scale = Math.min(1, most / Math.max(picture.width, picture.height))
    const sheet = document.createElement('canvas')
    sheet.width = (sideways ? picture.height : picture.width) * scale
    sheet.height = (sideways ? picture.width : picture.height) * scale
    const ctx = sheet.getContext('2d')!
    if (tone.tilt) picture = tilted(picture, tone.tilt * (flip.x !== flip.y ? -1 : 1))
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, sheet.width, sheet.height) }
    ctx.translate(sheet.width / 2, sheet.height / 2)
    ctx.rotate((turn * Math.PI) / 180)
    ctx.scale(flip.x ? -1 : 1, flip.y ? -1 : 1)
    if (filter) ctx.filter = filter
    ctx.drawImage(picture, (-picture.width * scale) / 2, (-picture.height * scale) / 2, picture.width * scale, picture.height * scale)
    sharpen(sheet, tone.crisp)
    return sheet
  }
  // Sent to the notes like a clip from a page.
  const intoNotes = async () => {
    const sheet = await drawn(1600, '#fff')
    sendClip({ image: sheet.toDataURL('image/jpeg', 0.9), source: baseName(file.name), book: file.name, place: 'page=1' })
  }
  // The size it is saved at, when a form asks for one: across, down (either alone keeps its shape), and the most it may weigh.
  const [wanted, setWanted] = useState({ w: '', h: '', kb: '' })
  const saveAs = async (type: 'png' | 'jpeg' | 'webp' | 'ico') => {
    try {
      const whole = await drawn(Infinity, type === 'jpeg' ? '#fff' : ''), w = Math.min(20000, Number(wanted.w) || 0), h = Math.min(20000, Number(wanted.h) || 0)
      const sheet = w || h ? toSize(whole, w || whole.width * h / whole.height, h || whole.height * w / whole.width) : whole
      const most = Number(wanted.kb) * 1024
      const bytes = type === 'ico' ? await iconBytes(sheet) : most > 0 && type !== 'png' ? await underWeight(sheet, type, most, !w && !h) : await pictureBytes(sheet, type)
      await saveFileAs(`${baseName(file.name)}.${type === 'jpeg' ? 'jpg' : type}`, bytes)
    } catch (error) { setBusy((await import('../lib/problems')).plainProblem(error)); setTimeout(() => setBusy(''), 6000) }
  }
  // The picture drawn again in shapes, or an SVG without its editor's leftovers (lib/pictureSvg.ts).
  const vector = /\.svgz?$/i.test(file.name)
  const saveSvg = async (colours: number) => {
    setBusy(vector ? 'Making it lighter…' : 'Drawing it again in shapes…')
    try {
      const { lighterSvg, traceSvg } = await import('../lib/pictureSvg')
      if (vector) {
        const text = await (/\.svgz$/i.test(file.name) ? new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : file.text()), out = new TextEncoder().encode(await lighterSvg(text)), was = new TextEncoder().encode(text).length
        if (out.length >= was) setBusy('This SVG is already as light as it can be.')
        else { await saveFileAs(`${baseName(file.name)} (lighter).svg`, out); setBusy(`Saved a copy ${Math.round((1 - out.length / was) * 100)}% smaller.`) }
      } else { await saveFileAs(`${baseName(file.name)}.svg`, new TextEncoder().encode(await traceSvg(await drawn(1600, colours === 2 ? '#fff' : ''), colours))); setBusy('Saved.') }
    } catch (error) { setBusy((await import('../lib/problems')).plainProblem(error)) }
    setTimeout(() => setBusy(''), 5000)
  }
  const copyPicture = async () => {
    const sheet = await drawn()
    const blob = await new Promise<Blob>(resolve => sheet.toBlob(b => resolve(b!), 'image/png'))
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); setBusy('Copied: paste it anywhere'); } catch { setBusy('This device would not take a picture to paste') }
    setTimeout(() => setBusy(''), 3000)
  }
  const [palette, setPalette] = useState(false)
  // Light and contrast found from the picture, as a phone's Auto button does it.
  const auto = async () => { const plain = await openPicture(file, 400); setTone({ ...tone, ...autoTone(plain) }) }
  const tilt = tone.tilt ? tiltClip(shape.w, shape.h, crop ?? { x: 0, y: 0, w: 1, h: 1 }, tone.tilt * (flip.x !== flip.y ? -1 : 1)) : null
  const changed = !!filter || tone.crisp > 0 || tone.tilt !== 0 || flip.x || flip.y || turn !== 0 || !!crop

  if (marking) return <Suspense fallback={null}><PictureMarkup picture={marking} onDone={blob => { setMarking(null); if (blob) onEdited(new File([blob], file.name, { type: 'image/png', lastModified: Date.now() })) }} /></Suspense>
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <Tool icon={full ? ZoomOut : ZoomIn} label={full ? 'Fit to the panel' : 'Full size'} onClick={() => setFull(!full)} />
        <Tool icon={RotateCw} label="Turn" hint="Turn the picture a quarter" onClick={() => setTurn((turn + 90) % 360)} />
        {extra}
        <Tool icon={PenTool} label="Mark up" hint="Draw, highlight, point, box, write on it, or blur a part" onClick={() => void drawn().then(setMarking)} />
        <Menu icon={SlidersHorizontal} label="Adjust and save" hint="Crop, straighten, light, colour and sharpness; save as PNG, JPEG or WebP; copy" on={changed}>
          <div className="picture-menu">
            <button onClick={() => { setTurn(0); setFlip({ x: false, y: false }); setCropping(crop ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }); setCrop(null) }}><Crop size={16} />Crop</button>
            <div className="picture-menu-row">
              <button className={flip.x ? 'stay on' : 'stay'} onClick={() => setFlip({ ...flip, x: !flip.x })}><FlipHorizontal2 size={16} />Mirror</button>
              <button className={flip.y ? 'stay on' : 'stay'} onClick={() => setFlip({ ...flip, y: !flip.y })}><FlipVertical2 size={16} />Flip</button>
            </div>
            <button className="stay" onClick={() => void auto()}><WandSparkles size={16} />Light and contrast by itself</button>
            {(['light', 'contrast', 'colour'] as const).map(key => <label key={key} className="picture-slider"><span>{key === 'light' ? 'Light' : key === 'contrast' ? 'Contrast' : 'Colour'}</span>
              <input type="range" min={0} max={200} value={tone[key]} onChange={e => setTone({ ...tone, [key]: +e.target.value })} /><small>{tone[key] - 100 > 0 ? '+' : ''}{tone[key] - 100}</small></label>)}
            <label className="picture-slider"><span>Sharpen</span><input type="range" min={0} max={100} value={tone.crisp} onChange={setTo('crisp')} /><small>{tone.crisp}</small></label>
            <label className="picture-slider"><span>Straighten</span><input type="range" min={-15} max={15} step={0.5} value={tone.tilt} onChange={setTo('tilt')} /><small>{tone.tilt}°</small></label>
            <button className={tone.colour === 0 ? 'stay on' : 'stay'} onClick={() => setTone({ ...tone, colour: tone.colour === 0 ? 100 : 0 })}><Contrast size={16} />Black and white</button>
            {changed && <button className="stay picture-reset" onClick={() => { setTone(PLAIN); setFlip({ x: false, y: false }); setTurn(0); setCrop(null) }}>Back to the original</button>}
            <hr />
            <fieldset className="picture-size"><legend>Size when saved</legend>
              <input type="number" min={1} aria-label="Pixels across" placeholder={size.split(' × ')[0] || 'across'} value={wanted.w} onChange={e => setWanted({ ...wanted, w: e.target.value })} /><span aria-hidden>×</span>
              <input type="number" min={1} aria-label="Pixels down" placeholder={size.split(' × ')[1] || 'down'} value={wanted.h} onChange={e => setWanted({ ...wanted, h: e.target.value })} /><small>px</small>
              <input type="number" min={1} aria-label="No heavier than, in KB" title="No heavier than this, for a JPEG or WebP" placeholder="any" value={wanted.kb} onChange={e => setWanted({ ...wanted, kb: e.target.value })} /><small>KB</small>
            </fieldset>
            <div className="picture-saves" role="group" aria-label="Save as"><span><Download size={16} />Save as</span>
              <button onClick={() => void saveAs('png')}>PNG</button><button onClick={() => void saveAs('jpeg')}>JPEG</button><button onClick={() => void saveAs('webp')}>WebP</button>
              <button title="An icon for Windows or a website" onClick={() => void saveAs('ico')}>ICO</button>
            </div>
            {vector ? <button onClick={() => void saveSvg(0)}><Shapes size={16} />Save a lighter SVG</button> : <div className="picture-saves" role="group" aria-label="Redraw as an SVG"><span><Shapes size={16} />Redraw as an SVG</span>
              <button title="A logo or a drawing in shapes, sharp at any size" onClick={() => void saveSvg(12)}>In colour</button>
              <button title="A signature, a stamp or ink on paper" onClick={() => void saveSvg(2)}>One colour</button>
            </div>}
            <button onClick={() => void copyPicture()}><Copy size={16} />Copy the picture</button>
            <button onClick={() => setPalette(true)}><SwatchBook size={16} />The colours of it</button>
            <p className="menu-note">{size}{size ? ' · ' : ''}{(file.size / 1024 < 1024 ? `${Math.round(file.size / 1024)} KB` : `${(file.size / 1048576).toFixed(1)} MB`)}</p>
          </div>
        </Menu>
        {(busy || colour.said || colour.aiming) && <span className="viewer-pos">{busy || colour.said || 'Click a spot on the picture'}</span>}
        {palette && <PaletteSheet given={file} onClose={() => setPalette(false)} />}
        <span className="spacer" />
        <ColourTool pick={colour} />
        <Tool icon={SquareDashed} label="Picture cards" hint="Cover the labels on this picture: each one becomes a flashcard" on={carding} onClick={() => setCarding(true)} />
        <Tool icon={ScanText} label="Read text" hint="Put the words in this picture into your notes" onClick={() => void words()} />
        <Tool icon={QrCode} label="Read codes" hint="What a QR code or a barcode in this picture says" onClick={() => void findCodes()} />
        <Tool icon={Eraser} label="Remove background" hint="Take the background away, on this device (ISNet)" onClick={() => void removeBackground()} />
        <Tool icon={ImagePlus} label="Put in my notes" hint="Add this picture to the notes beside it" onClick={() => void intoNotes()} />
        <Tool icon={Info} label="Info" hint="When, with what camera and where it was taken; a copy without any of it to share" on={info} onClick={() => setInfo(!info)} />
      </div>
      {tone.crisp > 0 && <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden><filter id={crispId} colorInterpolationFilters="sRGB"><feGaussianBlur stdDeviation="0.9" result="soft" /><feComposite in="SourceGraphic" in2="soft" operator="arithmetic" k1="0" k2={1 + tone.crisp / 100 * 1.4} k3={-tone.crisp / 100 * 1.4} k4="0" /></filter></svg>}
      <div className="viewer-body"><WithAside>
      <div ref={zoomBody} className={full ? 'aside-main image-host full' : 'aside-main image-host'}>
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
        </div> : url && (cropping ? <span className="crop-wrap">
          <img src={url} alt={file.name} style={{ filter: filter || undefined }} draggable={false} />
          <div className="crop-layer" onPointerDown={startCrop}>
            <div className="crop-box" style={{ left: `${cropping.x * 100}%`, top: `${cropping.y * 100}%`, width: `${cropping.w * 100}%`, height: `${cropping.h * 100}%` }} />
          </div>
          <span className="crop-actions">
            <button className="soft" onClick={() => setCropping(null)}>Cancel</button>
            <button className="primary" disabled={cropping.w < 0.02 || cropping.h < 0.02} onClick={() => { setCrop(cropping); setCropping(null) }}>Crop</button>
          </span>
        </span> : <img src={url} alt={file.name} onClick={e => { if (!colour.pickAt(e)) setFull(!full) }} style={{ transform: tilt ? `${shownAs ?? ''} rotate(${tone.tilt * (flip.x !== flip.y ? -1 : 1)}deg) scale(${tilt.scale})` : shownAs, transformOrigin: tilt?.transformOrigin, filter: (filter + crisp).trim() || undefined, clipPath: tilt ? tilt.clipPath : crop ? `inset(${crop.y * 100}% ${(1 - crop.x - crop.w) * 100}% ${(1 - crop.y - crop.h) * 100}% ${crop.x * 100}%)` : undefined, cursor: colour.aiming ? 'crosshair' : undefined }} />)}
      </div>
      {codes && <CodesFound codes={codes} source={baseName(file.name)} onClose={() => setCodes(null)} />}
      <PhotoInfoAside file={original} open={info} onClose={() => setInfo(false)} />
      </WithAside></div>
    </div>
  )
}
