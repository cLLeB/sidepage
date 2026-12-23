// What went wrong, said plainly: every error shown in Sidepage passes through here (through addonProblem), so a
// person reads what happened and what to do, in a sentence, never a code or a stack. Sentences Sidepage writes itself
// pass through as they are; the technical detail goes to the console for whoever needs it.

// An answer from a web service that was not the thing asked for, with the service's name, so it can be said plainly.
export class ServiceProblem extends Error {
  readonly service: string
  readonly status: number
  constructor(service: string, status: number) {
    super(`${service}: ${status}`)
    this.name = 'ServiceProblem'
    this.service = service
    this.status = status
  }
}
// The name people know a service by, from its address.
const KNOWN: [RegExp, string][] = [
  [/gutendex|gutenberg/, 'Project Gutenberg'], [/arxiv/, 'arXiv'], [/openlibrary|archive\.org/, 'Open Library'], [/openalex/, 'OpenAlex'],
  [/zotero/, 'Zotero'], [/wikipedia|wikimedia|wiktionary/, 'Wikipedia'], [/crossref/, 'Crossref'], [/unpaywall/, 'Unpaywall'],
  [/semanticscholar/, 'Semantic Scholar'], [/itunes\.apple|podcasts\.apple/, 'Apple’s podcast directory'], [/languagetool/, 'LanguageTool'],
  [/jsdelivr|unpkg|esm\.sh/, 'The download service'], [/huggingface/, 'Hugging Face'], [/kiwix/, 'The Kiwix library'], [/mymemory|translat/, 'The translation service'],
]
export const serviceOf = (url: string) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return KNOWN.find(([pattern]) => pattern.test(host))?.[1] ?? host
  } catch { return 'The service' }
}
// For a fetch that answered with an error: throws what can be said plainly, naming the service.
export function checkAnswer(answer: Response, service = serviceOf(answer.url)) {
  if (!answer.ok) throw new ServiceProblem(service, answer.status)
  return answer
}

const serviceSays = (service: string, status: number) => {
  if (status === 404 || status === 410) return `${service} doesn’t have this (any more).`
  if (status === 401 || status === 403) return `${service} refused the request. It may need you to sign in, or not allow this.`
  if (status === 429) return `${service} is getting too many requests. Try again in a minute.`
  if (status === 408 || status === 504) return `${service} took too long to answer. Try again.`
  if (status >= 500) return `${service} is having trouble right now. Try again later.`
  return `${service} didn’t give what was asked for (error ${status}).`
}

// Words that mark a message written for programmers, not people.
const TECHNICAL = / : |undefined|null|NaN|is not a (function|constructor)|cannot read prop|cannot set prop|unexpected token|stack|\bat\s+\S+\s+\(|::|0x[0-9a-f]+|\b[a-z]+[A-Z][a-zA-Z]+\(|\berrno\b|ENOENT|EACCES|wasm|abort\(|\[object /i

export function plainProblem(error: unknown): string {
  const message = String((error as Error)?.message ?? error ?? '').trim()
  const name = (error as Error)?.name ?? ''
  if (error instanceof ServiceProblem) return serviceSays(error.service, error.status)
  // An HTTP status in a message ("Zotero answered 404.", "HTTP 503").
  const answered = message.match(/^(.*?)\s+answered\s+(\d{3})\b/i) ?? message.match(/^()(?:HTTP|status)\s*:?\s*(\d{3})\b/i)
  if (answered) return serviceSays(answered[1]?.trim() || 'The service', Number(answered[2]))
  if (name === 'AbortError' || /aborted|cancell?ed/i.test(message)) return 'Stopped.'
  if (name === 'QuotaExceededError' || /quota|no space|disk full/i.test(message)) return 'Your device is out of room for this. Free some space and try again.'
  if (name === 'NotAllowedError' || /permission|not allowed|denied/i.test(message)) return 'Permission wasn’t given. Allow it when asked, then try again.'
  // Safari's private windows keep no files at all.
  if (/preparing blob\/file data/i.test(message)) return 'A private window can’t keep files. Open Sidepage in an ordinary window for this.'
  if (name === 'SecurityError') return 'The device didn’t allow this here.'
  // A part of Sidepage fetched on first use, or a web service, out of reach.
  if (/failed to fetch dynamically imported|importing a module script failed|error loading dynamically imported|module script/i.test(message))
    return 'This part of Sidepage downloads the first time it’s used, and needs the internet for that.'
  if (name === 'TypeError' && /fetch|network|load failed/i.test(message) || /networkerror|network request failed|failed to fetch|err_internet|offline/i.test(message))
    return typeof navigator !== 'undefined' && !navigator.onLine ? 'You’re offline. This needs the internet.' : 'It couldn’t be reached. Check the internet, or try again later.'
  if (/timed? ?out|timeout/i.test(message)) return 'It took too long. Try again.'
  // A file larger than the device can hold at once, or one that broke the reader.
  if (/out of memory|memory access out of bounds|array buffer allocation|allocation failed|maximum call stack|invalid array length/i.test(message) || name === 'RangeError')
    return 'This file is too large, or too damaged, to open here.'
  if (/password|passphrase|decrypt/i.test(message) && message.length < 80) return 'That password doesn’t open it.'
  if (/no supported image files/i.test(message)) return 'There are no pictures in this comic.'
  // (foliate-js says "File not found" of a book with nothing in it.)
  if (name === 'SyntaxError' || /unexpected end|malformed|corrupt|invalid (file|header|signature|format)|not a valid|unrecognized|not recognized|unsupported (file|format)|bad (magic|header)|central directory|end of (data|stream|file)|crc|checksum|truncated|not a zip|invalid (zip|data|archive)|not a compound file|sector \d+ is out of bounds|could not be decoded by the native parser|^file type not supported$|^file not found$/i.test(message))
    return 'This file looks damaged, or isn’t the kind its name says.'
  // A sentence Sidepage wrote: kept as it is.
  if (message && /^[A-Z“"']/.test(message) && /[.!?)]$/.test(message) && !TECHNICAL.test(message) && message.length < 220) return message
  if (message && typeof console !== 'undefined') console.warn('Sidepage:', error)
  return 'Something went wrong. Try again, or try another file.'
}
