// Outlook data files (.pst, .ost), read by pst-extractor (MIT) in a worker of its own: the folders, a folder's
// messages a page at a time, and one message whole with its attachments. esm.sh is used for it because it shares
// one Buffer across the modules it serves, which the library needs to tell a buffer from a file name.

const SOURCE = `
let pst = null
const ready = Promise.all([import('https://esm.sh/node/buffer.mjs'), import('https://esm.sh/pst-extractor@1.12.0')])
const folderAt = path => { let f = pst.getRootFolder(); for (const i of path) f = f.getSubFolders()[i]; return f }
const subs = f => { try { return f.getSubFolders() } catch { return [] } }
const tree = (f, path, depth) => subs(f).map((c, i) => ({ name: c.displayName, count: c.contentCount, unread: c.unreadCount, path: [...path, i], children: depth < 8 ? tree(c, [...path, i], depth + 1) : [] }))
const at = (folder, index) => { folder.moveChildCursorTo(index); return folder.getNextChild() }
onmessage = async ({ data }) => {
  try {
    const [{ Buffer }, m] = await ready
    if (data.kind === 'open') {
      pst = new m.PSTFile(Buffer.from(new Uint8Array(await data.file.arrayBuffer())))
      postMessage({ id: data.id, out: { name: pst.getMessageStore().displayName, folders: tree(pst.getRootFolder(), [], 0) } })
    } else if (data.kind === 'list') {
      const folder = folderAt(data.path), out = []
      folder.moveChildCursorTo(data.from)
      for (let i = 0; i < data.count; i++) {
        const e = folder.getNextChild()
        if (!e) break
        out.push({ index: data.from + i, subject: e.subject || '', from: e.senderName || e.senderEmailAddress || '', date: e.clientSubmitTime?.getTime?.() ?? e.messageDeliveryTime?.getTime?.() ?? 0, attachments: e.hasAttachments, read: e.isRead, kind: e.messageClass })
      }
      postMessage({ id: data.id, out })
    } else if (data.kind === 'read') {
      const e = at(folderAt(data.path), data.index)
      const attachments = []
      for (let i = 0; i < (e.numberOfAttachments || 0); i++) {
        try { const a = e.getAttachment(i); attachments.push({ i, name: a.longFilename || a.filename || 'attachment', size: a.attachSize, cid: a.contentId || '' }) } catch {}
      }
      postMessage({ id: data.id, out: {
        subject: e.subject || '', from: e.senderName || '', fromAddress: e.senderEmailAddress || '', to: e.displayTo || '', cc: e.displayCC || '',
        date: e.clientSubmitTime?.getTime?.() ?? e.messageDeliveryTime?.getTime?.() ?? 0, html: e.bodyHTML || '', text: e.body || '', attachments,
        // Appointments, contacts and tasks keep their own fields.
        where: e.location || '', starts: e.startTime?.getTime?.() ?? 0, ends: e.endTime?.getTime?.() ?? 0, kind: e.messageClass || '',
      } })
    } else if (data.kind === 'attachment') {
      const a = at(folderAt(data.path), data.index).getAttachment(data.i)
      const stream = a.fileInputStream
      const bytes = new Uint8Array(a.filesize || a.attachSize || 0)
      if (stream) stream.readCompletely(bytes)
      postMessage({ id: data.id, out: { name: a.longFilename || a.filename || 'attachment', bytes } }, [bytes.buffer])
    }
  } catch (error) { postMessage({ id: data.id, error: String(error?.message ?? error) }) }
}
postMessage({ ready: true })`

export type PstFolder = { name: string; count: number; unread: number; path: number[]; children: PstFolder[] }
export type PstSummary = { index: number; subject: string; from: string; date: number; attachments: boolean; read: boolean; kind: string }
export type PstMessage = { subject: string; from: string; fromAddress: string; to: string; cc: string; date: number; html: string; text: string; attachments: { i: number; name: string; size: number; cid: string }[]; where: string; starts: number; ends: number; kind: string }
export type Pst = {
  name: string; folders: PstFolder[]
  list(path: number[], from: number, count: number): Promise<PstSummary[]>
  read(path: number[], index: number): Promise<PstMessage>
  attachment(path: number[], index: number, i: number): Promise<File>
  close(): void
}

export async function openPst(file: File): Promise<Pst> {
  const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }))
  const worker = new Worker(url, { type: 'module' })
  const waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>()
  let next = 0
  const ready = new Promise<void>((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data?.ready) { resolve(); return }
      const w = waiting.get(data?.id)
      if (w) { waiting.delete(data.id); if (data.error) w.no(new Error(data.error)); else w.ok(data.out) }
    }
    worker.onerror = e => reject(new Error(e.message || 'The mailbox reader stopped.'))
  })
  const ask = <T,>(message: Record<string, unknown>) => new Promise<T>((ok, no) => { const id = next++; waiting.set(id, { ok: ok as (v: unknown) => void, no }); worker.postMessage({ ...message, id }) })
  const close = () => { worker.terminate(); URL.revokeObjectURL(url) }
  try {
    await ready
    const opened = await ask<{ name: string; folders: PstFolder[] }>({ kind: 'open', file })
    return {
      ...opened, close,
      list: (path, from, count) => ask({ kind: 'list', path, from, count }),
      read: (path, index) => ask({ kind: 'read', path, index }),
      attachment: async (path, index, i) => { const got = await ask<{ name: string; bytes: Uint8Array }>({ kind: 'attachment', path, index, i }); return new File([got.bytes as BlobPart], got.name) },
    }
  } catch (error) { close(); throw error }
}
