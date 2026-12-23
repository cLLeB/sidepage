import { chooseScreen, film, type FromRecorder, type Take, type ToRecorder } from './lib/screen'

// The page of the small web view that records the screen in Sidepage for Windows (see src/lib/screen.ts). The app that
// opened it starts it (src-tauri/src/asks.rs), as choosing a screen needs a click and the click was in the other page.
const app = window.opener as Window | null
// Only Sidepage's own page can open this one.
const HOME = 'http://tauri.localhost'
const tell = (word: FromRecorder) => app?.postMessage(word, HOME)
const host = (window as unknown as { chrome?: { webview?: { postMessage(word: string): void } } }).chrome?.webview
const refused = (error: unknown) => tell({ recorder: 'refused', name: (error as Error).name, message: (error as Error).message })
let screen: MediaStream | null = null, take: Take | null = null

const choose = async () => {
  if (screen || !app) return
  try { screen = await chooseScreen() } catch (error) { refused(error); return }
  host?.postMessage('chosen')
  tell({ recorder: 'chosen' })
}
Object.assign(window, { choose })

addEventListener('message', async (e: MessageEvent<ToRecorder>) => {
  if (e.origin !== HOME || e.source !== app) return
  if (e.data.film === 'stop') take?.stop()
  if (e.data.film === 'start' && screen && !take) {
    try {
      take = await film(screen, e.data.voice, { begun: () => tell({ recorder: 'begun' }), noVoice: () => tell({ recorder: 'novoice' }), done: made => tell({ recorder: 'done', film: made }) })
    } catch (error) { refused(error) }
  }
})
