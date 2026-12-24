import type { People } from './mailMerge'
import { baseName, saveFileAs } from './platform'

// A list of people in a spreadsheet made into contacts a phone takes in (a .vcf file), as Google Contacts brings in a CSV:
// which column is what is guessed from its name, in English or French, and can be put right.
export const PARTS = [
  { id: 'name', name: 'Name', like: /^(full ?)?name$|^nom complet$|^nom$|display name/i }, { id: 'first', name: 'First name', like: /first|given|pr[ée]nom/i }, { id: 'last', name: 'Last name', like: /last|family|surname|nom de famille/i },
  { id: 'phone', name: 'Phone', like: /phone|mobile|cell|tel|t[ée]l|whatsapp|number|num[ée]ro/i }, { id: 'phone2', name: 'Another phone', like: /(phone|mobile|t[ée]l).*2|other phone|second phone/i }, { id: 'email', name: 'Email', like: /e-?mail|courriel/i },
  { id: 'org', name: 'Company or school', like: /company|organi[sz]ation|school|soci[ée]t[ée]|entreprise|[ée]cole/i }, { id: 'title', name: 'Job', like: /job|title|role|poste|fonction/i }, { id: 'address', name: 'Address', like: /address|adresse|street|rue/i }, { id: 'town', name: 'Town', like: /town|city|ville/i },
  { id: 'birthday', name: 'Birthday', like: /birth|naissance|anniversaire/i }, { id: 'group', name: 'Group', like: /group|class|category|cat[ée]gorie/i }, { id: 'note', name: 'Note', like: /note|comment|remark|remarque/i },
] as const
export type Part = (typeof PARTS)[number]['id']
export type Places = Partial<Record<Part, string>>
export function guess(heads: string[]): Places {
  const out: Places = {}, taken = new Set<string>()
  // The narrower names first: "First name" is not the whole name, nor "Phone 2" the first phone.
  for (const id of ['first', 'last', 'phone2', 'name', 'phone', 'email', 'org', 'birthday', 'address', 'town', 'group', 'note', 'title'] as Part[]) {
    const head = heads.find(h => !taken.has(h) && PARTS.find(p => p.id === id)!.like.test(h.trim()))
    if (head) { out[id] = head; taken.add(head) }
  }
  if (!out.name && !out.first && !out.last) out.name = heads.find(h => !taken.has(h))
  return out
}
const safe = (text: string) => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
// Lines longer than 75 bytes go on under the next, after a space.
const fold = (line: string) => { const out: string[] = []; let now = '', long = 0; for (const letter of line) { const size = new TextEncoder().encode(letter).length; if (long + size > 73) { out.push(now); now = ' '; long = 1 } now += letter; long += size } return [...out, now].join('\r\n') }
// A date however it was written, when there is only one way to read it.
const day = (text: string) => { const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text) ?? (m => m && Number(m[1]) > 12 ? [m[0], m[3], m[2], m[1]] : null)(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text)); return iso ? `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}` : '' }
export function cardOf(row: Record<string, string>, places: Places): string | null {
  const has = (part: Part) => (places[part] ? row[places[part]] ?? '' : '').trim()
  const whole = has('name') || [has('first'), has('last')].filter(Boolean).join(' '), words = whole.split(/\s+/)
  const first = has('first') || (has('last') ? '' : words.slice(0, -1).join(' ') || whole), last = has('last') || (has('first') || words.length < 2 ? '' : words.at(-1)!)
  if (!whole && !has('phone') && !has('email')) return null
  const born = day(has('birthday'))
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${safe(last)};${safe(first)};;;`, `FN:${safe(whole || has('phone') || has('email'))}`, ...(['phone', 'phone2'] as const).filter(p => has(p)).map(p => `TEL;TYPE=CELL:${has(p).replace(/[^\d+*#,; ()-]/g, '')}`),
    ...(has('email') ? [`EMAIL;TYPE=INTERNET:${has('email')}`] : []), ...(has('org') ? [`ORG:${safe(has('org'))}`] : []), ...(has('title') ? [`TITLE:${safe(has('title'))}`] : []), ...(has('address') || has('town') ? [`ADR;TYPE=HOME:;;${safe(has('address'))};${safe(has('town'))};;;`] : []),
    ...(born ? [`BDAY:${born}`] : []), ...(has('group') ? [`CATEGORIES:${safe(has('group'))}`] : []), ...(has('note') ? [`NOTE:${safe(has('note'))}`] : []), 'END:VCARD'].map(fold).join('\r\n')
}
export async function saveContacts(name: string, people: People, places: Places): Promise<number> {
  const cards = people.rows.flatMap(row => cardOf(row, places) ?? [])
  if (!cards.length) throw new Error('No names, phones or emails were found in these columns.')
  await saveFileAs(`${baseName(name)} (contacts).vcf`, new TextEncoder().encode(`${cards.join('\r\n')}\r\n`))
  return cards.length
}
