import { runMedia } from './media'
import { saveFileAs } from './platform'
import { blank, pictureBytes } from './pictures'

// Photos one after another as a video with music under them, as Windows' Photos and Google Photos make a memory: each held a
// while, melting into the next. The steps of each change are drawn here; FFmpeg puts them together.
export type Show = { seconds: number; shape: '16:9' | '9:16' | '1:1'; melt: boolean; fill: boolean; title: string }
const SIZES = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [960, 960] } as const
const STEPS = 10, RATE = 25

// A picture set in the frame: filling it, or whole on a dark, blurred one of itself.
export function setIn(picture: HTMLCanvasElement, show: Show): HTMLCanvasElement {
  const [W, H] = SIZES[show.shape], out = blank(W, H, '#101114'), ctx = out.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const draw = (how: 'max' | 'min') => { const scale = Math[how](W / picture.width, H / picture.height), w = picture.width * scale, h = picture.height * scale; ctx.drawImage(picture, (W - w) / 2, (H - h) / 2, w, h) }
  if (!show.fill) {
    // Blurred by being made tiny and large again: every browser can, whether or not it has a blur.
    const tiny = blank(24, Math.max(2, Math.round(24 * H / W))), t = tiny.getContext('2d')!, scale = Math.max(tiny.width / picture.width, tiny.height / picture.height)
    t.drawImage(picture, (tiny.width - picture.width * scale) / 2, (tiny.height - picture.height * scale) / 2, picture.width * scale, picture.height * scale)
    ctx.drawImage(tiny, 0, 0, W, H)
    ctx.fillStyle = 'rgb(0 0 0 / 0.45)'; ctx.fillRect(0, 0, W, H)
  }
  draw(show.fill ? 'max' : 'min')
  return out
}
function titleCard(show: Show, behind: HTMLCanvasElement): HTMLCanvasElement {
  const out = setIn(behind, { ...show, fill: true }), ctx = out.getContext('2d')!, words = show.title.trim().split(/\s+/)
  ctx.fillStyle = 'rgb(0 0 0 / 0.55)'; ctx.fillRect(0, 0, out.width, out.height)
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (let size = out.width * 0.09; ; size *= 0.92) {
    ctx.font = `700 ${size}px system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`
    const lines: string[] = []; let now = ''
    for (const word of words) { const next = now ? `${now} ${word}` : word; if (now && ctx.measureText(next).width > out.width * 0.84) { lines.push(now); now = word } else now = next }
    lines.push(now)
    if (size > 14 && (lines.length * size * 1.2 > out.height * 0.7 || lines.some(line => ctx.measureText(line).width > out.width * 0.9))) continue
    lines.forEach((line, i) => ctx.fillText(line, out.width / 2, out.height / 2 + (i - (lines.length - 1) / 2) * size * 1.2))
    return out
  }
}
export const lengthOf = (count: number, show: Show) => (count + (show.title.trim() ? 1 : 0)) * show.seconds

export async function saveShow(name: string, pictures: HTMLCanvasElement[], music: File | null, show: Show, onStep: (step: string) => void): Promise<void> {
  const files: { name: string; bytes: Uint8Array }[] = [], list: string[] = [], put = async (canvas: HTMLCanvasElement, seconds: number) => { const file = `s${files.length}.jpg`; files.push({ name: file, bytes: await pictureBytes(canvas, 'jpeg', 0.9) }); list.push(`file '${file}'\nduration ${seconds.toFixed(3)}`); return file }
  const melting = show.melt ? STEPS / RATE : 0, count = pictures.length + (show.title.trim() ? 1 : 0)
  let before: HTMLCanvasElement | null = null
  for (let i = 0; i < count; i++) {
    onStep(`Drawing ${i + 1} of ${count}…`)
    const now = show.title.trim() ? i ? setIn(pictures[i - 1], show) : titleCard(show, pictures[0]) : setIn(pictures[i], show)
    if (before && show.melt) for (let s = 1; s <= STEPS; s++) { const mix = blank(now.width, now.height), ctx = mix.getContext('2d')!; ctx.drawImage(before, 0, 0); ctx.globalAlpha = s / (STEPS + 1); ctx.drawImage(now, 0, 0); await put(mix, 1 / RATE) }
    await put(now, show.seconds - (before ? melting : 0))
    before = now
  }
  // The list's last picture is said twice: without it FFmpeg gives the last one no time at all.
  list.push(`file 's${files.length - 1}.jpg'`)
  files.push({ name: 'show.txt', bytes: new TextEncoder().encode(list.join('\n')) })
  const long = count * show.seconds, fade = Math.min(2, long / 4)
  if (music) files.push({ name: 'music', bytes: new Uint8Array(await music.arrayBuffer()) })
  const [out] = await runMedia(files, ['-f', 'concat', '-safe', '0', '-i', 'show.txt', ...(music ? ['-stream_loop', '-1', '-i', 'music'] : []), '-map', '0:v:0', ...(music ? ['-map', '1:a:0', '-af', `afade=t=out:st=${(long - fade).toFixed(2)}:d=${fade}`, '-c:a', 'aac', '-b:a', '160k'] : []),
    '-vf', `fps=${RATE},format=yuv420p`, '-t', String(long), '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage', '-crf', '22', '-movflags', '+faststart', 'out.mp4'], onStep, long)
  await saveFileAs(`${show.title.trim().replace(/[\\/:*?"<>|]/g, ' ') || name} (video).mp4`, out.bytes)
}
