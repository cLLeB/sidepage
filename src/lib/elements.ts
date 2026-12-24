// The elements, their masses (IUPAC's abridged standard atomic weights; for those without one, the longest-lived isotope in
// brackets) and their names in English and French.
const DATA = `H Hydrogen Hydrogène 1.008|He Helium Hélium 4.0026|Li Lithium Lithium 6.94|Be Beryllium Béryllium 9.0122|B Boron Bore 10.81|C Carbon Carbone 12.011|N Nitrogen Azote 14.007|O Oxygen Oxygène 15.999|F Fluorine Fluor 18.998|Ne Neon Néon 20.180|Na Sodium Sodium 22.990|Mg Magnesium Magnésium 24.305|Al Aluminium Aluminium 26.982|Si Silicon Silicium 28.085|P Phosphorus Phosphore 30.974|S Sulfur Soufre 32.06|Cl Chlorine Chlore 35.45|Ar Argon Argon 39.95|K Potassium Potassium 39.098|Ca Calcium Calcium 40.078|Sc Scandium Scandium 44.956|Ti Titanium Titane 47.867|V Vanadium Vanadium 50.942|Cr Chromium Chrome 51.996|Mn Manganese Manganèse 54.938|Fe Iron Fer 55.845|Co Cobalt Cobalt 58.933|Ni Nickel Nickel 58.693|Cu Copper Cuivre 63.546|Zn Zinc Zinc 65.38|Ga Gallium Gallium 69.723|Ge Germanium Germanium 72.630|As Arsenic Arsenic 74.922|Se Selenium Sélénium 78.971|Br Bromine Brome 79.904|Kr Krypton Krypton 83.798|Rb Rubidium Rubidium 85.468|Sr Strontium Strontium 87.62|Y Yttrium Yttrium 88.906|Zr Zirconium Zirconium 91.224|Nb Niobium Niobium 92.906|Mo Molybdenum Molybdène 95.95|Tc Technetium Technétium [97]|Ru Ruthenium Ruthénium 101.07|Rh Rhodium Rhodium 102.91|Pd Palladium Palladium 106.42|Ag Silver Argent 107.87|Cd Cadmium Cadmium 112.41|In Indium Indium 114.82|Sn Tin Étain 118.71|Sb Antimony Antimoine 121.76|Te Tellurium Tellure 127.60|I Iodine Iode 126.90|Xe Xenon Xénon 131.29|Cs Caesium Césium 132.91|Ba Barium Baryum 137.33|La Lanthanum Lanthane 138.91|Ce Cerium Cérium 140.12|Pr Praseodymium Praséodyme 140.91|Nd Neodymium Néodyme 144.24|Pm Promethium Prométhium [145]|Sm Samarium Samarium 150.36|Eu Europium Europium 151.96|Gd Gadolinium Gadolinium 157.25|Tb Terbium Terbium 158.93|Dy Dysprosium Dysprosium 162.50|Ho Holmium Holmium 164.93|Er Erbium Erbium 167.26|Tm Thulium Thulium 168.93|Yb Ytterbium Ytterbium 173.05|Lu Lutetium Lutécium 174.97|Hf Hafnium Hafnium 178.49|Ta Tantalum Tantale 180.95|W Tungsten Tungstène 183.84|Re Rhenium Rhénium 186.21|Os Osmium Osmium 190.23|Ir Iridium Iridium 192.22|Pt Platinum Platine 195.08|Au Gold Or 196.97|Hg Mercury Mercure 200.59|Tl Thallium Thallium 204.38|Pb Lead Plomb 207.2|Bi Bismuth Bismuth 208.98|Po Polonium Polonium [209]|At Astatine Astate [210]|Rn Radon Radon [222]|Fr Francium Francium [223]|Ra Radium Radium [226]|Ac Actinium Actinium [227]|Th Thorium Thorium 232.04|Pa Protactinium Protactinium 231.04|U Uranium Uranium 238.03|Np Neptunium Neptunium [237]|Pu Plutonium Plutonium [244]|Am Americium Américium [243]|Cm Curium Curium [247]|Bk Berkelium Berkélium [247]|Cf Californium Californium [251]|Es Einsteinium Einsteinium [252]|Fm Fermium Fermium [257]|Md Mendelevium Mendélévium [258]|No Nobelium Nobélium [259]|Lr Lawrencium Lawrencium [262]|Rf Rutherfordium Rutherfordium [267]|Db Dubnium Dubnium [268]|Sg Seaborgium Seaborgium [269]|Bh Bohrium Bohrium [270]|Hs Hassium Hassium [269]|Mt Meitnerium Meitnérium [277]|Ds Darmstadtium Darmstadtium [281]|Rg Roentgenium Roentgenium [282]|Cn Copernicium Copernicium [285]|Nh Nihonium Nihonium [286]|Fl Flerovium Flérovium [290]|Mc Moscovium Moscovium [290]|Lv Livermorium Livermorium [293]|Ts Tennessine Tennesse [294]|Og Oganesson Oganesson [294]`
export type Family = 'alkali' | 'earth' | 'metal' | 'post' | 'half' | 'non' | 'halogen' | 'noble' | 'lanthanide' | 'actinide'
export const FAMILIES: Record<Family, string> = { alkali: 'Alkali metals', earth: 'Alkaline earth metals', metal: 'Transition metals', post: 'Other metals', half: 'Metalloids', non: 'Nonmetals', halogen: 'Halogens', noble: 'Noble gases', lanthanide: 'Lanthanides', actinide: 'Actinides' }
export type Element = { n: number; symbol: string; en: string; fr: string; mass: string; period: number; group: number; family: Family; col: number; row: number }
const STARTS = [1, 3, 11, 19, 37, 55, 87, 119], HALF = [5, 14, 32, 33, 51, 52], NON = [1, 6, 7, 8, 15, 16, 34]
export const ELEMENTS: Element[] = DATA.split('|').map((line, i) => {
  const [symbol, en, fr, mass] = line.split(' '), n = i + 1, period = STARTS.findIndex(s => s > n), at = n - STARTS[period - 1], long = STARTS[period] - STARTS[period - 1]
  const inner = long === 32 && at >= 2 && at <= 16
  const group = inner ? 0 : n === 2 ? 18 : at < 2 ? at + 1 : 18 - (long - 1 - at)
  const family: Family = inner ? period === 6 ? 'lanthanide' : 'actinide' : NON.includes(n) ? 'non' : HALF.includes(n) ? 'half' : group === 1 ? 'alkali' : group === 2 ? 'earth' : group === 17 ? 'halogen' : group === 18 ? 'noble' : group >= 3 && group <= 12 ? 'metal' : 'post'
  return { n, symbol, en, fr, mass, period, group, family, col: inner ? at + 1 : group, row: inner ? period + 3 : period }
})
const BY = new Map(ELEMENTS.map(e => [e.symbol, e]))
export const massOf = (e: Element) => Number(e.mass.replace(/[[\]]/g, ''))
// Electrons fill the shells in this order, but for these, which are known to differ.
const ORDER = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'], ROOM: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 }
const ODD: Record<number, string> = { 24: '3d5 4s1', 29: '3d10 4s1', 41: '4d4 5s1', 42: '4d5 5s1', 44: '4d7 5s1', 45: '4d8 5s1', 46: '4d10', 47: '4d10 5s1', 57: '5d1 6s2', 58: '4f1 5d1 6s2', 64: '4f7 5d1 6s2', 78: '4f14 5d9 6s1', 79: '4f14 5d10 6s1', 89: '6d1 7s2', 90: '6d2 7s2', 91: '5f2 6d1 7s2', 92: '5f3 6d1 7s2', 93: '5f4 6d1 7s2', 96: '5f7 6d1 7s2', 103: '5f14 7s2 7p1' }
export function electrons(n: number): string {
  const core = [...ELEMENTS].reverse().find(e => e.group === 18 && e.n < n), up = (text: string) => text.replace(/([spdf])(\d+)/g, (_, l: string, k: string) => l + [...k].map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join(''))
  let outer = ODD[n]
  if (!outer) {
    let left = n, skip = core?.n ?? 0
    const shells: string[] = []
    for (const shell of ORDER) { const most = ROOM[shell[1]]; if (skip >= most) { skip -= most; left -= most; continue } if (!left) break; const k = Math.min(most, left); shells.push(`${shell}${k}`); left -= k }
    outer = shells.sort((a, b) => a[0] === b[0] ? 'spdf'.indexOf(a[1]) - 'spdf'.indexOf(b[1]) : +a[0] - +b[0]).join(' ')
  }
  return `${core ? `[${core.symbol}] ` : ''}${up(outer)}`
}

