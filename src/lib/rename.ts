import { baseName, extensionOf } from './platform'

// Many files given names made the same way, as PowerToys' PowerRename and Bulk Rename Utility make them: words replaced, a
// pattern with a number that counts and the day the photo was taken, the case of the letters.
export type Rename = { find: string; replace: string; pattern: boolean; name: string; start: number; letters: 'same' | 'lower' | 'upper' | 'title'; ending: 'same' | 'lower' }
export const RENAME: Rename = { find: '', replace: '', pattern: false, name: '{name}', start: 1, letters: 'same', ending: 'same' }

const two = (n: number) => String(n).padStart(2, '0')
export function newNames(files: { name: string; when: Date }[], how: Rename): { names: string[]; problem?: string } {
  let find: RegExp | null = null
  if (how.find) try { find = new RegExp(how.pattern ? how.find : how.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu') } catch { return { names: files.map(f => f.name), problem: 'Not a pattern that can be read' } }
  const wide = String(how.start + files.length - 1).length
  const used = new Set<string>()
  const names = files.map(({ name, when }, i) => {
    const ext = name.includes('.') ? extensionOf(name) : '', own = ext ? name.slice(name.lastIndexOf('.') + 1) : ''
    let base = ext ? baseName(name) : name
    if (find) base = how.pattern ? base.replace(find, how.replace) : base.replace(find, () => how.replace)
    base = (how.name.trim() || '{name}').replace(/\{(name|date|time|n)(?::(\d))?\}/gi, (_, what: string, digits?: string) => what.toLowerCase() === 'name' ? base
      : what.toLowerCase() === 'date' ? `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}` : what.toLowerCase() === 'time' ? `${two(when.getHours())}.${two(when.getMinutes())}.${two(when.getSeconds())}`
      : String(how.start + i).padStart(digits ? Number(digits) : wide, '0'))
    if (how.letters === 'lower') base = base.toLocaleLowerCase()
    else if (how.letters === 'upper') base = base.toLocaleUpperCase()
    else if (how.letters === 'title') base = base.toLocaleLowerCase().replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase())
    // Letters no computer lets a file's name have.
    base = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim() || 'file' // eslint-disable-line no-control-regex
    const end = own ? `.${how.ending === 'lower' ? own.toLowerCase() : own}` : ''
    let made = `${base}${end}`, n = 2
    while (used.has(made.toLowerCase())) made = `${base} (${n++})${end}`
    used.add(made.toLowerCase())
    return made
  })
  return { names }
}
