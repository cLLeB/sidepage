# File formats

Every kind of file Sidepage opens, and what you can do with each.

| Kind | Extensions | Notes |
| --- | --- | --- |
| PDF | `.pdf` | Everything: highlights, drawing on the page, clips, picture cards, page map, two pages, page turning, read aloud, search. Scanned PDFs can be made searchable, in Sidepage or as a copy for any reader (**Keep → Save a searchable copy**) |
| E-books | `.epub`, `.mobi`, `.azw`, `.azw3`, `.kf8`, `.fb2`, `.fbz` | Text size and typeface, highlights, search, read aloud, page turning. Kindle books with DRM (bought from Amazon) cannot be opened |
| Comics | `.cbz`, `.cbr`, `.cb7`, `.cbt` | Page by page, or (in **Tools**) two pages side by side and right to left for manga |
| DjVu | `.djvu`, `.djv` | Scanned books; a **Dark pages** switch for reading at night. Type a page number to go there; zoom; in **Tools**, this page or its words into notes, and **Save the book as a PDF** |
| Word | `.docx`, `.doc`, and templates and macro files (`.dotx`, `.dot`, `.docm`, `.dotm`) | **Edit** changes it as in Word (text, styles, tables, pictures, comments, tracked changes) and **Save** writes it back into the file. Highlights, quotes, look up, translate. The look of complex layouts may differ a little from Word |
| OpenDocument and RTF | `.odt`, `.ott`, `.rtf` | As Word. **Edit** opens it in the Word editor and saves it back as `.odt` or `.rtf` (page layout may be simplified on the way) |
| XPS | `.xps`, `.oxps` | Page by page in the document's own fonts. Larger, smaller, **Fit** |
| Saved web pages | `.mhtml`, `.mht` | The page as it was saved, with its pictures and styles from inside the file; its scripts never run. **Open the page as it is now** |
| OpenDocument slides and drawings | `.odp`, `.otp`, `.fodp`, `.odg`, `.otg`, `.fodg` | Laid out as Impress and Draw lay them out: the master page, text styles, lists, pictures, shapes, tables. **Present** (F5), **Quote**, **Speaker notes**, search. **Edit**: type on the slides, and move, duplicate or delete slides; **Save** writes it back with everything else in the file kept |
| PostScript and EPS | `.ps`, `.eps`, `.epsf`, `.epsi` | Drawn into pages on your device, then every PDF tool |
| Illustrator | `.ai` | Every PDF tool (older ones, which are PostScript, are drawn first) |
| Help files | `.chm` | The page beside its **Contents**, with **Search the help** through every page; links inside work |
| Pages and Keynote | `.pages`, `.key` | The preview the file keeps inside it, and the pictures in it. A `.key` that is a key for a website's certificate opens as text |
| Slides | `.pptx`, `.ppt`, `.pps`, and shows and templates (`.ppsx`, `.ppsm`, `.pptm`, `.potx`, `.potm`, `.pot`) | **Edit** (all but `.ppt` and `.pps`) changes it as in PowerPoint: text, shapes, pictures, tables, slides added, moved, duplicated and deleted, layouts, speaker notes; **Save** writes it back. On a phone the slides run in a strip under the slide. Slide by slide, with page turning |
| Text and Markdown | `.txt`, `.md`, `.markdown` | Markdown is shown formatted. **Edit** changes the text; Markdown shows its preview beside it (on a phone, **Preview** in its place) |
| Web pages | `.html`, `.htm` | Shown as the page. To read an article from the web, see [Read a web page](/reading/web-pages) |
| Pictures | `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.bmp`, `.svg`, `.avif` | Zoom, rotate, read the text in them, picture cards. **Adjust and save**: crop, mirror, flip, light, contrast, colour; save as PNG, JPEG or WebP; copy |
| Spreadsheets | `.xlsx`, `.xlsm`, `.xlsb`, `.xls`, `.ods`, `.csv`, `.tsv`, `.numbers`, templates (`.xltx`, `.xltm`, `.xlt`), and older and other kinds: dBASE (`.dbf`), Lotus (`.wk1`, `.wk3`, `.wk4`, `.wks`, `.123`), Quattro Pro (`.qpw`), SYLK (`.slk`), DIF (`.dif`), PRN (`.prn`, its columns found by where the spaces line up), WPS (`.et`) | Every sheet, in tabs. **Into notes** puts the shown sheet in your notes as a table. **Edit cells** to change them, **Save as** Excel, OpenDocument or CSV, **Ask with SQL**. Search and Ask AI read the cells |
| 3D and CAD models | `.stl`, `.obj`, `.gltf`, `.glb`, `.3mf`, `.ply`, `.off`, `.3ds`, `.fbx`, `.dae`, `.step`, `.stp`, `.iges`, `.igs`, `.brep`, `.3dm`, `.ifc`, `.wrl`, `.amf`, `.fcstd` | Turn, zoom and move the model. **Picture into notes** puts the current view in your notes |
| KiCad | `.kicad_sch`, `.kicad_pcb` | Schematics and boards, with layers, nets and parts |
| Gerber and drill | `.gbr`, `.gtl`, `.gbl`, `.gto`, `.gbo`, `.gts`, `.gbs`, `.gko`, `.drl`, and the other layer endings | The layer as drawn |
| Mind maps and outlines | `.xmind`, `.mm`, `.opml` | The map, fitted to the window, or as an **Outline**; **Edit** changes it (Tab adds a branch, Enter one beside it, Delete removes, a double click renames) and **Save** writes it back in its own format; each sheet of an XMind file; **Copy as an outline**. A `.mm` that is Objective-C++ opens as code |
| Playlists | `.m3u`, `.m3u8`, `.pls`, `.xspf` | The tracks, played one after another; a live stream (HLS) plays as itself; in the desktop app, a track on the computer opens in Sidepage |
| Flash | `.swf` | Played by Ruffle: pause, sound, full screen |
| Music from trackers | `.mod`, `.xm`, `.s3m`, `.it`, `.mptm`, `.mo3` and their cousins | Played by libopenmpt, with the song's text and its instruments' names; loop, speed, position. A `go.mod` opens as text |
| Maps | `.gpx`, `.kml`, `.kmz`, `.tcx`, `.geojson`, `.topojson`, `.shp` | Routes, places and areas on a street or terrain map. A route shows its length, climb, time and a drawing of its height. **Put in notes** adds the chosen one to your notes. **Where I am**, **Measure** (tap points), **Save as** GPX or GeoJSON. The map needs the internet; the list works without it. A shapefile opened from the computer brings the names and fields (`.dbf`) and the projection (`.prj`) kept beside it. A Guitar Pro `.gpx` opens as a score |
| LaTeX | `.tex`, `.latex` | Shown typeset, with the maths. **Edit** changes it and typesets it again. A document using packages the reader does not know is shown as written |
| Jupyter notebooks | `.ipynb` | Text, code and results (tables, pictures, plots). **Run all**, or ▶ on one cell, runs Python (or R, JavaScript) on your device, every cell sharing what the others made. **Save as** a script or Markdown |
| Sheet music | `.musicxml`, `.mxl` | The score, larger or smaller |
| Guitar Pro | `.gp`, `.gp3`, `.gp4`, `.gp5`, `.gpx` | Notation and tab with playback: play, stop, choose the track, slower or faster, metronome |
| ABC tunes | `.abc` | Engraved and played, the notes lit as they sound. Transpose up or down, choose the tune, **Save as MIDI** |
| Molecules and proteins | `.pdb`, `.cif`, `.mol`, `.mol2`, `.sdf`, `.xyz`, `.pqr`, `.gro`, `.cube` | Ribbons, sticks or spheres; turn and zoom. **Picture into notes** |
| Audiobooks, lectures, podcasts | `.mp3`, `.m4a`, `.m4b`, `.aac`, `.ogg`, `.opus`, `.flac`, `.wav`, and older kinds: `.wma`, `.aiff`, `.au`, `.ac3`, `.mp2`, `.amr`, `.ape`, `.wv`, `.tta`, `.mka`, `.caf`, `.ra`, `.spx`, `.mpc` | Cover and chapters, speed up to 3×, 15 s back and on. Sidepage remembers where you stopped. **Note at this moment** starts a note stamped with the time; **Write out the words** writes what is said into your notes, on your device. **Convert and cut** makes an MP3, M4A, WAV or Ogg, or only the stretch from A to B |
| Videos | `.mp4`, `.m4v`, `.webm`, `.mov`, `.mkv`, `.ogv`, and older kinds: `.avi`, `.wmv`, `.flv`, `.f4v`, `.3gp`, `.mpg`, `.mpeg`, `.m2v`, `.mts`, `.m2ts`, `.vob`, `.asf`, `.rm`, `.rmvb`, `.divx`, `.dv`, `.mxf` | Older kinds the player cannot play are made playable on your device first (in a moment, or longer for a long film). As audio, plus **Subtitles** from a `.srt` or `.vtt` file. **Convert and cut**: MP4, a smaller MP4, WebM, an animated GIF, or the sound alone |
| Source code | `.py`, `.c`, `.h`, `.cpp`, `.ino`, `.java`, `.js`, `.ts`, `.rs`, `.go`, `.m`, `.r`, `.v`, `.vhd`, `.sh`, `.json`, `.yaml`, `.toml` and about 50 more | Shown with its syntax in colour; search and Ask AI read it. **Tree** shows JSON, YAML and XML folded and unfolded, finds a key or value, and copies the path to any part |
| Offline libraries | `.zim` | Wikipedia, Wiktionary, Gutenberg, Stack Exchange and the rest of the [Kiwix library](https://library.kiwix.org), read with no internet. Search by title, a page at random, links stay inside the library, **Contents** lists the page's headings. Even a 100 GB file opens at once: nothing is copied |
| Archives | `.zip`, `.7z`, `.rar`, `.tar`, `.gz`, `.tgz`, `.bz2`, `.xz`, `.lzma`, `.lz`, `.Z`, `.zst`, `.iso`, `.cab`, `.jar`, `.apk`, `.deb`, `.rpm`, app packages (`.ipa`, `.aab`, `.appx`, `.msix`, `.xapk`), `.egg`, `.gem` and more | Opened like a folder: go into folders, find a file by name, open any file inside in Sidepage or save a copy. Archives locked with a password ask for it. **Add files**, **Rename**, **Delete**, then **Save**: back into a zip, or as a new zip for other kinds. A single squeezed file (`.gz`, `.bz2`, `.xz`, `.lzma`, `.lz`, `.Z`) opens as the file it holds. Disk images (`.dmg`, `.vhd`, `.vhdx`, `.vmdk`, `.vdi`, `.qcow2`, `.wim`, `.squashfs`, `.hfs`, `.img` and more) and anything else 7-Zip reads open the same way |
| Outlook mailboxes | `.pst`, `.ost` | Folders, messages and the open one side by side, as Outlook lays them out; attachments open in Sidepage or save; pictures from the web held back until you ask |
| Email | `.eml`, `.msg`, `.mbox` | The message as your mail app shows it, with its inline pictures and attachments (each opens in Sidepage). Pictures from the web are held back until you choose to show them. A `.mbox` lists every message |
| Fonts | `.ttf`, `.otf`, `.woff`, `.woff2`, `.ttc` | As a font book: a sample line to type in, every size, every letter, and who made it |
| More pictures | `.heic`, `.heif`, `.psd`, `.tif`, `.tiff`, `.jxl`, `.tga`, `.ico`, `.ppm`, `.pgm`, `.pbm`; camera RAW (`.dng`, `.cr2`, `.cr3`, `.crw`, `.nef`, `.nrw`, `.arw`, `.sr2`, `.srf`, `.orf`, `.rw2`, `.rwl`, `.raf`, `.pef`, `.srw`, `.3fr`, `.fff`, `.iiq`, `.mos`, `.mef`, `.mrw`, `.kdc`, `.dcr`, `.erf`, `.x3f`); and rarer kinds (`.pcx`, `.dcx`, `.xbm`, `.xpm`, `.dds`, `.exr`, `.hdr`, `.qoi`, `.jp2`, `.j2k`, `.jpf`, `.jpx`, `.sgi`, `.ras`, `.wbmp`, `.pict`, `.pct`, `.fits`, `.fts`, `.mng`, `.pfm`, `.pam`, `.dpx`, `.cin`, `.miff`, `.xcf`) | Photoshop files show each layer. Camera RAW files show the camera's own full size preview; **Develop** sets exposure, white balance, bright parts and noise on your device, then every picture tool works on the result, and **Save full size** keeps it. Krita, OpenRaster (with its layers), Procreate and Sketch files show their picture; Aseprite drawings (`.aseprite`, `.ase`) their first frame with its visible layers; `.icns`, `.svgz`, `.jfif` and `.apng` open as pictures. Every other kind opens with all the picture tools: zoom, rotate, read the text, **Adjust and save**. **Mark up** draws on any picture: pen, highlighter, arrow, box, text, and blur to hide a name or a number |
| Medical scans | `.dcm`, `.dicom` | The scan on black with the patient and study in the corners, as a radiology viewer shows it. Drag across the picture for the window's width, up and down for its level; presets for CT (brain, lung, bone…); **Invert**; frames of a series; **Save as picture** |
| Data | `.parquet`, `.jsonl`, `.ndjson` | A table to ask questions of in SQL (DuckDB), on your device. Spreadsheets and CSV files have **Ask with SQL** too |
| Scientific data | `.h5`, `.hdf5`, `.he5`, `.nc`, `.nc4` | HDF5 and NetCDF as a tree of groups and arrays, each with its shape, type and attributes, and its values as a table. A `.nc` that is G-code for a machine opens as text |
| NumPy arrays | `.npy`, `.npz` | A table of the numbers, with its shape and type; a `.npz` lets you choose each array in it |
| Property lists | `.plist` | XML or binary, as a tree of keys, types and values, as Xcode shows it. **Copy as JSON** |
| Diagrams | `.drawio`, `.dio`, `.excalidraw`, `.mmd`, `.mermaid`, `.dot`, `.gv` | draw.io with its pages and layers; Excalidraw, which **Edit in Canvas** carries on in your canvas; Mermaid and Graphviz drawn from their text (**Source** shows it). Zoom, **Save as PNG** or **SVG**, **Picture into notes** |
| CAD drawings | `.dxf`, `.dwg` | AutoCAD drawings are read on your device first. Pan and zoom, **Fit**, **Layers** to show or hide each, **Picture into notes** |
| MIDI | `.mid`, `.midi`, `.kar` | Played with a piano; the notes as a piano roll, a score or falling notes |
| Databases | `.sqlite`, `.sqlite3`, `.db`, `.db3` | **Tables** to browse; sort by a column, filter the rows, ask in SQL. Changes made with SQL are saved as a copy (**Save changes**) |
| Access databases | `.mdb`, `.accdb` | Every table, to choose and scroll; **Save as CSV**. A database locked with a password asks for it |
| Contacts | `.vcf` | An address book: search, call, email, copy, into notes, or save one contact on its own |
| Calendars | `.ics` | An agenda and a month. Each event: **Add to my calendar**, into notes, copy |
| Subtitles | `.srt`, `.vtt`, `.ass`, `.ssa`, `.sbv` | A transcript with its times: search it, shift every line earlier or later, save as SRT, VTT or plain text |
| Reference lists | `.bib`, `.ris` | Every reference in APA, MLA, Chicago, IEEE, Harvard, Vancouver or Nature; open, copy or put each in your notes |
| Process maps | `.bpmn` | The BPMN diagram, to pan and zoom; **Fit**, **Save as picture** |
| Locked files | `.age`, `.gpg`, `.pgp` | Asks for the password (or, for a `.gpg` locked for someone, their private key), then opens the file inside as itself. A key file shows whose it is, its fingerprint and when it ends. Any file can be locked from its ⋯ menu (**Lock with a password**); the password cannot be recovered |
| Certificates and keys | `.pem`, `.crt`, `.cer`, `.der`, `.p7b`, `.p7c`, `.csr`, and a `.key` that is not Keynote | Who it is for, who vouches for it, from when until when (and how many days are left), what it may be used for, its fingerprints; every certificate in a bundle. **Copy as PEM**. A private key is named for what it is and never shown |
| Programs and installers | `.exe`, `.dll`, `.sys`, `.ocx`, `.cpl`, `.scr`, `.msi` | Their Properties as Windows shows them: icon, description, maker, version, copyright, what it runs on. Sidepage never runs them |
| Shortcuts | `.lnk`, `.url`, `.webloc`, `.desktop` | Where the shortcut leads, to copy or go to: a web page opens in Sidepage or the browser; in the desktop app, a file on the computer opens in Sidepage |
| Torrents | `.torrent` | Its files and sizes, trackers and info hash. **Copy the magnet link**, **Open in the torrent app** |
| Anything else | any | What the file is, its size and SHA-256 checksum, and what is inside: as text in a plain typeface, or as bytes |
| A book with its notes, or several files and notes stitched together | `.sidepage` | Opens what is inside and puts the notes back. See [Send one book with its notes](/data/backup#send-one-book-with-its-notes) |
| A backup | `.zip` made by **Back up all notes** | Restores your notes. See [Restore a backup](/data/backup#restore-a-backup) |

## Microsoft OneNote and Project

| Kind | Endings | What you get |
|---|---|---|
| OneNote | `.one`, `.onepkg` | The section's pages in a list, searched as you type, and the page being read: text, lists, tables, pictures, links and checkboxes. Sections saved by OneNote on a computer and ones downloaded from OneDrive both open. One locked with a password asks for it |
| Project | `.mpp`, `.mpt` (Project 2000 to now) | The tasks in a table, with length, dates, how far done and who does them, and beside them a timeline to look at closer or from further off. Save it as a CSV, or send it to your notes |

## More formats, opened as their nearest kind

These are turned into a format Sidepage already shows well, on your device, the first time you open one. They then have that kind's tools.

| Kind | Endings | Opens as |
|---|---|---|
| Statistics | `.sav`, `.zsav`, `.por` (SPSS), `.dta` (Stata), `.sas7bdat`, `.xpt` (SAS), `.rds`, `.rda`, `.rdata` (R), `.mat` (MATLAB), `.arrow`, `.feather`, `.ipc` | A spreadsheet, one sheet for each table |
| 3D from other programs | `.blend`, `.usdz`, `.usda`, `.usdc`, `.x3d`, `.x3dv`, `.vrml`, `.vrm`, `.lwo`, `.ms3d`, `.x`, `.md2`, `.md3`, `.md5mesh`, `.smd`, `.b3d`, `.ac`, `.ase`, `.bvh`, `.zae` and about twenty more | A 3D model to turn round |
| Design files | `.indd`, `.sldprt`, `.sldasm`, `.slddrw`, `.max`, `.cdr`, `.afdesign`, `.vsdx`, `.thmx`, and others that keep a preview | The preview kept in the file |
| InDesign's open form, GeoGebra | `.idml`, `.ggb` | The text of each story; what the construction is made of |
| WordPerfect, Works, Publisher | `.wpd`, `.wp`, `.wps`, `.pub` | A Word document: the words with their looks, tables, notes and pictures, and all the Word tools. A Publisher page's own arrangement is not kept |
| Older Visio | `.vsd`, `.vss` (Visio 2003 to 2010) | The drawing, its pages one under another |
| Scores from MuseScore | `.mscz`, `.mscx` | Sheet music, to play |
| AI models | `.safetensors`, `.gguf` | A tree of what is inside: how many numbers, and the name and shape of each part. The model is not run |
| Embroidery | `.pes`, `.dst`, `.exp`, `.jef` | The stitches, drawn in their threads' colours |
| Voxels and simulation meshes | `.vox`, `.vtk`, `.usd` | A 3D model to turn round |
| Video and music projects | `.prproj` (Premiere Pro), `.als` (Ableton Live) | What the project says, as text with its structure. It is not played |
| Formulas | `.odf` | The formula, laid out |
| OpenOffice 1 and StarOffice | `.sxw`, `.stw`, `.sxc`, `.stc`, `.sxi`, `.sti`, `.sxd`, `.std`, `.fodt` | A document, a spreadsheet, slides or a drawing |
| Notes, cards and saved pages | `.enex` (Evernote), `.apkg`, `.colpkg` (Anki), `.webarchive` (Safari), `.htmlz`, `.txtz` | A page to read |
| Hangul documents | `.hwp`, `.hwpx` | A page to read |
| Activities and maps | `.fit` (Garmin), `.igc` (gliding), `.osm` | A map |
| Google shortcuts | `.gdoc`, `.gsheet`, `.gslides`, `.gdraw`, `.gform` | The link it stands for |
| Others | `.emf`, `.wmf`, `.eot`, `.emlx`, `.oft`, `.kepub`, `.ibooks`, `.dwfx`, `.rmi`, `.wasm` | A picture, a font, an email, a book, a document, music, text |

A design file with no preview inside says so. Save it from its own app with the preview on.

More than 700 endings for code and text open as text with their language's colours, from `.py` and `.vue` to `.cobol` and `.unity`.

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

The viewers for spreadsheets, 3D models, KiCad, Gerber, LaTeX, sheet music, molecules, email, fonts, HEIC and Photoshop pictures, rarer pictures, older video and sound, Access databases, medical scans, scientific data, Guitar Pro and ABC scores, AutoCAD drawings, process maps and OpenPGP files, and the SQL engine are fetched the first time you open such a file, and kept for use offline afterwards. That keeps Sidepage small to install. The first time, you need the internet.

## Files without an extension

Files from phones and some apps arrive with no extension, or the wrong one. Sidepage looks inside the file to see what it is, so they open anyway.

## A file does not open

See [Troubleshooting](/help/troubleshooting#a-file-does-not-open).
