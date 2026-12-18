import { version } from '@docx-editor.dev/fonts/package.json'

// Office's fonts, shared by everything that shows or edits an office file: Word, PowerPoint, Excel and OpenDocument
// files, RTF, the Word and slide editors. A document that asks for Calibri, Cambria, Arial, Times New Roman, Courier
// New or Segoe UI gets the font itself when the device has it, and otherwise a free font drawn to the same widths
// (Carlito, Caladea, Liberation, Selawik), so lines and pages break where they did in Office.
//
// Nothing is packed into the app, and nothing is fetched until text in that font is on screen. The files are the
// very ones the slide editor fetches (the same addresses), so there is one download, one copy kept for offline use,
// and one font in memory, whichever viewer asked first.
export const FONT_ROOT = `https://cdn.jsdelivr.net/npm/@docx-editor.dev/fonts@${version}/assets/`

// Each free font, and the names documents use for the font it stands in for.
const STAND_INS: { file: string; name: string; families: string[]; local: string[]; faces?: Face[] }[] = [
  { file: 'Carlito', name: 'Carlito', families: ['Calibri', 'Carlito'], local: ['Calibri', 'Carlito'] },
  { file: 'Carlito', name: 'Carlito', families: ['Calibri Light'], local: ['Calibri Light', 'Calibri', 'Carlito'] },
  { file: 'Caladea', name: 'Caladea', families: ['Cambria', 'Caladea'], local: ['Cambria', 'Caladea'] },
  { file: 'LiberationSans', name: 'Liberation Sans', families: ['Arial', 'Helvetica', 'Liberation Sans', 'Arimo'], local: ['Arial', 'Liberation Sans', 'Helvetica'] },
  { file: 'LiberationSerif', name: 'Liberation Serif', families: ['Times New Roman', 'Times', 'Liberation Serif', 'Tinos'], local: ['Times New Roman', 'Liberation Serif', 'Times'] },
  { file: 'LiberationMono', name: 'Liberation Mono', families: ['Courier New', 'Courier', 'Liberation Mono', 'Cousine'], local: ['Courier New', 'Liberation Mono', 'Courier'] },
  { file: 'Selawik', name: 'Selawik', families: ['Segoe UI', 'Selawik'], local: ['Segoe UI', 'Selawik'], faces: [['Regular', 400, 'normal'], ['Bold', 700, 'normal']] },
]
type Face = [name: string, weight: number, style: 'normal' | 'italic']
const FACES: Face[] = [['Regular', 400, 'normal'], ['Bold', 700, 'normal'], ['Italic', 400, 'italic'], ['BoldItalic', 700, 'italic']]
const localNames = (names: string[], face: string) => names.flatMap(n => face === 'Regular' ? [n, `${n} Regular`] : [`${n} ${face.replace('BoldItalic', 'Bold Italic')}`, `${n.replace(/ /g, '')}-${face}`])

// The rules, put into the page once (by whichever viewer opens first): a few kilobytes of text, which cost nothing
// until a document uses one of the fonts.
export function installOfficeFonts() {
  if (document.getElementById('office-fonts')) return
  const css = STAND_INS.flatMap(s => (s.faces ?? FACES).flatMap(([face, weight, style]) => s.families.map(family =>
    `@font-face{font-family:'${family}';src:${localNames(s.local, face).map(n => `local('${n}')`).join(',')},url('${FONT_ROOT}${s.file}-${face}.ttf') format('truetype');font-weight:${weight};font-style:${style};font-display:swap}`))).join('\n')
  const style = Object.assign(document.createElement('style'), { id: 'office-fonts', textContent: css })
  document.head.appendChild(style)
}

// Whether the device has a font of its own (Calibri on Windows and Mac with Office, Arial nearly everywhere): a font
// asked for by its local name loads only when it is there. Nothing is downloaded to find out.
const has = async (name: string) => { try { await new FontFace('probe', `local('${name}')`).load(); return true } catch { return false } }
// The free fonts the Word editor is given: only those standing in for a font this device lacks, so a computer with
// Office's fonts downloads none of them.
export async function missingOfficeFonts() {
  const missing = new Set<string>()
  for (const s of STAND_INS) if (!(await has(s.local[0]))) missing.add(s.file)
  return officeFontDefinitions().filter(d => missing.has(d.src.slice(FONT_ROOT.length).replace(/-[^-]+\.ttf$/, '')))
}

// The same fonts, under their own names, as the Word editor takes them (it puts Carlito where Calibri is asked for,
// and so on), so it uses these files instead of fetching its own copies from Google.
export const officeFontDefinitions = () => [...new Map(STAND_INS.flatMap(s => (s.faces ?? FACES).map(([face, weight, style]) => ({ family: s.name, src: `${FONT_ROOT}${s.file}-${face}.ttf`, weight, style }))).map(d => [d.src, d])).values()]
