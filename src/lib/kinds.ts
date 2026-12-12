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
  gerber: ['gbr', 'ger', 'gtl', 'gbl', 'gto', 'gbo', 'gts', 'gbs', 'gtp', 'gbp', 'gko', 'gm1', 'gml', 'drl', 'xln'],
}
export const ADDON_EXTENSIONS = Object.values(KINDS).flat()
