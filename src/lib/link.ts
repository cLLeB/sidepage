import { useSyncExternalStore } from 'react'
import type { MessageAction, Room } from '@trystero-p2p/core'
import { baseName, canRunTools, fromShelf, isMobile, loadNote, notebookFolder, onPlace, openFileNow, placeNow, saveNote, saveNoteFile } from './platform'
import { getPref, setPref } from './prefs'

// Linking the reader's own devices (a phone or tablet with their computer), with no account and no server of
// Sidepage's: Trystero lets the two find each other through public relays and then talk straight to one another,
// encrypted with the link's code. Over the link:
//   · a phone or tablet asks the AI app on the computer (Claude Code, Codex, Gemini CLI: the reader's subscription);
//   · either device sends a book with all its notes to the other.
// Only a device that was given the code can join; the computer only ever runs its AI app the way Sidepage itself
// does (reading and searching one book's folder).
export type Tool = 'claude' | 'codex' | 'gemini'
type Hello = { device: string; computer: boolean; tools: Tool[] }
type AskMessage = { id: string; tool: Tool; mode: 'ask' | 'status'; input: string; system: string; resume: string; book: string; text?: string; notes?: string }
// Lines are numbered, and the end says how many there were: messages can overtake one another on the way.
type Line = { id: string; line: string; n: number }
type Done = { id: string; code: number | null; errors: string; lines: number }

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const newCode = () => {
  const random = crypto.getRandomValues(new Uint8Array(10))
  const letters = [...random].map(value => ALPHABET[value % ALPHABET.length]).join('')
  return `${letters.slice(0, 5)}-${letters.slice(5)}`
}
const tidy = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '')
export const validCode = (code: string) => tidy(code).length === 10

// `away`: where the other device is reading, to carry on there from this one.
export type Away = { book: string; place: string; at: number }
export type LinkState = { code: string; status: 'off' | 'waiting' | 'linked'; other: Hello | null; away: Away | null }
let state: LinkState = { code: getPref('link-code', ''), status: 'off', other: null, away: null }
const listeners = new Set<() => void>()
const change = (patch: Partial<LinkState>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()) }
export const linkNow = () => state
export const useLink = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => state)
// Whether the other device is a computer that can run an AI app for this one.
export const computerLinked = () => state.status === 'linked' && !!state.other?.computer && !canRunTools

