import { addon, fromNpm } from './addons'
import { extensionOf } from './platform'

// Code laid out tidily, as "Format Document" does in VS Code: Prettier (MIT) for JavaScript, TypeScript, JSON, CSS,
// SCSS, Less, HTML, Vue, Markdown, YAML and GraphQL, sql-formatter (MIT) for SQL, and a few lines here for XML; and
// JSON, XML and CSS squeezed onto as few lines as they can take. Each is fetched the first time it is needed.
const PRETTIER = 'prettier@3.10.3'
type Prettier = { format(text: string, options: Record<string, unknown>): Promise<string> }

// Prettier's parser for each ending, and the plugins that parser needs.
const PARSERS: [string[], string, string[]][] = [
  [['js', 'mjs', 'cjs', 'jsx', 'es6'], 'babel', ['babel', 'estree']],
  [['ts', 'tsx', 'mts', 'cts'], 'typescript', ['typescript', 'estree']],
  [['json', 'jsonc', 'webmanifest', 'har', 'babelrc', 'eslintrc', 'prettierrc', 'jshintrc', 'map', 'avsc', 'jsonld', 'sarif', 'code-workspace', 'swcrc', 'tfstate', 'mcmeta', 'uproject', 'uplugin', 'arb', 'lottie', 'geojson', 'topojson', 'ipynb'], 'json', ['babel', 'estree']],
  [['json5'], 'json5', ['babel', 'estree']],
  [['css', 'pcss', 'postcss', 'wxss'], 'css', ['postcss']],
  [['scss'], 'scss', ['postcss']],
  [['less'], 'less', ['postcss']],
  [['html', 'htm', 'xhtml'], 'html', ['html']],
  [['vue'], 'vue', ['html', 'babel', 'estree']],
  [['md', 'markdown', 'mdown', 'mkd', 'mkdn'], 'markdown', ['markdown']],
  [['mdx'], 'mdx', ['markdown']],
  [['yaml', 'yml'], 'yaml', ['yaml']],
  [['graphql', 'gql', 'graphqls'], 'graphql', ['graphql']],
]
const SQL = ['sql', 'ddl', 'dml', 'hql', 'mysql', 'pgsql', 'psql']
const XML = (ext: string, language: string) => language === 'xml' && !['vue', 'svelte', 'astro', 'cshtml', 'razor', 'aspx', 'ascx', 'master', 'cfm', 'cfml', 'jspx'].includes(ext)
const COMPACT = ['json', 'css', 'xml']

const parserFor = (name: string) => PARSERS.find(([endings]) => endings.includes(extensionOf(name)))

export const canTidy = (name: string, language: string) => !!parserFor(name) || SQL.includes(extensionOf(name)) || XML(extensionOf(name), language)
export const canCompact = (name: string, language: string) => {
  const parser = parserFor(name)?.[1]
  return (parser === 'json' || parser === 'css') || XML(extensionOf(name), language) || COMPACT.includes(language)
}

export async function tidy(text: string, name: string, language: string): Promise<string> {
  const ext = extensionOf(name)
  if (XML(ext, language)) return tidyXml(text)
  if (SQL.includes(ext)) {
    const { format } = await addon<{ format(text: string, options?: Record<string, unknown>): string }>(fromNpm('sql-formatter@15.10.1'))
    const dialect = ext === 'mysql' ? 'mysql' : ext === 'pgsql' || ext === 'psql' ? 'postgresql' : ext === 'hql' ? 'hive' : 'sql'
    return format(text, { language: dialect, keywordCase: 'upper' })
  }
  const found = parserFor(name)
  if (!found) throw new Error('This kind of file has no tidy layout here.')
  const [, parser, plugins] = found
  // Plain JSON opened out fully, every value on its line, as VS Code does (Prettier would keep a short object on one
  // line); JSON with comments goes to Prettier, which keeps them.
  if (parser === 'json') { try { return JSON.stringify(JSON.parse(text), null, 2) + '\n' } catch { /* comments, or not JSON: Prettier says */ } }
  const [prettier, ...loaded] = await Promise.all([
    addon<Prettier>(fromNpm(PRETTIER, 'standalone.mjs')),
    ...plugins.map(plugin => addon<{ default?: unknown }>(fromNpm(PRETTIER, `plugins/${plugin}.mjs`))),
  ])
  return prettier.format(text, { parser, plugins: loaded.map(p => p.default ?? p), printWidth: 100, proseWrap: 'preserve' })
}

export function compact(text: string, name: string, language: string): string {
  const parser = parserFor(name)?.[1]
  if (parser === 'json' || language === 'json') return JSON.stringify(JSON.parse(withoutJsonComments(text)))
  if (XML(extensionOf(name), language)) return new XMLSerializer().serializeToString(trimmedXml(text))
  // CSS: comments and the room around its marks taken out.
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>~+])\s*/g, '$1').replace(/;}/g, '}').trim()
}

// Comments in JSON (as VS Code's settings keep them) are left out, never what is inside a string.
const withoutJsonComments = (text: string) => text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? '')

function parseXml(text: string) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const error = doc.querySelector('parsererror')
  if (error) throw new Error(`This XML is not well formed: ${(error.textContent ?? '').split('\n').find(Boolean)?.trim() ?? 'it could not be read'}.`)
  return doc
}
// The text between tags that is only room (spaces and new lines) taken out.
function trimmedXml(text: string) {
  const doc = parseXml(text)
  const walk = (node: Node) => { for (const child of [...node.childNodes]) { if (child.nodeType === 3 && !child.nodeValue?.trim()) child.remove(); else walk(child) } }
  walk(doc)
  return doc
}
function tidyXml(text: string) {
  const doc = trimmedXml(text)
  const declaration = /^\s*<\?xml[^>]*\?>/.exec(text)?.[0].trim()
  const out: string[] = []
  const attrs = (el: Element) => [...el.attributes].map(a => ` ${a.name}="${a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`).join('')
  const serial = new XMLSerializer()
  const write = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth)
    if (node.nodeType === 1) {
      const el = node as Element
      const kids = [...el.childNodes]
      if (!kids.length) { out.push(`${pad}<${el.tagName}${attrs(el)}/>`); return }
      // Text alone inside a tag stays on its line: <title>Hello</title>.
      if (kids.every(k => k.nodeType === 3 || k.nodeType === 4)) { out.push(`${pad}<${el.tagName}${attrs(el)}>${kids.map(k => serial.serializeToString(k)).join('').trim()}</${el.tagName}>`); return }
      out.push(`${pad}<${el.tagName}${attrs(el)}>`)
      for (const kid of kids) write(kid, depth + 1)
      out.push(`${pad}</${el.tagName}>`)
    } else if (node.nodeType === 3) out.push(pad + serial.serializeToString(node).trim())
    else out.push(pad + serial.serializeToString(node))
  }
  for (const node of [...doc.childNodes]) write(node, 0)
  return [declaration, ...out].filter(Boolean).join('\n') + '\n'
}
