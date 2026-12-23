import { addon, fromNpm } from './addons'

// A QR code made on this device from any words, a link or a Wi-Fi network (qrcode, MIT), as QR generators on the web
// do it, without the words being sent anywhere.
type Maker = { toCanvas(el: HTMLCanvasElement, text: string, options: Record<string, unknown>): Promise<void>; toString(text: string, options: Record<string, unknown>): Promise<string> }
const maker = () => addon<Maker>(fromNpm('qrcode@1.5.4'))
const LOOK = { margin: 3, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }

// The network as phones read it; the marks that mean something in the code itself are kept apart with a \.
export type Network = { name: string; password: string; hidden: boolean }
export function wifiWords({ name, password, hidden }: Network): string {
  const safe = (text: string) => text.replace(/([\\;,:"])/g, '\\$1')
  return `WIFI:T:${password ? 'WPA' : 'nopass'};S:${safe(name)};${password ? `P:${safe(password)};` : ''}${hidden ? 'H:true;' : ''};`
}
// A person as an address book takes them in (vCard), and an event as a calendar does (iCalendar), in the time of
// wherever the phone that reads it is.
export type Person = { name: string; phone: string; email: string; work: string; web: string }
export type Event = { title: string; where: string; from: string; to: string }
const kept = (text: string) => text.trim().replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n')
export function personWords({ name, phone, email, work, web }: Person): string {
  const names = name.trim().split(/\s+/), family = names.length > 1 ? names.pop()! : ''
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${kept(family)};${kept(names.join(' '))};;;`, `FN:${kept(name)}`, phone.trim() && `TEL;TYPE=CELL:${phone.trim()}`, email.trim() && `EMAIL:${email.trim()}`,
    work.trim() && `ORG:${kept(work)}`, web.trim() && `URL:${web.trim()}`, 'END:VCARD'].filter(Boolean).join('\r\n')
}
export function eventWords({ title, where, from, to }: Event, whole = false): string {
  const stamp = (at: string) => `${at.replace(/[-:]/g, '').slice(0, 13)}00`
  // Said to end an hour later, if its end is not given or comes before its start.
  const later = () => { const d = new Date(`${from}Z`); d.setUTCHours(d.getUTCHours() + 1); return d.toISOString().slice(0, 16) }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', ...(whole ? ['PRODID:-//Sidepage//EN'] : []), 'BEGIN:VEVENT', ...(whole ? [`UID:${crypto.randomUUID()}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`] : []),
    `SUMMARY:${kept(title)}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(to > from ? to : later())}`, where.trim() && `LOCATION:${kept(where)}`, 'END:VEVENT', 'END:VCALENDAR', ''].filter((line, i, all) => line || i === all.length - 1).join('\r\n')
}
// How much one code holds at this strength, in bytes: 2331.
export const tooLong = (text: string) => new TextEncoder().encode(text).length > 2331
export async function drawQr(canvas: HTMLCanvasElement, text: string, width: number) { await (await maker()).toCanvas(canvas, text, { ...LOOK, width }) }
export async function qrSvg(text: string): Promise<string> { return (await maker()).toString(text, { ...LOOK, type: 'svg' }) }
