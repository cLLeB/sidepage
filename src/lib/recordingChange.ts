import type { Job } from './media'
import { extensionOf } from './platform'

// A recording changed as Audacity, HandBrake and a phone's editor change it: louder, faster (its voice kept at its pitch),
// turned, muted, or faded in and out; its subtitles put into it; what a player shows of it (title, artist, cover) written.
export type Change = { loud: number; speed: number; turn: '' | 'right' | 'left' | 'half' | 'mirror'; mute: boolean; fadeIn: number; fadeOut: number }
export const UNCHANGED: Change = { loud: 1, speed: 1, turn: '', mute: false, fadeIn: 0, fadeOut: 0 }
export const isChanged = (change: Change) => JSON.stringify(change) !== JSON.stringify(UNCHANGED)

// The stretch cut as it is read, not as it is written: at twice the speed it comes out half as long.
const cutFirst = (s: string[]) => { const t = s.indexOf('-t'), i = s.indexOf('-i'); if (t < i) return s; const limit = s.slice(t, t + 2), rest = [...s.slice(0, t), ...s.slice(t + 2)]; rest.splice(rest.indexOf('-i'), 0, ...limit); return rest }
const TURNS = { right: 'transpose=1', left: 'transpose=2', half: 'hflip,vflip', mirror: 'hflip' }
export function changeJob(video: boolean, change: Change, seconds: number): Job {
  const length = seconds / change.speed, fades = (kind: 'fade' | 'afade') => [...(change.fadeIn ? [`${kind}=t=in:st=0:d=${change.fadeIn}`] : []), ...(change.fadeOut && length > change.fadeOut ? [`${kind}=t=out:st=${(length - change.fadeOut).toFixed(2)}:d=${change.fadeOut}`] : [])]
  const sound = [...(change.speed !== 1 ? [`atempo=${change.speed}`] : []), ...(change.loud !== 1 ? [`volume=${change.loud}`, ...(change.loud > 1 ? ['alimiter=limit=0.97:level=0'] : [])] : []), ...fades('afade')]
  const picture = [...(change.turn ? [TURNS[change.turn]] : []), ...(change.speed !== 1 ? [`setpts=PTS/${change.speed}`] : []), ...fades('fade')]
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
