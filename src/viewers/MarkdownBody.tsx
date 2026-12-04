import { useEffect, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import rehypeHighlight from 'rehype-highlight'
import 'katex/dist/katex.min.css'
import lightLook from 'github-markdown-css/github-markdown-light.css?inline'
import darkLook from 'github-markdown-css/github-markdown-dark.css?inline'
import lightCode from 'highlight.js/styles/github.css?inline'
import darkCode from 'highlight.js/styles/github-dark.css?inline'
import { useTheme } from '../lib/theme'

// A Markdown file shown the way GitHub shows it: headings, tables, task lists, code in colour, maths, footnotes
// and the HTML a README carries. The same parser as Streamdown (react-markdown with GitHub's flavour, maths and
// code colouring), dressed in github-markdown-css, light or dark with Sidepage's theme.
export default function MarkdownBody({ text, onLink }: { text: string; onLink(href: string): void }) {
  const theme = useTheme()
  useEffect(() => {
    let style = document.querySelector<HTMLStyleElement>('style[data-markdown-look]')
    if (!style) {
      style = document.createElement('style')
      style.dataset.markdownLook = ''
      document.head.appendChild(style)
    }
    style.textContent = theme === 'dark' ? `${darkLook}\n${darkCode}` : `${lightLook}\n${lightCode}`
  }, [theme])
  const components = useMemo(() => ({
    // A link to a page on the web opens as a tab of its own; one to a place in this file scrolls to it.
    a: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
      <a {...rest} href={href} onClick={e => {
        if (!href || href.startsWith('#')) return
        e.preventDefault()
        onLink(href)
      }}>{children}</a>
    ),
  }), [onLink])
  return (
    <article className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeRaw, rehypeKatex, [rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={components}>
        {text}
      </ReactMarkdown>
    </article>
  )
}
