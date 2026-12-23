import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/theme'
import './lib/language'
import './lib/barEdges'
import './lib/quietBars'
import './lib/overlays'
import App from './App.tsx'
// The design system, last of all the styles: it decides how everything looks (docs/design/system.md).
import './design.css'
import { isTauri } from './lib/platform'
import { pinchEverywhere } from './lib/pinch'

// Excalidraw loads its fonts from here instead of a CDN, so the app works offline.
Object.assign(window, { EXCALIDRAW_ASSET_PATH: new URL('excalidraw/', document.baseURI).href })

// Offline support for the installed web app. The desktop shell already ships every file.
if (import.meta.env.PROD && !isTauri) void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))

// A pinch on a touchpad arrives as the wheel turned with Ctrl held. Left to itself, the window would magnify as a
// whole and cut off its edges: only the page under the pointer zooms (see lib/pinch.ts), never the app.
document.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault() }, { capture: true, passive: false })
pinchEverywhere()

// On a touch screen, a finger resting on the divider between two panels is a long press, which the divider took as
// a reason to let go mid-drag. The long press on the divider is never a menu: it keeps the drag going.
window.addEventListener('contextmenu', e => {
  if ((e.target as Element | null)?.closest?.('.dv-sash')) { e.preventDefault(); e.stopImmediatePropagation() }
}, { capture: true })

// Web links open as tabs (see lib/links.ts): a page asking for a new window, and a click on a link outside a note
// being written (in a note, Ctrl or Cmd and a click), go to a tab instead of a bare window of the web view's own.
{
  const isWeb = (href: string | null | undefined) => !!href && /^https?:\/\//i.test(href.trim())
  const nativeOpen = window.open.bind(window)
  window.open = (url?: string | URL, target?: string, features?: string) => {
    const href = url ? String(url) : ''
    // All but Sidepage's own recorder of the screen (see lib/screen.ts).
    if (isWeb(href) && target !== 'sidepage-recorder') { window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: href })); return null }
    return nativeOpen(url, target, features)
  }
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0) return
    const link = e.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement && !!node.href)
    if (!link) return
    // An email address or another app's link goes to that app.
    if (isTauri && /^(mailto|tel|sms):/i.test(link.href)) { e.preventDefault(); void import('./lib/platform').then(({ openOutside }) => openOutside(link.href)); return }
    if (!isWeb(link.getAttribute('href') ?? link.href)) return
    const writing = link.closest('[contenteditable="true"]')
    if (writing && !(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: link.href }))
  }, true)
}

createRoot(document.getElementById('root')!).render(<App />)
