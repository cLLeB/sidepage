// Recording the screen (src/notes/RecordScreen.tsx).
export type Take = { stop(): void; drop(): void }
export type Hears = {
  // The first picture has come: the clock counts from here.
  begun(): void
  noVoice(): void
  done(film: Blob): void
}

const microphone = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
export const chooseScreen = () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })

// What was chosen, recorded, with the voice if wanted. The computer's sound and the voice are mixed into one track: a
// recorder keeps only one.
export async function film(screen: MediaStream, voice: boolean, hears: Hears, unwanted: () => boolean = () => false): Promise<Take | null> {
  let mic: MediaStream | null = null, context: AudioContext | null = null, dropped = false
  const letGo = () => { for (const stream of [screen, mic]) stream?.getTracks().forEach(track => track.stop()); void context?.close().catch(() => {}); context = null }
  try {
    if (voice) mic = await microphone().catch(() => { hears.noVoice(); return null })
    const sounds = [screen, mic].filter((s): s is MediaStream => !!s?.getAudioTracks().length)
    const tracks = [...screen.getVideoTracks()]
    if (sounds.length === 1) tracks.push(...sounds[0].getAudioTracks())
    else if (sounds.length) { context = new AudioContext(); const out = context.createMediaStreamDestination(); for (const sound of sounds) context.createMediaStreamSource(sound).connect(out); tracks.push(...out.stream.getAudioTracks()) }
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) ?? ''
    const take = new MediaRecorder(new MediaStream(tracks), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5_000_000 }), parts: Blob[] = []
    take.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    take.onstop = () => { letGo(); if (!dropped) hears.done(new Blob(parts, { type: take.mimeType.includes('mp4') ? 'video/mp4' : 'video/webm' })) }
    const stop = () => { if (take.state !== 'inactive') take.stop() }
    // Stopped from the browser's own bar as well.
    screen.getVideoTracks()[0].addEventListener('ended', stop)
    // Closed while it was still being chosen: nothing is recorded.
    if (unwanted()) { letGo(); return null }
    take.onstart = () => hears.begun()
    take.start(1000)
    return { stop, drop: () => { dropped = true; stop(); letGo() } }
  } catch (error) { letGo(); throw error }
}

// In Sidepage for Windows, the window for choosing what to record and the bar shown while it records name the address of
// the page that asks: "http://tauri.localhost" for Sidepage's own. So a small web view of its own, whose address is
// "sidepage", asks and records (src-tauri/src/asks.rs, src/recorder.ts), and hands the film back.
export const RECORDER = 'https://sidepage'
export type FromRecorder = { recorder: 'chosen' | 'begun' | 'novoice' } | { recorder: 'refused'; name: string; message: string } | { recorder: 'done'; film: Blob }
export type ToRecorder = { film: 'start'; voice: boolean } | { film: 'stop' }

const namedApart = () => '__TAURI_INTERNALS__' in window && location.hostname === 'tauri.localhost' && /Windows/.test(navigator.userAgent)

function filmApart(voice: boolean, hears: Hears, unwanted: () => boolean): Promise<Take | null> {
  return new Promise((resolve, reject) => {
    const view = window.open(`${RECORDER}/recorder.html`, 'sidepage-recorder', 'popup')
    if (!view) { reject(new Error('The recorder did not open.')); return }
    const tell = (word: ToRecorder) => view.postMessage(word, RECORDER)
    const close = () => { removeEventListener('message', hear); removeEventListener('pagehide', close); clearInterval(watch); view.close() }
    // The sheet, or the recorder's view, closed before anything was chosen.
    const watch = setInterval(() => { if (unwanted() || view.closed) { close(); resolve(null) } }, 300)
    const take: Take = { stop: () => { if (view.closed) { close(); hears.done(new Blob()) } else tell({ film: 'stop' }) }, drop: close }
    const hear = async (e: MessageEvent<FromRecorder>) => {
      if (e.origin !== RECORDER || e.source !== view) return
      const word = e.data
      if (word.recorder === 'chosen') {
        clearInterval(watch)
        // Asked for here, where Sidepage's own question is remembered; the recorder's view is then simply let.
        const speak = voice && await microphone().then(mic => { mic.getTracks().forEach(track => track.stop()); return true }, () => { hears.noVoice(); return false })
        if (unwanted()) { close(); resolve(null) } else tell({ film: 'start', voice: speak })
      } else if (word.recorder === 'begun') { resolve(take); hears.begun() }
      else if (word.recorder === 'novoice') hears.noVoice()
      else if (word.recorder === 'refused') { close(); reject(new DOMException(word.message, word.name)) }
      else if (word.recorder === 'done') {
        // Read through once: until then part of it may still be in the recorder's view, which goes with it.
        await word.film.stream().pipeTo(new WritableStream()).catch(() => {})
        close(); hears.done(word.film)
      }
    }
    addEventListener('message', hear)
    addEventListener('pagehide', close)
  })
}

export async function recordScreen(voice: boolean, hears: Hears, unwanted: () => boolean): Promise<Take | null> {
  return namedApart() ? filmApart(voice, hears, unwanted) : film(await chooseScreen(), voice, hears, unwanted)
}
