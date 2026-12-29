/** Unidades de cada moneda por un sol. Los importes se convierten en el navegador. */
export type FxRates = Record<string, number>

const endpoints = {
  primary: 'https://api.frankfurter.dev/v2/rates?base=PEN',
  backup: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/pen.json',
  uf: 'https://mindicador.cl/api/uf',
}
type Source = keyof typeof endpoints
type Cached = { time:number, rates:FxRates }
const day = 86_400_000
const memory = new Map<Source, Cached>()
const pending = new Map<Source, Promise<FxRates>>()
const key = (source:Source) => 'nido.fx.pen.v1.' + source
const positive = (n:number) => Number.isFinite(n) && n > 0

export function fxFactor(rates:FxRates, from:string, to:string):number {
  if (from === to) return 1
  const a = from === 'PEN' ? 1 : rates[from]
  const b = to === 'PEN' ? 1 : rates[to]
  if (!positive(a) || !positive(b) || !positive(b/a)) throw new Error('Cotización no disponible.')
  return b/a
}

function cached(source:Source, maxAge:number):FxRates|undefined {
  let value = memory.get(source)
  if (!value) {
    try {
      value = JSON.parse(localStorage.getItem(key(source)) || 'null')
    } catch { return }
  }
  if (!value?.rates || !Number.isFinite(value.time)) return
  const age = Date.now() - value.time
  if (age >= 0 && age <= maxAge) return value.rates
}

async function download(source:Source):Promise<FxRates> {
  const res = await fetch(endpoints[source], {
    credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(source === 'uf' ? 9000 : 4500)
  })
  if (!res.ok) throw new Error('No se pudo consultar la cotización.')
  const data = await res.json()
  const values:FxRates = {}
  if (source === 'uf') {
    values.UF = data.serie[0].valor
  } else if (source === 'primary') {
    for (const row of data) if (row?.base === 'PEN' && /^[A-Z]{3}$/.test(row.quote)) values[row.quote] = row.rate
  } else {
    for (const code of Object.keys(data.pen)) if (/^[a-z]{3}$/.test(code)) values[code.toUpperCase()] = data.pen[code]
  }
  return Object.fromEntries(Object.entries(values).filter(([,n]) => positive(n)))
}

async function table(sources:Source[], codes:string[]):Promise<FxRates> {
  const covers = (rates?:FxRates) => rates && codes.every(c => positive(rates[c]))
  for (const source of sources) {
    const rates = cached(source, day / 2)
    if (rates && covers(rates)) return rates
  }
  for (const source of sources) {
    if (!pending.has(source)) pending.set(source, download(source).finally(() => pending.delete(source)))
    const rates = await pending.get(source)!.catch(() => undefined)
    if (!rates || !covers(rates)) continue
    const value = { time:Date.now(), rates }
    memory.set(source, value)
    try { localStorage.setItem(key(source), JSON.stringify(value)) } catch { /* Solo memoria. */ }
    return rates
  }
  for (const source of sources) {
    const rates = cached(source, day * 7)
    if (rates && covers(rates)) return rates
  }
  throw new Error('No hay una cotización reciente para estas monedas.')
}

export async function loadRates(...codes:string[]):Promise<FxRates> {
  const required = codes.filter(c => c !== 'PEN').map(c => c === 'CLF' ? 'CLP' : c)
  if (!required.length) return { PEN:1 }
  const [values, uf] = await Promise.all([
    table(['primary','backup'], required),
    codes.includes('CLF') ? table(['uf'], ['UF']) : undefined
  ])
  const rates:FxRates = { ...values, PEN:1 }
  if (uf) rates.CLF = fxFactor({ ...rates, UF:uf.UF }, 'UF', 'CLP')
  return rates
}
