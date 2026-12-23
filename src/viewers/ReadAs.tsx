import { Languages } from 'lucide-react'
import { ENCODINGS, type TextForm } from '../lib/encoding'
import { Menu } from '../ui'

// A file whose letters are not written the usual way (lib/encoding.ts): which way it was read, and the others to try when
// some come out wrong. Only shown for such a file; every other keeps its bar clear.
export function ReadAs({ form, text, onChoose }: { form: TextForm; text: string; onChoose(encoding: string): void }) {
  if (form.encoding === 'utf-8' && !text.slice(0, 200_000).includes('\ufffd')) return null
  return (
    <Menu quiet icon={Languages} label="Read as" hint="Letters that come out wrong? Read the file another way">
      <div className="picture-menu read-as">
        <p className="menu-note">Letters that come out wrong? Read the file another way.</p>
        {ENCODINGS.map(([id, name]) => <button key={id} aria-pressed={form.encoding === id} className={form.encoding === id ? 'on' : ''} onClick={() => onChoose(id)}>{name}</button>)}
      </div>
    </Menu>
  )
}
