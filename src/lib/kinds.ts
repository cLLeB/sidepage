import { LANGUAGE_OF } from './languages'
// Kinds of file opened by add-on viewers (viewers/AddonViews.tsx): known here without loading those viewers.
export const KINDS = {
  // Word processor documents and their templates (macro-enabled ones are shown, never run).
  document: ['docx', 'docm', 'dotx', 'dotm', 'doc', 'rtf', 'odt', 'ott'],
  // Slide decks, shows and templates.
  slides: ['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'ppt', 'pps', 'pot'],
  model: ['stl', 'obj', 'gltf', 'glb', '3mf', 'ply', 'off', '3ds', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'brep', 'brp', '3dm', 'ifc', 'wrl', 'amf', 'fcstd', 'bim'],
  sheet: ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'csv', 'tsv', 'numbers', 'xltx', 'xltm', 'xlt', 'dbf', 'dif', 'slk', 'sylk', 'prn', 'wk1', 'wk3', 'wk4', 'wks', '123', 'qpw', 'et', 'ett'],
  tex: ['tex', 'latex'],
  music: ['musicxml', 'mxl'],
  molecule: ['pdb', 'cif', 'mmcif', 'mol', 'mol2', 'sdf', 'xyz', 'pqr', 'gro', 'cube'],
  audio: ['mp3', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'weba',
    // Played when the player knows them, otherwise made playable on the device (lib/media.ts).
    'wma', 'amr', 'ape', 'wv', 'aiff', 'aif', 'aifc', 'au', 'snd', 'mka', 'ac3', 'mp2', 'ra', 'tta', 'caf', 'spx', 'mpc'],
  video: ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv',
    'avi', 'wmv', 'flv', 'f4v', '3gp', '3g2', 'mpg', 'mpeg', 'm2v', 'mts', 'm2ts', 'vob', 'asf', 'rm', 'rmvb', 'divx', 'ogm', 'dv', 'mxf'],
  notebook: ['ipynb'],
  kicad: ['kicad_sch', 'kicad_pcb'],
  map: ['gpx', 'kml', 'kmz', 'tcx', 'geojson', 'topojson', 'shp'],
  // Source code, configuration and text, shown as a code editor shows them (lib/languages.ts).
  code: Object.keys(LANGUAGE_OF),
  // Whole websites kept offline: Wikipedia and the rest of the Kiwix library.
  zim: ['zim'],
  // Archives, opened like a folder.
  archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'zst', 'lz4', 'iso', 'cab', 'lzh', 'lha', 'arj', 'cpio', 'ar', 'deb', 'rpm', 'jar', 'war', 'apk', 'xpi', 'crx', 'whl', 'nupkg', 'vsix',
    // App packages (iPhone, Android, Windows), Java and Python and Ruby packages, and more compressions.
    'ipa', 'aab', 'xapk', 'appx', 'msix', 'appxbundle', 'msixbundle', 'ear', 'sar', 'egg', 'gem', 'lzma', 'lz', 'z', 'taz', 'tlz', 'xar', 'pkg',
    // Disk images, read by 7-Zip.
    'dmg', 'vhd', 'vhdx', 'vmdk', 'vdi', 'qcow', 'qcow2', 'wim', 'swm', 'esd', 'squashfs', 'sfs', 'hfs', 'hfsx', 'apfs', 'udf', 'img'],
  chm: ['chm'],
  // OpenDocument slides (Impress) and drawings (Draw), and their templates and flat files.
  // Certificates and keys.
  cert: ['pem', 'crt', 'cer', 'der', 'p7b', 'p7c', 'csr'],
  // Mind maps and outlines (a .mm that is Objective-C++ opens as code), playlists, Illustrator files.
  mindmap: ['xmind', 'mm', 'opml'],
  playlist: ['m3u', 'm3u8', 'pls', 'xspf'],
  illustrator: ['ai'],
  flash: ['swf'],
  // Music from trackers (a go.mod or other text opens as text).
  tracker: ['mod', 'xm', 's3m', 'it', 'mptm', 'mo3', '669', 'mtm', 'med', 'okt', 'stm', 'far', 'ult', 'dsm', 'ams', 'dbm', 'digi', 'dmf', 'imf', 'j2b', 'mt2', 'psm', 'ptm', 'umx', 'gdm'],
  postscript: ['ps', 'eps', 'epsf', 'epsi'],
  pst: ['pst', 'ost'],
  odp: ['odp', 'otp', 'fodp'],
  odg: ['odg', 'otg', 'fodg'],
  email: ['eml', 'msg', 'mbox'],
  font: ['ttf', 'otf', 'woff', 'woff2', 'ttc'],
  // Pictures from phones, cameras and design tools.
  picture: ['heic', 'heif', 'psd', 'tif', 'tiff', 'ico', 'cur', 'tga', 'jxl', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef', 'srw', 'ppm', 'pgm', 'pbm', 'pnm',
    // Camera RAW from more makers, and rarer formats read by ImageMagick.
    '3fr', 'ari', 'bay', 'crw', 'dcr', 'erf', 'fff', 'iiq', 'kdc', 'mef', 'mos', 'mrw', 'ptx', 'rwl', 'sr2', 'srf', 'x3f',
    'kra', 'ora', 'procreate', 'sketch', 'icns',
    'pcx', 'dcx', 'xbm', 'xpm', 'dds', 'exr', 'hdr', 'qoi', 'jp2', 'j2k', 'jpf', 'jpx', 'sgi', 'ras', 'wbmp', 'pict', 'pct', 'fits', 'fts', 'mng', 'pfm', 'pam', 'dpx', 'cin', 'miff', 'xcf'],
  // Data to query with SQL.
  data: ['parquet', 'jsonl', 'ndjson'],
  // Diagrams written as text or drawn in draw.io and Excalidraw.
  diagram: ['drawio', 'dio', 'excalidraw', 'mmd', 'mermaid', 'dot', 'gv'],
  dxf: ['dxf'],
  midi: ['mid', 'midi', 'kar'],
  sqlite: ['sqlite', 'sqlite3', 'db', 'db3', 's3db'],
  contacts: ['vcf', 'vcard'],
  calendar: ['ics', 'ical', 'ifb'],
  subtitles: ['srt', 'vtt', 'ass', 'ssa', 'sbv'],
  references: ['bib', 'bibtex', 'ris'],
  locked: ['age'],
  // Programs and installers for Windows: their Properties, never run.
  program: ['exe', 'dll', 'sys', 'ocx', 'cpl', 'scr', 'msi'],
  // Shortcuts from Windows, Mac and Linux.
  shortcut: ['lnk', 'url', 'webloc', 'desktop'],
  savedPage: ['mhtml', 'mht'],
  torrent: ['torrent'],
  plist: ['plist'],
  numpy: ['npy', 'npz'],
  // Pages and Keynote files (a .key that is a key for a website's certificate opens as text).
  iwork: ['pages', 'key'],
  access: ['mdb', 'accdb'],
  dicom: ['dcm', 'dicom'],
  // Scientific data: HDF5, and NetCDF (a .nc that is G-code for a machine opens as text).
  hdf: ['h5', 'hdf5', 'he5', 'nc', 'nc4'],
  guitar: ['gp', 'gp3', 'gp4', 'gp5'],
  abc: ['abc'],
  xps: ['xps', 'oxps'],
  dwg: ['dwg'],
  bpmn: ['bpmn'],
  pgp: ['gpg', 'pgp'],
  gerber: ['gbr', 'ger', 'gtl', 'gbl', 'gto', 'gbo', 'gts', 'gbs', 'gtp', 'gbp', 'gko', 'gm1', 'gml', 'drl', 'xln'],
}
export const ADDON_EXTENSIONS = Object.values(KINDS).flat()
