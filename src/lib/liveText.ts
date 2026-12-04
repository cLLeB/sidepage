// The words of something open live, read when they are needed instead of from a copy kept beforehand: a web page in
// a tab (viewers/WebView.tsx) registers how to read what it shows now, and Ask AI, the guide and search read that.
const readers = new Map<string, () => Promise<string>>()

export const setLiveText = (book: string, read: () => Promise<string>) => {
  readers.set(book, read)
  return () => { if (readers.get(book) === read) readers.delete(book) }
}
export const liveTextOf = (book: string) => readers.get(book)

// Text cut into parts of a few thousand letters between paragraphs, each a place of its own ("section=N").
export function partsOf(text: string): { place: string; text: string }[] {
  const parts: string[] = []
  for (const paragraph of text.split(/\n\s*\n/)) {
    if (!paragraph.trim()) continue
    if (parts.length && parts[parts.length - 1].length + paragraph.length < 4000) parts[parts.length - 1] += `\n\n${paragraph}`
    else parts.push(paragraph)
  }
  return parts.map((part, i) => ({ place: `section=${i}`, text: part }))
}
