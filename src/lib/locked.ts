import { addon, fromNpm } from './addons'
import { saveFileAs } from './platform'

// Files locked with a password in age, the open format (age-encryption.org), by typage, its maker's own TypeScript
// version (FiloSottile/typage, BSD-3-Clause). A locked copy is a .age file that any age program opens with the
// password; the original is left as it was.
type Age = {
  Encrypter: new () => { setPassphrase(s: string): void; encrypt(file: Uint8Array): Promise<Uint8Array> }
  Decrypter: new () => { addPassphrase(s: string): void; decrypt(file: Uint8Array): Promise<Uint8Array> }
}
const age = () => addon<Age>(fromNpm('age-encryption@0.3.1'))

export async function lockFile(file: File, password: string) {
  const { Encrypter } = await age()
  const e = new Encrypter()
  e.setPassphrase(password)
  await saveFileAs(`${file.name}.age`, await e.encrypt(new Uint8Array(await file.arrayBuffer())))
}

export async function unlockFile(file: File, password: string): Promise<File> {
  const { Decrypter } = await age()
  const d = new Decrypter()
  d.addPassphrase(password)
  const bytes = await d.decrypt(new Uint8Array(await file.arrayBuffer()))
  return new File([bytes as BlobPart], file.name.replace(/\.age$/i, '') || 'unlocked')
}
