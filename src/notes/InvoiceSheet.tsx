import { useEffect, useMemo, useState } from 'react'
import { ImagePlus, Plus, Receipt, X } from 'lucide-react'
import { invoicePages, money, nextNumber, saveInvoice, totals, type Invoice, type Item } from '../lib/invoice'
import { blank, openPicture } from '../lib/pictures'
import { paperHere } from '../lib/print'
import { pickFiles } from '../lib/pdfTools'
import { usePref } from '../lib/prefs'
import { addonProblem } from '../lib/addons'
import { PrintView } from './PrintView'
import { ToolSheet } from './ToolSheet'

const EMPTY: Item = { what: '', many: '1', price: '' }
const isoOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoOf(d) }
const CURRENCIES = ['GHS', 'NGN', 'XOF', 'XAF', 'KES', 'ZAR', 'MAD', 'USD', 'EUR', 'GBP', 'CAD', 'CHF', 'INR', 'JPY', 'CNY', 'BRL', 'AUD']

// An invoice, receipt or quotation (lib/invoice.ts). One's own details, the logo and the last number are kept on this device.
export default function InvoiceSheet({ onClose }: { onClose(): void }) {
  const [invoice, setInvoice] = usePref<Invoice>('invoice', { kind: 'Invoice', from: '', to: '', number: 'INV-001', date: isoOf(new Date()), due: inDays(30), currency: 'USD', items: [EMPTY], off: '', tax: '', taxName: '', note: '', logo: '' })
  const [logo, setLogo] = useState<HTMLImageElement | null>(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const paper = paperHere()
  useEffect(() => { if (!invoice.logo) { setLogo(null); return } const image = new Image(); let gone = false; image.onload = () => { if (!gone) setLogo(image) }; image.src = invoice.logo; return () => { gone = true } }, [invoice.logo])
  const set = (part: Partial<Invoice>) => setInvoice({ ...invoice, ...part }), item = (i: number, part: Partial<Item>) => set({ items: invoice.items.map((old, n) => n === i ? { ...old, ...part } : old) })
  const { size, count, draw } = useMemo(() => invoicePages(paper, invoice, logo), [paper, invoice, logo]), sums = totals(invoice)
  const work = async (job: () => Promise<string>) => { setBusy(true); try { setSaid(await job()) } catch (error) { setSaid(addonProblem(error)) } setBusy(false) }
  const pickLogo = () => work(async () => { const [file] = await pickFiles(['*'], 'Pictures'); if (!file) return ''; const from = await openPicture(file, 2000), scale = Math.min(1, 500 / from.width, 200 / from.height), small = blank(from.width * scale, from.height * scale), ctx = small.getContext('2d')!; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(from, 0, 0, small.width, small.height); set({ logo: small.toDataURL('image/png') }); return '' })
  const save = () => work(async () => { await saveInvoice(paper, invoice, logo); return 'Saved. Press New for the next one: your details and the logo stay.' })
  const fresh = () => { set({ to: '', items: [EMPTY], number: nextNumber(invoice.number), date: isoOf(new Date()), due: inDays(30), off: '' }); setSaid('') }
  return (
    <ToolSheet wide name="Invoice or receipt" note="Your details stay on this device." said={said} busy={busy} onClose={onClose} actions={<>
      <button className="soft" disabled={busy} onClick={fresh}><Plus size={16} aria-hidden /> New</button>
      <button className="primary" disabled={busy || !sums.whole} onClick={() => void save()}><Receipt size={16} aria-hidden /> Save as a PDF</button>
    </>}>
      <div className="labels-sheet">
        <div className="labels-fields">
          <div className="tool-row">
            <label>Kind<select value={invoice.kind} onChange={e => set({ kind: e.target.value as Invoice['kind'] })}><option value="Invoice">Invoice</option><option value="Receipt">Receipt</option><option value="Quotation">Quotation</option></select></label>
            <label>Number<input value={invoice.number} onChange={e => set({ number: e.target.value })} /></label>
            <label>Currency<input list="currencies" value={invoice.currency} maxLength={6} onChange={e => set({ currency: e.target.value.toUpperCase().trim() })} /><datalist id="currencies">{CURRENCIES.map(c => <option key={c} value={c} />)}</datalist></label>
          </div>
          <div className="tool-row">
            <label>Date<input type="date" value={invoice.date} onChange={e => set({ date: e.target.value })} /></label>
            {invoice.kind !== 'Receipt' && <label>{invoice.kind === 'Quotation' ? 'Good until' : 'To be paid by'}<input type="date" value={invoice.due} onChange={e => set({ due: e.target.value })} /></label>}
          </div>
          <div className="tool-row">
            <label>From<textarea rows={4} placeholder={'Your name or shop\nAddress\nPhone'} value={invoice.from} onChange={e => set({ from: e.target.value })} /></label>
            <label>To<textarea rows={4} placeholder={'Customer\nAddress'} value={invoice.to} onChange={e => set({ to: e.target.value })} /></label>
          </div>
          <div className="copies-row"><button className="soft" disabled={busy} onClick={() => void pickLogo()}><ImagePlus size={15} aria-hidden /> {invoice.logo ? 'Another logo' : 'Add a logo'}</button>{invoice.logo && <button className="soft" aria-label="Without the logo" title="Without the logo" onClick={() => set({ logo: '' })}><X size={15} aria-hidden /></button>}</div>
          <div className="invoice-items">
            <small>What</small><small>How many</small><small>Price</small><span />
            {invoice.items.map((one, i) => <div key={i}>
              <input aria-label="What" value={one.what} onChange={e => item(i, { what: e.target.value })} /><input aria-label="How many" inputMode="decimal" value={one.many} onChange={e => item(i, { many: e.target.value })} /><input aria-label="Price" inputMode="decimal" value={one.price} onChange={e => item(i, { price: e.target.value })} />
              <button className="menu-x" aria-label="Take this line out" disabled={invoice.items.length < 2} onClick={() => set({ items: invoice.items.filter((_, n) => n !== i) })}><X size={14} aria-hidden /></button>
            </div>)}
          </div>
          <div className="copies-row"><button className="soft" onClick={() => set({ items: [...invoice.items, EMPTY] })}><Plus size={15} aria-hidden /> Another line</button><b className="invoice-sum" translate="no">{money(sums.whole, invoice.currency)}</b></div>
          <div className="tool-row">
            <label>Discount (%)<input inputMode="decimal" value={invoice.off} onChange={e => set({ off: e.target.value })} /></label>
            <label>Tax (%)<input inputMode="decimal" value={invoice.tax} onChange={e => set({ tax: e.target.value })} /></label>
            <label>Its name<input placeholder="VAT" value={invoice.taxName} onChange={e => set({ taxName: e.target.value })} /></label>
          </div>
          <label className="tool-words">How to pay, or thanks<textarea rows={2} value={invoice.note} onChange={e => set({ note: e.target.value })} /></label>
        </div>
        <PrintView size={size} count={count} draw={draw} />
      </div>
    </ToolSheet>
  )
}
