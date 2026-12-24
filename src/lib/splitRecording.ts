import { listenMedia, runMedia } from './media'
import { baseName, extensionOf, saveFileAs } from './platform'

// A long recording cut into several, as mp3splt and Audacity's labels do it: every so many minutes, into so many parts, or
// where it falls silent (between songs, or the questions of a test). Its sound is copied as it is wherever it can be.
export type Cut = { how: 'minutes' | 'parts' | 'silence'; many: number; quiet: number }
// What can be cut without being made again, and what it is written as.
const COPY: Record<string, string> = { mp3: 'mp3', m4a: 'm4a', m4b: 'm4a', aac: 'aac', ogg: 'ogg', oga: 'ogg', opus: 'opus', flac: 'flac', wav: 'wav', mp4: 'mp4', m4v: 'mp4', mov: 'mov', mkv: 'mkv' }

export async function splitRecording(file: File, cut: Cut, onStep: (step: string) => void): Promise<number> {
  const own = extensionOf(file.name), ext = COPY[own] ?? 'mp3', input = `split.${own || 'bin'}`, bytes = new Uint8Array(await file.arrayBuffer())
  onStep('Reading the recording…')
  const quietly = cut.how === 'silence', log = await listenMedia({ name: input, bytes }, ['-hide_banner', '-i', input, ...(quietly ? ['-vn', '-af', `silencedetect=noise=-38dB:d=${cut.quiet}`] : ['-c', 'copy']), '-f', 'null', '-'], onStep)
  const clock = (from: RegExp) => { const [, h, m, s] = [...log.matchAll(from)].at(-1) ?? []; return h ? Number(h) * 3600 + Number(m) * 60 + Number(s) : 0 }
  const whole = clock(/Duration: (\d+):(\d+):([\d.]+)/g) || clock(/time=(\d+):(\d+):([\d.]+)/g)
  if (!whole) throw new Error(`“${file.name}” is not a recording that can be read.`)
  let at: number[] = []
  if (quietly) {
    // Cut in the middle of each silence, but not for one at the very start or end.
    const from = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Number(m[1])), to = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => Number(m[1]))
    from.forEach((start, i) => { const end = to[i]; if (end && start > 0.5 && end < whole - 0.5) at.push((start + end) / 2) })
  } else { const each = cut.how === 'minutes' ? cut.many * 60 : whole / cut.many; for (let t = each; t < whole - 1; t += each) at.push(t) }
  at = at.filter((t, i) => !i || t - at[i - 1] > 0.5)
  if (!at.length) throw new Error(quietly ? 'No silence that long was found. Try a shorter one.' : 'It is shorter than that: there is nothing to cut.')
  if (at.length > 400) throw new Error('That would make more than 400 parts.')
  const made = await runMedia([{ name: input, bytes }], ['-i', input, ...(COPY[own] ? ['-map', '0', '-map', '-0:d?', '-c', 'copy'] : ['-vn', '-codec:a', 'libmp3lame', '-q:a', '2']), '-f', 'segment', '-segment_times', at.map(t => t.toFixed(3)).join(','), '-reset_timestamps', '1', `out%03d.${ext}`], onStep)
  onStep('Putting them together…')
  const { default: JSZip } = await import('jszip'), zip = new JSZip(), digits = String(made.length).length
  made.forEach((part, i) => zip.file(`${baseName(file.name)} ${String(i + 1).padStart(digits, '0')}.${ext}`, part.bytes))
  await saveFileAs(`${baseName(file.name)} (parts).zip`, await zip.generateAsync({ type: 'uint8array' }))
  return made.length
}
