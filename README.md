# Sidepage

Read on one side, think on the other. Sidepage opens a book, a document or a slide deck and puts your
notes, drawings and mind maps right beside it.

**[Documentation: how to do anything in Sidepage, step by step](https://clleb.github.io/sidepage/docs/)** · [Download](https://github.com/cLLeB/sidepage/releases/latest) · [Open the web app](https://clleb.github.io/sidepage/)

Sidepage builds almost nothing itself. It is a thin shell that joins existing open-source projects and open
services, each fetched or bundled as it is and credited here by area (the same list is in the
[documentation](https://clleb.github.io/sidepage/docs/reference/credits)). Many of them are fetched from
[jsDelivr](https://www.jsdelivr.com) the first time they are needed, so the app itself stays small.

## Built on

### Opening files

Every kind of file Sidepage reads, each by the project that knows it best.

| Part | Project | Licence |
| --- | --- | --- |
| PDF reader | [PDF.js](https://github.com/mozilla/pdf.js) | Apache-2.0 |
| PDF pages, zoom and drawing | [EmbedPDF](https://github.com/embedpdf/embed-pdf-viewer) on Google's [PDFium](https://pdfium.googlesource.com/pdfium/) | Apache-2.0, BSD-3-Clause |
| EPUB, MOBI, AZW3, FB2, comics | [foliate-js](https://github.com/johnfactotum/foliate-js) | MIT |
| DjVu | [DjVu.js](https://github.com/RussCoder/djvujs) | GPL-2.0 |
| Word (.docx) | [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) | Apache-2.0 |
| Word 97 to 2003 (.doc) | [@file-viewer/doc](https://www.npmjs.com/package/@file-viewer/doc) | MIT |
| PowerPoint | [react-pptx](https://www.npmjs.com/package/@extend-ai/react-pptx) | MIT |
| RTF | [rtf.js](https://github.com/tbluemel/rtf.js) | MIT |
| OpenDocument | [odf-kit](https://www.npmjs.com/package/odf-kit) | Apache-2.0 |
| Comic archives | [libarchive.js](https://github.com/nika-begiashvili/libarchivejs) | MIT |
| Spreadsheets | [SheetJS](https://github.com/SheetJS/sheetjs) | Apache-2.0 |
| 3D and CAD models | [Online 3D Viewer](https://github.com/kovacsv/Online3DViewer) | MIT |
| KiCad schematics and boards | [KiCanvas](https://github.com/theacodes/kicanvas) | MIT |
| Gerber and drill files | [tracespace](https://github.com/tracespace/tracespace) | MIT |
| LaTeX | [LaTeX.js](https://github.com/michael-brade/LaTeX.js) | MIT |
| Sheet music | [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) | BSD-3-Clause |
| Molecules and proteins | [3Dmol.js](https://github.com/3dmol/3Dmol.js) | BSD-3-Clause |
| Audiobook chapters and covers | [music-metadata](https://github.com/Borewit/music-metadata) | MIT |
| Map files (GPX, KML, TCX) | [togeojson](https://github.com/placemark/togeojson), [TopoJSON client](https://github.com/topojson/topojson-client), [Leaflet](https://github.com/Leaflet/Leaflet) with [OpenStreetMap](https://www.openstreetmap.org) and [OpenTopoMap](https://opentopomap.org) | BSD-2-Clause, ISC, BSD-2-Clause; map data ODbL, CC BY-SA |
| Offline libraries (ZIM: Wikipedia and the Kiwix library) | Read straight from the open [ZIM format](https://wiki.openzim.org/wiki/ZIM_file_format) of [openZIM](https://openzim.org), with [fzstd](https://github.com/101arrowz/fzstd) and [xz-decompress](https://github.com/httptoolkit/xz-decompress) | MIT, MIT |
| Archives (zip, 7z, RAR, tar and more) | [libarchive.js](https://github.com/nika-begiashvili/libarchivejs) | MIT |
| Email (.eml, .mbox) | [postal-mime](https://github.com/postalsys/postal-mime) | MIT-0 |
| Outlook email (.msg) | [msgreader](https://github.com/HiraokaHyperTools/msgreader) | Apache-2.0 |
| Fonts | [opentype.js](https://github.com/opentypejs/opentype.js) | MIT |
| iPhone photos (HEIC) | [libheif-js](https://github.com/catdad-experiments/libheif-js) on [libheif](https://github.com/strukturag/libheif) | LGPL-3.0 |
| Photoshop files with their layers | [ag-psd](https://github.com/Agamnentzar/ag-psd) | MIT |
| TIFF | [UTIF.js](https://github.com/photopea/UTIF.js) | MIT |
| Targa | [tga-js](https://github.com/vthibault/tga.js) | MIT |
| JPEG XL | [jSquash](https://github.com/jamsinclair/jSquash) | Apache-2.0 |
| Questions in SQL over tables (CSV, spreadsheets, Parquet, JSON lines) | [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) | MIT |
| draw.io diagrams | [diagrams.net viewer](https://github.com/jgraph/drawio) | Apache-2.0 |
| Excalidraw drawings | [Excalidraw](https://github.com/excalidraw/excalidraw) | MIT |
| Mermaid and Graphviz files | [Mermaid](https://github.com/mermaid-js/mermaid), [Viz.js](https://github.com/mdaines/viz-js) | MIT, MIT |
| CAD drawings (DXF) with their layers | [dxf-viewer](https://github.com/vagran/dxf-viewer) on [three.js](https://github.com/mrdoob/three.js) | MPL-2.0, MIT |
| MIDI, played and drawn | [html-midi-player](https://github.com/cifkao/html-midi-player) on [Magenta.js](https://github.com/magenta/magenta-js) | BSD-2-Clause, Apache-2.0 |
| SQLite databases | [sql.js](https://github.com/sql-js/sql.js) | MIT |
| Reference lists (BibTeX, RIS) | [citation-js](https://github.com/citation-js/citation-js) with the [CSL styles](https://github.com/citation-style-language/styles) | MIT, CC-BY-SA-3.0 |
| Converting documents (Word, OpenDocument, EPUB, Markdown, HTML, LaTeX, Typst, RTF, PowerPoint) | [Pandoc](https://github.com/jgm/pandoc), its own WebAssembly build through [pandoc-wasm](https://github.com/pandoc/pandoc-wasm) | GPL-2.0-or-later |
| Files locked with a password (.age) | [typage](https://github.com/FiloSottile/typage), the [age](https://age-encryption.org) format's own TypeScript version | BSD-3-Clause |
| Waveforms of recordings | [wavesurfer.js](https://github.com/katspaugh/wavesurfer.js) | BSD-3-Clause |
| Finding podcasts | [Apple's podcast directory search](https://performance-partners.apple.com/search-api) (online service, no account) | |
| Converting and cutting recordings | [FFmpeg](https://ffmpeg.org) through [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) | MIT, its core GPL-2.0-or-later |
| PDF passwords and smaller PDFs | [QPDF](https://github.com/qpdf/qpdf) through [qpdf-wasm](https://github.com/neslinesli93/qpdf-wasm) | Apache-2.0, ISC |
| Page turning | [StPageFlip](https://github.com/Nodlik/StPageFlip) | MIT |

### Reading aids and voices

Help for reading the page in front of you.

| Part | Project | Licence |
| --- | --- | --- |
| Natural voices | [Piper](https://github.com/rhasspy/piper) through [piper-tts-web](https://github.com/Mintplex-Labs/piper-tts-web) | MIT |
| Natural voices (Kokoro) | [kokoro-js](https://github.com/hexgrad/kokoro) with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | Apache-2.0 |
| Speed reading | [rsvp-engine](https://github.com/altunmustafa/rsvp-engine) | MIT |
| Bold word starts | [text-vide](https://github.com/Gumball12/text-vide) | MIT |
| Reading typefaces | [OpenDyslexic](https://opendyslexic.org), [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/), [Lexend](https://www.lexend.com), through [Fontsource](https://fontsource.org) | OFL-1.1 |
| Voice commands | [Vosk](https://github.com/alphacep/vosk-api) through [vosk-browser](https://github.com/ccoreilly/vosk-browser) | Apache-2.0 |
| Reading text in pictures | [Tesseract.js](https://github.com/naptha/tesseract.js) | Apache-2.0 |
| Page scanner | [jscanify](https://github.com/puffinsoft/jscanify) on [OpenCV.js](https://github.com/opencv/opencv) | MIT, Apache-2.0 |
| Barcode scanner | [ZXing for JavaScript](https://github.com/zxing-js/browser) | MIT |
| Background removal | [ISNet](https://github.com/xuebinqin/DIS) (ONNX build on Hugging Face) | AGPL-3.0 |

### Languages

Reading and practising in other languages.

| Part | Project | Licence |
| --- | --- | --- |
| Which language a text is in | [franc](https://github.com/wooorm/franc) | MIT |
| Grammar in colour | [compromise](https://github.com/spencermountain/compromise) | MIT |
| Pinyin | [pinyin-pro](https://github.com/zh-lx/pinyin-pro) | MIT |
| Chinese stroke order | [Hanzi Writer](https://github.com/chanind/hanzi-writer) | MIT |
| Japanese furigana | [kuromoji.js](https://github.com/takuyaa/kuromoji.js) | Apache-2.0 |
| Language practice | [MyMemory](https://mymemory.translated.net) (online service) for translations, [Whisper](https://github.com/openai/whisper) for saying it back, [jsdiff](https://github.com/kpdecker/jsdiff) for checking | MIT, BSD-3-Clause |
| Encyclopedia in Look up | [Wikipedia REST API](https://en.wikipedia.org/api/rest_v1/) | CC BY-SA |

### Notes

The three kinds of notes, and everything that can go inside a written note.

| Part | Project | Licence |
| --- | --- | --- |
| Written notes | [Milkdown](https://github.com/Milkdown/milkdown) | MIT |
| Canvas | [Excalidraw](https://github.com/excalidraw/excalidraw) | MIT |
| Mind maps | [Mind Elixir](https://github.com/SSShooter/mind-elixir-core) | MIT |
| Diagrams from text | [Mermaid](https://github.com/mermaid-js/mermaid) | MIT |
| Formulas | [KaTeX](https://github.com/KaTeX/KaTeX) | MIT |
| Equation editor | [MathLive](https://github.com/arnog/mathlive) | MIT |
| Charts in notes | [Vega-Lite](https://github.com/vega/vega-lite) | BSD-3-Clause |
| Timing diagrams in notes | [WaveDrom](https://github.com/wavedrom/wavedrom) | MIT |
| Graphs in notes | [Graphviz](https://graphviz.org) through [Viz.js](https://github.com/mdaines/viz-js) | EPL-2.0, MIT |
| TikZ drawings in notes | [TikZJax](https://github.com/kisonecat/tikzjax) | GPL-3.0 |
| Circuits in notes | [CircuitJS](https://github.com/pfalstad/circuitjs1) by Paul Falstad | GPL-2.0 |
| Typst in notes | [Typst](https://github.com/typst/typst) through [typst.ts](https://github.com/Myriad-Dreamin/typst.ts) | Apache-2.0 |
| R in notes | [webR](https://github.com/r-wasm/webr) | GPL-3.0 (its R binaries), MIT |
| Code, algebra, music and geometry in notes | [Pyodide](https://github.com/pyodide/pyodide), [nerdamer](https://github.com/jiggzson/nerdamer), [abcjs](https://github.com/paulrosen/abcjs), [JSXGraph](https://github.com/jsxgraph/jsxgraph), [PubChem](https://pubchem.ncbi.nlm.nih.gov) (online service) | MPL-2.0, Apache-2.0, MIT, LGPL-3.0 |
| Graphs of formulas | [function-plot](https://github.com/mauriciopoppe/function-plot) | MIT |
| Molecules | [SmilesDrawer](https://github.com/reymond-group/smilesDrawer) | MIT |
| Sums and units | [math.js](https://github.com/josdejong/mathjs) | Apache-2.0 |
| Code in colour | [highlight.js](https://github.com/highlightjs/highlight.js) | BSD-3-Clause |
| Notes and answers shown formatted | [react-markdown](https://github.com/remarkjs/react-markdown) with [remark-gfm](https://github.com/remarkjs/remark-gfm), [remark-math](https://github.com/remarkjs/remark-math), [rehype-katex](https://github.com/remarkjs/remark-math), [rehype-highlight](https://github.com/rehypejs/rehype-highlight), [marked](https://github.com/markedjs/marked) and [github-markdown-css](https://github.com/sindresorhus/github-markdown-css) | MIT |
| Notes as slides | [Marp](https://github.com/marp-team/marp-core) | MIT |
| Notes as PowerPoint | [PptxGenJS](https://github.com/gitbrent/PptxGenJS) | MIT |
| Word export | [docx](https://github.com/dolanmiu/docx) | MIT |
| E-book export | [epub-gen-memory](https://github.com/cpiber/epub-gen-memory) | MIT |
| Speech into text | [Whisper](https://github.com/openai/whisper) through [transformers.js](https://github.com/huggingface/transformers.js) | MIT, Apache-2.0 |
| Spelling and grammar | [LanguageTool](https://github.com/languagetool-org/languagetool) (online service) | LGPL-2.1 |
| Spelling on this device | [nspell](https://github.com/wooorm/nspell) with [Hunspell dictionaries](https://github.com/wooorm/dictionaries) | MIT, LGPL/MPL |
| Style hints | [write-good](https://github.com/btford/write-good) | MIT |

### Study

Cards, exams, guides and maps made from your own reading.

| Part | Project | Licence |
| --- | --- | --- |
| Flashcard scheduling | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | MIT |
| Anki decks (saving and bringing in) | [anki-apkg-export](https://github.com/repeat-space/anki-apkg-export), [sql.js](https://github.com/sql-js/sql.js) and [fzstd](https://github.com/101arrowz/fzstd) | MIT |
| Search by meaning | [multilingual E5](https://huggingface.co/intfloat/multilingual-e5-small) | MIT |
| Compare two books | [jsdiff](https://github.com/kpdecker/jsdiff) | BSD-3-Clause |
| Calendar files | [ics](https://github.com/adamgibbons/ics) | ISC |
| Graphs and maps | [force-graph](https://github.com/vasturiano/force-graph) | MIT |
| Reading level | [text-readability](https://github.com/cdimascio/text-readability) | ISC |
| Crosswords | [crossword-layout-generator](https://github.com/MichaelWehar/Crossword-Layout-Generator) | MIT |
| Telling a book's own terms from everyday words | [SUBTLEX-US](https://www.ugent.be/pp/experimentele-psychologie/en/research/documents/subtlexus) word frequencies, through [subtlex-word-frequencies](https://github.com/words/subtlex-word-frequencies), and the Dale-Chall word list | ISC |
| Peek and contents found from headings | Text and positions from [PDF.js](https://github.com/mozilla/pdf.js); acronyms by the algorithm of Schwartz and Hearst (2003) | Apache-2.0 |
| Explore a book | [sentiment](https://github.com/thisandagain/sentiment) (AFINN), [Leaflet](https://github.com/Leaflet/Leaflet) with [OpenStreetMap](https://www.openstreetmap.org) and Nominatim, [force-graph](https://github.com/vasturiano/force-graph) | MIT, BSD-2-Clause, ODbL |
| Sound files | [Piper](https://github.com/rhasspy/piper) voices and [lamejs](https://github.com/shijinyu/lamejs) for MP3 | MIT, LGPL-3.0 |
| New PDFs from pages | [pdf-lib](https://github.com/Hopding/pdf-lib) | MIT |
| Library map | [UMAP for JavaScript](https://github.com/PAIR-code/umap-js) | Apache-2.0 |

### Books, papers and the web

Finding something to read, and reading the web.

| Part | Project | Licence |
| --- | --- | --- |
| Free e-books | [Project Gutenberg](https://www.gutenberg.org) through [Gutendex](https://github.com/garethbjohnson/gutendex) | MIT |
| Library catalogues (OPDS) | [foliate-js](https://github.com/johnfactotum/foliate-js)'s OPDS reader | MIT |
| Books catalogue | [Open Library](https://openlibrary.org/developers/api) | |
| Papers | [arXiv API](https://info.arxiv.org/help/api/index.html) | |
| Papers | [OpenAlex](https://openalex.org) (open data) | CC0 |
| Citation styles | [citation-js](https://github.com/citation-js/citation-js) with the [Citation Style Language styles](https://github.com/citation-style-language/styles) | MIT, CC-BY-SA-3.0 |
| Zotero library | [Zotero Web API](https://www.zotero.org/support/dev/web_api/v3/start) | |
| Feeds (RSS, Atom, JSON) | [feed-parser](https://github.com/rowanmanning/feed-parser) | MIT |
| Web articles | [Readability](https://github.com/mozilla/readability) and [Turndown](https://github.com/mixmark-io/turndown) | Apache-2.0, MIT |
| Others' notes on web pages | [Hypothesis API](https://h.readthedocs.io/en/latest/api/) | |
| Saved copies of web pages | [Wayback Machine availability API](https://archive.org/help/wayback_api.php) | |
| QR codes | [node-qrcode](https://github.com/soldair/node-qrcode) | MIT |

### AI

On your device, with a key, or with the plan you already have.

| Part | Project | Licence |
| --- | --- | --- |
| AI on this device | [transformers.js](https://github.com/huggingface/transformers.js) with models from [Hugging Face](https://huggingface.co): DistilBART (summaries), OPUS-MT (translation), BERT NER (names), DistilBERT SQuAD (answers), TrOCR (handwriting), ViT-GPT2 (picture descriptions) | Apache-2.0, MIT, CC-BY-4.0 |
| Ask AI on this device | [WebLLM](https://github.com/mlc-ai/web-llm) with Qwen 2.5, Llama 3.2 or Phi 3.5 | Apache-2.0 (models under their own licences) |
| Ask AI with a key | [AI SDK](https://github.com/vercel/ai) | Apache-2.0 |
| Ask AI with the plan you already have | [Claude Code](https://github.com/anthropics/claude-code), [Codex](https://github.com/openai/codex), [Gemini CLI](https://github.com/google-gemini/gemini-cli) (run on your computer, not bundled) | their own licences |

### The app

What holds it all together.

| Part | Project | Licence |
| --- | --- | --- |
| Desktop and Android app | [Tauri](https://github.com/tauri-apps/tauri) and its plugins | MIT, Apache-2.0 |
| Panels and tabs | [Dockview](https://github.com/mathuo/dockview) | MIT |
| Linking your devices | [Trystero](https://github.com/dmotz/trystero) | MIT |
| Folder tree | [react-arborist](https://github.com/brimdata/react-arborist) | MIT |
| Backup to GitHub | [isomorphic-git](https://github.com/isomorphic-git/isomorphic-git) with [lightning-fs](https://github.com/isomorphic-git/lightning-fs) | MIT |
| Notes kept in the browser | [idb-keyval](https://github.com/jakearchibald/idb-keyval) | Apache-2.0 |
| Backups, bundles, KMZ and Anki packages | [JSZip](https://github.com/Stuk/jszip) | MIT |
| Making HTML safe to show | [DOMPurify](https://github.com/cure53/DOMPurify) | MPL-2.0 or Apache-2.0 |
| Dragging files in the folder tree | [React DnD](https://github.com/react-dnd/react-dnd) | MIT |
| Icons | [Lucide](https://github.com/lucide-icons/lucide) | ISC |
| Web app, offline | [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | MIT |
| This documentation | [VitePress](https://github.com/vuejs/vitepress) | MIT |

## What it does

- Opens PDF, EPUB, MOBI, AZW/AZW3, FB2, DJVU, CBZ, CBR, CB7, CBT, DOCX, DOC, RTF, ODT, PPTX, PPT, TXT, Markdown, HTML
  and pictures, and beyond books: spreadsheets (SheetJS), 3D and CAD models (Online 3D Viewer), KiCad schematics and
  boards (KiCanvas), Gerber files (tracespace), LaTeX (LaTeX.js), sheet music (OpenSheetMusicDisplay), molecules and
  proteins (3Dmol.js), Jupyter notebooks, source code (highlight.js), audiobooks and videos (music-metadata for their
  chapters), and map files: GPX, KML/KMZ, TCX, GeoJSON and TopoJSON on a street or terrain map with each route's
  length, climb, time and height (togeojson, topojson-client, Leaflet, OpenStreetMap, OpenTopoMap). A file with no
  ending in its name, as phones hand them over, is recognised by its contents.
- Any file at all opens. Offline libraries (ZIM: all of Wikipedia, Wiktionary, Gutenberg and the rest of the Kiwix
  library) read straight from the file, searched by title, with their own look; archives (zip, 7z, RAR, tar, ISO and
  more) opened like a folder, password and all, any file inside opening in Sidepage (libarchive.js); email as a mail
  app shows it, inline pictures, attachments and whole mailboxes, with pictures from the web held back until asked
  (postal-mime, msgreader); fonts as a font book shows them (opentype.js); iPhone, camera RAW, Photoshop (with its
  layers), TIFF, JPEG XL and Targa pictures (libheif-js, ag-psd, UTIF.js, jSquash, tga-js); Parquet and JSON lines as
  tables. Anything else shows what it is and what is in it, as text or bytes, with its SHA-256 checksum.
- Diagrams and drawings as their own apps show them: draw.io (with its pages and layers), Excalidraw (and carried on in
  Sidepage's canvas), Mermaid and Graphviz files, saved as PNG or SVG; CAD drawings (DXF) with their layers (dxf-viewer);
  MIDI played with a piano and drawn as a piano roll, a score or falling notes (html-midi-player); SQLite databases to
  browse, sort, filter, query and change (sql.js); contact cards as an address book, calendars as an agenda and a month,
  subtitles as a transcript to search, shift in time and save, and reference lists in any citation style.
- What each kind of file is for, there in Sidepage: slides presented on the whole screen (F5); text, Markdown and code
  edited and saved, with find and replace; pictures mirrored, flipped, lightened, saved as PNG, JPEG or WebP and copied;
  audio and video repeated, looped from A to B, stopped by a sleep timer, floated over other windows, a frame taken into
  notes; documents zoomed, their headings listed, found in, counted and saved as Markdown; spreadsheets saved as Excel,
  OpenDocument or CSV; tables sorted and filtered; 3D models with their edges; archives extracted whole and peeked into;
  email replied to and forwarded in the device's mail app, attachments saved, the message seen as it was sent. And for
  every file, at the top of its tab: print (Ctrl+P), save a copy, share, full screen and its checksum.
- PDFs as a PDF program handles them, from EmbedPDF's own tools, now in Sidepage's menus: fill in a form, sign, add
  text or a picture, black out (redaction), measure a drawing, arrange pages (move, turn, copy, delete, add blank ones),
  add the pages of another PDF; and, with pdf-lib, join several PDFs into one and split one into a PDF for each page.
- Any document converted into another, on the device, by Pandoc's own WebAssembly build: Word, OpenDocument, EPUB,
  Markdown, HTML, LaTeX, Typst, RTF and more in, and Word, OpenDocument, EPUB, Markdown, web page, PowerPoint, LaTeX,
  Typst, RTF or plain text out (the file's ⋯ menu, **Convert to…**). Pandoc (about 60 MB) is fetched once and kept.
- Sheet music played, a cursor following the notes at the score's tempo or yours; molecules spun and saved as pictures.
- Podcasts: found by name in Apple's open directory, followed as feeds, and listened to in Sidepage with chapters,
  speed, notes at a moment, the sleep timer and A to B repeat.
- A recording's waveform (wavesurfer.js): drag across it to mark a stretch, then hear it, keep it as a sound file, or
  note it with its times.
- Notes brought in from Obsidian (a vault's Markdown files) and Notion (its export zip): each page a notebook, their
  [[links]] kept as links between notes, nothing already written overwritten.
- Any file locked with a password, as an .age file that any age program opens (typage); .age files open in Sidepage
  with their password, nothing unlocked kept.
- Jupyter notebooks run as in Jupyter, on the device: one cell or all of them, in one Python shared by every cell
  (Pyodide), R or JavaScript; saved as a script or Markdown. LaTeX edited and typeset again; maps with where you are,
  distances measured by tapping, and routes saved as GPX or GeoJSON; Gerber boards zoomed and saved as SVG; comics as
  two pages side by side or right to left; offline libraries with bookmarks.
- Pictures cropped as a photo app crops them, a box with a rule-of-thirds grid; spreadsheet cells typed into and
  saved as Excel, OpenDocument or CSV.
- On a computer, files are read where they lie: an offline library of any size a stretch at a time, films and
  recordings streamed (the app may stream only the files you opened), and text, code, LaTeX and spreadsheets saved
  back into the file they were opened from, never over a file of the same name from an archive or an email. The ⋯ menu
  shows such a file in its folder.
- Recordings converted and cut on the device by FFmpeg: MP3, M4A, WAV or Ogg; MP4, a smaller MP4, WebM or an
  animated GIF; the sound alone of a video; only the stretch from A to B. DjVu books with a page to go to, zoom, a page
  or its words into notes, and the whole book saved as a PDF.
- The file first: a file's bar of tools no longer takes a strip above it but floats over it as a small pill, icons
  only, and steps aside while you read. On a computer it sits at the top and comes back when the pointer moves; on a
  tablet a tap on the file shows or hides it; on a phone it waits at the foot, under the thumb and above the tabs,
  marked by a short line. It stays while you use it (a menu open, a field in it, an edit under way). **Bars: always
  show** in Go to anything keeps the bars as they were.
- On a phone, each bar of tools keeps what is used most and gathers the rest under one More, which rises as a sheet;
  a bar that still scrolls sideways fades where more tools wait.
- PDFs locked with a password (AES-256) or unlocked, and made smaller without taking anything out (QPDF); many files
  packed into one zip; many pictures (iPhone HEIC, camera RAW, Photoshop, TIFF and more) converted to JPEG or PNG at
  once; Markdown edited beside its live preview (in its place on a phone); and folders list every file, but for the
  system's own clutter.
- Questions in SQL over any table, answered on the device in milliseconds: a CSV, a spreadsheet's sheet, Parquet or
  JSON lines (DuckDB-Wasm). The answer goes into your notes or out as a CSV.
- A searchable copy of a scanned PDF: each page's words, read on the device (Tesseract.js), laid invisibly under the page
  in the very place they are printed (pdf-lib), so any PDF reader can search and select them.
- A second surface for every viewer (the files in an archive, a library's contents, a font's details, the SQL box) that
  stays away until asked for and takes the device's shape: a column beside the file on a computer with room, a drawer
  over the file's edge on a tablet or in a narrow panel, a sheet from the bottom on a phone.
- Every tool one tap away, without crowding the page: each is filed under one of six words (Read, Write, Study, Find,
  Ask, Keep), on a rail down a computer's edge, a dock that tucks itself away on a tablet, or tabs under the thumb on a
  phone. A tool's drawer puts the tools for the file in front first; the Atlas shows all of them at once, new ones marked;
  and the first time a kind of file is opened, a card says what can be done with it.
- Library catalogues: browse and search Project Gutenberg, Open Library, Wolne Lektury, Standard Ebooks or your own
  Calibre, Kavita or Komga server (OPDS, read with foliate-js), and open a book straight into Sidepage. Free e-books
  through Gutendex, papers from arXiv and OpenAlex, and your Zotero library are a tap away too.
- Notes that do things: Python (Pyodide), R (webR) and JavaScript you can run; Typst (typst.ts), LaTeX formulas (KaTeX,
  MathLive), TikZ (TikZJax), Graphviz (Viz.js), Mermaid, Vega-Lite charts, WaveDrom timing diagrams, circuits you can
  simulate (CircuitJS), molecules (SmilesDrawer), algebra (nerdamer), sums and units (math.js), graphs of formulas
  (function-plot), geometry (JSXGraph) and music (abcjs). Notes become slides (Marp), PowerPoint (PptxGenJS), Word
  (docx) or an e-book (epub-gen-memory).
- Flashcards go both ways with Anki: save every card as a deck (anki-apkg-export, sql.js), or bring an Anki deck
  (.apkg, .colpkg) into your reviews with its own templates, cloze cards, pictures and sounds (sql.js, fzstd).
- AI on the device, with no account: summaries, translation, names, answers, handwriting and picture descriptions
  (transformers.js with Hugging Face models), a chat model (WebLLM), search by meaning (multilingual E5), and
  natural voices (Piper, Kokoro). Speech into text (Whisper) and voice commands to turn pages (Vosk).
- Reading aids: speed reading (rsvp-engine), bold word starts (text-vide), typefaces for easier reading (OpenDyslexic,
  Atkinson Hyperlegible, Lexend), a page scanner for paper pages (jscanify on OpenCV.js), a barcode scanner for
  finding a book (ZXing), and pictures with their background taken out (ISNet).
- Languages: which language a text is in (franc), grammar in colour (compromise), pinyin (pinyin-pro), Chinese
  stroke order (Hanzi Writer), Japanese furigana (kuromoji.js), and practice saying it back (MyMemory, Whisper).
- Writing help on the device: spelling (nspell with Hunspell dictionaries) and style hints (write-good).
- The web: feeds (feed-parser), Wikipedia in Look up, others' public notes on a page (Hypothesis), a saved copy of a
  page gone or changed (Wayback Machine), and any address as a QR code for a phone (node-qrcode).
- Your notes, your way: linked between your devices directly (Trystero), backed up to a GitHub repository
  (isomorphic-git), and cited in any of thousands of styles (citation-js with the CSL styles).
- Explore a book and your library: its mood (sentiment), the places it names on a map (Leaflet, OpenStreetMap,
  Nominatim), its reading level (text-readability), crosswords from its terms, a map of your whole library (UMAP),
  and new PDFs from chosen pages (pdf-lib).
- Shelves of your own: put books on shelves you name ("Semester 1 — Biology"); a book can stand on several.
- Folders: open a folder once (or, on phones and tablets, choose files to keep together) and go back to it any time: its
  files as a tree with search ([react-arborist](https://github.com/brimdata/react-arborist), MIT), opened with a tap, and stepped through
  with Previous and Next (Alt+Up, Alt+Down, or the small stepper over the book on a phone).
- Ask AI: a chat beside the book, on every device. Connect it with a key (a free Gemini key from Google, Claude, ChatGPT,
  or any OpenAI style service such as OpenRouter or Ollama), through the [AI SDK](https://github.com/vercel/ai); or, on a
  computer, with the AI's own tool signed in with the plan you already have ([Claude Code](https://github.com/anthropics/claude-code) for Claude Pro or Max,
  [Codex](https://github.com/openai/codex) for ChatGPT, [Gemini CLI](https://github.com/google-gemini/gemini-cli) for a Google account).
  The book's text is put beside its notes and the AI may only read and search it; answers cite the pages, formulas are drawn
  by KaTeX, and an answer goes into the notes in one tap. No API key.
- Sidepage is offered for the main kinds of file it reads (68 in all) in Windows' Open with and Default apps, in the macOS
  document types, in the Linux desktop entry and in Android's Open with and Share, without taking any away from the app
  already chosen; a file opened while Sidepage is open goes to that window
  ([single instance plugin](https://github.com/tauri-apps/plugins-workspace), MIT/Apache-2.0).
- Papers: what a paper cites, what cites it and related work, as a list or a citation map, from
  [OpenAlex](https://openalex.org) (CC0, about 250 million works); free PDFs open straight into Sidepage. Map drawn by force-graph,
  links opened in the device browser by the [Tauri opener plugin](https://github.com/tauri-apps/plugins-workspace) (MIT/Apache-2.0).
- Natural voices for reading aloud: lifelike [Piper](https://github.com/rhasspy/piper) voices (MIT) made on the device by
  [piper-tts-web](https://github.com/Mintplex-Labs/piper-tts-web) (MIT) and ONNX Runtime, in English, French and more. Each voice is
  fetched once and then reads offline; they also work where the device has no voices of its own.
- Two books side by side in one window, each in its own tall column with its own bars; either side can fill the window;
  and Read side by side puts the books alone on the whole screen, pages meeting in the middle, with no notes and no bars.
  Panels by [Dockview](https://github.com/mathuo/dockview) (MIT).
- Compare two books: a draft and its final version, sentence by sentence and then word by word, every change with its
  page, by [jsdiff](https://github.com/kpdecker/jsdiff) (BSD-3-Clause).
- Anki decks: every flashcard saved as an .apkg deck for Anki, AnkiDroid or AnkiMobile (one sub-deck for each book, hidden-word
  cards as cloze cards, picture cards as pictures), by [anki-apkg-export](https://github.com/repeat-space/anki-apkg-export) (MIT)
  and [sql.js](https://github.com/sql-js/sql.js) (MIT); and Anki decks brought in, read by sql.js and
  [fzstd](https://github.com/101arrowz/fzstd) (MIT), each card drawn from its own templates.
- Ask by meaning: a switch in Ask your books finds passages that say the same thing in other words, or in another
  language, with [multilingual E5](https://huggingface.co/intfloat/multilingual-e5-small) (MIT) run on the device by transformers.js.
  Each book is read once and kept; the model (about 120 MB) is fetched the first time.
- Calendar: reading plans (a daily reminder until the day, and the day itself) and the coming flashcard reviews saved
  as an iCalendar file by [ics](https://github.com/adamgibbons/ics) (ISC), for Google Calendar, Outlook or Apple Calendar.
- Read a web page: paste an article's address; [Readability](https://github.com/mozilla/readability) (Apache-2.0, Firefox's
  Reader View) keeps the article alone and [Turndown](https://github.com/mixmark-io/turndown) (MIT) writes it as Markdown, opened
  like a book with notes, highlights and quotes.
- Home is a library: the book you were reading on top, your reading time, a twelve-week reading calendar,
  shelves to filter by (favourites, reading, finished, kind of file), and cloth-bound covers for books that
  have none. "Quick notes" is a notebook that belongs to no book.
- Go to anything (Ctrl+K): every action and every book, found by typing a few letters.
- Study timer with a chime, and sounds to work to (rain, the sea, a fire, brown noise) made on the device; an accent colour of your choice; a warmer or dimmer screen; a reading ruler.
- PDFs: fit the width or the whole page, two pages side by side, turn the pages on their side, scroll by
  itself at three speeds, and type a page number to go there. "Look up" gives a selected word's meaning from a
  free online dictionary and can put it in your notes.
- Notes: find and replace, raised and lowered text, symbols, a link to the page the book is open at, paper
  colours and narrow or wide lines, typewriter writing, checklist progress, read the note aloud, and save it as
  a Word document or a web page.
- Flashcards can be saved for Anki; highlights, a canvas page and the mind map can each be saved as a file.
- Reading aloud takes a voice, a pace and a pitch of your choosing and can stop by itself after a set time. Each
  page is read in its own language: French with a French voice, English with an English one, where the device has them. The screen
  can be kept on while a book is open, and Focus takes the whole screen and shows the time.
- Closing a book tells what that sitting came to: time, how far you got, highlights and notes added, cards answered.
- Home shows how long you have spent with each book, roughly how long the rest will take, and one of your own
  highlights each day.
- A PDF remembers the page you jumped from. A picture can be turned and put into your notes. A line in a note
  can be moved, copied or removed. Flashcards can be practised whether due or not; highlights can be searched.
- Study guide: for the page in front of you, the few sentences that carry its weight; the terms the book turns
  on and the pages each is thickest; and the passages in your other books closest to it in subject. Worked out
  on the device from the books' own words (word counts and rarity, no service asked).
- Ask your books: type a question and get the passages across your whole library that best answer it, ranked
  the way search engines rank (BM25), the question's words marked. On the device; no AI service.
- Teach it back: pick a key term, explain it in your own words without looking, and see which of the book's key
  ideas on it you brought in and which it also speaks of, with the passage to check against.
- Timeline: the years a book speaks of, each with its sentence, in order, to jump by or put in your notes.
- The guide also asks: a few questions on the page, each a weighty sentence with a key term taken out to pick
  back; and draws the book's ideas as a map, terms joined when they keep turning up together.
- Every highlight is a card: with a comment, the passage then the comment; without one, the book's weightiest
  term in it is hidden, to be recalled.
- Picture cards: box a diagram on a PDF page, or take a picture, and cover its labels; each covered label is a
  flashcard. Words run over with the marker in a note become hidden-word cards.
- Reading plans: choose a day to finish a book by. Home lists today's reading with each book's mark for the day,
  and a PDF's bar says which page to reach today. Reading ahead lightens the days after.
- Glossary: the guide finds, for each key term, the sentence where the book says what it is, and puts the lot
  in your notes as a table with links to the pages. Running heads and feet (a copyright line on every slide)
  are left out of all of this.
- Study pack: everything kept about a book as one document to read or print: what the book is, your notes
  with their pictures, highlights and comments, the glossary, key terms with their pages, and your cards as
  questions with the answers after them.
- Read text: drag a box over a scanned page or a picture, or take a whole page, and its words go into your
  notes ([Tesseract.js](https://github.com/naptha/tesseract.js), Apache-2.0, fetched from the internet the first
  time). The language is chosen in Settings.
- Sound beside a note: record a lecture or yourself; each new line you write meanwhile is stamped with its
  moment, and tapping a stamp plays the recording from there. Recordings travel in the one-file bundle and backup.
- Lecture notes: a heading for each page or slide. Turn to a slide (in a deck or a PDF of slides) and the note
  goes to that slide's heading, made the first time; a heading you leave empty is taken away again.
- Write out a recording: the speech in a sound recording is turned into text in the note by
  [Whisper](https://github.com/openai/whisper) (MIT) run on the device with [transformers.js](https://github.com/huggingface/transformers.js)
  (Apache-2.0), each passage stamped with its moment. Any language, French included. The recogniser (about 80 MB) is
  fetched once, the first time.
- Notes keep pace with the book: turn to a page and the note moves to what you quoted or clipped from there.
  Where each piece came from is kept beside the note (anchors.json), not written in it.
- Three kinds of notes per book: written notes, a paged canvas, and a mind map. Open any of them beside the
  book and drag the tabs to rearrange.
- Paper styles for notes: blank, lined (exercise book), grid and dots. Writing sits on the rules as it does in
  an exercise book, whatever its size or typeface, and a new note is an empty page.
- Writing tools in the note's own bar: bold, italic, underline, strike through, text colour, marker, larger and
  smaller words, typeface (plain, book, handwriting, typewriter), and left / centre / right / full alignment.
  The same bar has undo and redo, turns a line into a heading, a bullet, numbered or check list or a quote,
  inserts a picture from the device, a table, a dividing line, today's date, a ready-made layout or a link to
  another book's notes, shows which looks are on under the cursor, and counts the words.
  The page as a whole has its own typeface, size and ink. All of it is kept inside the Markdown note as small
  pieces of HTML, so the note stays one plain file.
- "Flip" turns PDFs, slide decks, DjVu books and your canvas notebook into a book you leaf through, with a paper
  curl as each page turns. EPUB, MOBI and FB2 text curls the same way: Sidepage lays the chapter out in page-wide
  columns and hands the pages to StPageFlip (this part is Sidepage's own, in `src/viewers/CurlBook.tsx`).
  The choice is remembered, and no scrollbars are shown anywhere.
- Search inside a book or PDF; each match leads to its place.
- Reading comfort: text size, line spacing and typeface for books; zoom for PDFs, with buttons or two fingers.
- Bookmarks in books and PDFs, and a contents menu for both (a PDF's own outline, where it has one).
- Search across the written notes of every book; a result opens the book and shows the line.
- Focus mode hides everything but the page and your notes.
- Word, RTF and ODT documents are searched, asked and studied like books: their words are kept page by page,
  they say which page is in view, and quotes from them link back to their page.
- Highlights in Word, RTF, ODT, .doc, text and Markdown documents too: anchored by their words and what stands
  around them, so they come back when the document is opened again.
- Highlight passages in four colours and add a comment to each, in books and in PDFs; they are listed in the
  Highlight menu, kept automatically, and drawn again whenever the book is opened.
- Clip: drag a box over part of a PDF page (a figure, a formula) and it goes into your notes as a picture, kept
  as a file beside the note, with a link back to its page.
- Drawings made on a PDF's pages are kept automatically (as a copy of the PDF beside the notes) and are there
  when the PDF is opened again.
- A map of the book runs down the side of a PDF: marks for the pages you highlighted (in their colours), wrote
  about in your notes, or bookmarked, where you are, and today's mark from a reading plan. Tap it to go there.
- "All pages" shows every page of a PDF as a small picture, to jump by eye.
- A clip lands on the Canvas, as a picture to draw around, when the Canvas is the note in front. A quote or a clip
  opens the Notes tab if it was closed.
- Note templates: Cornell notes, question and answer, chapter summary, key terms.
- Keyboard shortcuts: Ctrl+O open, Ctrl+1/2/3 Notes/Canvas/Mind map, Ctrl+. focus, Ctrl+Shift+L layout,
  Ctrl+Shift+D theme.
- One search for everything: the notes of every book and the words of every book you have opened. A result
  opens the book at that page or part.
- Highlights: every highlight from every book in one list, filtered by colour.
- The mind map can grow from the book itself: its key terms as branches, each gathered under the term it keeps
  company with.
- The mind map can grow from a note: its headings and bullet points become branches.
- A note has an outline to jump by, and can be printed.
- Home: favourite books stay in front, books can be ordered by title or progress, and a daily reading goal
  shows how far along you are.
- Back up all notes into one file, and restore them on any device. Nothing already there is overwritten.
- The home screen shows your reading time and lets you search your books; the theme can follow the device.
- Read along: while a PDF or a book is read aloud, the sentence being spoken is lit on the page and kept in view.
- Read aloud: books and PDFs are read page by page with the device's own voices, where it has them.
- Review: flashcards make themselves from your highlights (the passage, then your comment) and from "Q:" / "A:"
  lines in your notes, and come back when [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) says it is time.
- Export notes: a book's notes, highlights and bookmarks as one Markdown file.
- The home screen shows each recent book with its cover and how far you have read.
- Light, sepia, dark and black themes for the whole workspace (or follow the device). On dark PDF and document pages the text turns
  light-on-dark while photographs keep their real colours, cut out along their own outlines.
- Stylus friendly: touch the canvas or a PDF page with a pencil and the pen tool is picked up for you.
- Cite (View menu, or Go to anything): the open book as an APA, MLA, Chicago or BibTeX reference, the page in
  front as an in-text citation, and the selected passage with its source; copy any of them or put it in your notes. Go to anything saves a bibliography (.bib) or a reading list of the whole library.
- Translate a selected passage into English, French and ten other languages (by MyMemory, a free online
  service), and put the translation in your notes with the original under it.
- Earlier versions of a note are kept as you write (every ten minutes or so, the last sixty): compare any of
  them with the note now, line by line, and bring one back.
- Mock exam: four-answer questions from the cards of the books you choose, against the clock if you like; the
  score book by book, what you missed with the right answers, and the choice to count it in your reviews.
- Review shows how learning is going: cards known, learning and new, how often you remember, days in a row,
  and how many cards fall due on each of the next fourteen days.
- Diagrams in notes ([Mermaid](https://mermaid.js.org), MIT): a few lines of text in a "mermaid" block are drawn as a
  flowchart, timeline, mind map, sequence or chart. Insert → Diagrams starts one.
- Spelling and grammar for notes ([LanguageTool](https://languagetool.org), open source; its free online service), in the
  note's own language: each mistake with suggestions, one tap to fix.
- Type [[ in a note to link to another book's notes, picking it from a list that narrows as you type.
- Link one book's notes to another's, see which notes link back ("Linked from"), and view all of it as a graph.
- Highlight and draw on PDF pages, and save a copy with the marks in it.
- "Quote" copies the selected passage into your notes with its source.
- The source line under each quote is a link: click it to travel back to that exact place in the book. Quoted
  passages stay highlighted in EPUB-family books, and clicking a highlight shows the note that quotes it.
- **One file for everything**: "Save as one file" writes a `.sidepage` file holding the book and all its notes,
  drawings, mind map, highlights and reading position. Open it on any device to get the whole thing back.
- The interface in English or French (Settings → General → Language). Book pages, notes and other things you brought are
  never translated.
- The home screen lists the books you opened recently.
- Reopens each book where you left off.
- Notes are plain files (`notes.md`, `canvas.excalidraw`, `mindmap.json`) in one folder per book.

## Where it runs

**How to use it, step by step: [the Sidepage documentation](https://clleb.github.io/sidepage/docs/).**

Every release at https://github.com/cLLeB/sidepage/releases carries a build for each platform, made by
`.github/workflows/release.yml` when a version tag is pushed. The installed apps update themselves: desktop updates are
signed and checked before they are installed.

| Platform | File | Notes |
| --- | --- | --- |
| Windows | `Sidepage_x.y.z_x64-setup.exe` | Not code-signed: Windows asks you to confirm. |
| macOS (Apple silicon and Intel) | `Sidepage_x.y.z_universal.dmg` | Not notarised: right-click the app and choose Open the first time. |
| Linux | `.AppImage` and `.deb` | |
| Android phones and tablets | `Sidepage_x.y.z_android.apk` | Signed with Sidepage's own key, so each new version installs over the last one; allow installing from your browser or file manager. |
| iPhone, iPad, and any browser | https://clleb.github.io/sidepage/ | Open it and choose Install or Add to Home Screen. Works offline afterwards. An installable iOS app file needs an Apple developer account to sign it, so iOS uses the web app. |

On desktop, notes are saved under `Documents/Sidepage`. In the web app they are kept by the browser, or in a
folder you choose. The layout stacks on upright tablets and becomes one tab strip on phones.

To build the desktop app yourself: `npm run tauri build` (needs the Rust toolchain). `Sidepage.cmd` opens the
built web app in its own window on Windows without compiling anything.

## Develop

```
npm install
npm run dev
```

`node scripts/check-in-edge.mjs <url> <snippet.js>` runs a snippet inside the app in a headless Microsoft Edge,
for checks that need real rendering (page turns, PDF pages).

`node scripts/verify-desktop.mjs <path to sidepage.exe> [book]` starts the built desktop app and checks that
every sample format opens (it reads the samples from the dev server, so keep `npm run dev` running).

## Not there yet

CHM. Old `.doc` and `.ppt` files open as static pages: unusual layouts, charts and effects may be simplified.

## Licence

Sidepage's own glue code is GPL-3.0-or-later. Each project it uses keeps its own licence, listed above under
**Built on**. Thank you to everyone who made them.