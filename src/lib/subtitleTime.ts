// Subtitles that start right and drift away (made for another speed of the same film, 25 frames a second for 23.976),
// put right as Subtitle Edit's "point sync" does it: two lines and the moments they are truly heard say how every
// other line is moved and stretched.
export type Heard = { was: number; is: number }
export function refit(first: Heard, last: Heard): ((time: number) => number) | null {
  if (![first.was, first.is, last.was, last.is].every(Number.isFinite)) return null
  const rate = (last.is - first.is) / (last.was - first.was)
  if (!Number.isFinite(rate) || rate <= 0) return null
  return time => Math.max(0, first.is + (time - first.was) * rate)
}
// A moment as people type it: 1:02:03.5, 62:03,5 or 75.
export function moment(typed: string): number {
  const text = typed.trim().replace(',', '.')
  return /^(?:\d+:){0,2}\d+(?:\.\d+)?$/.test(text) ? text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : NaN
}
