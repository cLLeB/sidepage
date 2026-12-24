import { useEffect, useState } from 'react'
import { Download, ImagePlus, Tags as TagsIcon } from 'lucide-react'
import { ToolSheet } from '../notes/ToolSheet'
import { canCover, isChanged, NO_TAGS, UNCHANGED, type Change, type Tags } from '../lib/recordingChange'
import { openPicture, pictureBytes } from '../lib/pictures'
import { pickFiles } from '../lib/pdfTools'
import { addonProblem } from '../lib/addons'

// The changes a recording can have (lib/recordingChange.ts), chosen together and made in one go.
export function ChangeSheet({ video, stretch, busy, onSave, onClose }: { video: boolean; stretch: string; busy: string; onSave(change: Change): void; onClose(): void }) {
  const [change, setChange] = useState<Change>(UNCHANGED)
  const set = <K extends keyof Change>(key: K, value: Change[K]) => setChange({ ...change, [key]: value })
  const pick = (label: string, value: number, choices: [number, string][], put: (n: number) => void) => <label>{label}<select value={value} onChange={e => put(Number(e.target.value))}>{choices.map(([n, name]) => <option key={n} value={n}>{name}</option>)}</select></label>
  const fades: [number, string][] = [[0, 'None'], [1, '1 second'], [2, '2 seconds'], [3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds']]
  return (
    <ToolSheet name="Change this recording" note={stretch || 'The whole recording, in a copy. Set A and B (in Repeat) to change only a stretch.'} said={busy} busy={!!busy && busy !== 'Saved.'} onClose={onClose} actions={
      <button className="primary" disabled={!isChanged(change) || (!!busy && busy !== 'Saved.')} onClick={() => onSave(change)}><Download size={16} aria-hidden /> Save the copy</button>}>
      <div className="tool-row">
        {pick('Loudness', change.loud, [[0.5, 'Half as loud'], [1, 'As it is'], [1.5, 'A little louder'], [2, 'Twice as loud'], [3, 'Three times as loud'], [5, 'As loud as it goes']], n => set('loud', n))}
        {pick('Speed', change.speed, [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(n => [n, `${n}×`]), n => set('speed', n))}
      </div>
      <div className="tool-row">{pick('Musical key', change.key, Array.from({ length: 25 }, (_, i) => 12 - i).map(n => [n, n === 0 ? 'As it is' : n === 12 ? 'An octave higher' : n === -12 ? 'An octave lower' : `${Math.abs(n)} half ${Math.abs(n) === 1 ? 'step' : 'steps'} ${n > 0 ? 'higher' : 'lower'}`]), n => set('key', n))}<label>Hiss and hum<select value={change.hiss} onChange={e => set('hiss', e.target.value as Change['hiss'])}><option value="">As it is</option><option value="some">A little less</option><option value="strong">Much less</option></select></label></div>
      <div className="tool-row">
        {pick('Fade in', change.fadeIn, fades, n => set('fadeIn', n))}
        {pick('Fade out', change.fadeOut, fades, n => set('fadeOut', n))}
      </div>
      {video && <div className="tool-row"><label>Turn<select value={change.turn} onChange={e => set('turn', e.target.value as Change['turn'])}><option value="">As it is</option><option value="right">A quarter to the right</option><option value="left">A quarter to the left</option><option value="half">Upside down</option><option value="mirror">Mirrored</option></select></label>
        <label>Shape<select value={change.shape} onChange={e => set('shape', e.target.value as Change['shape'])}><option value="">As it is</option><option value="9:16">Tall, as a phone (9:16)</option><option value="4:5">A little tall (4:5)</option><option value="1:1">Square</option><option value="16:9">Wide, as a television (16:9)</option></select></label></div>}
      <div className="tool-checks"><label title="For songs in stereo with the singer in the middle, as most are"><input type="checkbox" checked={!change.voice} onChange={e => set('voice', !e.target.checked)} /> Without the singer, to sing along (songs in stereo)</label></div>
      {video && <div className="tool-checks">
        {change.shape && <label><input type="checkbox" checked={change.whole} onChange={e => set('whole', e.target.checked)} /> Keep the whole picture, on a blurred ground</label>}
        <label><input type="checkbox" checked={change.mute} onChange={e => set('mute', e.target.checked)} /> Without its sound</label>
      </div>}
    </ToolSheet>
  )
}

// What a player shows of a sound file, written into a copy of it.
export function TagsSheet({ name, found, cover, busy, onSave, onClose }: { name: string; found: Partial<Tags>; cover: string; busy: string; onSave(tags: Tags, cover: Uint8Array | null): void; onClose(): void }) {
  const [tags, setTags] = useState<Tags>({ ...NO_TAGS, ...found })
  const [picture, setPicture] = useState<{ bytes: Uint8Array; url: string } | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url) }, [picture])
  const pick = async () => { try { const [file] = await pickFiles(['*'], 'Pictures'); if (!file) return; const bytes = await pictureBytes(await openPicture(file, 1000), 'jpeg', 0.9); setPicture({ bytes, url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' })) }) } catch (error) { setSaid(addonProblem(error)) } }
  const field = (key: keyof Tags, label: string) => <label>{label}<input value={tags[key]} onChange={e => setTags({ ...tags, [key]: e.target.value })} /></label>
  const working = !!busy && busy !== 'Saved.'
  return (
    <ToolSheet name="Title, artist and cover" note="What a phone or a car shows as it plays. A copy is saved; the sound in it is just the same." said={said || busy} busy={working} onClose={onClose} actions={
      <button className="primary" disabled={working} onClick={() => onSave(tags, picture?.bytes ?? null)}><TagsIcon size={16} aria-hidden /> Save the copy</button>}>
      <div className="tag-sheet">
        {canCover(name) && <button className="tag-cover" disabled={working} aria-label="Choose a cover" title="Choose a cover" onClick={() => void pick()}>{picture || cover ? <img src={picture?.url ?? cover} alt="" /> : <ImagePlus size={26} aria-hidden />}</button>}
        <div className="tag-fields"><div className="tool-row">{field('title', 'Title')}</div><div className="tool-row">{field('artist', 'Artist')}</div></div>
      </div>
      <div className="tool-row">{field('album', 'Album')}{field('genre', 'Genre')}</div>
      <div className="tool-row">{field('year', 'Year')}{field('track', 'Track')}</div>
    </ToolSheet>
  )
}
