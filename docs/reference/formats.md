# File formats

Every kind of file Sidepage opens, and what you can do with each.

| Kind | Extensions | Notes |
| --- | --- | --- |
| PDF | `.pdf` | Everything: highlights, drawing on the page, clips, picture cards, page map, two pages, page turning, read aloud, search. Scanned PDFs can be made searchable, in Sidepage or as a copy for any reader (**Keep → Save a searchable copy**) |
| E-books | `.epub`, `.mobi`, `.azw`, `.azw3`, `.kf8`, `.fb2`, `.fbz` | Text size and typeface, highlights, search, read aloud, page turning. Kindle books with DRM (bought from Amazon) cannot be opened |
| Comics | `.cbz`, `.cbr`, `.cb7`, `.cbt` | Page by page, or (in **Tools**) two pages side by side and right to left for manga |
| DjVu | `.djvu`, `.djv` | Scanned books; a **Dark pages** switch for reading at night. Type a page number to go there; zoom; in **Tools**, this page or its words into notes, and **Save the book as a PDF** |
| Word | `.docx`, `.doc` | Highlights, quotes, look up, translate. The look of complex layouts may differ a little from Word |
| OpenDocument and RTF | `.odt`, `.rtf` | As Word |
| Slides | `.pptx`, `.ppt`, `.pps` | Slide by slide, with page turning |
| Text and Markdown | `.txt`, `.md`, `.markdown` | Markdown is shown formatted. **Edit** changes the text; Markdown shows its preview beside it (on a phone, **Preview** in its place) |
| Web pages | `.html`, `.htm` | Shown as the page. To read an article from the web, see [Read a web page](/reading/web-pages) |
| Pictures | `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.bmp`, `.svg`, `.avif` | Zoom, rotate, read the text in them, picture cards. **Adjust and save**: crop, mirror, flip, light, contrast, colour; save as PNG, JPEG or WebP; copy |
| Spreadsheets | `.xlsx`, `.xlsm`, `.xlsb`, `.xls`, `.ods`, `.csv`, `.tsv`, `.numbers` | Every sheet, in tabs. **Into notes** puts the shown sheet in your notes as a table. **Edit cells** to change them, **Save as** Excel, OpenDocument or CSV, **Ask with SQL**. Search and Ask AI read the cells |
| 3D and CAD models | `.stl`, `.obj`, `.gltf`, `.glb`, `.3mf`, `.ply`, `.off`, `.3ds`, `.fbx`, `.dae`, `.step`, `.stp`, `.iges`, `.igs`, `.brep`, `.3dm`, `.ifc`, `.wrl`, `.amf`, `.fcstd` | Turn, zoom and move the model. **Picture into notes** puts the current view in your notes |
| KiCad | `.kicad_sch`, `.kicad_pcb` | Schematics and boards, with layers, nets and parts |
| Gerber and drill | `.gbr`, `.gtl`, `.gbl`, `.gto`, `.gbo`, `.gts`, `.gbs`, `.gko`, `.drl`, and the other layer endings | The layer as drawn |
| Maps | `.gpx`, `.kml`, `.kmz`, `.tcx`, `.geojson`, `.topojson` | Routes, places and areas on a street or terrain map. A route shows its length, climb, time and a drawing of its height. **Put in notes** adds the chosen one to your notes. **Where I am**, **Measure** (tap points), **Save as** GPX or GeoJSON. The map needs the internet; the list works without it |
| LaTeX | `.tex`, `.latex` | Shown typeset, with the maths. **Edit** changes it and typesets it again. A document using packages the reader does not know is shown as written |
| Jupyter notebooks | `.ipynb` | Text, code and results (tables, pictures, plots). **Run all**, or ▶ on one cell, runs Python (or R, JavaScript) on your device, every cell sharing what the others made. **Save as** a script or Markdown |
| Sheet music | `.musicxml`, `.mxl` | The score, larger or smaller |
| Molecules and proteins | `.pdb`, `.cif`, `.mol`, `.mol2`, `.sdf`, `.xyz`, `.pqr`, `.gro`, `.cube` | Ribbons, sticks or spheres; turn and zoom. **Picture into notes** |
| Audiobooks, lectures, podcasts | `.mp3`, `.m4a`, `.m4b`, `.aac`, `.ogg`, `.opus`, `.flac`, `.wav` | Cover and chapters, speed up to 3×, 15 s back and on. Sidepage remembers where you stopped. **Note at this moment** starts a note stamped with the time; **Write out the words** writes what is said into your notes, on your device. **Convert and cut** makes an MP3, M4A, WAV or Ogg, or only the stretch from A to B |
| Videos | `.mp4`, `.m4v`, `.webm`, `.mov`, `.mkv`, `.ogv` | As audio, plus **Subtitles** from a `.srt` or `.vtt` file. **Convert and cut**: MP4, a smaller MP4, WebM, an animated GIF, or the sound alone |
| Source code | `.py`, `.c`, `.h`, `.cpp`, `.ino`, `.java`, `.js`, `.ts`, `.rs`, `.go`, `.m`, `.r`, `.v`, `.vhd`, `.sh`, `.json`, `.yaml`, `.toml` and about 50 more | Shown with its syntax in colour; search and Ask AI read it |
| Offline libraries | `.zim` | Wikipedia, Wiktionary, Gutenberg, Stack Exchange and the rest of the [Kiwix library](https://library.kiwix.org), read with no internet. Search by title, a page at random, links stay inside the library, **Contents** lists the page's headings. Even a 100 GB file opens at once: nothing is copied |
| Archives | `.zip`, `.7z`, `.rar`, `.tar`, `.gz`, `.tgz`, `.bz2`, `.xz`, `.zst`, `.iso`, `.cab`, `.jar`, `.apk`, `.deb`, `.rpm` and more | Opened like a folder: go into folders, find a file by name, open any file inside in Sidepage or save a copy. Archives locked with a password ask for it |
| Email | `.eml`, `.msg`, `.mbox` | The message as your mail app shows it, with its inline pictures and attachments (each opens in Sidepage). Pictures from the web are held back until you choose to show them. A `.mbox` lists every message |
| Fonts | `.ttf`, `.otf`, `.woff`, `.woff2`, `.ttc` | As a font book: a sample line to type in, every size, every letter, and who made it |
| More pictures | `.heic`, `.heif`, `.psd`, `.tif`, `.tiff`, `.jxl`, `.tga`, `.ico`, `.ppm`, `.pgm`, `.pbm`, and camera RAW (`.dng`, `.cr2`, `.cr3`, `.nef`, `.arw`, `.orf`, `.rw2`, `.raf`, `.pef`, `.srw`) | Photoshop files show each layer. Camera RAW files show the camera's own full-size preview. **Save as PNG**, **Picture into notes** |
| Data | `.parquet`, `.jsonl`, `.ndjson` | A table to ask questions of in SQL (DuckDB), on your device. Spreadsheets and CSV files have **Ask with SQL** too |
| Diagrams | `.drawio`, `.dio`, `.excalidraw`, `.mmd`, `.mermaid`, `.dot`, `.gv` | draw.io with its pages and layers; Excalidraw, which **Edit in Canvas** carries on in your canvas; Mermaid and Graphviz drawn from their text (**Source** shows it). Zoom, **Save as PNG** or **SVG**, **Picture into notes** |
| CAD drawings | `.dxf` | Pan and zoom, **Fit**, **Layers** to show or hide each, **Picture into notes** |
| MIDI | `.mid`, `.midi`, `.kar` | Played with a piano; the notes as a piano roll, a score or falling notes |
| Databases | `.sqlite`, `.sqlite3`, `.db`, `.db3` | **Tables** to browse; sort by a column, filter the rows, ask in SQL. Changes made with SQL are saved as a copy (**Save changes**) |
| Contacts | `.vcf` | An address book: search, call, email, copy, into notes, or save one contact on its own |
| Calendars | `.ics` | An agenda and a month. Each event: **Add to my calendar**, into notes, copy |
| Subtitles | `.srt`, `.vtt`, `.ass`, `.ssa`, `.sbv` | A transcript with its times: search it, shift every line earlier or later, save as SRT, VTT or plain text |
| Reference lists | `.bib`, `.ris` | Every reference in APA, MLA, Chicago, IEEE, Harvard, Vancouver or Nature; open, copy or put each in your notes |
| Locked files | `.age` | Asks for the password, then opens the file inside as itself. Any file can be locked from its ⋯ menu (**Lock with a password**); the password cannot be recovered |
| Anything else | any | What the file is, its size and SHA-256 checksum, and what is inside: as text in a plain typeface, or as bytes |
| A book with its notes | `.sidepage` | Opens the book and puts its notes back. See [Send one book with its notes](/data/backup#send-one-book-with-its-notes) |
| A backup | `.zip` made by **Back up all notes** | Restores your notes. See [Restore a backup](/data/backup#restore-a-backup) |

## The bar of tools

Each file's tools float over it as a small bar and step aside while you read, so the file has the whole space. On a computer, move the pointer over the file to bring them back; on a tablet or a phone, tap the file. On a phone the bar waits at the foot of the screen, above the tabs. To keep the bars in place, open **Go to anything** (Ctrl+K) and choose **Bars: always show**.

## Things every file can do

At the top of each file's tab, **⋯** holds what any file can have done to it: **Print** (also Ctrl+P), **Save a copy**, **Share**, **This file alone, full screen**, and its **Checksum**. In the desktop app, **Save** in an editor (text, Markdown, code, LaTeX) and **Save into…** for a spreadsheet write your changes back into the file you opened, and **Show in its folder** finds it. Elsewhere (the web app, a phone, a file from an archive or an email) changes are saved as a copy.

## Very large files

In the desktop app, an offline library (`.zim`) of any size opens at once, read a stretch at a time, and films and recordings play while they are read from the disk. Nothing is copied into Sidepage.

## Convert a document into another kind

In the ⋯ menu of a Word, OpenDocument, EPUB, Markdown, HTML, LaTeX, RTF, Typst or Jupyter file, **Convert to…** makes a copy as Word, OpenDocument, EPUB, Markdown, a web page, PowerPoint, LaTeX, Typst, RTF or plain text. Pandoc does the work on your device; it is fetched once (about 60 MB) and kept.

## PDF tools

Under **Write**: **Fill in a form**, **Sign**, **Add text to the page**, **Add a picture to the page**. Under **Keep**: **Arrange pages**, **Add pages from another PDF**, **Split into pages**, **Join PDFs into one**, **Black out**, **Lock a PDF with a password**, **Take a PDF’s password off** and **Make a PDF smaller**. Also under **Keep**: **Pack files into a zip**, and **Convert pictures to JPEG** or **PNG**, many at once. Under **Read**: **Measure**.

## Viewers fetched when first needed

The viewers for spreadsheets, 3D models, KiCad, Gerber, LaTeX, sheet music, molecules, email, fonts, HEIC and Photoshop pictures, and the SQL engine are fetched the first time you open such a file, and kept for use offline afterwards. That keeps Sidepage small to install. The first time, you need the internet.

## Files without an extension

Files from phones and some apps arrive with no extension, or the wrong one. Sidepage looks inside the file to see what it is, so they open anyway.

## A file does not open

See [Troubleshooting](/help/troubleshooting#a-file-does-not-open).
