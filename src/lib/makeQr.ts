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
// How much one code holds at this strength, in bytes: 2331.
export const tooLong = (text: string) => new TextEncoder().encode(text).length > 2331
export async function drawQr(canvas: HTMLCanvasElement, text: string, width: number) { await (await maker()).toCanvas(canvas, text, { ...LOOK, width }) }
export async function qrSvg(text: string): Promise<string> { return (await maker()).toString(text, { ...LOOK, type: 'svg' }) }
