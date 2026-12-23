import type { Job } from './media'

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
