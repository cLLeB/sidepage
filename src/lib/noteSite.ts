import { createElement } from 'react'
import { uiLanguage, uiLocale } from './language'
import { loadNoteFile, parseFileLink, parseNoteLink, picturesIn, saveFileAs } from './platform'
import type { Note } from './notebooks'

// Notes as a small website of their own, as Obsidian Publish and Quartz make one: a page for each, linked as the notes are,
// with what links to it, its tags, and a search that works without a server. A zip to put on any web host, or to open as it is.
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const WORDS = { en: { search: 'Search these notes', none: 'Nothing found.', home: 'All notes', links: 'Linked from', other: 'Others' }, fr: { search: 'Chercher dans ces notes', none: 'Rien trouvé.', home: 'Toutes les notes', links: 'Cité par', other: 'Autres' } }
// A page's address, from its title: letters of any writing, nothing a web host would refuse.
function addresses(notes: Note[]): Map<string, string> {
  const used = new Set<string>(), out = new Map<string, string>()
  for (const note of notes) {
    const plain = note.title.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'note'
    let own = plain, n = 2
    while (used.has(own)) own = `${plain}-${n++}`
    used.add(own); out.set(note.notebook, own)
  }
  return out
}

const STYLE = `:root{color-scheme:light dark;--ink:#1c1d21;--quiet:#667;--line:#e3e4e8;--ground:#fff;--soft:#f5f6f8;--link:#1f5fd0}
@media(prefers-color-scheme:dark){:root{--ink:#e8e9ec;--quiet:#9a9da6;--line:#33353b;--ground:#17181b;--soft:#202227;--link:#8ab4ff}}
*{box-sizing:border-box}body{margin:0;background:var(--ground);color:var(--ink);font:17px/1.65 system-ui,"Segoe UI",Roboto,"Noto Sans",sans-serif;overflow-wrap:break-word}
main,header{max-width:44rem;margin:0 auto;padding:0 1.25rem}header{padding-top:1.5rem;font-size:.95rem}main{padding-bottom:5rem}a{color:var(--link)}
h1{font-size:2rem;line-height:1.2;margin:1.2rem 0 .4rem}h2,h3,h4{line-height:1.3;margin:2rem 0 .6rem}.about{color:var(--quiet);font-size:.9rem;margin:0 0 1.8rem}
.tags a,.tag{display:inline-block;margin:0 .3rem .3rem 0;padding:.05rem .6rem;border-radius:99px;background:var(--soft);font-size:.85rem;text-decoration:none}
img,video{max-width:100%;height:auto;border-radius:8px}audio{width:100%}pre{overflow:auto;padding:1rem;border-radius:8px;background:var(--soft);font-size:.9rem}code{font-family:ui-monospace,Consolas,monospace}:not(pre)>code{padding:.1em .35em;border-radius:5px;background:var(--soft);font-size:.9em}
blockquote{margin:1rem 0;padding:.1rem 1rem;border-left:3px solid var(--line);color:var(--quiet)}table{display:block;overflow:auto;border-collapse:collapse}td,th{border:1px solid var(--line);padding:.4rem .7rem;text-align:start}hr{border:0;border-top:1px solid var(--line);margin:2rem 0}
input[type=search]{width:100%;margin:.5rem 0 1rem;padding:.7rem 1rem;border:1px solid var(--line);border-radius:10px;background:var(--soft);color:inherit;font:inherit}
.list{margin:0;padding:0;list-style:none}.list li{padding:.7rem 0;border-top:1px solid var(--line)}.list a{font-weight:600;text-decoration:none}.list p{margin:.15rem 0 0;color:var(--quiet);font-size:.92rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.back{margin-top:3rem;padding-top:1rem;border-top:1px solid var(--line);font-size:.95rem}.task-list-item{list-style:none}.task-list-item input{margin:0 .5em 0 -1.4em}
.hljs-comment,.hljs-quote{color:var(--quiet)}.hljs-keyword,.hljs-selector-tag,.hljs-literal{color:#b3459c}.hljs-string,.hljs-attr{color:#2c8a4b}.hljs-number,.hljs-built_in{color:#b0701a}.hljs-title,.hljs-name{color:var(--link)}`
// The search, over what is in search-words.js: a page opened from a folder may not read other files, but may run a script.
const SEARCH = `const box=document.querySelector('input[type=search]'),found=document.getElementById('found'),all=document.getElementById('all'),plain=t=>t.normalize('NFD').replace(/\\p{M}/gu,'').toLowerCase();
const pages=PAGES.map(p=>({...p,in:plain(p.t+' '+p.g.map(g=>'#'+g).join(' ')+' '+p.w)}));
function look(){const q=plain(box.value.trim()).split(/\\s+/).filter(Boolean);all.hidden=q.length>0;found.replaceChildren();if(!q.length)return;
const hits=pages.filter(p=>q.every(w=>p.in.includes(w))).sort((a,b)=>q.every(w=>plain(b.t).includes(w))-q.every(w=>plain(a.t).includes(w)));
for(const p of hits.slice(0,100)){const li=document.createElement('li'),a=document.createElement('a'),s=document.createElement('p');a.href=p.a;a.textContent=p.t;const at=Math.max(0,plain(p.w).indexOf(q[0])-40);s.textContent=(at?'…':'')+p.w.slice(at,at+180);li.append(a,s);found.append(li)}
if(!hits.length){const li=document.createElement('li');li.textContent=found.dataset.none;found.append(li)}}
box.addEventListener('input',look);const from=()=>{const q=decodeURIComponent(location.hash.slice(1));if(q){box.value=q;look()}};addEventListener('hashchange',from);from();`

