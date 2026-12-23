import { useState } from 'react'
import { Pipette, type LucideIcon } from 'lucide-react'
import { Menu, Tool } from '../ui'

// A colour taken from the picture, as PowerToys' Color Picker and Photoshop's eyedropper take one: with the browser's
// own eyedropper where there is one (any spot on the screen), otherwise by a click on the picture. Its HEX, RGB and
// HSL are a click from being copied, and the last colours picked are kept.
const KEY = 'sidepage:colours'
const kept = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[] } catch { return [] } }
const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const hslOf = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map(v => v / 255)
  const most = Math.max(r, g, b), least = Math.min(r, g, b), l = (most + least) / 2
  const d = most - least
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : most === r ? ((g - b) / d) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4
  return `hsl(${Math.round(((h * 60) + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`
}
export const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

export function useColourPick() {
  const [colours, setColours] = useState<string[]>(kept)
  const [aiming, setAiming] = useState(false)
  const [said, setSaid] = useState('')
  const keep = (hex: string) => {
    const next = [hex.toLowerCase(), ...colours.filter(c => c !== hex.toLowerCase())].slice(0, 10)
    setColours(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* not kept */ }
    void navigator.clipboard?.writeText(hex.toLowerCase()).then(() => { setSaid(`${hex.toLowerCase()} copied`); setTimeout(() => setSaid(''), 2500) }, () => {})
  }
  const start = async () => {
    if (hasEyeDropper) {
      try { const { sRGBHex } = await new (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper().open(); keep(sRGBHex) } catch { /* put away with Escape */ }
    } else setAiming(true)
  }
  // Without an eyedropper: the pixel under a click on the picture, read from the picture itself.
  const pickAt = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!aiming) return false
    setAiming(false)
    const img = e.currentTarget
    const box = img.getBoundingClientRect()
    // The picture fills its box keeping its shape (object-fit: contain): where the click falls on the picture.
    const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight)
    const left = box.left + (box.width - img.naturalWidth * scale) / 2, top = box.top + (box.height - img.naturalHeight * scale) / 2
    const x = Math.floor((e.clientX - left) / scale), y = Math.floor((e.clientY - top) / scale)
    if (x < 0 || y < 0 || x >= img.naturalWidth || y >= img.naturalHeight) return true
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, x, y, 1, 1, 0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    keep(`#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`)
    return true
  }
  return { colours, aiming, said, start, pickAt }
}

export function ColourTool({ pick }: { pick: ReturnType<typeof useColourPick> }) {
  if (!pick.colours.length) return <Tool quiet icon={Pipette} label="Pick a colour" hint="Take a colour from the picture; its code is copied" on={pick.aiming} onClick={() => void pick.start()} />
  return <>
    <Tool quiet icon={Pipette} label="Pick a colour" hint="Take a colour from the picture; its code is copied" on={pick.aiming} onClick={() => void pick.start()} />
    <Menu quiet icon={(() => <i className="colour-dot" style={{ background: pick.colours[0] }} />) as unknown as LucideIcon} label="Colours picked" hint="The colours picked, to copy as HEX, RGB or HSL">
      <div className="picture-menu colour-menu">
        {pick.colours.map(hex => <div key={hex} className="colour-row">
          <i className="colour-dot" style={{ background: hex }} />
          {[hex, `rgb(${rgbOf(hex).join(', ')})`, hslOf(hex)].map(code => <button key={code} className="stay" title="Copy" onClick={() => void navigator.clipboard?.writeText(code)}>{code}</button>)}
        </div>)}
      </div>
    </Menu>
  </>
}
