import { addon, fromNpm } from './addons'
import { baseName, saveFileAs } from './platform'

// A 3D model in another format, and its measures, as MeshLab and 3D Viewer give them (Online3DViewer, MIT).
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export const MODEL_WRITES = [
  { ext: 'stl', name: 'STL, for a 3D printer', binary: true },
  { ext: 'obj', name: 'OBJ, for most 3D programs', binary: false },
  { ext: 'glb', name: 'GLB, for the web, PowerPoint and phones', binary: true },
  { ext: 'ply', name: 'PLY', binary: true },
  { ext: 'off', name: 'OFF', binary: false },
] as const
const viewer = () => addon<Any>(fromNpm('online-3d-viewer@0.18.0'))

export async function saveModel(model: Any, name: string, ext: (typeof MODEL_WRITES)[number]['ext']) {
  const OV = await viewer(), { binary } = MODEL_WRITES.find(w => w.ext === ext)!
  const files = await new Promise<Any[]>((done, fail) => new OV.Exporter().Export(model, new OV.ExporterSettings(), binary ? OV.FileFormat.Binary : OV.FileFormat.Text, ext,
    { onSuccess: done, onError: () => fail(new Error('This model could not be saved in that format.')) }))
  if (!files.length) throw new Error('This model could not be saved in that format.')
  const own = baseName(name)
  if (files.length === 1) return saveFileAs(`${own}.${ext}`, new Uint8Array(files[0].GetBufferContent()))
  // Its colours and pictures are files of their own: all of them together, under the names they know each other by.
  const { default: JSZip } = await import('jszip'), zip = new JSZip()
  for (const file of files) zip.file(file.GetName(), new Uint8Array(file.GetBufferContent()))
  return saveFileAs(`${own} (${ext.toUpperCase()}).zip`, await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }))
}

export type Measures = { size: number[]; unit: string; triangles: number; points: number; volume: number | null; surface: number | null }
export async function measureModel(model: Any): Promise<Measures> {
  const OV = await viewer(), box = OV.GetBoundingBox(model)
  return {
    size: [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], unit: ['', 'mm', 'cm', 'm', 'in', 'ft'][model.GetUnit()] ?? '',
    triangles: model.TriangleCount(), points: model.VertexCount(), volume: OV.CalculateVolume(model), surface: OV.CalculateSurfaceArea(model),
  }
}
