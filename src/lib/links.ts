// A link to a page on the web, wherever it is clicked in Sidepage (a PDF, a Markdown file, a note, a page read
// from the web), opens as a tab of its own beside the books, to move, arrange, take notes and ask the AI about,
// never as a bare window of the web view's own. App.tsx listens and reads the page in.
export const isWebLink = (href: string | null | undefined): href is string => !!href && /^https?:\/\//i.test(href.trim())
export const openLink = (href: string) => {
  if (!isWebLink(href)) return
  window.dispatchEvent(new CustomEvent('sidepage:open-web', { detail: href.trim() }))
}
