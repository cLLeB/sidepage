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
    } else if (data.kind === 'pack') {
      z.FS.mkdir('/pack'); z.FS.chdir('/pack')
      for (const [name, bytes] of data.files) z.FS.writeFile(name, bytes)
      const target = '/made.' + data.type
      const args = ['a', '-t' + data.type, '-mx=' + data.level, target, ...data.files.map(([name]) => name)]
      if (data.password) args.push('-p' + data.password, data.type === '7z' ? '-mhe=on' : '-mem=AES256')
      const said = run(args)
      if (!z.FS.analyzePath(target).exists) throw new Error(said.filter(l => /error/i.test(l)).join(' ') || 'The archive could not be made.')
      const made = z.FS.readFile(target)
      postMessage({ id: data.id, out: made }, [made.buffer])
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

// Files packed into a .7z or a .zip by 7-Zip, locked with a password if one is given: AES-256, and in a .7z the names
// of the files hidden too, as 7-Zip and WinRAR lock them. Any 7-Zip, WinRAR, Windows or macOS opens them.
export async function packSeven(files: { name: string; bytes: Uint8Array }[], type: '7z' | 'zip', password: string, level = 7): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module' })
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data?.ready) { worker.postMessage({ kind: 'pack', id: 0, type, password, level, files: files.map(f => [f.name, f.bytes]) }, files.map(f => f.bytes.buffer as ArrayBuffer)); return }
        if (data?.error) reject(new Error(data.error)); else resolve(data.out as Uint8Array)
      }
      worker.onerror = e => reject(new Error(e.message || 'The archive maker stopped.'))
    })
  } finally { worker.terminate(); URL.revokeObjectURL(url) }
}
