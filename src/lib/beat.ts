// A metronome's beats, given to the sound card a little ahead of time so that nothing the page does can make one late
// (Chris Wilson's "A tale of two clocks"), and the pitch of a sound heard (de Cheveigné and Kawahara's YIN).
export type Beat = { speed: number; beats: number; parts: number; accent: boolean; loud: number }
export function startBeat(get: () => Beat, onBeat: (beat: number) => void): () => void {
  const sound = new AudioContext(), told: { at: number; beat: number }[] = []
  let next = sound.currentTime + 0.08, beat = 0, part = 0, frame = 0
  const click = (at: number, high: number, loud: number) => {
    const voice = sound.createOscillator(), level = sound.createGain()
    voice.type = 'triangle'; voice.frequency.value = high
    level.gain.setValueAtTime(0.0001, at); level.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), at + 0.001); level.gain.exponentialRampToValueAtTime(0.0001, at + 0.045)
    voice.connect(level).connect(sound.destination)
    voice.start(at); voice.stop(at + 0.05)
  }
  const ahead = () => {
    const now = get()
    // Left behind while the computer slept: taken up again from here, not made up for all at once.
    if (next < sound.currentTime - 0.2) next = sound.currentTime + 0.05
    while (next < sound.currentTime + 0.15) {
      if (beat >= now.beats) beat = 0
      if (part >= now.parts) part = 0
      click(next, part ? 880 : beat === 0 && now.accent ? 1760 : 1174, now.loud * (part ? 0.35 : beat === 0 && now.accent ? 1 : 0.7))
      if (!part) told.push({ at: next, beat })
      next += 60 / now.speed / now.parts
      if (++part >= now.parts) { part = 0; beat = (beat + 1) % now.beats }
    }
  }
  const look = () => { while (told.length && told[0].at <= sound.currentTime) onBeat(told.shift()!.beat); frame = requestAnimationFrame(look) }
  void sound.resume()
  ahead()
  const timer = setInterval(ahead, 25)
  frame = requestAnimationFrame(look)
  return () => { clearInterval(timer); cancelAnimationFrame(frame); void sound.close() }
}

export function pitchOf(wave: Float32Array, rate: number): number | null {
  const size = wave.length, half = size >> 1
  let power = 0
  for (const v of wave) power += v * v
  if (Math.sqrt(power / size) < 0.004) return null
  const longest = Math.min(half - 1, Math.floor(rate / 27)), off = new Float32Array(longest + 1)
  off[0] = 1
  let sum = 0, found = 0
  for (let lag = 1; lag <= longest; lag++) {
    let d = 0
    for (let i = 0; i < half; i++) { const by = wave[i] - wave[i + lag]; d += by * by }
    sum += d
    off[lag] = sum ? d * lag / sum : 1
    // The first dip deep enough is the note itself; later ones are the octaves below it.
    if (lag > 3 && off[lag - 1] < 0.12 && off[lag] >= off[lag - 1]) { found = lag - 1; break }
  }
  if (!found || found * 4500 < rate) return null
  const [a, b, c] = [off[found - 1], off[found], off[found + 1]], bend = a + c - 2 * b
  return rate / (found + (bend ? (a - c) / (2 * bend) : 0))
}
export const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export type Heard = { note: number; cents: number }
export const nearest = (pitch: number, a4: number): Heard => { const exact = 69 + 12 * Math.log2(pitch / a4), note = Math.round(exact); return { note, cents: Math.round((exact - note) * 100) } }
export const hertz = (note: number, a4: number) => a4 * 2 ** ((note - 69) / 12)
export const nameOf = (note: number) => `${NOTES[note % 12]}${Math.floor(note / 12) - 1}`
// The strings of the instruments tuned most often, from the lowest, as MIDI numbers.
export const STRINGS: { name: string; notes: number[] }[] = [
  { name: 'Any note', notes: [] }, { name: 'Guitar', notes: [40, 45, 50, 55, 59, 64] }, { name: 'Bass', notes: [28, 33, 38, 43] }, { name: 'Ukulele', notes: [67, 60, 64, 69] }, { name: 'Violin', notes: [55, 62, 69, 76] }, { name: 'Viola', notes: [48, 55, 62, 69] }, { name: 'Cello', notes: [36, 43, 50, 57] }, { name: 'Mandolin', notes: [55, 62, 69, 76] }, { name: 'Banjo', notes: [67, 50, 55, 59, 62] },
]