export async function saveNoteSite(title: string, notes: Note[], onStep: (done: number, total: number) => void): Promise<void> {
  const [{ default: JSZip }, { renderToStaticMarkup }, { default: ReactMarkdown }, { default: gfm }, { default: math }, { default: katex }, { default: raw }, { default: colour }, { default: purify }] = await Promise.all([import('jszip'), import('react-dom/server'), import('react-markdown'), import('remark-gfm'), import('remark-math'), import('rehype-katex'), import('rehype-raw'), import('rehype-highlight'), import('dompurify')])
  const zip = new JSZip(), at = addresses(notes), said = WORDS[uiLanguage() === 'fr' ? 'fr' : 'en'], lang = uiLanguage() === 'fr' ? 'fr' : 'en'
  const byName = new Map(notes.flatMap(note => [[note.notebook, note], ...(note.book ? [[note.book, note]] : [])] as [string, Note][]))
  // Who links to whom, among the notes that are in it.
  const from = new Map<string, Set<Note>>()
  const target = (href: string) => { const name = parseNoteLink(href); return name === null ? undefined : byName.get(name) ?? null }
  for (const note of notes) for (const [, href] of note.text.matchAll(/\]\((#sidepage-note\?[^)\s]*)\)/g)) { const to = target(href); if (to && to !== note) from.set(to.notebook, (from.get(to.notebook) ?? new Set()).add(note)) }
  const page = (heading: string, body: string, deep: boolean) => `<!doctype html>\n<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(heading)}</title><link rel="stylesheet" href="${deep ? '../' : ''}style.css"></head><body>\n${body}\n</body></html>\n`
  const day = (note: Note) => { const when = note.meta.edited ?? note.meta.made; return when ? new Date(when).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '' }
  const words: { t: string; a: string; g: string[]; w: string }[] = []
  for (const [i, note] of notes.entries()) {
    onStep(i + 1, notes.length)
    const own = at.get(note.notebook)!, files = new Map<string, string>()
    for (const name of picturesIn(note.text)) { const blob = await loadNoteFile(note.notebook, name); if (blob) { files.set(name, `../files/${own}/${name}`); zip.file(`files/${own}/${name}`, await blob.arrayBuffer()) } }
    // A link that only means something in Sidepage (a page of a book, a note left out) keeps its words and loses the link.
    const components = {
      a: ({ href = '', children }: { href?: string; children?: React.ReactNode }) => {
        if (!href.startsWith('#sidepage')) return createElement('a', { href }, children)
        const to = target(href), file = parseFileLink(href)
        if (to) return createElement('a', { href: `${at.get(to.notebook)}.html` }, children)
        return file && files.has(file.file) ? createElement('a', { href: files.get(file.file), download: file.name }, children) : createElement('span', null, children)
      },
      img: ({ src, alt }: { src?: string | Blob; alt?: string }) => typeof src !== 'string' ? null : createElement('img', { src: files.get(src) ?? src, alt: alt ?? '', loading: 'lazy' }),
    }
    // The title stands above the note: a first heading that says it again is left out.
    const text = note.text.replace(/^\s*---\n[\s\S]*?\n---\n/, '').replace(/^\s*#\s+(.+)\n?/, (whole, first: string) => first.trim() === note.title.trim() ? '' : whole)
    const body = purify.sanitize(renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [gfm, math], rehypePlugins: [raw, [katex, { output: 'mathml' }], [colour, { detect: false, ignoreMissing: true }]], components, urlTransform: (url: string) => /^(javascript|vbscript|data:(?!image\/))/i.test(url.trim()) ? '' : url, children: text })), { ADD_TAGS: ['semantics', 'annotation'], ADD_ATTR: ['download'] })
    const tags = note.tags.map(tag => `<a href="../index.html#${encodeURIComponent(`#${tag}`)}">#${escape(tag)}</a>`).join(''), back = [...from.get(note.notebook) ?? []]
    zip.file(`notes/${own}.html`, page(`${note.title} · ${title}`, `<header><a href="../index.html">← ${escape(title)}</a></header>\n<main><h1>${note.meta.icon ? `${escape(note.meta.icon)} ` : ''}${escape(note.title)}</h1>\n<p class="about">${escape(day(note))}</p>\n<article>${body}</article>\n${tags ? `<p class="tags">${tags}</p>` : ''}${back.length ? `<section class="back"><b>${said.links}</b><ul>${back.map(b => `<li><a href="${at.get(b.notebook)}.html">${escape(b.title)}</a></li>`).join('')}</ul></section>` : ''}</main>`, true))
    const plain = new DOMParser().parseFromString(body.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<\/(p|li|h\d|tr|div|pre|td)>/g, '$& '), 'text/html').body.textContent!.replace(/\s+/g, ' ').trim()
    words.push({ t: note.title, a: `notes/${own}.html`, g: note.tags, w: plain })
  }
  // The first page: the notes in their groups, the newest first in each.
  const groups = new Map<string, Note[]>(), newest = [...notes].sort((a, b) => (b.meta.edited ?? b.meta.made ?? 0) - (a.meta.edited ?? a.meta.made ?? 0))
  for (const note of newest) groups.set(note.meta.group ?? '', [...groups.get(note.meta.group ?? '') ?? [], note])
  const about = new Map(words.map(w => [w.a, w.w])), one = (note: Note) => { const a = `notes/${at.get(note.notebook)}.html`; return `<li><a href="${a}">${note.meta.icon ? `${escape(note.meta.icon)} ` : ''}${escape(note.title)}</a><p>${escape((about.get(a) ?? '').slice(0, 220))}</p></li>` }
  const tags = [...new Set(notes.flatMap(note => note.tags))].sort((a, b) => a.localeCompare(b))
  const lists = [...groups].sort(([a], [b]) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b)).map(([group, list]) => `${groups.size > 1 ? `<h2>${escape(group || said.other)}</h2>` : ''}<ul class="list">${list.map(one).join('\n')}</ul>`).join('\n')
  zip.file('index.html', page(title, `<main><h1>${escape(title)}</h1>\n<input type="search" aria-label="${said.search}" placeholder="${said.search}">\n<ul class="list" id="found" data-none="${said.none}"></ul>\n<div id="all">${tags.length ? `<p class="tags">${tags.map(tag => `<a href="#${encodeURIComponent(`#${tag}`)}">#${escape(tag)}</a>`).join('')}</p>` : ''}${lists}</div></main>\n<script src="search-words.js"></script><script src="search.js"></script>`, false))
  zip.file('style.css', STYLE)
  zip.file('search.js', SEARCH)
  zip.file('search-words.js', `const PAGES=${JSON.stringify(words)}\n`)
  await saveFileAs(`${title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Notes'}.zip`, await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }))
}
