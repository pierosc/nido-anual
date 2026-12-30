import type { Plan } from './finance'
import type { Loan } from './mortgage'

export type Listing = {
  url: string, title: string, price: number, currency: string,
  location?: string, area?: number, bedrooms?: number, bathrooms?: number
}
export const types = ['Casa','Departamento','Terreno','Auto','Viaje','Otra meta'] as const
export type Goal = typeof types[number]
export type Draft = Plan & {
  currency: string, kind: Goal, listing?: Listing, note?: string
  strategy?: 'deadline'|'monthly', loan?:Loan, initialReady?:boolean
}
export type Saved = { id: string, title: string, plan: Draft, updated: number }
export const example: Draft = {
  currency: 'USD', kind: 'Casa', price: 120000, mode: 'cash', downPercent: 20, costsPercent: 0,
  years: 5, annualYield: 0, annualGrowth: 0,
  people: [{name:'Tú',saved:14000,monthly:1000},{name:'Alex',saved:10000,monthly:800}]
}
export function empty(currency:string): Draft {
  return {...example, currency, price:0, strategy:'deadline', people:[{name:'Tú',saved:0,monthly:0}]}
}
const currencies: Record<string, string> = {
  PEN:'S/', USD:'$', MXN:'$', EUR:'€', COP:'$', CLP:'$', CLF:'UF', ARS:'$', BRL:'R$', BOB:'Bs', UYU:'$', PYG:'₲', CRC:'₡', GTQ:'Q', DOP:'$', HNL:'L', NIO:'C$', PAB:'B/.', VES:'Bs.', CUP:'$', GBP:'£', CAD:'$', CHF:'Fr.', AUD:'$', JPY:'¥'
}
// Los valores guardados e importados pueden incluir otras monedas.
export const currencyList = Object.keys(currencies)
export const currencyOptions: [string,string][] = [
  ['PEN','PEN · sol peruano'],
  ['USD','USD · dólar estadounidense'],
  ['EUR','EUR · euro'],
  ['MXN','MXN · peso mexicano']
]
export const symbol = (cur: string) => currencies[cur] ?? cur
export function num(value:number, decimals = 2) {
  return value.toLocaleString('en-US',{maximumFractionDigits:decimals})
}
export const money = (value:number, cur:string) => {
  const prefix = symbol(cur)
  return prefix + (prefix.length === 1 ? '' : ' ') + num(value).replace(/\.\d$/,part=>part+'0')
}
export function ceilCent(value:number){
  return Math.ceil(value * 100 - 1e-7)/100
}
export function parseAmount(raw:string){
  let s = raw.trim().replace(/[^0-9.,]/g, '')
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',')
  const i = Math.max(dot,comma)
  if(i >= 0 && s.length - i !== 4) s = s.slice(0,i).replace(/[.,]/g,'')+'.'+s.slice(i+1)
  else s = s.replace(/[.,]/g,'')
  return Number(s) || 0
}
export function span(months: number | null) {
  if (months === null) return 'Sin fecha'
  if (!months) return 'Meta alcanzada'
  const y = Math.floor(months/12), m = months%12
  return [y && (y===1?'1 año':y+' años'),m && (m===1?'1 mes':m+' meses')].filter(Boolean).join(' y ')
}
export function dateAt(months:number, now:Date) {
  const shifted = new Date(now.getFullYear(),now.getMonth()+months,1)
  const date = shifted.toLocaleString('es',{year:'numeric', month:'long'})
  return date[0].toUpperCase()+date.slice(1)
}
export function asCurrency(plan:Draft, cur:string, rate:number, listing?:Listing):Draft{
  const rounded = (v:number) => Math.round(v*rate*100)/100
  return {...plan, currency:cur, price:listing?.price ?? rounded(plan.price),
    ...(plan.loan?{loan:{...plan.loan,insurance:rounded(plan.loan.insurance),fees:rounded(plan.loan.fees)}}:{}),
    people:plan.people.map(p=>({...p,saved:rounded(p.saved),monthly:rounded(p.monthly)}))}
}
export function goalFor(title:string, fallback:Goal){
  if(fallback==='Auto'||fallback==='Viaje')return fallback
  if(/departamento|apartamento|depa\b|piso\b|flat\b|dpto\b|apartment|condominio/i.test(title))return 'Departamento'
  if(/terreno|lote\b|parcela/i.test(title))return 'Terreno'
  if(/casa|chalet|house\b|villa\b/i.test(title))return 'Casa'
  return fallback
}
