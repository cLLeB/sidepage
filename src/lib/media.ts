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

export type Job = { id: string; name: string; ext: string; video?: boolean; args: (stretch: string[]) => string[] }
// What can be made, for sound and for video.
export const SOUND_JOBS: Job[] = [
  { id: 'mp3', name: 'MP3', ext: 'mp3', args: s => [...s, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2'] },
  { id: 'm4a', name: 'M4A (AAC)', ext: 'm4a', args: s => [...s, '-vn', '-c:a', 'aac', '-b:a', '160k'] },
  { id: 'wav', name: 'WAV', ext: 'wav', args: s => [...s, '-vn'] },
  { id: 'ogg', name: 'Ogg (Opus)', ext: 'ogg', args: s => [...s, '-vn', '-c:a', 'libopus', '-b:a', '128k'] },
]
export const VIDEO_JOBS: Job[] = [
  { id: 'mp4', name: 'MP4 (H.264)', ext: 'mp4', video: true, args: s => [...s, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart'] },
  { id: 'small', name: 'Smaller MP4 (720p)', ext: 'mp4', video: true, args: s => [...s, '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'] },
  { id: 'webm', name: 'WebM', ext: 'webm', video: true, args: s => [...s, '-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis'] },
  { id: 'gif', name: 'Animated GIF', ext: 'gif', video: true, args: s => [...s, '-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0'] },
  { id: 'sound', name: 'The sound alone (MP3)', ext: 'mp3', args: s => [...s, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2'] },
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
    const failed = await made.exec([...job.args(cut), output])
    if (failed) throw new Error('The converter could not make this file.')
    const bytes = await made.readFile(output) as Uint8Array
    const part = stretch.from !== undefined ? ` ${Math.round(stretch.from)}s–${Math.round(stretch.to ?? 0)}s` : ''
    await saveFileAs(`${baseName(name)}${part}${job.id === 'small' ? ' (smaller)' : ''}.${job.ext}`, bytes)
  } finally {
    made.off('progress', progress)
    await made.deleteFile(input).catch(() => {})
    await made.deleteFile(output).catch(() => {})
  }
}
