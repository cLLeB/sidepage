import { useMemo, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { electrons, ELEMENTS, FAMILIES, weigh, type Element, type Family } from '../lib/elements'
import { uiLanguage, uiLocale } from '../lib/language'
import { usePref } from '../lib/prefs'
import { sendQuote } from '../lib/platform'
import { ToolSheet } from './ToolSheet'

const nameOf = (e: Element) => uiLanguage() === 'fr' ? e.fr : e.en
const said = (n: number) => n.toLocaleString(uiLocale(), { maximumFractionDigits: 3 })
// The periodic table, and what a formula weighs (lib/elements.ts).
export default function PeriodicTable({ onClose }: { onClose(): void }) {
  const [chosen, setChosen] = useState<Element>(ELEMENTS[5])
  const [family, setFamily] = useState<Family | ''>('')
  const [find, setFind] = useState('')
  const [formula, setFormula] = usePref('molar-formula', 'H2SO4')
  const [grams, setGrams] = useState('')
  const [told, setTold] = useState('')
  const weight = useMemo(() => weigh(formula), [formula]), asked = find.trim().toLowerCase()
  const lit = (e: Element) => (!family || e.family === family) && (!asked || e.symbol.toLowerCase() === asked || String(e.n) === asked || nameOf(e).toLowerCase().startsWith(asked) || e.en.toLowerCase().startsWith(asked))
  const shown = formula.trim().replace(/(?<=[A-Za-z)\]])\d+/g, d => [...d].map(c => '₀₁₂₃₄₅₆₇₈₉'[+c]).join('')), mass = Number(grams.replace(',', '.'))
  const note = () => { sendQuote({ table: true, text: `**${shown}**: ${said(weight!.total)} g/mol\n\n${weight!.parts.map(p => `- ${p.element.symbol}: ${p.count} × ${p.element.mass} = ${said(p.mass)}`).join('\n')}`, source: '' }); setTold('In your notes.') }
  return (
    <ToolSheet wide name="Periodic table" said={told} onClose={onClose} actions={<button className="primary" disabled={!weight} onClick={note}><NotebookPen size={16} aria-hidden /> Into notes</button>}>
      <div className="elements" translate="no">{ELEMENTS.map(e => <button key={e.n} data-family={e.family} className={e === chosen ? 'on' : ''} data-dim={!lit(e) || undefined} style={{ gridColumn: e.col, gridRow: e.row }} aria-label={`${e.n} ${nameOf(e)}`} title={nameOf(e)} onClick={() => setChosen(e)}><small>{e.n}</small><b>{e.symbol}</b></button>)}</div>
      <div className="element-card"><b translate="no">{chosen.symbol}</b><div><strong translate="no">{chosen.n} · {nameOf(chosen)}</strong><span>{FAMILIES[chosen.family]}</span></div>
        <dl><dt>Atomic mass</dt><dd translate="no">{chosen.mass}</dd><dt>Group and period</dt><dd translate="no">{chosen.group || '–'}, {chosen.period}</dd><dt>Electrons</dt><dd translate="no">{electrons(chosen.n)}</dd></dl></div>
      <div className="tool-row">
        <label>Find<input value={find} onChange={e => { setFind(e.target.value); const q = e.target.value.trim().toLowerCase(), hit = q && ELEMENTS.find(x => x.symbol.toLowerCase() === q || String(x.n) === q || nameOf(x).toLowerCase().startsWith(q)); if (hit) setChosen(hit) }} /></label>
        <label>Show<select value={family} onChange={e => setFamily(e.target.value as Family | '')}><option value="">All the elements</option>{Object.entries(FAMILIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      </div>
      <div className="tool-row">
        <label>What a formula weighs<input spellCheck={false} value={formula} onChange={e => { setFormula(e.target.value); setTold('') }} /></label>
        <label>Grams, to know how many moles<input inputMode="decimal" value={grams} onChange={e => setGrams(e.target.value)} /></label>
      </div>
      <p className="menu-note" translate={weight ? 'no' : undefined}>{weight ? <><b>{shown} = {said(weight.total)} g/mol</b>{mass > 0 && ` · ${grams} g = ${(mass / weight.total).toLocaleString(uiLocale(), { maximumSignificantDigits: 4 })} mol`}<br />{weight.parts.map(p => `${p.element.symbol} ${(p.mass / weight.total * 100).toLocaleString(uiLocale(), { maximumFractionDigits: 1 })} %`).join(' · ')}</> : 'This is not a formula that can be read. Write it as H2SO4 or Ca(OH)2.'}</p>
    </ToolSheet>
  )
}
