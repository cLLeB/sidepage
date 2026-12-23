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
// A barcode as shops, libraries and warehouses read them (JsBarcode, MIT). A number a digit short gets its check digit;
// a wrong one is said to be wrong and not drawn.
export const BARS = { EAN13: 'A product or a book (EAN-13)', UPC: 'A product in North America (UPC)', EAN8: 'A small product (EAN-8)', CODE128: 'Any letters and numbers (Code 128)', CODE39: 'Capitals and numbers (Code 39)', ITF14: 'A carton (ITF-14)' } as const
export type Bars = keyof typeof BARS
const DIGITS: Partial<Record<Bars, number>> = { EAN13: 13, UPC: 12, EAN8: 8, ITF14: 14 }
type Draw = (el: HTMLCanvasElement | SVGElement, text: string, options: Record<string, unknown>) => void
export function barsWrong(kind: Bars, text: string): string {
  const long = DIGITS[kind], value = barsText(kind, text)
  if (long) {
    if (!/^\d+$/.test(value) || (value.length !== long && value.length !== long - 1)) return `This kind takes ${long} digits, or ${long - 1} and the last is worked out.`
    const sum = [...value.slice(0, long - 1)].reverse().reduce((n, d, i) => n + +d * (i % 2 ? 1 : 3), 0)
    return value.length === long && (10 - sum % 10) % 10 !== +value[long - 1] ? 'The last digit does not go with the others: one of them is mistyped.' : ''
  }
  if (kind === 'CODE39') return /^[0-9A-Z\-. $/+%]+$/.test(value) ? '' : 'Code 39 has only capitals, numbers and - . $ / + %'
  return /^[\x20-\x7e]+$/.test(value) ? value.length > 80 ? 'Too long for a barcode. A QR code holds more.' : '' : 'A barcode has no accents or other alphabets. A QR code does.'
}
const barsText = (kind: Bars, text: string) => DIGITS[kind] ? text.replace(/[\s-]/g, '') : kind === 'CODE39' ? text.trim().toUpperCase() : text.trim()
export async function drawBars(el: HTMLCanvasElement | SVGElement, kind: Bars, text: string, scale: number) {
  const draw = (await addon<{ default: Draw }>(fromNpm('jsbarcode@3.12.1'))).default
  draw(el, barsText(kind, text), { format: kind, width: 2 * scale, height: 90 * scale, fontSize: 20 * scale, margin: 14 * scale, textMargin: 3 * scale, background: '#ffffff', lineColor: '#000000' })
}
export async function barsSvg(kind: Bars, text: string): Promise<string> {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  await drawBars(svg, kind, text, 1)
  return new XMLSerializer().serializeToString(svg)
}
// How much one code holds at this strength, in bytes: 2331.
export const tooLong = (text: string) => new TextEncoder().encode(text).length > 2331
export async function drawQr(canvas: HTMLCanvasElement, text: string, width: number) { await (await maker()).toCanvas(canvas, text, { ...LOOK, width }) }
export async function qrSvg(text: string): Promise<string> { return (await maker()).toString(text, { ...LOOK, type: 'svg' }) }
