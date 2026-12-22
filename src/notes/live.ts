import type { Crepe } from '@milkdown/crepe'
import { editorViewCtx } from '@milkdown/kit/core'
import type { Node as ProseNode } from '@milkdown/kit/prose/model'
import { Plugin, PluginKey, type EditorState } from '@milkdown/kit/prose/state'
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view'
import { $prose } from '@milkdown/kit/utils'
import { dayKey } from '../lib/notebooks'
import { sayDay } from '../lib/tasks'
import { uiLanguage } from '../lib/language'

// What the words of a note show as while they stay plain Markdown underneath: coloured boxes, tags, dates said in words,
// headings that fold, and the line being written lit while the rest rests. Nothing here changes the text of the note.

// Boxes are written as Obsidian and GitHub write them, "> [!tip] A title", with Obsidian's kinds and its other names for
// them (obsidian.md/help/callouts); "-" after the brackets folds the box, "+" opens it.
export const BOXES: Record<string, { icon: string; name: [string, string]; colour: string; also?: string[] }> = {
  note: { icon: '✏️', name: ['Note', 'Note'], colour: '#4c8bf5' },
  tip: { icon: '💡', name: ['Tip', 'Astuce'], colour: '#12a594', also: ['hint'] },
  important: { icon: '📌', name: ['Important', 'Important'], colour: '#8e6bd8' },
  info: { icon: 'ℹ️', name: ['Info', 'Info'], colour: '#2f9bd6' },
  todo: { icon: '☑️', name: ['To do', 'À faire'], colour: '#2f7fd6' },
  question: { icon: '❓', name: ['Question', 'Question'], colour: '#d99a1c', also: ['help', 'faq'] },
  success: { icon: '✅', name: ['Done well', 'Réussi'], colour: '#3aa757', also: ['check', 'done'] },
  warning: { icon: '⚠️', name: ['Careful', 'Attention'], colour: '#e5822a', also: ['caution', 'attention'] },
  danger: { icon: '⛔', name: ['Danger', 'Danger'], colour: '#e0484f', also: ['error'] },
  failure: { icon: '❌', name: ['Went wrong', 'Raté'], colour: '#cf4a5f', also: ['fail', 'missing'] },
  bug: { icon: '🐞', name: ['Bug', 'Bogue'], colour: '#c2453d' },
  example: { icon: '🧪', name: ['Example', 'Exemple'], colour: '#7a6ff0' },
  abstract: { icon: '📋', name: ['In short', 'En bref'], colour: '#1aa3b8', also: ['summary', 'tldr'] },
  quote: { icon: '❝', name: ['Quote', 'Citation'], colour: '#8a8f99', also: ['cite'] },
  // Sidepage's own; other apps show these as a plain box.
  idea: { icon: '✨', name: ['Idea', 'Idée'], colour: '#e0b020' },
  feeling: { icon: '💗', name: ['Feeling', 'Ressenti'], colour: '#e06a9a' },
  secret: { icon: '🙈', name: ['Hidden until tapped', 'Caché, à toucher'], colour: '#6d7380' },
}
const kindOf = (word: string) => { const key = word.toLowerCase(); return key in BOXES ? key : Object.keys(BOXES).find(kind => BOXES[kind].also?.includes(key)) ?? 'note' }
const MARK = /^\[!(\w+)\]([+-]?)[ \t]?/

