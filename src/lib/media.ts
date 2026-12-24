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

// tag: words put after the file's name, so the copy says what was done to it. files: what else the job reads (subtitles, a cover).
export type Job = { id: string; name: string; ext: string; video?: boolean; tag?: string; files?: { name: string; bytes: Uint8Array }[]; args: (stretch: string[]) => string[] }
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
  // Copied: what is handed to the converter is taken away from here.
  for (const extra of job.files ?? []) await made.writeFile(extra.name, extra.bytes.slice())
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
    for (const extra of job.files ?? []) await made.deleteFile(extra.name).catch(() => {})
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

// Several recordings made into one, one after another, as Audacity and LosslessCut join them. Each is first made alike
// (one size of picture, 30 frames a second, one kind of sound, silence where a video has none), then they are put end to
// end: phones, cameras and screen recorders all write their files a little differently. An MP3, or an MP4 for videos.
export async function joinRecordings(files: File[], onStep: (step: string) => void): Promise<string> {
  const made = await ffmpeg(onStep)
  const parts: string[] = []
  let log = ''
  const hear = ({ message }: { message: string }) => { log += `${message}\n` }
  let at = 0
  const progress = ({ progress }: { progress: number }) => onStep(`Reading ${at + 1} of ${files.length}… ${Math.max(0, Math.min(100, Math.round(progress * 100)))}%`)
  try {
    // What each one holds, as FFmpeg tells it.
    const kinds: { input: string; video: string; sound: boolean; turned: boolean }[] = []
    for (const [i, file] of files.entries()) {
      onStep(`Looking at ${i + 1} of ${files.length}…`)
      const input = `join${i}.${extensionOf(file.name) || 'bin'}`
      await made.writeFile(input, new Uint8Array(await file.slice(0, 8 * 1024 * 1024).arrayBuffer()))
      log = ''
      made.on('log', hear)
      const look = async () => { log = ''; await made.exec(['-hide_banner', '-i', input]) }
      await look()
      // Some keep what they hold at the very end: those are looked at whole.
      if (!/Stream #.*(Video|Audio):/.test(log) && file.size > 8 * 1024 * 1024) { await made.writeFile(input, new Uint8Array(await file.arrayBuffer())); await look() }
      made.off('log', hear)
      await made.deleteFile(input).catch(() => {})
      const video = log.split('\n').find(line => /Stream #.*Video:/.test(line) && !/attached pic/.test(line)) ?? ''
      const sound = /Stream #.*Audio:/.test(log)
      if (!video && !sound) throw new Error(`“${file.name}” is not a recording that can be read.`)
      kinds.push({ input, video, sound, turned: /rotation of -?(90|270)/.test(log) })
    }
    const video = kinds.some(one => one.video)
    if (video && kinds.some(one => !one.video)) throw new Error('Videos and sound alone cannot be joined together: pick only videos, or only sound.')
    // The first video's shape is the shape of them all; another's is set in the middle of it, with black around.
    let [w, h] = (/, (\d{2,5})x(\d{2,5})/.exec(kinds[0].video)?.slice(1).map(Number) ?? [1280, 720])
    // Filmed upright: written lying down, with a note to turn it.
    if (kinds[0].turned) [w, h] = [h, w]
    const scale = Math.min(1, 1280 / Math.max(w, h)), even = (n: number) => Math.max(2, Math.round(n * scale / 2) * 2)
    const size = `${even(w)}:${even(h)}`
    made.on('progress', progress)
    for (const [i, file] of files.entries()) {
      at = i
      const { input, sound } = kinds[i], part = `part${i}.${video ? 'ts' : 'wav'}`
      onStep(`Reading ${i + 1} of ${files.length}…`)
      await made.writeFile(input, new Uint8Array(await file.arrayBuffer()))
      // A video with no sound is given silence of just its own length: FFmpeg would wait for ever for endless silence to
      // end. A recording made live may not say how long it is: then it is played through once to find out.
      let long = 0
      if (video && !sound) {
        made.on('log', hear)
        const seconds = (from: RegExp) => { const [, h, m, s] = [...log.matchAll(from)].at(-1) ?? []; return h ? Number(h) * 3600 + Number(m) * 60 + Number(s) : 0 }
        log = ''; await made.exec(['-hide_banner', '-i', input]); long = seconds(/Duration: (\d+):(\d+):([\d.]+)/g)
        if (!long) { log = ''; await made.exec(['-hide_banner', '-i', input, '-map', '0:v:0', '-f', 'null', '-']); long = seconds(/time=(\d+):(\d+):([\d.]+)/g) }
        made.off('log', hear)
      }
      const failed = await made.exec(video
        ? ['-i', input, '-filter_complex', `[0:v:0]scale=${size}:force_original_aspect_ratio=decrease,pad=${size}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v];${sound ? '[0:a:0]aresample=48000:async=1,aformat=channel_layouts=stereo[a]' : `anullsrc=r=48000:cl=stereo,atrim=duration=${long || 1}[a]`}`,
          '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-c:a', 'aac', '-b:a', '160k', part]
        : ['-i', input, '-vn', '-ar', '44100', '-ac', '2', part])
      await made.deleteFile(input).catch(() => {})
      if (failed) throw new Error(`“${file.name}” is not a recording that can be read.`)
      parts.push(part)
    }
    made.off('progress', progress)
    onStep('Joining them…')
    await made.writeFile('parts.txt', parts.map(part => `file '${part}'\n`).join(''))
    const output = video ? 'joined.mp4' : 'joined.mp3'
    if (await made.exec(['-f', 'concat', '-safe', '0', '-i', 'parts.txt', ...(video ? ['-c', 'copy', '-movflags', '+faststart'] : ['-codec:a', 'libmp3lame', '-q:a', '2']), output])) throw new Error('These recordings could not be joined.')
    const bytes = await made.readFile(output) as Uint8Array
    await made.deleteFile(output).catch(() => {})
    await saveFileAs(`${baseName(files[0].name)} and ${files.length - 1} more.${video ? 'mp4' : 'mp3'}`, bytes)
    return `Joined ${files.length} recordings into one.`
  } catch (error) {
    await forget(error)
    throw error
  } finally {
    made.off('progress', progress)
    made.off('log', hear)
    for (const part of [...parts, 'parts.txt']) await made.deleteFile(part).catch(() => {})
  }
}

// Any other work for FFmpeg: files put in, one command, and every file that came out (their names begin with out).
export async function runMedia(files: { name: string; bytes: Uint8Array }[], args: string[], onStep: (step: string) => void, seconds = 0): Promise<{ name: string; bytes: Uint8Array }[]> {
  const made = await ffmpeg(onStep)
  let log = ''
  const hear = ({ message }: { message: string }) => { log = message }
  const progress = ({ time, progress }: { time: number; progress: number }) => onStep(`Converting… ${Math.max(0, Math.min(100, Math.round(seconds ? time / 1e4 / seconds : progress * 100)))}%`)
  made.on('progress', progress); made.on('log', hear)
  const mine = async () => (await made.listDir('/')).filter(entry => !entry.isDir && /^out/.test(entry.name)).map(entry => entry.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  try {
    // Copied: what is handed to the converter is taken away from here.
    for (const file of files) await made.writeFile(file.name, file.bytes.slice())
    if (await made.exec(args).catch(async error => { await forget(error); throw error })) throw new Error('The converter could not make this file.', { cause: log })
    const out: { name: string; bytes: Uint8Array }[] = []
    for (const name of await mine()) out.push({ name, bytes: await made.readFile(name) as Uint8Array })
    return out
  } finally {
    made.off('progress', progress); made.off('log', hear)
    for (const name of [...files.map(file => file.name), ...await mine().catch(() => [])]) await made.deleteFile(name).catch(() => {})
  }
}
// What FFmpeg says of a recording as it works on it, line by line.
export async function listenMedia(file: { name: string; bytes: Uint8Array }, args: string[], onStep: (step: string) => void): Promise<string> {
  const made = await ffmpeg(onStep)
  let log = ''
  const hear = ({ message }: { message: string }) => { log += `${message}\n` }
  made.on('log', hear)
  try { await made.writeFile(file.name, file.bytes.slice()); await made.exec(args).catch(async error => { await forget(error); throw error }); return log } finally { made.off('log', hear); await made.deleteFile(file.name).catch(() => {}) }
}