// A formula counted out: H2SO4, Ca(OH)2, CuSO4·5H2O, Fe³⁺ (a charge weighs nothing here).
export function weigh(formula: string): { total: number; parts: { element: Element; count: number; mass: number }[] } | null {
  const text = formula.replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080)).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]|\^\d*[+-]|[+-]$/g, '').replace(/\s+/g, '').replace(/[·•*]/g, '.'), counts = new Map<string, number>()
  if (!text) return null
  for (const piece of text.split('.')) {
    const lead = /^\d+/.exec(piece)?.[0] ?? '', body = piece.slice(lead.length), stack: Map<string, number>[] = [new Map()]
    if (!body) return null
    let i = 0
    const number = () => { const m = /^\d+/.exec(body.slice(i)); if (m) i += m[0].length; return m ? Number(m[0]) : 1 }
    while (i < body.length) {
      const c = body[i]
      if (c === '(' || c === '[') { stack.push(new Map()); i++ }
      else if (c === ')' || c === ']') { if (stack.length < 2) return null; i++; const inside = stack.pop()!, k = number(); for (const [s, n] of inside) stack.at(-1)!.set(s, (stack.at(-1)!.get(s) ?? 0) + n * k) }
      else { const symbol = [body.slice(i, i + 2), c].find(s => BY.has(s)); if (!symbol) return null; i += symbol.length; const k = number(); stack.at(-1)!.set(symbol, (stack.at(-1)!.get(symbol) ?? 0) + k) }
    }
    if (stack.length !== 1) return null
    for (const [s, n] of stack[0]) counts.set(s, (counts.get(s) ?? 0) + n * Number(lead || 1))
  }
  const parts = [...counts].map(([symbol, count]) => { const element = BY.get(symbol)!; return { element, count, mass: massOf(element) * count } })
  return parts.length ? { total: parts.reduce((sum, p) => sum + p.mass, 0), parts } : null
}
