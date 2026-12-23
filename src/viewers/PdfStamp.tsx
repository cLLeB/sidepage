import { useState } from 'react'
import { STAMP, type Stamp } from '../lib/pdfTools'

// The card for page numbers, a header, a footer and a watermark (lib/pdfTools.ts stampPdf), over the pages as the
// password card is. What was chosen last time is offered again.
const KEY = 'sidepage:pdf-stamp'
const remembered = (): Stamp => { try { return { ...STAMP, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Stamp> } } catch { return STAMP } }

export function PdfStampCard({ onCancel, onSave }: { onCancel(): void; onSave(stamp: Stamp): void }) {
  const [stamp, setStamp] = useState<Stamp>(remembered)
  const set = <K extends keyof Stamp>(key: K, value: Stamp[K]) => setStamp(s => ({ ...s, [key]: value }))
  const nothing = stamp.numbers === 'none' && !stamp.header.trim() && !stamp.footer.trim() && !stamp.watermark.trim()
  return (
    <form className="pdf-lock-card pdf-stamp-card" onSubmit={e => { e.preventDefault(); if (nothing) return; try { localStorage.setItem(KEY, JSON.stringify(stamp)) } catch { /* not kept */ } onSave(stamp) }}>
      <b>Page numbers, header and watermark</b>
      <p>Written onto every page of a copy. In a header or footer, {'{n}'} is the page, {'{total}'} the count, {'{date}'} today and {'{name}'} the file.</p>
      <label>Page numbers
        <select value={stamp.numbers} onChange={e => set('numbers', e.target.value as Stamp['numbers'])}>
          <option value="none">None</option>
          <option value="bottom-center">At the foot, in the middle</option>
          <option value="bottom-right">At the foot, on the right</option>
          <option value="bottom-left">At the foot, on the left</option>
          <option value="top-center">At the top, in the middle</option>
          <option value="top-right">At the top, on the right</option>
        </select>
      </label>
      {stamp.numbers !== 'none' && <div className="pdf-stamp-row">
        <label>As
          <select value={stamp.style} onChange={e => set('style', e.target.value as Stamp['style'])}>
            {(['1', 'Page 1', 'Page 1 of 9', '1 / 9', '- 1 -'] as const).map(style => <option key={style} value={style}>{style}</option>)}
          </select>
        </label>
        <label>Starting at
          <input type="number" min={0} value={stamp.start} onChange={e => set('start', Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        </label>
      </div>}
      <label>Header<input value={stamp.header} onChange={e => set('header', e.target.value)} placeholder="Words at the top of each page" /></label>
      <label>Footer<input value={stamp.footer} onChange={e => set('footer', e.target.value)} placeholder="Words at the foot, such as {name} · {date}" /></label>
      <div className="pdf-stamp-row">
        <label>Watermark<input value={stamp.watermark} onChange={e => set('watermark', e.target.value)} placeholder="DRAFT, CONFIDENTIAL…" /></label>
        {stamp.watermark.trim() && <label>Strength
          <input type="range" min={0.05} max={0.6} step={0.05} value={stamp.opacity} onChange={e => set('opacity', Number(e.target.value))} />
        </label>}
      </div>
      <div className="pdf-stamp-row">
        <label>Size
          <select value={stamp.size} onChange={e => set('size', Number(e.target.value))}>
            {[8, 9, 10, 11, 12, 14].map(size => <option key={size} value={size}>{size} pt</option>)}
          </select>
        </label>
        <label className="pdf-stamp-check"><input type="checkbox" checked={stamp.skipFirst} onChange={e => set('skipFirst', e.target.checked)} /> Not on the first page</label>
      </div>
      <span><button type="button" onClick={onCancel}>Cancel</button><button className="primary" disabled={nothing}>Save a copy</button></span>
    </form>
  )
}
