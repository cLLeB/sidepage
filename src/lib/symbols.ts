// The functions, classes and other named parts of a source file, found line by line as an editor's Outline finds
// them without a language server: by the way each language writes them. Good enough to find one's way.
export type Symbol = { line: number; name: string; kind: 'class' | 'function' | 'method' | 'type' | 'section' | 'table' | 'key'; depth: number }

const NOT_NAMES = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'do', 'try', 'with', 'using', 'lock', 'foreach', 'new', 'throw', 'await', 'sizeof', 'typeof', 'function', 'elif', 'match'])
type Rule = [RegExp, Symbol['kind'], number]
const C_LIKE: Rule[] = [
  [/^\s*(?:(?:public|private|protected|internal|static|abstract|sealed|final|partial|export|default|data|open|inline|template<[^>]*>)\s+)*(class|struct|interface|enum|record|union|trait|object)\s+([A-Za-z_]\w*)/, 'class', 2],
  [/^\s*(?:(?:public|private|protected|internal|static|virtual|override|abstract|async|final|extern|inline|const|unsafe|synchronized|native|fun|func|suspend|operator)\s+)*[\w:<>[\],*&?\s]*?\b([A-Za-z_~]\w*)\s*\([^;{]*\)\s*(?:const\s*)?(?:noexcept\s*)?(?:->\s*[\w:<>*&]+\s*)?(?:throws\s+[\w.,\s]+)?\{?\s*$/, 'function', 1],
]
const RULES: Record<string, Rule[]> = {
  python: [[/^\s*class\s+([A-Za-z_]\w*)/, 'class', 1], [/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/, 'function', 1]],
  javascript: [
    [/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/, 'class', 1],
    [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/, 'function', 1],
    [/^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=>/, 'function', 1],
    [/^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/, 'type', 1],
    [/^\s+(?:(?:public|private|protected|static|readonly|async|get|set|override)\s+)*([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/, 'method', 1],
  ],
  go: [[/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/, 'function', 1], [/^type\s+([A-Za-z_]\w*)\s+(?:struct|interface)/, 'class', 1]],
  rust: [[/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+([A-Za-z_]\w*)/, 'function', 1], [/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:struct|enum|trait|union|mod)\s+([A-Za-z_]\w*)/, 'class', 1], [/^\s*impl(?:<[^>]*>)?\s+([\w:<>, ]+?)\s*(?:for\s+[\w:<>]+\s*)?\{/, 'type', 1]],
  ruby: [[/^\s*(?:class|module)\s+([A-Z][\w:]*)/, 'class', 1], [/^\s*def\s+(?:self\.)?([\w?!=]+)/, 'function', 1]],
  php: [[/^\s*(?:abstract\s+|final\s+)?(?:class|interface|trait|enum)\s+([A-Za-z_]\w*)/, 'class', 1], [/^\s*(?:(?:public|private|protected|static|abstract|final)\s+)*function\s+&?([A-Za-z_]\w*)/, 'function', 1]],
  lua: [[/^\s*(?:local\s+)?function\s+([\w.:]+)/, 'function', 1]],
  bash: [[/^\s*(?:function\s+)?([A-Za-z_][\w-]*)\s*\(\)\s*\{?/, 'function', 1]],
  powershell: [[/^\s*function\s+([\w-]+)/i, 'function', 1], [/^\s*class\s+(\w+)/i, 'class', 1]],
  sql: [[/^\s*create\s+(?:or\s+replace\s+)?(?:temporary\s+|temp\s+)?(?:table|view|function|procedure|index|trigger|materialized\s+view)\s+(?:if\s+not\s+exists\s+)?([\w."[\]`]+)/i, 'table', 1]],
  r: [[/^\s*([A-Za-z_.][\w.]*)\s*(?:<-|=)\s*function\s*\(/, 'function', 1]],
  julia: [[/^\s*function\s+([\w.!]+)/, 'function', 1], [/^\s*(?:mutable\s+)?struct\s+(\w+)/, 'class', 1]],
  elixir: [[/^\s*defmodule\s+([\w.]+)/, 'class', 1], [/^\s*defp?\s+([\w?!]+)/, 'function', 1]],
  haskell: [[/^([a-z_][\w']*)\s*::/, 'function', 1], [/^(?:data|newtype|class|type)\s+([A-Z]\w*)/, 'class', 1]],
  markdown: [[/^(#{1,6})\s+(.+?)\s*#*\s*$/, 'section', 2]],
  latex: [[/^\s*\\(?:part|chapter|section|subsection|subsubsection)\*?\{([^}]*)\}/, 'section', 1]],
  yaml: [[/^([A-Za-z_][\w-]*)\s*:/, 'key', 1]],
  ini: [[/^\s*\[([^\]]+)\]/, 'section', 1]],
  toml: [[/^\s*\[\[?([^\]]+)\]\]?/, 'section', 1]],
  css: [[/^([^\s{@/][^{]*?)\s*\{/, 'key', 1], [/^(@media[^{]*)\{/, 'section', 1]],
}
for (const name of ['typescript']) RULES[name] = RULES.javascript
for (const name of ['java', 'csharp', 'cpp', 'c', 'dart', 'objectivec', 'vala', 'groovy', 'arduino', 'd']) RULES[name] = C_LIKE
// Kotlin, Swift and Scala name what they declare, so only that is taken.
RULES.kotlin = [C_LIKE[0], [/^\s*(?:(?:public|private|protected|internal|override|open|suspend|inline|operator|abstract)\s+)*fun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?([A-Za-z_]\w*)/, 'function', 1]]
RULES.swift = [C_LIKE[0], [/^\s*(?:(?:public|private|fileprivate|internal|open|static|class|override|mutating|@\w+)\s+)*func\s+([A-Za-z_]\w*)/, 'function', 1]]
RULES.scala = [C_LIKE[0], [/^\s*(?:(?:private|protected|override|final|implicit)\s+)*def\s+([A-Za-z_]\w*)/, 'function', 1]]
for (const name of ['scss', 'less']) RULES[name] = RULES.css

export const hasSymbols = (language: string) => !!RULES[language]

export function symbolsOf(text: string, language: string): Symbol[] {
  const rules = RULES[language]
  if (!rules) return []
  const out: Symbol[] = []
  const lines = text.split('\n')
  let inClass = -1
  for (let i = 0; i < lines.length && out.length < 5000; i++) {
    const line = lines[i]
    if (line.length > 400 || !line.trim()) continue
    for (const [pattern, kind, group] of rules) {
      const m = pattern.exec(line)
      if (!m) continue
      const name = (m[group] ?? '').trim()
      if (!name || NOT_NAMES.has(name)) continue
      const indent = /^\s*/.exec(line)![0].replace(/\t/g, '    ').length
      // A Markdown heading's depth is its level; elsewhere, how far the line is indented.
      const depth = language === 'markdown' ? m[1].length - 1 : Math.min(4, Math.round(indent / 4))
      if (kind === 'class') inClass = indent
      out.push({ line: i + 1, name: language === 'markdown' ? name : name.replace(/\s+/g, ' '), kind: kind === 'function' && inClass >= 0 && indent > inClass ? 'method' : kind, depth })
      break
    }
  }
  return out
}
