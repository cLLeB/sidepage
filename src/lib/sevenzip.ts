// 7-Zip (7z-wasm, LGPL with the unRAR restriction), fetched the first time it is needed, for what libarchive's web
// build does not read: CHM help files, disk images (DMG, VHD, VMDK, WIM, SquashFS, HFS…) and more. It runs in a
// worker of its own and reads the file where it is (WORKERFS), so a large image is not copied into memory.

const SEVEN = 'https://cdn.jsdelivr.net/npm/7z-wasm@1.2.0/'
const SOURCE = `
let z = null, lines = []
const ready = import('${SEVEN}7zz.es6.js').then(m => m.default({ print: l => lines.push(l), printErr: l => lines.push(l), locateFile: f => '${SEVEN}' + f }))
const run = args => { lines = []; z.callMain(args); return lines }
onmessage = async ({ data }) => {
  try {
    z ??= await ready
    if (data.kind === 'open') {
      z.FS.mkdir('/in'); z.FS.mount(z.WORKERFS, { files: [data.file] }, '/in'); z.FS.mkdir('/out')
      postMessage({ id: data.id, out: run(['l', '-slt', '-p-', '/in/' + data.file.name]) })
    } else if (data.kind === 'extract') {
      const out = []
      run(['x', '-p-', '-y', '-o/out', '/in/' + data.name, ...(data.paths ?? [])])
      const walk = dir => { for (const name of z.FS.readdir(dir)) { if (name === '.' || name === '..') continue; const p = dir + '/' + name; if (z.FS.isDir(z.FS.stat(p).mode)) walk(p); else { out.push([p.slice(5), z.FS.readFile(p)]); z.FS.unlink(p) } } }
      walk('/out')
      postMessage({ id: data.id, out }, out.map(([, b]) => b.buffer))
    }
  } catch (error) { postMessage({ id: data.id, error: String(error?.message ?? error) }) }
}
postMessage({ ready: true })`

export type SevenItem = { path: string; name: string; size: number; modified?: number; folder: boolean }
export type Seven = { items: SevenItem[]; type: string; extract(paths?: string[]): Promise<Map<string, Uint8Array>>; close(): void }

export async function openSeven(file: File): Promise<Seven> {
  const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module' })
  const waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>()
  let next = 0
  const ready = new Promise<void>((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data?.ready) { resolve(); return }
      const w = waiting.get(data?.id)
      if (!w) return
      waiting.delete(data.id)
      if (data.error) w.no(new Error(data.error)); else w.ok(data.out)
    }
    worker.onerror = e => reject(new Error(e.message || 'The archive reader stopped.'))
  })
  const ask = <T,>(message: Record<string, unknown>) => new Promise<T>((ok, no) => { const id = next++; waiting.set(id, { ok: ok as (v: unknown) => void, no }); worker.postMessage({ ...message, id }) })
  const close = () => { worker.terminate(); URL.revokeObjectURL(url) }
  try {
    await ready
    // The worker's file keeps a plain name, so 7-Zip is not misled by the folders in it.
    const named = new File([file], `archive.${file.name.split('.').pop() || 'bin'}`)
    const lines = await ask<string[]>({ kind: 'open', file: named })
    const text = lines.join('\n')
    if (/Cannot open the file as archive|Can not open the file as archive|ERROR:/i.test(text) && !text.includes('Path = ')) throw new Error('This file could not be read as an archive.')
    // After the header block ("----------"), one block of "Key = value" lines for each item.
    const body = text.slice(text.indexOf('----------') + 10)
    const items: SevenItem[] = []
    for (const block of body.split(/\n\s*\n/)) {
      const get = (key: string) => block.match(new RegExp(`^${key} = (.*)$`, 'm'))?.[1]?.trim() ?? ''
      const path = get('Path')
      if (!path) continue
      const parts = path.replace(/\\/g, '/').split('/')
      const when = Date.parse(get('Modified').replace(' ', 'T'))
      items.push({ path: parts.slice(0, -1).join('/') ? `${parts.slice(0, -1).join('/')}/` : '', name: parts[parts.length - 1], size: Number(get('Size')) || 0, modified: Number.isNaN(when) ? undefined : when, folder: get('Folder') === '+' || /D/.test(get('Attributes').split(' ')[0] ?? '') })
    }
    // Some kinds (CHM) do not mark their folders: an entry other entries sit inside is one.
    const inside = new Set(items.map(i => i.path.replace(/\/$/, '')))
    for (const i of items) if (inside.has(i.path + i.name)) i.folder = true
    const type = text.match(/^Type = (.*)$/m)?.[1]?.trim() ?? ''
    return {
      items, type, close,
      extract: async paths => new Map(await ask<[string, Uint8Array][]>({ kind: 'extract', name: named.name, paths })),
    }
  } catch (error) { close(); throw error }
}