type Actions = {
  hello: MessageAction<Hello>; ask: MessageAction<AskMessage>; line: MessageAction<Line>; done: MessageAction<Done>
  stop: MessageAction<{ id: string }>; picture: MessageAction<ArrayBuffer>; book: MessageAction<ArrayBuffer>
  at: MessageAction<{ book: string; place: string }>; want: MessageAction<{ book: string }>; beat: MessageAction<number>
}
// The two devices look for each other on three networks at once (Nostr relays, BitTorrent trackers, MQTT brokers):
// a network that is down or blocked where one of them is does not keep them apart. Each found way is a channel;
// messages go by the channel in use, and any channel's messages are taken.
type Channel = { room: Room; actions: Actions; peer: string; seen: number }
// Relays and trackers checked to answer and to pass Trystero's messages (several of its defaults refuse them, limit
// them or are gone); the first two carried other Trystero apps' messages when checked.
const NOSTR_RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://relay.snort.social', 'wss://nostr.oxtr.dev', 'wss://relay.nostr.net', 'wss://offchain.pub', 'wss://relay.damus.io']
const TRACKERS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev']
let channels: Channel[] = []
let room: Room | null = null
let peer = ''
let actions: Actions | null = null
let beating = 0
// The channel in use: the one heard from most lately.
const choose = () => {
  const live = channels.filter(channel => channel.peer).sort((a, b) => b.seen - a.seen)[0]
  actions = live?.actions ?? null
  peer = live?.peer ?? ''
  return live
}
let stopTelling: (() => void) | null = null
type Waiting = { onLine(line: string): void; finish(result: { code: number | null; errors: string }): void; next: number; early: Map<number, string>; done?: Done }
const waiting = new Map<string, Waiting>()
// Lines are handed on in their order; the run ends once every line before the end has come.
const deliver = (id: string) => {
  const run = waiting.get(id)
  if (!run) return
  while (run.early.has(run.next)) { run.onLine(run.early.get(run.next)!); run.early.delete(run.next); run.next++ }
  if (run.done && run.next >= run.done.lines) { run.finish(run.done); waiting.delete(id) }
}
// Should a line be lost on the way, the end is not held up by it for more than a moment.
const finishSoon = (id: string) => setTimeout(() => {
  const run = waiting.get(id)
  if (!run?.done) return
  for (const n of [...run.early.keys()].sort((a, b) => a - b)) run.onLine(run.early.get(n)!)
  run.finish(run.done); waiting.delete(id)
}, 2500)
const stops = new Map<string, () => void>()
const notice = (text: string) => window.dispatchEvent(new CustomEvent('sidepage:notice', { detail: text }))
const device = () => (isMobile ? (/iPad|Tablet|SM-[TX]/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone') : 'computer')

// Joins the link named by the code (and remembers it, so the devices find each other again whenever both are open).
export async function startLink(code: string) {
  if (!validCode(code)) return
  if (room) await stopLink(true)
  setPref('link-code', code)
  change({ code, status: 'waiting', other: null })
  waitingSince = Date.now()
  const [nostr, torrent, mqtt, { installedTools }] = await Promise.all([
    import('@trystero-p2p/nostr'), import('@trystero-p2p/torrent'), import('@trystero-p2p/mqtt').catch(() => null), import('./ai'),
  ])
  // Public STUN servers of more than one company, so the devices see their way out of most home and phone networks.
  // When no direct way can be found (a campus or office network that blocks it), the connection goes through a TURN
  // relay (Metered's free 20 GB plan, in Sidepage's own Metered account): still encrypted end to end with the link's code.
  // WebRTC tries every direct way first; the relay is the last resort.
  const relay = { username: '27e053154bfc8b570fa5e4bd', credential: '0F2Sy/GSSGPI0qwJ' }
  const rtcConfig = {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: ['turn:standard.relay.metered.ca:80', 'turn:standard.relay.metered.ca:80?transport=tcp', 'turn:standard.relay.metered.ca:443', 'turns:standard.relay.metered.ca:443?transport=tcp'], ...relay },
    ],
  }
  const config = { appId: 'io.github.clleb.sidepage.link', password: tidy(code), rtcConfig }
  const name = `link-${tidy(code).slice(0, 5)}`
  const joins: (() => Room)[] = [
    () => nostr.joinRoom({ ...config, relayConfig: { urls: NOSTR_RELAYS, redundancy: NOSTR_RELAYS.length } }, name),
    () => torrent.joinRoom({ ...config, relayConfig: { urls: TRACKERS, redundancy: TRACKERS.length } }, name),
    ...(mqtt ? [() => mqtt.joinRoom({ ...config, relayConfig: { redundancy: 3 } }, name)] : []),
  ]
  const mine: Channel[] = []
  for (const join of joins) {
    let joined: Room
    try { joined = join() } catch { continue }
    const made: Actions = {
      hello: joined.makeAction<Hello>('hello'), ask: joined.makeAction<AskMessage>('ask'), line: joined.makeAction<Line>('line'),
      done: joined.makeAction<Done>('done'), stop: joined.makeAction<{ id: string }>('stop'),
      picture: joined.makeAction<ArrayBuffer>('picture'), book: joined.makeAction<ArrayBuffer>('book'),
      at: joined.makeAction<{ book: string; place: string }>('at'), want: joined.makeAction<{ book: string }>('want'),
      beat: joined.makeAction<number>('beat'),
    }
    const channel: Channel = { room: joined, actions: made, peer: '', seen: 0 }
    mine.push(channel)
    wire(channel, code, installedTools)
  }
  channels = mine
  room = mine[0]?.room ?? null
  let telling = 0
  stopTelling?.()
  stopTelling = onPlace(now => {
    clearTimeout(telling)
    telling = window.setTimeout(() => { if (peer && actions) void actions.at.send({ book: now.book, place: now.place }, { target: peer }) }, 1500)
  })
  // A heartbeat on every channel: one gone quiet (a dropped connection says nothing) is let go of within seconds.
  clearInterval(beating)
  beating = window.setInterval(() => {
    for (const channel of channels) {
      if (!channel.peer) continue
      if (Date.now() - channel.seen > 25000) lose(channel, code)
      else void channel.actions.beat.send(Date.now(), { target: channel.peer })
    }
  }, 8000)
}

