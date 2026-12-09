import { isTauri, isMobile } from './platform'

// Live web tabs (src/viewers/WebView.tsx): a real web view laid over the tab. On a computer it is made by Tauri
// (src-tauri/src/web.rs); on Android by Sidepage's own screen (src-tauri/android/MainActivity.kt, "SidepageWeb").
// Both tell the page the same things, given here in one shape.
type Android = {
  open(label: string, url: string, x: number, y: number, w: number, h: number): void
  place(label: string, x: number, y: number, w: number, h: number, shown: boolean): void
  go(label: string, to: string): void
  close(label: string): void
  text(label: string): void
  save(url: string, name: string, mime: string): boolean
  fetch(url: string, name: string): void
  closeAll(): void
}
const android = (window as unknown as { SidepageWeb?: Android }).SidepageWeb
// A page started afresh clears what a page before it left on screen.
if (android) android.closeAll()
else if (isTauri && !isMobile) void import('@tauri-apps/api/core').then(({ invoke }) => invoke('web_close_all').catch(() => {}))

export const liveWeb = isTauri && (!isMobile || !!android)

export type WebNews =
  | { kind: 'page'; label: string; url: string }
  | { kind: 'fullscreen'; label?: string; on: boolean }
  | { kind: 'open'; url: string }
  | { kind: 'book'; url: string }
  | { kind: 'download'; url: string; name: string; mime: string }
  | { kind: 'saved'; path: string }
  | { kind: 'text'; label: string; value: string }
  | { kind: 'leave-focus' }
  | { kind: 'fetched'; url: string; path?: string; name?: string; mime?: string; error?: string }

