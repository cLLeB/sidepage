// The same manners for every overlay in Sidepage (docs/design/system.md, Overlays), whichever part of the app drew it.
//
// Escape closes the overlay on top. On a phone a sheet follows the finger from its top edge, and a swipe down past a
// third of it, or a quick flick, puts it away, as an iOS sheet does. Each overlay already closes when its shade is
// tapped; both of these come down to tapping that shade, so no overlay needs to know about them.
//
// Nothing here runs until a key is pressed or a finger touches a sheet: no watching of the page in between.

const SHADES = '.menu-backdrop, .drawer-shade, .palette-shade, .speed-backdrop, .aside-scrim'
const SHEETS = '.menu, .drawer.phone, .atlas, .palette, .aside'

// The shade that closes a given overlay: its own parent (a dialog inside its shade) or the shade just before it.
const shadeOf = (overlay: Element): HTMLElement | null => {
  if (overlay.parentElement?.matches(SHADES)) return overlay.parentElement
  let before = overlay.previousElementSibling
  while (before && !before.matches(SHADES)) before = before.previousElementSibling
  return (before as HTMLElement | null) ?? null
}

// The overlay drawn last is the one on top.
const topShade = () => [...document.querySelectorAll<HTMLElement>(SHADES)].at(-1) ?? null

window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const shade = topShade()
  if (!shade) return
  e.preventDefault()
  shade.click()
})

const phone = () => matchMedia('(max-width: 700px)').matches

window.addEventListener('pointerdown', start => {
  if (!phone() || start.button !== 0) return
  const sheet = (start.target as Element | null)?.closest?.(SHEETS) as HTMLElement | null
  if (!sheet || getComputedStyle(sheet).position !== 'fixed') return
  const box = sheet.getBoundingClientRect()
  // Taken hold of by its top edge (the grabber and the head), or anywhere once its list is scrolled to the top and
  // the finger moves down.
  const byEdge = start.clientY - box.top < 44
  if (!byEdge && sheet.scrollTop > 0) return
  if ((start.target as Element).closest('input, textarea, select, [contenteditable="true"], .menu-tiles, .atlas-chips')) return
  const shade = shadeOf(sheet)
  if (!shade) return
  let moved = 0
  let dragging = false
  let lastY = start.clientY
  let lastT = start.timeStamp
  let speed = 0
  const move = (e: PointerEvent) => {
    const dy = e.clientY - start.clientY
    if (!dragging) {
      if (Math.abs(dy) < 8) return
      // Upwards, or a list that still has scrolling to do: the sheet is not being pulled.
      if (dy < 0 || (!byEdge && sheet.scrollTop > 0)) { stop(); return }
      dragging = true
      sheet.style.transition = 'none'
      sheet.style.animation = 'none'
    }
    moved = Math.max(0, dy)
    speed = (e.clientY - lastY) / Math.max(1, e.timeStamp - lastT)
    lastY = e.clientY
    lastT = e.timeStamp
    sheet.style.transform = `translateY(${moved}px)`
    shade.style.opacity = String(Math.max(0.2, 1 - moved / box.height))
    e.preventDefault()
  }
  const stop = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
  }
  const end = () => {
    stop()
    if (!dragging) return
    sheet.style.transition = 'transform var(--t-sheet) var(--ease-sheet)'
    if (moved > box.height / 3 || speed > 0.6) {
      sheet.style.transform = 'translateY(100%)'
      setTimeout(() => shade.click(), 180)
    } else {
      sheet.style.transform = ''
      shade.style.opacity = ''
      setTimeout(() => { sheet.style.transition = '' }, 300)
    }
    // The finger lifted on a sheet being pulled is not a tap on whatever it ended over.
    const swallow = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault() }
    addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', swallow, { capture: true }), 350)
  }
  addEventListener('pointermove', move, { passive: false })
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
}, { passive: true })
