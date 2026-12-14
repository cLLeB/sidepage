// Kinds of file opened by add-on viewers (viewers/AddonViews.tsx): known here without loading those viewers.
export const KINDS = {
  model: ['stl', 'obj', 'gltf', 'glb', '3mf', 'ply', 'off', '3ds', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'brep', 'brp', '3dm', 'ifc', 'wrl', 'amf', 'fcstd', 'bim'],
  sheet: ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'csv', 'tsv', 'numbers'],
  tex: ['tex', 'latex'],
  music: ['musicxml', 'mxl'],
  molecule: ['pdb', 'cif', 'mmcif', 'mol', 'mol2', 'sdf', 'xyz', 'pqr', 'gro', 'cube'],
  audio: ['mp3', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'weba'],
  video: ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv'],
  notebook: ['ipynb'],
  kicad: ['kicad_sch', 'kicad_pcb'],
  map: ['gpx', 'kml', 'kmz', 'tcx', 'geojson', 'topojson'],
  // Source code and configuration, shown with its syntax in colour.
  code: ['py', 'ipy', 'c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'ino', 'cs', 'java', 'kt', 'kts', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'rs', 'go', 'rb', 'php', 'swift',
    'm', 'r', 'jl', 'lua', 'pl', 'scala', 'dart', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'v', 'sv', 'vhd', 'vhdl', 'asm', 's', 'json', 'yaml', 'yml',
    'toml', 'ini', 'cfg', 'xml', 'css', 'scss', 'cmake', 'mk', 'gradle', 'dockerfile', 'tf', 'nix', 'hs', 'ml', 'ex', 'exs', 'erl', 'clj', 'f90', 'f', 'for'],
  // Whole websites kept offline: Wikipedia and the rest of the Kiwix library.
  zim: ['zim'],
  // Archives, opened like a folder.
  archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'zst', 'lz4', 'iso', 'cab', 'lzh', 'lha', 'arj', 'cpio', 'ar', 'deb', 'rpm', 'jar', 'war', 'apk', 'xpi', 'crx', 'whl', 'nupkg', 'vsix'],
  email: ['eml', 'msg', 'mbox'],
  font: ['ttf', 'otf', 'woff', 'woff2', 'ttc'],
  // Pictures from phones, cameras and design tools.
  picture: ['heic', 'heif', 'psd', 'tif', 'tiff', 'ico', 'cur', 'tga', 'jxl', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef', 'srw', 'ppm', 'pgm', 'pbm', 'pnm'],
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
  gerber: ['gbr', 'ger', 'gtl', 'gbl', 'gto', 'gbo', 'gts', 'gbs', 'gtp', 'gbp', 'gko', 'gm1', 'gml', 'drl', 'xln'],
}
export const ADDON_EXTENSIONS = Object.values(KINDS).flat()
