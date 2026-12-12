import { useState } from 'react'
import { createPortal } from 'react-dom'
import { GitBranch, X } from 'lucide-react'
import { addon, addonProblem, fromNpm } from '../lib/addons'
import { usePref } from '../lib/prefs'
import { isTauri } from '../lib/platform'
import { openLink } from '../lib/links'

// All notes backed up to a GitHub (or any git) repository of the reader's own: each backup is a commit, so every
// earlier state of the notes stays in the repository's history. Done by isomorphic-git (MIT) in the app itself,
// with the repository kept in the device's storage (lightning-fs). The reader's token stays on this device.
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Account = { url: string; token: string; name: string; email: string }

// git over HTTP through the app's own requests (git servers do not answer web pages).
const http = {
  async request({ url, method = 'GET', headers = {}, body }: { url: string; method?: string; headers?: Record<string, string>; body?: AsyncIterable<Uint8Array> }) {
    const { webFetch } = await import('../lib/net')
    let payload: Uint8Array | undefined
    if (body) {
      const parts: Uint8Array[] = []
      for await (const part of body) parts.push(part)
      payload = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let at = 0
      for (const part of parts) { payload.set(part, at); at += part.length }
    }
    const answer = await webFetch(url, { method, headers, body: payload as BodyInit | undefined })
    const bytes = new Uint8Array(await answer.arrayBuffer())
    const out: Record<string, string> = {}
    answer.headers.forEach((value, key) => { out[key] = value })
    return { url: answer.url || url, method, statusCode: answer.status, statusMessage: answer.statusText, headers: out, body: (async function* () { yield bytes })() }
  },
}

async function backUp(account: Account, onStep: (step: string) => void): Promise<string> {
  const [git, { default: LightningFS }] = await Promise.all([
    addon<Any>(fromNpm('isomorphic-git@1.45.10')),
    addon<{ default: new (name: string) => { promises: Any } }>(fromNpm('@isomorphic-git/lightning-fs@4.10.5')),
  ])
  const fs = new LightningFS('sidepage-git')
  const pfs = fs.promises
  const dir = '/notes'
  const onAuth = () => ({ username: 'x-access-token', password: account.token })
  let cloned = true
  try { await pfs.stat(`${dir}/.git`) } catch { cloned = false }
  if (!cloned) {
    onStep('Fetching the repository…')
    try { await git.clone({ fs, http, dir, url: account.url, singleBranch: true, depth: 1, onAuth }) } catch {
      // An empty repository cannot be cloned: start one and point it there.
      try { await pfs.mkdir(dir) } catch { /* there already */ }
      await git.init({ fs, dir, defaultBranch: 'main' })
      await git.addRemote({ fs, dir, remote: 'origin', url: account.url, force: true })
    }
  }
  onStep('Gathering your notes…')
  const { packBackup } = await import('../lib/backup')
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync((await packBackup()).data)
  // The notes as they are now replace the files of the last backup (the history keeps the old ones).
  const walk = async (path: string): Promise<string[]> => {
    const found: string[] = []
    for (const name of await pfs.readdir(path)) {
      if (name === '.git') continue
      const full = `${path}/${name}`
      if ((await pfs.stat(full)).isDirectory()) found.push(...await walk(full)); else found.push(full)
    }
    return found
  }
  for (const old of await walk(dir)) await pfs.unlink(old)
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue
    const parts = name.split('/')
    for (let i = 1; i < parts.length; i++) { try { await pfs.mkdir(`${dir}/${parts.slice(0, i).join('/')}`) } catch { /* there */ } }
    await pfs.writeFile(`${dir}/${name}`, await entry.async('uint8array'))
  }
  // Every change (new, changed, gone) into one commit.
  const matrix: [string, number, number, number][] = await git.statusMatrix({ fs, dir })
  let changed = 0
  for (const [file, head, work] of matrix) {
    if (work === 0) { await git.remove({ fs, dir, filepath: file }); changed++ }
    else if (head !== work || work === 2) { await git.add({ fs, dir, filepath: file }); changed++ }
  }
  if (!changed) return 'Nothing changed since the last backup.'
  onStep('Saving the backup…')
  await git.commit({ fs, dir, message: `Notes backed up from Sidepage, ${new Date().toLocaleString()}`, author: { name: account.name || 'Sidepage', email: account.email || 'sidepage@users.noreply.github.com' } })
  onStep('Sending it to the repository…')
  const branch = (await git.currentBranch({ fs, dir })) ?? 'main'
  await git.push({ fs, http, dir, remote: 'origin', ref: branch, onAuth })
  return `Backed up: ${changed} ${changed === 1 ? 'file' : 'files'} changed.`
}

export default function GitBackup({ onClose }: { onClose(): void }) {
  const [account, setAccount] = usePref<Account | null>('git-backup', null)
  const [form, setForm] = useState<Account>(account ?? { url: '', token: '', name: '', email: '' })
  const [busy, setBusy] = useState('')
  const run = async (with_: Account) => {
    setBusy('Starting…')
    try { setBusy(await backUp(with_, setBusy)) } catch (error) {
      const said = String((error as Error)?.message ?? error)
      setBusy(/401|403|auth/i.test(said) ? 'The repository refused the token. Check that it may write to this repository (Contents: read and write).' : addonProblem(error))
    }
  }
  return createPortal(
    <div className="palette-shade" onClick={onClose}>
      <div className="palette scan-pages" role="dialog" aria-label="Back up to GitHub" onClick={e => e.stopPropagation()}>
        <div className="scan-head"><h2><GitBranch size={18} aria-hidden /> Back up to GitHub</h2><button className="menu-x" aria-label="Close" onClick={onClose}><X size={18} aria-hidden /></button></div>
        {!isTauri ? <p className="guide-wait">This works in the installed app: git servers do not answer web pages.</p> : !account ? <>
          <p className="guide-wait">Every note backed up to a repository of your own (private is best). Each backup is a commit, so every earlier version stays in its history. Make an empty repository on GitHub, then a fine-grained token for it with “Contents: read and write”. The token stays on this device.</p>
          <form className="sources-form" onSubmit={e => { e.preventDefault(); if (form.url.trim() && form.token.trim()) { setAccount(form); void run(form) } }}>
            <input value={form.url} onChange={e => setForm({ ...form, url: e.target.value.trim() })} placeholder="https://github.com/you/my-notes.git" aria-label="Repository address" inputMode="url" />
            <input type="password" value={form.token} onChange={e => setForm({ ...form, token: e.target.value.trim() })} placeholder="Token" aria-label="Token" autoComplete="off" />
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your name (for the history, optional)" aria-label="Name" />
            <div className="device-ai-row">
              <button type="button" className="soft" onClick={() => openLink('https://github.com/settings/personal-access-tokens/new')}>Make a token</button>
              <button className="primary" disabled={!form.url || !form.token}>Back up now</button>
            </div>
          </form>
        </> : <>
          <p className="guide-wait">To {account.url.replace(/^https:\/\//, '').replace(/\.git$/, '')}</p>
          <div className="device-ai-row">
            <button className="primary" disabled={!!busy && !/Backed up|Nothing changed|refused|internet/.test(busy)} onClick={() => void run(account)}>Back up now</button>
            <button className="soft" onClick={() => openLink(account.url.replace(/\.git$/, ''))}>See the repository</button>
            <button className="soft" onClick={() => { setAccount(null); setBusy('') }}>Forget the token</button>
          </div>
        </>}
        {busy && <p className="guide-wait">{busy}</p>}
      </div>
    </div>,
    document.body,
  )
}