// A channel's other end gone: another channel takes over, or the link waits (and soon joins afresh).
function lose(channel: Channel, code: string) {
  if (!channel.peer) return
  channel.peer = ''
  if (choose()) return
  change({ status: 'waiting', other: null })
  waitingSince = Date.now()
  for (const [, run] of waiting) run.finish({ code: 1, errors: 'The link to your computer was lost.' })
  waiting.clear()
  const these = channels
  setTimeout(() => { if (channels === these && state.status === 'waiting') void startLink(code) }, 3000)
}

function wire(channel: Channel, code: string, installedTools: () => Promise<Tool[]>) {
  const { room: joined, actions: made } = channel
  const heard = (peerId: string) => { channel.peer = peerId; channel.seen = Date.now() }
  joined.onPeerJoin = async id => {
    heard(id)
    void made.hello.send({ device: device(), computer: canRunTools, tools: canRunTools ? await installedTools() : [] }, { target: id })
  }
  joined.onPeerLeave = id => { if (id === channel.peer) lose(channel, code) }
  made.beat.onMessage = (_, { peerId }) => heard(peerId)
  made.hello.onMessage = (hello, { peerId }) => {
    heard(peerId)
    choose()
    const first = state.status !== 'linked'
    change({ status: 'linked', other: hello })
    const now = placeNow()
    if (first && now) void made.at.send({ book: now.book, place: now.place }, { target: peerId })
  }

  // ── Carrying on from the other device: where each is reading, told to the other as pages turn ──
  made.at.onMessage = ({ book, place }) => change({ away: { book: String(book), place: String(place), at: Date.now() } })
  // The other device asks for a book it does not have: it is sent with its notes.
  made.want.onMessage = async ({ book }) => {
    const file = await fromShelf(String(book))
    if (file) await sendBook(file).catch(() => {})
  }

  // ── On the computer: the other device asks its AI app ──
  made.ask.onMessage = async (asked, { peerId }) => {
    if (!canRunTools) return
    const { runTool } = await import('./ai')
    const notebook = baseName(asked.book)
    try {
      if (asked.text !== undefined) await saveNote(notebook, 'book.md', asked.text)
      if (asked.notes !== undefined) await saveNote(notebook, 'notes-other-device.md', asked.notes)
      // A question about a book runs in that book's folder; the sign-in check needs none.
      const cwd = asked.book ? (await notebookFolder(notebook)) ?? '' : ''
      let n = 0
      const result = await runTool(asked.tool, asked.mode === 'status' ? 'status' : 'ask', asked.input, { cwd, system: asked.system, resume: asked.resume },
        line => void made.line.send({ id: asked.id, line, n: n++ }, { target: peerId }), halt => stops.set(asked.id, halt))
      void made.done.send({ id: asked.id, code: result.code, errors: result.errors, lines: n }, { target: peerId })
    } catch (error) {
      void made.done.send({ id: asked.id, code: 1, errors: String((error as Error)?.message ?? error), lines: 0 }, { target: peerId })
    }
    stops.delete(asked.id)
  }
  made.stop.onMessage = ({ id }) => stops.get(id)?.()
  // The page the other device is looking at, for the AI to see.
  made.picture.onMessage = (data, { metadata }) => {
    const book = (metadata as { book?: string } | undefined)?.book
    if (canRunTools && book) void saveNoteFile(baseName(book), 'this-page.png', new Blob([data], { type: 'image/png' }))
  }

  // ── On the asking device: what the computer's AI app writes ──
  made.line.onMessage = ({ id, line, n }) => {
    const run = waiting.get(id)
    if (!run) return
    if (typeof n !== 'number') return run.onLine(line)
    run.early.set(n, line); deliver(id)
  }
  made.done.onMessage = done => { const run = waiting.get(done.id); if (run) { run.done = { ...done, lines: done.lines ?? 0 }; deliver(done.id); finishSoon(done.id) } }

  // ── Either way: a book with its notes, sent from the other device ──
  made.book.onMessage = (data, { metadata }) => {
    const name = (metadata as { name?: string } | undefined)?.name ?? 'Book.sidepage'
    openFileNow(new File([data], name))
    notice(`${baseName(name)} arrived from your ${state.other?.device ?? 'other device'}.`)
  }
}

