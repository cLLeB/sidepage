import { baseName, extensionOf, loadNote, noteLink, saveNote } from './platform'

// Notes brought in from Obsidian (a vault's Markdown files) and Notion (its "Markdown & CSV" export, a zip). Each
// page becomes a notebook of its own; Obsidian's [[links]] and Notion's links between pages become links between
// Sidepage notes. A notebook that already has notes is left as it is.

// Notion ends each page's name with its 32-letter id: "Lecture 3 1a2b…".
const pageName = (path: string) => baseName(decodeURIComponent(path)).replace(/\s+[0-9a-f]{32}$/i, '').trim() || 'Untitled'

function relink(markdown: string) {
  return markdown
    // Obsidian: [[Page]], [[Page|shown words]], [[Page#Heading]]
    .replace(/(!?)\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (whole, bang, page, shown) => bang ? whole : `[${shown ?? page}](${noteLink(page.trim())})`)
    // Notion: [Page](Page%20abc….md)
    .replace(/\[([^\]]+)\]\(([^)]+?\.md)\)/g, (whole, shown, href) => /^https?:/.test(href) ? whole : `[${shown}](${noteLink(pageName(href.split('/').pop()!))})`)
}

// Every page in the files given, a zip's pages included (and a zip inside it, as Notion sometimes makes).
async function pagesIn(files: File[]): Promise<{ name: string; text: string }[]> {
  const pages: { name: string; text: string }[] = []
  for (const file of files) {
    if (extensionOf(file.name) === 'zip') {
      const { default: JSZip } = await import('jszip')
      const zip = await JSZip.loadAsync(file)
      for (const entry of Object.values(zip.files)) {
        if (entry.dir || /(^|\/)\.(obsidian|trash)\//.test(entry.name)) continue
        if (/\.(md|markdown|txt)$/i.test(entry.name)) pages.push({ name: pageName(entry.name.split('/').pop()!), text: await entry.async('string') })
        else if (/\.zip$/i.test(entry.name)) pages.push(...await pagesIn([new File([await entry.async('blob')], entry.name.split('/').pop()!)]))
      }
    } else if (/^(md|markdown|txt)$/.test(extensionOf(file.name))) pages.push({ name: pageName(file.name), text: await file.text() })
  }
  return pages
}

export async function importNotes(files: File[]): Promise<{ added: number; kept: number }> {
  let added = 0, kept = 0
  for (const page of await pagesIn(files)) {
    if ((await loadNote(page.name, 'notes.md'))?.trim()) { kept++; continue }
    await saveNote(page.name, 'notes.md', relink(page.text.replace(/^---\n[\s\S]*?\n---\n/, '')))
    added++
  }
  return { added, kept }
}
