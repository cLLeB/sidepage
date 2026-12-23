import { baseName, extensionOf, saveFileAs } from './platform'

// Recordings changed as a media converter changes them (another format, the sound alone, a stretch cut out,
// smaller, a short clip as a GIF) by FFmpeg itself, compiled to WebAssembly (ffmpeg.wasm, MIT; its core GPL-2.0-or-
// later), on this device. The core (about 30 MB) is fetched the first time and kept by the web view.
const CORE = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm'

type Engine = import('@ffmpeg/ffmpeg').FFmpeg
let engine: Promise<Engine> | null = null
async function ffmpeg(onStep?: (step: string) => void): Promise<Engine> {
  engine ??= (async () => {
    onStep?.('Fetching the converter, once (about 30 MB)…')
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')])
    const made = new FFmpeg()
    await made.load({ coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, 'application/wasm') })
    return made
  })()
  engine.catch(() => { engine = null })
  return engine
}

// A job that broke FFmpeg itself (a damaged or unusual file can) leaves it unusable: it is let go, and a fresh one
// is started for the next job.
async function forget(error: unknown) {
  if (!/RuntimeError|memory|abort|unreachable/i.test(String((error as Error)?.message ?? error))) return
  const broken = engine
  engine = null
  try { (await broken)?.terminate() } catch { /* already gone */ }
}

// tag: words put after the file's name, so the copy says what was done to it.
export type Job = { id: string; name: string; ext: string; video?: boolean; tag?: string; args: (stretch: string[]) => string[] }
// What can be made, for sound and for video.
export const SOUND_JOBS: Job[] = [
  { id: 'mp3', name: 'MP3', ext: 'mp3', args: s => [...s, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2'] },
  { id: 'm4a', name: 'M4A (AAC)', ext: 'm4a', args: s => [...s, '-vn', '-c:a', 'aac', '-b:a', '160k'] },
  { id: 'wav', name: 'WAV', ext: 'wav', args: s => [...s, '-vn'] },
  { id: 'ogg', name: 'Ogg (Opus)', ext: 'ogg', args: s => [...s, '-vn', '-c:a', 'libopus', '-b:a', '128k'] },
  // What Audacity is most often opened for: a quiet or uneven recording made evenly loud (EBU R128, as podcasts and
  // streaming services set it), and long silences taken out of a lecture or a voice note.
  { id: 'even', name: 'Evenly loud (MP3)', ext: 'mp3', tag: 'evenly loud', args: s => [...s, '-vn', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-codec:a', 'libmp3lame', '-q:a', '2'] },
  { id: 'unsilenced', name: 'Without long silences (MP3)', ext: 'mp3', tag: 'without silences', args: s => [...s, '-vn', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.3:stop_periods=-1:stop_duration=1.2:stop_threshold=-45dB:stop_silence=0.4', '-codec:a', 'libmp3lame', '-q:a', '2'] },
]
export const VIDEO_JOBS: Job[] = [
  { id: 'mp4', name: 'MP4 (H.264)', ext: 'mp4', video: true, args: s => [...s, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart'] },
  { id: 'small', name: 'Smaller MP4 (720p)', ext: 'mp4', video: true, args: s => [...s, '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'] },
  { id: 'webm', name: 'WebM', ext: 'webm', video: true, args: s => [...s, '-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis'] },
  { id: 'gif', name: 'Animated GIF', ext: 'gif', video: true, args: s => [...s, '-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0'] },
  { id: 'sound', name: 'The sound alone (MP3)', ext: 'mp3', args: s => [...s, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2'] },
  { id: 'even-video', name: 'Evenly loud (MP4)', ext: 'mp4', video: true, tag: 'evenly loud', args: s => [...s, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-movflags', '+faststart'] },
]

// The recording made again as asked; a stretch (from, to in seconds) if given.
export async function convert(source: Blob, name: string, job: Job, stretch: { from?: number; to?: number }, onStep: (step: string) => void) {
  const made = await ffmpeg(onStep)
  const input = `in.${extensionOf(name) || 'bin'}`, output = `out.${job.ext}`
  onStep('Reading the recording…')
  await made.writeFile(input, new Uint8Array(await source.arrayBuffer()))
  const cut = [...(stretch.from !== undefined ? ['-ss', String(stretch.from)] : []), '-i', input, ...(stretch.to !== undefined ? ['-t', String(Math.max(0.1, stretch.to - (stretch.from ?? 0)))] : [])]
  const progress = ({ progress }: { progress: number }) => onStep(`Converting… ${Math.max(0, Math.min(100, Math.round(progress * 100)))}%`)
  made.on('progress', progress)
  try {
    const failed = await made.exec([...job.args(cut), output]).catch(async error => { await forget(error); throw error })
    if (failed) throw new Error('The converter could not make this file.')
    const bytes = await made.readFile(output) as Uint8Array
    const part = stretch.from !== undefined ? ` ${Math.round(stretch.from)}s–${Math.round(stretch.to ?? 0)}s` : ''
    await saveFileAs(`${baseName(name)}${part}${job.id === 'small' ? ' (smaller)' : job.tag ? ` (${job.tag})` : ''}.${job.ext}`, bytes)
  } finally {
    made.off('progress', progress)
    await made.deleteFile(input).catch(() => {})
    await made.deleteFile(output).catch(() => {})
  }
}

// A recording the player cannot play (an AVI, a WMV, a RealMedia file, an old phone's 3GP, a WMA, an APE…) made
// playable on this device. First the cheap way: its pictures and sound copied as they are into an MP4, which is
// enough when only the wrapping is foreign (AVCHD's .mts, Flash video, many 3GP files). Then, if the player still
// cannot play that, the real way: made again as an MP4 (H.264, AAC) or, for sound alone, an MP3.
export async function makePlayable(source: Blob, name: string, video: boolean, how: 'copy' | 'encode', onStep: (step: string) => void): Promise<Blob> {
  const made = await ffmpeg(onStep)
  const input = `in.${extensionOf(name) || 'bin'}`
  const output = video ? 'out.mp4' : 'out.mp3'
  onStep(how === 'copy' ? 'Rewrapping it for the player…' : 'Reading the recording…')
  await made.writeFile(input, new Uint8Array(await source.arrayBuffer()))
  const args = video
    ? how === 'copy' ? ['-i', input, '-map', '0:v:0?', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', output]
      : ['-i', input, '-map', '0:v:0?', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output]
    : ['-i', input, '-vn', '-c:a', 'libmp3lame', '-q:a', '3', output]
  const progress = ({ progress }: { progress: number }) => { if (how === 'encode' || !video) onStep(`Making it playable… ${Math.max(0, Math.min(100, Math.round(progress * 100)))}%`) }
  made.on('progress', progress)
  try {
    if (await made.exec(args).catch(async error => { await forget(error); throw error })) throw new Error('This recording could not be made playable.')
    const bytes = await made.readFile(output) as Uint8Array
    return new Blob([bytes as BlobPart], { type: video ? 'video/mp4' : 'audio/mpeg' })
  } finally {
    made.off('progress', progress)
    await made.deleteFile(input).catch(() => {})
    await made.deleteFile(output).catch(() => {})
  }
}