// Markdown keeps a box's title and its first line in one paragraph; here they are two, so the title can be told apart.
// A box with nothing beside it yet is a box all the same: an unseen letter keeps it one while it is open here.
export const readable = (markdown: string) => markdown.replace(/^(\s*(?:> ?)*(?:[-*+]|\d+\.) \[[ xX]\])[ \t]*(?:<br ?\/?>)?$/gm, '$1 \u200b').replace(/^((?:> ?)+)(\\?\[!\w+\][+-]?[^\n]*)\n(?=(?:> ?)+[^\s>])/gm, (_, start: string, title: string) => `${start}${title}\n${start.trimEnd()}\n`)
// The editor guards "[" and "#" with a backslash as it writes; other apps then no longer see a box or a tag.
export const tidy = (markdown: string) => markdown.replaceAll('\u200b', '')
  .replace(/^((?:\s*>)+\s*)\\\[!(\w+)\\?\]/gm, '$1[!$2]')
  .replace(/(^|[\s(])\\#(?=[\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gmu, '$1#')

const key = new PluginKey<{ folds: number[]; set: DecorationSet }>('sidepageLive')
const TAG = /(^|[\s(])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu
const DATE = /(📅|📆|🗓|⏳|🛫|✅)\uFE0F?\s*(\d{4}-\d{2}-\d{2})/gu
const REPEAT = /🔁\uFE0F?\s*every [\w ]*?(?=\s*(?:📅|🔺|⏫|🔼|🔽|⏬|✅|$))/gu

function foldButton(folded: boolean, level: number) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = folded ? 'fold on' : 'fold'
  button.contentEditable = 'false'
  button.dataset.level = String(level)
  button.title = uiLanguage() === 'fr' ? (folded ? 'Déplier' : 'Replier') : folded ? 'Unfold' : 'Fold away'
  button.setAttribute('aria-label', button.title)
  button.innerHTML = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  return button
}
function draw(state: EditorState, folds: number[]): DecorationSet {
  const out: Decoration[] = []
  const { doc, selection } = state
  const inside = (from: number, to: number) => selection.from <= to && selection.to >= from
  // Headings, and what is folded under them.
  let hiding = 0
  doc.forEach((node, at) => {
    if (node.type.name === 'heading') {
      const level = Number(node.attrs.level)
      if (hiding && level <= hiding) hiding = 0
      if (!hiding && node.textContent.trim()) {
        const folded = folds.includes(at)
        out.push(Decoration.widget(at + 1, () => foldButton(folded, level), { side: -1, key: `fold-${at}-${folded}`, ignoreSelection: true, stopEvent: () => true }))
        if (folded) { hiding = level; out.push(Decoration.node(at, at + node.nodeSize, { class: 'is-folded' })); return }
      }
    }
    if (hiding) out.push(Decoration.node(at, at + node.nodeSize, { class: 'folded-away' }))
  })
  doc.descendants((node, at) => {
    if (node.type.name === 'code_block' || node.type.spec.code) return false
    if (node.type.name === 'blockquote') {
      const first = node.firstChild
      const found = first?.isTextblock ? first.textContent.match(MARK) : null
      if (found && first) {
        const kind = kindOf(found[1]), box = BOXES[kind], start = at + 2, end = start + found[0].length
        const empty = first.textContent.length <= found[0].length
        out.push(Decoration.node(at, at + node.nodeSize, { class: `box box-${kind}${found[2] === '-' ? ' folded' : ''}`, style: `--box:${box.colour}` }))
        out.push(Decoration.node(at + 1, at + 1 + first.nodeSize, { class: 'box-title', ...(empty ? { 'data-name': box.name[uiLanguage() === 'fr' ? 1 : 0] } : {}) }))
        out.push(Decoration.inline(start, end, { class: inside(start, end - 1) && !selection.empty ? 'box-mark shown' : 'box-mark' }))
        out.push(Decoration.widget(start, () => {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'box-icon'
          button.contentEditable = 'false'
          button.textContent = box.icon
          button.title = uiLanguage() === 'fr' ? 'Ouvrir ou replier' : 'Open or fold'
          button.dataset.at = String(start)
          return button
        }, { side: -1, key: `box-${at}-${kind}`, stopEvent: () => true }))
      }
      return true
    }
    if (!node.isText || !node.text || node.marks.some(mark => mark.type.name === 'inlineCode' || mark.type.name === 'link')) return true
    const text = node.text
    for (const tag of text.matchAll(TAG)) {
      if (!/\p{L}/u.test(tag[2])) continue
      const from = at + tag.index + tag[1].length
      out.push(Decoration.inline(from, from + tag[2].length + 1, { class: 'note-tag', 'data-tag': tag[2] }))
    }
    for (const date of text.matchAll(DATE)) {
      const from = at + date.index, to = from + date[0].length
      const late = date[1] === '📅' && date[2] < dayKey() ? ' late' : date[2] === dayKey() ? ' now' : ''
      out.push(Decoration.inline(from, to, inside(from, to) ? { class: 'note-date open' } : { class: `note-date${late}${date[1] === '✅' ? ' done' : ''}`, 'data-say': `${date[1]} ${sayDay(date[2])}` }))
    }
    for (const often of text.matchAll(REPEAT)) out.push(Decoration.inline(at + often.index, at + often.index + often[0].length, { class: 'note-repeat' }))
    return true
  })
  // The block the cursor is in, for writing with everything else at rest.
  const { $from } = selection
  if ($from.depth > 0) out.push(Decoration.node($from.before(1), $from.after(1), { class: 'here' }))
  return DecorationSet.create(doc, out)
}

const live = $prose(() => new Plugin<{ folds: number[]; set: DecorationSet }>({
  key,
  state: {
    init: (_, state) => ({ folds: [], set: draw(state, []) }),
    apply: (tr, old, _before, state) => {
      const flip = tr.getMeta(key) as number | undefined
      if (!tr.docChanged && !tr.selectionSet && flip === undefined) return old
      let folds = tr.docChanged ? old.folds.map(at => tr.mapping.mapResult(at)).filter(found => !found.deleted).map(found => found.pos) : old.folds
      if (flip !== undefined) folds = folds.includes(flip) ? folds.filter(at => at !== flip) : [...folds, flip]
      folds = folds.filter(at => state.doc.nodeAt(at)?.type.name === 'heading')
      return { folds, set: draw(state, folds) }
    },
  },
  props: {
    decorations: state => key.getState(state)?.set,
    handleDOMEvents: {
      click: (view, event) => {
        const target = event.target as HTMLElement
        const fold = target.closest<HTMLElement>('.fold')
        if (fold) {
          event.preventDefault()
          const at = view.posAtDOM(fold.parentElement!, 0) - 1
          view.dispatch(view.state.tr.setMeta(key, at).setMeta('addToHistory', false))
          return true
        }
        const icon = target.closest<HTMLElement>('.box-icon')
        if (icon) { event.preventDefault(); foldBox(view, icon); return true }
        const tag = target.closest<HTMLElement>('.note-tag')
        // A tap on a tag puts the cursor there to change it; with Ctrl, or a double tap, it shows every note with that tag.
        if (tag && (event.ctrlKey || event.metaKey || event.detail === 2)) {
          event.preventDefault()
          window.dispatchEvent(new CustomEvent('sidepage:notes-desk', { detail: { tab: 'notes', tag: tag.dataset.tag } }))
          return true
        }
        return false
      },
    },
  },
}))
function foldBox(view: EditorView, icon: HTMLElement) {
  const start = view.posAtDOM(icon.parentElement!, 0)
  const $at = view.state.doc.resolve(start)
  const found = $at.parent.textContent.match(MARK)
  if (!found) return
  const from = $at.start() + found[1].length + 3
  view.dispatch(view.state.tr.insertText(found[2] === '-' ? '+' : '-', from, from + found[2].length).setMeta('addToHistory', false))
}

export const addLive = (crepe: Crepe) => { crepe.editor.use(live) }

// Fold or open every heading at once.
export const foldAll = (crepe: Crepe | null, away: boolean) => crepe?.editor.action(ctx => {
  const view = ctx.get(editorViewCtx)
  const now = key.getState(view.state)?.folds ?? []
  const flips: number[] = []
  view.state.doc.forEach((node: ProseNode, at: number) => { if (node.type.name === 'heading' && now.includes(at) !== away) flips.push(at) })
  for (const at of flips) view.dispatch(view.state.tr.setMeta(key, at).setMeta('addToHistory', false))
})