type Box = { left: number; top: number; width: number; height: number }
// Android places views in the screen's own pixels.
const pixels = (r: Box) => {
  const k = window.devicePixelRatio || 1
  return [Math.round(r.left * k), Math.round(r.top * k), Math.round(r.width * k), Math.round(r.height * k)] as const
}
const invoke = async <T,>(command: string, args: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(command, args)

export const webTab = {
  open(label: string, url: string, r: Box): Promise<unknown> {
    if (android) { android.open(label, url, ...pixels(r)); return Promise.resolve() }
    return invoke('web_open', { label, url, x: r.left, y: r.top, w: r.width, h: r.height })
  },
  place(label: string, r: Box, shown: boolean) {
    if (android) return android.place(label, ...pixels(r), shown)
    void invoke('web_place', { label, x: r.left, y: r.top, w: r.width, h: r.height, shown })
  },
  go(label: string, to: string) {
    if (android) return android.go(label, to)
    void invoke('web_go', { label, to })
  },
  close(label: string) {
    if (android) return android.close(label)
    void invoke('web_close', { label })
  },
  // The page's words as the tab shows them now: { title, url, text }.
  async text(label: string): Promise<{ title: string; url: string; text: string } | null> {
    let answer: unknown
    if (android) {
      answer = await new Promise<string>(resolve => {
        const stop = hear(news => { if (news.kind === 'text' && news.label === label) { stop(); clearTimeout(timer); resolve(news.value) } })
        const timer = setTimeout(() => { stop(); resolve('') }, 8000)
        android.text(label)
      })
    } else {
      answer = await invoke<string>('web_text', { label })
    }
    for (let i = 0; i < 2 && typeof answer === 'string'; i++) { try { answer = JSON.parse(answer) } catch { return null } }
    return answer && typeof answer === 'object' ? answer as { title: string; url: string; text: string } : null
  },
  // In Sidepage's full screen, the button that leaves it is drawn inside the page itself, where Sidepage's own would
  // be (a web page lies above everything of Sidepage's); Escape in the page does the same. Both ask for an address
  // that never loads, which the app catches (src-tauri/src/web.rs, MainActivity.kt).
  focusButton(label: string, on: boolean) {
    this.go(label, `script:${on ? FOCUS_ON : FOCUS_OFF}`)
  },
  // A file a page links to, fetched as the page itself would (Android: with its cookies and browser's name, as many
  // sites refuse anything else). Null where that is not how it is done (a computer), or when it failed.
  async fetchFile(url: string, name = ''): Promise<File | null> {
    if (!isTauri) return null
    // A computer: fetched by the app with the web tabs' cookies (src-tauri/src/web.rs).
    if (!android) {
      if (isMobile) return null
      const got = await invoke<{ path: string; name: string; mime: string }>('web_fetch_file', { url, name })
      const bytes = await invoke<ArrayBuffer>('read_path', { path: got.path })
      return new File([bytes], got.name, { type: got.mime.split(';')[0] })
    }
    const got = await new Promise<Extract<WebNews, { kind: 'fetched' }> | null>(resolve => {
      const stop = hear(news => { if (news.kind === 'fetched' && news.url === url) { stop(); clearTimeout(timer); resolve(news) } })
      const timer = setTimeout(() => { stop(); resolve(null) }, 120000)
      android.fetch(url, name)
    })
    if (!got?.path) return null
    const bytes = await invoke<ArrayBuffer>('read_path', { path: got.path })
    return new File([bytes], got.name || name || 'download', { type: got.mime?.split(';')[0] ?? '' })
  },
  // A download the page started, kept in Downloads (Android: by its download manager).
  save(url: string, name: string, mime: string) { return android ? android.save(url, name, mime) : false },
}

// What happens in web tabs, from either kind.
export function hear(listener: (news: WebNews) => void): () => void {
  const fromAndroid = (e: Event) => listener((e as CustomEvent<WebNews>).detail)
  window.addEventListener('sidepage:android-web', fromAndroid)
  let offs: (() => void)[] = []
  let gone = false
  if (isTauri && !isMobile) void import('@tauri-apps/api/event').then(async ({ listen }) => {
    const all = [
      await listen<[string, string]>('web-page', e => listener({ kind: 'page', label: e.payload[0], url: e.payload[1] })),
      await listen<[string, boolean]>('web-fullscreen', e => listener({ kind: 'fullscreen', label: e.payload[0], on: e.payload[1] })),
      await listen<string>('open-web', e => listener({ kind: 'open', url: e.payload })),
      await listen('web-leave-focus', () => listener({ kind: 'leave-focus' })),
      await listen<string>('web-book', e => listener({ kind: 'book', url: e.payload })),
      await listen<string>('web-download', e => listener({ kind: 'saved', path: e.payload })),
    ]
    if (gone) all.forEach(off => off())
    else offs = all
  })
  return () => { gone = true; window.removeEventListener('sidepage:android-web', fromAndroid); offs.forEach(off => off()) }
}

const FOCUS_OFF = `(() => { const old = document.getElementById('sidepage-leave-full-screen'); if (old) old.remove(); window.__sidepageFocus = false })()`
const FOCUS_ON = `(() => {
  window.__sidepageFocus = true
  const leave = () => { location.href = 'https://leave-full-screen.sidepage.invalid/' }
  if (!window.__sidepageEscape) {
    window.__sidepageEscape = true
    addEventListener('keydown', e => { if (e.key === 'Escape' && window.__sidepageFocus && !document.fullscreenElement) { e.preventDefault(); leave() } }, true)
  }
  if (!document.body) { document.addEventListener('DOMContentLoaded', () => { if (window.__sidepageFocus) add() }); return }
  add()
  function add() {
  if (document.getElementById('sidepage-leave-full-screen')) return
  const button = document.createElement('button')
  button.id = 'sidepage-leave-full-screen'
  button.title = 'Leave full screen (Esc)'
  button.setAttribute('aria-label', 'Leave full screen')
  button.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  button.style.cssText = 'all:initial;position:fixed;top:5px;right:8px;z-index:2147483647;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#333;border:1px solid rgba(0,0,0,.12);box-shadow:0 2px 10px rgba(0,0,0,.18);opacity:.85;cursor:pointer'
  button.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); leave() }, true)
  document.body.appendChild(button)
  }
})()`
