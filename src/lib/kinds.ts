import { LANGUAGE_OF } from './languages'
// Kinds of file opened by add-on viewers (viewers/AddonViews.tsx): known here without loading those viewers.
export const KINDS = {
  // Word processor documents and their templates (macro-enabled ones are shown, never run).
  document: ['docx', 'docm', 'dotx', 'dotm', 'doc', 'rtf', 'odt', 'ott'],
  // Slide decks, shows and templates.
  slides: ['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'ppt', 'pps', 'pot'],
  model: ['stl', 'obj', 'gltf', 'glb', '3mf', 'ply', 'off', '3ds', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'brep', 'brp', '3dm', 'ifc', 'wrl', 'amf', 'fcstd', 'bim'],
  sheet: ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'csv', 'tsv', 'numbers', 'xltx', 'xltm', 'xlt', 'dbf', 'dif', 'slk', 'sylk', 'prn', 'wk1', 'wk3', 'wk4', 'wks', '123', 'qpw', 'et', 'ett',
    // Older spreadsheets (Quattro Pro, Works) and Excel's add-ins and workspaces.
    'wb1', 'wb2', 'wb3', 'wq1', 'wq2', 'xlr', 'xla', 'xlam', 'xlw'],
  tex: ['tex', 'latex'],
  music: ['musicxml', 'mxl'],
  molecule: ['pdb', 'cif', 'mmcif', 'mol', 'mol2', 'sdf', 'xyz', 'pqr', 'gro', 'cube'],
  audio: ['mp3', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'weba',
    // Played when the player knows them, otherwise made playable on the device (lib/media.ts).
    'wma', 'amr', 'ape', 'wv', 'aiff', 'aif', 'aifc', 'au', 'snd', 'mka', 'ac3', 'mp2', 'ra', 'tta', 'caf', 'spx', 'mpc',
    'm4r', 'mpga', 'mpa', '3ga', 'awb', 'eac3', 'ec3', 'dts', 'w64', 'rf64', 'bwf', 'voc', 'f4a', 'adts', 'oma', 'mlp', 'thd', 'truehd', 'gsm', 'sox', 'dss', 'shn', 'dsf', 'dff', 'vqf'],
  video: ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv',
    'avi', 'wmv', 'flv', 'f4v', '3gp', '3g2', 'mpg', 'mpeg', 'm2v', 'mts', 'm2ts', 'vob', 'asf', 'rm', 'rmvb', 'divx', 'ogm', 'dv', 'mxf',
    'mpe', 'm1v', 'mp4v', 'qt', '3gpp', '3gp2', 'ogx', 'm2p', 'trp', 'tod', 'mjpeg', 'mjpg', 'nut', 'y4m', 'ivf', 'amv', 'wtv', 'h264', '264', 'avc', 'h265', '265', 'hevc', 'h263', 'gxf', 'mk3d', 'xvid', 'lrv', 'insv', 'roq', 'vc1', 'obu'],
  notebook: ['ipynb'],
  kicad: ['kicad_sch', 'kicad_pcb'],
  map: ['gpx', 'kml', 'kmz', 'tcx', 'geojson', 'topojson', 'shp'],
  // Formats that are another underneath, or are turned into one Sidepage shows well (lib/turn.ts).
  turned: ['wpd', 'wp', 'wp5', 'wp6', 'wps', 'pub', 'vsd', 'vss', 'pes', 'dst', 'exp', 'jef', 'usd', 'vox', 'vtk', 'mscz', 'mscx', 'safetensors', 'gguf', 'prproj', 'als', 'odf', 'livp', 'ipt', 'iam', 'idw', 'ipn', 'ac', 'acc', 'ase', 'b3d', 'blend', 'bvh', 'cob', 'csm', 'hmp', 'iqm', 'lwo', 'lws', 'lxo', 'md2', 'md3', 'md5mesh', 'mdc', 'mdl', 'ms3d', 'ndo', 'nff', 'ogex', 'pmx', 'q3o', 'q3s', 'sib', 'smd', 'usda', 'usdc', 'usdz', 'x', 'x3d', 'x3dv', 'xgl', 'zae', 'zgl',
    'sav', 'zsav', 'por', 'dta', 'sas7bdat', 'xpt', 'rds', 'rdata', 'rda', 'mat', 'arrow', 'feather', 'ipc', 'emf', 'wmf',
    'fig', 'xd', 'afdesign', 'afphoto', 'afpub', 'cdr', 'indd', 'indt', 'skp', 'pdn', 'sldprt', 'sldasm', 'slddrw', 'max', 'rvt', 'rfa', 'thmx', 'vsdx', 'vssx', 'vstx', 'vsdm', 'idml', 'ggb',
    'sxw', 'stw', 'sxc', 'stc', 'sxi', 'sti', 'sxd', 'std', 'fodt', 'enex', 'webarchive', 'apkg', 'colpkg', 'htmlz', 'txtz', 'hwp', 'hwpx', 'fit', 'igc', 'osm', 'wasm', 'gdoc', 'gsheet', 'gslides', 'gdraw', 'gform', 'emlx', 'oft', 'eot', 'vrm', 'vrml', 'kepub', 'ibooks', 'dwfx', 'rmi', 'smf', 'ots'],
  // Source code, configuration and text, shown as a code editor shows them (lib/languages.ts).
  code: Object.keys(LANGUAGE_OF),
  // Whole websites kept offline: Wikipedia and the rest of the Kiwix library.
  zim: ['zim'],
  // Archives, opened like a folder.
  archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'zst', 'lz4', 'iso', 'cab', 'lzh', 'lha', 'arj', 'cpio', 'ar', 'deb', 'rpm', 'jar', 'war', 'apk', 'xpi', 'crx', 'whl', 'nupkg', 'vsix',
    // App packages (iPhone, Android, Windows), Java and Python and Ruby packages, and more compressions.
    'ipa', 'aab', 'xapk', 'appx', 'msix', 'appxbundle', 'msixbundle', 'ear', 'sar', 'egg', 'gem', 'lzma', 'lz', 'z', 'taz', 'tlz', 'xar', 'pkg',
    // Disk images, read by 7-Zip.
    'dmg', 'vhd', 'vhdx', 'vmdk', 'vdi', 'qcow', 'qcow2', 'wim', 'swm', 'esd', 'squashfs', 'sfs', 'hfs', 'hfsx', 'apfs', 'udf', 'img',
    // Packages of games, apps, extensions, libraries and machines: zips, tars and disks under names of their own.
    'snap', 'appimage', '001', 'pbix', 'pbit', 'twbx', 'tdsx', 'slx', 'mcdx', 'f3z', '3dxml', 'themepack', 'deskthemepack', 'mpkg',
    'zipx', 'tzst', 'tbz', 'tb2', 'aar', 'crate', 'ova', 'conda', 'oxt', 'unitypackage', 'mcpack', 'mcworld', 'mcaddon', 'sb3', 'sb2', 'love', 'jmod', 'pyz', 'apks', 'apkm', 'pk3', 'pk4', 'xap', 'fla', 'xip', 'udeb', 'ipk', 'snupkg', 'hpi', 'jpi', 'wgt', 'asice', 'bdoc', 'wacz', 'cpgz', 'rar5', 'z01'],
  chm: ['chm'],
  // OneNote sections and packed notebooks; Microsoft Project plans.
  onenote: ['one', 'onepkg'], project: ['mpp', 'mpt'],
  // OpenDocument slides (Impress) and drawings (Draw), and their templates and flat files.
  // Certificates and keys.
  cert: ['pem', 'crt', 'cer', 'der', 'p7b', 'p7c', 'csr', 'p7s', 'p7', 'cert', 'crl'],
  // Mind maps and outlines (a .mm that is Objective-C++ opens as code), playlists, Illustrator files.
  mindmap: ['xmind', 'mm', 'opml'],
  playlist: ['m3u', 'm3u8', 'pls', 'xspf', 'wpl', 'asx', 'wax', 'wvx', 'm3a'],
  illustrator: ['ai'],
  flash: ['swf'],
  // Music from trackers (a go.mod or other text opens as text).
  tracker: ['mod', 'xm', 's3m', 'it', 'mptm', 'mo3', '669', 'mtm', 'med', 'okt', 'stm', 'far', 'ult', 'dsm', 'ams', 'dbm', 'digi', 'dmf', 'imf', 'j2b', 'mt2', 'psm', 'ptm', 'umx', 'gdm'],
  postscript: ['ps', 'eps', 'epsf', 'epsi', 'epi', 'ept'],
  pst: ['pst', 'ost'],
  odp: ['odp', 'otp', 'fodp'],
  odg: ['odg', 'otg', 'fodg'],
  email: ['eml', 'msg', 'mbox'],
  font: ['ttf', 'otf', 'woff', 'woff2', 'ttc', 'otc'],
  // Pictures from phones, cameras and design tools.
  picture: ['heic', 'heif', 'psd', 'tif', 'tiff', 'ico', 'cur', 'tga', 'jxl', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef', 'srw', 'ppm', 'pgm', 'pbm', 'pnm',
    // Camera RAW from more makers, and rarer formats read by ImageMagick.
    '3fr', 'crw', 'dcr', 'erf', 'fff', 'iiq', 'kdc', 'mef', 'mos', 'mrw', 'rwl', 'sr2', 'srf', 'x3f',
    'kra', 'ora', 'procreate', 'sketch', 'icns',
    'pcx', 'dcx', 'xbm', 'xpm', 'dds', 'exr', 'hdr', 'qoi', 'jp2', 'j2k', 'jpf', 'jpx', 'sgi', 'ras', 'wbmp', 'pict', 'pct', 'fits', 'fts', 'mng', 'pfm', 'pam', 'dpx', 'cin', 'miff', 'xcf',
    'psb', 'dib', 'jfi', 'jif', 'heics', 'hif', 'mpo', 'insp', 'j2c', 'jpc', 'jpm', 'jps', 'jng', 'rle', 'hrz', 'g3', 'fax', 'cal', 'cals', 'sun', 'farbfeld', 'ff', 'fl32', 'aai', 'art', 'avs', 'mtv', 'otb', 'palm', 'pcd', 'pcds', 'pgx', 'phm', 'picon', 'pix', 'ptif', 'rgf', 'rla', 'sfw', 'sixel', 'six', 'tim', 'tm2', 'vda', 'vst', 'icb', 'vicar', 'viff', 'xv', 'vips', 'wpg', 'icn', 'ipl', 'aseprite'],
  // Data to query with SQL.
  data: ['parquet', 'jsonl', 'ndjson'],
  // Diagrams written as text or drawn in draw.io and Excalidraw.
  diagram: ['drawio', 'dio', 'excalidraw', 'mmd', 'mermaid', 'dot', 'gv'],
  dxf: ['dxf'],
  midi: ['mid', 'midi', 'kar'],
  sqlite: ['sqlite', 'sqlite3', 'db', 'db3', 's3db', 'sl3', 'sqlitedb', 'gpkg', 'mbtiles', 'aup3'],
  contacts: ['vcf', 'vcard'],
  calendar: ['ics', 'ical', 'ifb', 'vcs'],
  subtitles: ['srt', 'vtt', 'ass', 'ssa', 'sbv', 'lrc', 'ttml', 'dfxp', 'smi', 'sami', 'sub'],
  references: ['bib', 'bibtex', 'ris', 'enw', 'nbib'],
  locked: ['age'],
  // Programs and installers for Windows: their Properties, never run.
  program: ['exe', 'dll', 'sys', 'ocx', 'cpl', 'scr', 'msi', 'msp', 'mst', 'drv', 'ax', 'mui', 'efi', 'tsp', 'acm', 'node', 'pyd', 'xll', 'mun'],
  // Shortcuts from Windows, Mac and Linux.
  shortcut: ['lnk', 'url', 'webloc', 'desktop'],
  savedPage: ['mhtml', 'mht'],
  torrent: ['torrent'],
  plist: ['plist', 'mobileconfig', 'stringsdict', 'entitlements', 'itermcolors', 'terminal', 'tmtheme', 'tmlanguage'],
  numpy: ['npy', 'npz'],
  // Pages and Keynote files (a .key that is a key for a website's certificate opens as text).
  iwork: ['pages', 'key'],
  access: ['mdb', 'accdb'],
  dicom: ['dcm', 'dicom', 'dic'],
  // Scientific data: HDF5, and NetCDF (a .nc that is G-code for a machine opens as text).
  hdf: ['h5', 'hdf5', 'he5', 'nc', 'nc4', 'hdf', 'nxs', 'h5ad', 'loom', 'keras'],
  guitar: ['gp', 'gp3', 'gp4', 'gp5'],
  abc: ['abc'],
  xps: ['xps', 'oxps'],
  dwg: ['dwg'],
  bpmn: ['bpmn'],
  pgp: ['gpg', 'pgp'],
  gerber: ['gbr', 'ger', 'gtl', 'gbl', 'gto', 'gbo', 'gts', 'gbs', 'gtp', 'gbp', 'gko', 'gm1', 'gml', 'drl', 'xln', 'pho', 'gd1', 'gg1', 'g2l', 'g3l', 'gm2', 'gm3', 'exc'],
}
export const ADDON_EXTENSIONS = Object.values(KINDS).flat()
