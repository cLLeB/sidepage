// Letters written another way and back (CyberChef, VS Code's encoders): Base64, web addresses, HTML and JSON.
export const CODINGS = [
  { id: 'to-base64', name: 'Into Base64' }, { id: 'from-base64', name: 'Out of Base64' },
  { id: 'to-url', name: 'Into a web address' }, { id: 'from-url', name: 'Out of a web address' },
  { id: 'to-html', name: 'Into HTML' }, { id: 'from-html', name: 'Out of HTML' },
  { id: 'to-json', name: 'Into a JSON string' }, { id: 'from-json', name: 'Out of a JSON string' },
] as const
export type Coding = (typeof CODINGS)[number]['id']

const base64 = (text: string) => { let out = ''; for (const byte of new TextEncoder().encode(text)) out += String.fromCharCode(byte); return btoa(out) }
// Base64 as it is met: with line breaks, without its equals signs, or in the letters web addresses allow; and a sign-in
// token (JWT), whose first two parts are each a piece of it.
const plain = (text: string) => {
  const one = (part: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(part.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))
  const parts = text.trim().split('.')
  return parts.length === 3 && parts[0].startsWith('eyJ') ? parts.slice(0, 2).map(part => JSON.stringify(JSON.parse(one(part)), null, 2)).join('\n') : one(text.replace(/^\s*data:[^,]*,/, ''))
}

// null: what was picked is not written that way.
export function recode(text: string, how: Coding): string | null {
  try {
    switch (how) {
      case 'to-base64': return base64(text)
      case 'from-base64': return text.trim() ? plain(text) : text
      case 'to-url': return encodeURIComponent(text)
      case 'from-url': return decodeURIComponent(text.replace(/\+/g, ' '))
      case 'to-html': return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
      case 'from-html': { const box = document.createElement('textarea'); box.innerHTML = text.replace(/</g, '&lt;'); return box.value }
      case 'to-json': return JSON.stringify(text)
      case 'from-json': { const whole = text.trim(), value: unknown = JSON.parse(/^".*"$/s.test(whole) ? whole : `"${whole}"`); return typeof value === 'string' ? value : null }
    }
  } catch { return null }
}