export async function stopLink(keepCode = false) {
  const leaving = channels
  channels = []; room = null; actions = null; peer = ''
  clearInterval(beating)
  stopTelling?.(); stopTelling = null
  if (!keepCode) setPref('link-code', '')
  change({ code: keepCode ? state.code : '', status: 'off', other: null, away: null })
  await Promise.all(leaving.map(channel => Promise.resolve(channel.room.leave()).catch(() => {})))
}

// Joins again, when the app starts, a link made earlier.
export const resumeLink = () => { if (state.code && !room) void startLink(state.code) }

// A link that has waited a while, or an app back on screen (a phone pauses what is in the background), joins
// afresh: the devices then find each other again within seconds.
let waitingSince = 0
setInterval(() => { if (room && state.code && state.status === 'waiting' && Date.now() - waitingSince > 25000) void startLink(state.code) }, 5000)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && room && state.code && state.status !== 'linked') void startLink(state.code)
})

// ── Asking the computer's AI app from this device (the same shape as running it here: see ai.ts) ──
const sentText = new Map<string, number>()
let counter = 0
export async function runOnComputer(tool: Tool, mode: 'ask' | 'status' | 'login', input: string, options: { system?: string; resume?: string; book?: string; text?: string },
  onLine: (line: string) => void, onStart?: (stop: () => void) => void): Promise<{ code: number | null; errors: string }> {
  if (!actions || !peer) return { code: 1, errors: 'Your computer is not linked just now. Open Sidepage on it.' }
  if (mode === 'login') return { code: 1, errors: 'Sign in on the computer itself.' }
  const id = `link-${Date.now()}-${++counter}`
  const book = options.book ?? ''
  // The book's words go across once; after that only what is asked.
  const fresh = !!book && options.text !== undefined && sentText.get(book) !== options.text.length
  const notes = fresh ? (await loadNote(baseName(book), 'notes.md')) ?? '' : undefined
  const done = new Promise<{ code: number | null; errors: string }>(finish => waiting.set(id, { onLine, finish, next: 0, early: new Map() }))
  await actions.ask.send({ id, tool, mode, input, system: options.system ?? '', resume: options.resume ?? '', book, ...(fresh ? { text: options.text, notes } : {}) }, { target: peer })
  if (fresh) sentText.set(book, options.text!.length)
  onStart?.(() => void actions?.stop.send({ id }, { target: peer }))
  return done
}
export async function sendPicture(book: string, picture: Blob) {
  if (actions && peer) await actions.picture.send(await picture.arrayBuffer(), { target: peer, metadata: { book } })
}

// A book and everything written beside it, sent to the other device, where it opens with its notes in place.
export async function sendBook(book: File, onProgress?: (share: number) => void) {
  if (!actions || !peer) throw new Error('The other device is not linked just now. Open Sidepage on it.')
  const { packBundle, BUNDLE_EXTENSION } = await import('./bundle')
  const bundle = await packBundle(book)
  await actions.book.send(bundle.buffer.slice(bundle.byteOffset, bundle.byteOffset + bundle.byteLength) as ArrayBuffer,
    { target: peer, metadata: { name: `${baseName(book.name)}.${BUNDLE_EXTENSION}` }, onProgress: share => onProgress?.(share) })
}

// Asks the other device for a book this one does not have; it comes with its notes, as when sent.
export const askForBook = (book: string) => { if (actions && peer) void actions.want.send({ book }, { target: peer }) }
export const forgetAway = () => change({ away: null })
