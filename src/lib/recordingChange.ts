import type { Job } from './media'
import { baseName, extensionOf } from './platform'

// A recording changed as Audacity, HandBrake and a phone's editor change it: louder, faster (its voice kept at its pitch),
// turned, trimmed to another shape, muted, or faded in and out; its subtitles put into it; what a player shows of it (title, artist, cover) written.
export type Change = { loud: number; speed: number; key: number; turn: '' | 'right' | 'left' | 'half' | 'mirror'; mute: boolean; fadeIn: number; fadeOut: number; voice: boolean; hiss: '' | 'some' | 'strong'; shape: '' | '9:16' | '4:5' | '1:1' | '16:9'; whole: boolean }
export const UNCHANGED: Change = { loud: 1, speed: 1, key: 0, turn: '', mute: false, fadeIn: 0, fadeOut: 0, voice: true, hiss: '', shape: '', whole: false }
export const isChanged = (change: Change) => JSON.stringify({ ...change, whole: false }) !== JSON.stringify(UNCHANGED)

// The stretch cut as it is read, not as it is written: at twice the speed it comes out half as long.
const cutFirst = (s: string[]) => { const t = s.indexOf('-t'), i = s.indexOf('-i'); if (t < i) return s; const limit = s.slice(t, t + 2), rest = [...s.slice(0, t), ...s.slice(t + 2)]; rest.splice(rest.indexOf('-i'), 0, ...limit); return rest }
const TURNS = { right: 'transpose=1', left: 'transpose=2', half: 'hflip,vflip', mirror: 'hflip' }
// A video in the shape of a phone, a square or a television: what stands out trimmed evenly, or the whole picture kept on
// a blurred one of itself, as Instagram and CapCut do it. No larger than the video was, or than a phone shows.
function shaped(shape: string, whole: boolean, [w, h]: [number, number]): string {
  const [a, b] = shape.split(':').map(Number)
  if (!whole) return `crop='min(iw,ih*${a}/${b})':'min(ih,iw*${b}/${a})'`
  const width = Math.max(w, h * a / b), most = Math.min(1920, Math.max(1280, w, h)), scale = Math.min(1, most / Math.max(width, width * b / a)), even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
  const W = even(width * scale), H = even(width * scale * b / a), small = `${even(W / 8)}:${even(H / 8)}`
  return `split[back][front];[back]scale=${small}:force_original_aspect_ratio=increase,crop=${small},boxblur=5:2,scale=${W}:${H},eq=brightness=-0.06[ground];[front]scale=${W}:${H}:force_original_aspect_ratio=decrease[whole];[ground][whole]overlay=(W-w)/2:(H-h)/2,setsar=1`
}
export function changeJob(video: boolean, change: Change, seconds: number, size: [number, number] = [1280, 720]): Job {
  const length = seconds / change.speed, fades = (kind: 'fade' | 'afade') => [...(change.fadeIn ? [`${kind}=t=in:st=0:d=${change.fadeIn}`] : []), ...(change.fadeOut && length > change.fadeOut ? [`${kind}=t=out:st=${(length - change.fadeOut).toFixed(2)}:d=${change.fadeOut}`] : [])]
  // Hiss is taken out before anything else, so that making it louder does not make the hiss louder too; the rumble of
  // wind, desks and fans goes with it.
  const clean = change.hiss ? [`highpass=f=${change.hiss === 'strong' ? 90 : 60}`, `afftdn=nr=${change.hiss === 'strong' ? 30 : 14}:nf=${change.hiss === 'strong' ? -30 : -40}:tn=1`] : []
  // The key moved by half steps: played faster or slower, then brought back to its own length.
  const step = 2 ** (change.key / 12), key = change.key ? ['aresample=48000', `asetrate=${Math.round(48000 * step)}`, 'aresample=48000'] : [], tempo = change.speed / (change.key ? step : 1)
  // Without the singer: whoever stands in the middle is in both sides alike, and goes when one is taken from the other. The
  // low notes, which stand there too, are kept.
  const alone = change.voice ? [] : ['aformat=channel_layouts=stereo,asplit[low][all];[low]lowpass=f=130,lowpass=f=130[low];[all]pan=stereo|c0=c0-c1|c1=c0-c1,highpass=f=130[side];[low][side]amix=inputs=2:normalize=0,alimiter=limit=0.97:level=0']
  const sound = [...clean, ...alone, ...key, ...(Math.abs(tempo - 1) > 1e-6 ? tempo < 0.5 ? ['atempo=0.5', `atempo=${(tempo / 0.5).toFixed(5)}`] : [`atempo=${tempo.toFixed(5)}`] : []), ...(change.loud !== 1 ? [`volume=${change.loud}`, ...(change.loud > 1 ? ['alimiter=limit=0.97:level=0'] : [])] : []), ...fades('afade')]
  const picture = [...(change.turn ? [TURNS[change.turn]] : []), ...(change.shape ? [shaped(change.shape, change.whole, change.turn === 'right' || change.turn === 'left' ? [size[1], size[0]] : size)] : []), ...(change.speed !== 1 ? [`setpts=PTS/${change.speed}`] : []), ...fades('fade')]
  const af = sound.length ? ['-af', sound.join(',')] : []
  if (!video) return { id: 'changed', name: '', ext: 'mp3', tag: 'changed', args: s => [...cutFirst(s), '-vn', ...af, '-codec:a', 'libmp3lame', '-q:a', '2'] }
  return { id: 'changed', name: '', ext: 'mp4', video: true, tag: 'changed', args: s => [...cutFirst(s), '-map', '0:v:0', ...(change.mute ? ['-an'] : ['-map', '0:a:0?', ...(af.length ? [...af, '-c:a', 'aac'] : ['-c:a', 'aac'])]),
    // Only made silent: its pictures are left just as they are.
    ...(picture.length ? ['-vf', `${picture.join(',')},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p'] : s.length > 2 ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']), '-movflags', '+faststart'] }
}

// Subtitles into the video itself: as a track that can be turned on and off, or drawn on the picture for good, for the apps
// that show no subtitles at all (WhatsApp, Instagram).
const FONT = 'https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io@noto-monthly-release-24.7.1/fonts/NotoSans/hinted/ttf/NotoSans-SemiBold.ttf'
export async function subtitleJob(vtt: string, drawn: boolean): Promise<Job> {
  const files = [{ name: 'subs.vtt', bytes: new TextEncoder().encode(vtt) }]
  if (!drawn) return { id: 'subtitled', name: '', ext: 'mp4', video: true, tag: 'subtitles', files, args: s => [...s, '-i', 'subs.vtt', '-map', '0:v:0', '-map', '0:a:0?', '-map', '1:0', ...(s.length > 2 ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21'] : ['-c:v', 'copy']), '-c:a', 'aac', '-c:s', 'mov_text', '-disposition:s:0', 'default', '-movflags', '+faststart'] }
  // The letters drawn are Noto Sans, which has those of Europe; another writing would come out as empty boxes.
  const words = vtt.replace(/^WEBVTT.*$/m, '')
  if (/[^\P{L}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u.test(words)) throw new Error('These subtitles are in a writing that cannot be drawn here. Save them as subtitles to turn on instead.')
  const answer = await fetch(FONT)
  if (!answer.ok) throw new Error('The letters could not be fetched. They need the internet the first time.')
  files.push({ name: 'NotoSans-SemiBold.ttf', bytes: new Uint8Array(await answer.arrayBuffer()) as Uint8Array<ArrayBuffer> })
  return { id: 'subtitled', name: '', ext: 'mp4', video: true, tag: 'subtitles drawn on', files, args: s => [...s, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "subtitles=subs.vtt:fontsdir=/:force_style='FontName=Noto Sans SemiBold,FontSize=20,Outline=1.4,Shadow=0,MarginV=22'", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'] }
}

export type Tags = { title: string; artist: string; album: string; year: string; track: string; genre: string }
export const NO_TAGS: Tags = { title: '', artist: '', album: '', year: '', track: '', genre: '' }
export const canTag = (name: string) => ['mp3', 'm4a', 'm4b', 'flac', 'ogg', 'oga', 'opus'].includes(extensionOf(name))
export const canCover = (name: string) => ['mp3', 'm4a', 'm4b', 'flac'].includes(extensionOf(name))
// The sound itself is copied as it is: nothing of it is lost.
export function tagJob(name: string, tags: Tags, cover: Uint8Array | null): Job {
  const ext = extensionOf(name), said: Record<string, string> = { title: tags.title, artist: tags.artist, album: tags.album, date: tags.year, track: tags.track, genre: tags.genre }
  // An Ogg file keeps its words with the sound and not with the file.
  const where = ['ogg', 'oga', 'opus'].includes(ext) ? '-metadata:s:a:0' : '-metadata'
  return { id: 'tagged', name: '', ext, tag: 'named', files: cover ? [{ name: 'cover.jpg', bytes: cover }] : [], args: s => [...s, ...(cover ? ['-i', 'cover.jpg'] : []), '-map', '0:a', ...(cover ? ['-map', '1:v', '-disposition:v:0', 'attached_pic', '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)'] : canCover(name) ? ['-map', '0:v?'] : []), '-c', 'copy', '-map_metadata', '0',
    ...Object.entries(said).flatMap(([key, value]) => [where, `${key}=${value}`]), ...(ext === 'mp3' ? ['-id3v2_version', '3', '-write_id3v1', '1'] : []), ...(ext === 'm4b' ? ['-f', 'ipod'] : [])] }
}

// Moments of a video side by side on one picture, each with its time, as VLC's and Media Player Classic's thumbnail sheets.
export async function framesSheet(url: string, name: string, onStep: (done: number, total: number) => void): Promise<HTMLCanvasElement> {
  const video = document.createElement('video')
  Object.assign(video, { muted: true, preload: 'auto', src: url, playsInline: true })
  const once = (event: string) => new Promise<void>((done, fail) => { const timer = setTimeout(() => fail(new Error('This video could not be read frame by frame.')), 20000); video.addEventListener(event, () => { clearTimeout(timer); done() }, { once: true }); video.addEventListener('error', () => { clearTimeout(timer); fail(new Error('This video could not be read frame by frame.')) }, { once: true }) })
  await once('loadeddata')
  // A recording made live does not say how long it is until it is looked for at its end.
  if (!Number.isFinite(video.duration)) { const found = once('durationchange'); video.currentTime = 1e9; await found }
  const seconds = video.duration, tall = video.videoHeight > video.videoWidth, across = tall ? 6 : 4, count = seconds < 8 ? across * 2 : across * (tall ? 3 : 5)
  const w = Math.min(tall ? 260 : 400, video.videoWidth), h = Math.round(w * video.videoHeight / video.videoWidth), gap = 10, head = 56
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!
  canvas.width = across * (w + gap) + gap; canvas.height = head + Math.ceil(count / across) * (h + gap) + gap
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n, i) => i ? String(n).padStart(2, '0') : n).join(':').replace(/^0:/, '')
  ctx.fillStyle = '#17191c'; ctx.font = '600 20px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText(baseName(name), gap + 2, head / 2, canvas.width * 0.7)
  ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${clock(seconds)} · ${video.videoWidth} × ${video.videoHeight}`, canvas.width - gap - 2, head / 2)
  for (let i = 0; i < count; i++) {
    onStep(i + 1, count)
    const at = seconds * (i + 0.5) / count, ready = once('seeked')
    video.currentTime = at
    await ready
    const x = gap + i % across * (w + gap), y = head + Math.floor(i / across) * (h + gap)
    ctx.drawImage(video, x, y, w, h)
    const said = clock(at)
    ctx.font = '600 13px system-ui, sans-serif'
    const wide = ctx.measureText(said).width + 10
    ctx.fillStyle = 'rgb(0 0 0 / 0.65)'; ctx.fillRect(x + w - wide - 5, y + h - 25, wide, 20)
    ctx.fillStyle = '#ffffff'; ctx.fillText(said, x + w - 10, y + h - 14.5)
  }
  video.removeAttribute('src'); video.load()
  return canvas
}
