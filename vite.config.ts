import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

// The slide editor's stand-in fonts (Carlito for Calibri, Liberation for Arial and Times, Noto for maths and
// symbols…, about 14 MB) are fetched from the font package itself on jsDelivr the first time a deck is edited, as
// Sidepage's other engines are, instead of being packed into the app. The files are the same ones, of the same version.
const FONTS = '@docx-editor.dev/fonts'
const fontsVersion = JSON.parse(readFileSync(new URL(`./node_modules/${FONTS}/package.json`, import.meta.url), 'utf8')).version as string
const fontsFromCdn = {
  name: 'fonts-from-cdn',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.replace(/\\/g, '/').includes(`/node_modules/${FONTS}/dist/`) || !code.includes('../assets/')) return null
    return code.replace(/new URL\((["'])\.\.\/assets\/([^"']+)\1,\s*import\.meta\.url\)/g, (_m, _q, file) => `new URL(${JSON.stringify(`https://cdn.jsdelivr.net/npm/${FONTS}@${fontsVersion}/assets/${file}`)})`)
  },
}

// Word 97 to 2003 files keep each colour twice: the nearest of 16 old ones, then the exact one (sprmCCv, 0x6870).
// @file-viewer/doc reads only the first, so Word's blue headings came out bright cyan. The exact colour is read here
// too, into the same property: whichever comes last in the file wins, as in Word. An unexpected new version of the
// package stops the build instead of quietly losing the colours.
const docExactColours = {
  name: 'doc-exact-colours',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    const file = id.replace(/\\/g, '/').split('?')[0].split('/node_modules/@file-viewer/doc/dist/')[1]
    const swap = (from: string, to: string) => {
      if (!code.includes(from)) throw new Error(`@file-viewer/doc has changed (${file}): look again at doc-exact-colours in vite.config.ts`)
      return code.replace(from, () => to)
    }
    // A colour is stored as red, green, blue and a last byte that is 0xff for "automatic". White
    // stays number 8, which the package turns black where it could not be read.
    if (file === 'msdoc/sprm.js') return swap('case SprmCodes.sprmCIco:', "case 0x6870: return setMeta('char', 'colorIndex', bytes[3] === 0xff ? 0 : bytes[0] + bytes[1] + bytes[2] === 765 ? 8 : '#' + [0, 1, 2].map(i => (bytes[i] ?? 0).toString(16).padStart(2, '0')).join(''), raw, bytes);\n        case SprmCodes.sprmCIco:")
    if (file === 'render/html.js') return swap(
      `if (styleState.colorIndex && COLOR_INDEX_MAP[styleState.colorIndex])\n        style.color = COLOR_INDEX_MAP[styleState.colorIndex];`,
      `if (typeof styleState.colorIndex === 'string') style.color = styleState.colorIndex;\n    else if (styleState.colorIndex && COLOR_INDEX_MAP[styleState.colorIndex])\n        style.color = COLOR_INDEX_MAP[styleState.colorIndex];`)
    return null
  },
}

// https://vite.dev/config/
export default defineConfig({
  // Relative paths, so the same build runs in Tauri, at a site root, or under a sub-path such as GitHub Pages.
  base: './',
  // The version, shown in the More menu (asked for when something goes wrong), and the store a build is made
  // for: 'play' for Google Play, which updates the app itself (so the app must not).
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? ''), __STORE__: JSON.stringify(process.env.SIDEPAGE_STORE ?? '') },
  plugins: [
    fontsFromCdn,
    docExactColours,
    react(),
    // The AI models' engine (ONNX Runtime, about 40 MB) is not packed into the app: it is fetched the first time a
    // model runs (src/lib/addons.ts), so installing Sidepage stays light.
    {
      name: 'sidepage-no-ort-wasm',
      apply: 'build',
      generateBundle(_options, bundle) {
        for (const name of Object.keys(bundle)) if (/ort-wasm[^/]*\.wasm$/.test(name)) delete bundle[name]
      },
    },
    // Installable web app for phones, tablets, iPads and Chromebooks; works offline once opened.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'excalidraw/**/*', 'libarchive/*', 'djvu/*'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        // The speech and meaning engine (ONNX Runtime, 27 MB) is fetched only when those are first used.
        globIgnores: ['**/ort-wasm*', 'docs/**', 'recorder.html'],
        // The documentation under docs/ is its own site: the app must not answer for its pages.
        navigateFallbackDenylist: [/\/docs\//],
        // A new version takes over as soon as it is fetched, in every open page, and reloads documentation pages
        // an older version had answered with the app (see public/sw-docs.js).
        skipWaiting: true,
        clientsClaim: true,
        importScripts: ['sw-docs.js'],
      },
      manifest: {
        name: 'Sidepage',
        short_name: 'Sidepage',
        description: 'Read books, documents and slides with your notes alongside',
        display: 'standalone',
        start_url: '.',
        // Held or right-clicked, the app's icon offers these.
        shortcuts: [
          { name: 'Quick note', url: './#new-note', icons: [{ src: 'icon-256.png', sizes: '256x256' }] },
          { name: 'Today’s journal', url: './#journal', icons: [{ src: 'icon-256.png', sizes: '256x256' }] },
        ],
        background_color: '#f2f3f5',
        theme_color: '#2e3035',
        icons: [
          { src: 'icon-256.png', sizes: '256x256', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // Tauri expects a fixed port and its own console output left alone.
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  // Besides the app itself, the small page that records the screen in Sidepage for Windows (src/recorder.ts).
  build: { rolldownOptions: { input: { main: 'index.html', recorder: 'recorder.html' } } },
  optimizeDeps: {
    // Only the app's own page: left to itself the scan also crawls the HTML in the Rust build and the store folders.
    entries: ['index.html'],
    // The viewers load lazily; listing them stops Vite re-bundling mid-session.
    include: [
      'jszip', 'docx-preview', 'page-flip', 'pdfjs-dist',
      'pdfjs-dist/web/pdf_viewer.mjs', '@excalidraw/excalidraw', 'mind-elixir',
      'function-plot', 'mathjs', 'smiles-drawer', 'text-readability', 'crossword-layout-generator', 'text-vide', '@rsvp-engine/core', 'epub-gen-memory/bundle', 'sentiment', 'leaflet', 'diff', '@breezystack/lamejs', 'pdf-lib', 'nerdamer', 'abcjs', 'jsxgraph', 'katex', 'trystero', 'ai', '@ai-sdk/google', '@ai-sdk/anthropic', '@ai-sdk/openai', '@ai-sdk/openai-compatible',
      '@milkdown/crepe', '@milkdown/kit/utils', '@milkdown/kit/core', '@milkdown/kit/prose/state', '@milkdown/kit/component/image-block',
      'idb-keyval', 'dockview-react', 'rtf.js', 'odf-kit/odt/to-html', 'dompurify', 'libarchive.js', '@extend-ai/react-pptx', 'react-error-boundary', 'force-graph', 'ts-fsrs', 'lucide-react',
    ],
    // ffmpeg.wasm starts its own worker, which a pre-bundle would break.
    // @file-viewer/doc is corrected as it is loaded (docExactColours), which a pre-bundle would skip.
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@file-viewer/doc'],
  },
})
