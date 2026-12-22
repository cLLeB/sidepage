import { addon, fromNpm } from '../lib/addons'

// A note as a picture, by html-to-image (github.com/bubkoo/html-to-image, MIT), fetched the first time it is needed.
type Maker = { toBlob(node: HTMLElement, options: Record<string, unknown>): Promise<Blob | null> }
const WIDE = 720, TALLEST = 7000

export async function noteAsPicture(page: HTMLElement, title: string): Promise<File> {
  const { toBlob } = await addon<Maker>(fromNpm('html-to-image@1.11.13'))
  // A copy laid out on its own, as wide as reads well on a phone, so the picture is the same from any screen.
  const wrap = page.closest<HTMLElement>('.written-wrap')!
  const sheet = wrap.cloneNode(false) as HTMLElement, copy = page.cloneNode(true) as HTMLElement
  copy.querySelectorAll('.fold, .ProseMirror-widget:not(.box-icon), .milkdown-block-handle, .milkdown-toolbar, .note-icon.none, .mood-more, .feelings, [data-show="false"], input[type="file"]').forEach(extra => extra.remove())
  // The title is a field to type in; a copy of a field has to be told its words.
  const field = copy.querySelector<HTMLElement>('textarea.note-title')
  if (field) {
    const words = page.querySelector<HTMLTextAreaElement>('textarea.note-title')?.value ?? ''
    const said = document.createElement('h1')
    said.className = 'note-title'; said.textContent = words
    if (words) field.replaceWith(said); else field.closest('.note-head')?.remove()
  }
  copy.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'))
  sheet.append(copy)
  sheet.classList.add('as-picture')
  delete sheet.dataset.spotlight
  const away = document.createElement('div')
  away.style.cssText = `position:fixed;left:0;top:0;width:${WIDE}px;z-index:-1;pointer-events:none;opacity:0`
  away.append(sheet)
  wrap.parentElement!.append(away)
  try {
    await document.fonts.ready
    await Promise.all([...sheet.querySelectorAll('img')].map(img => img.decode().catch(() => {})))
    const height = Math.min(TALLEST, sheet.scrollHeight)
    const blob = await toBlob(sheet, { width: WIDE, height, pixelRatio: 2, skipFonts: true, style: { opacity: '1' } })
    if (!blob) throw new Error('Nothing was drawn')
    return new File([blob], `${title.replace(/[<>:"/\\|?*]/g, ' ').trim().slice(0, 80) || 'Note'}.png`, { type: 'image/png' })
  } finally { away.remove() }
}
