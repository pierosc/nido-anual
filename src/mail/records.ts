import type { Budget } from '../budget'
import type { Detected } from './parse'
import type { Provider } from './read'

export type Source=Provider|'manual'|'text'
export type Suggestion=Detected & {id:string,source:Source}
export type Actual=Omit<Suggestion,'currency'> & {personId:string,original?:{amount:number,currency:string}}

export function todayInLima(){
  return new Date(Date.now()-5*3600_000).toISOString().slice(0,10)
}

export function dateRange(year:number,month:number) {
  const from=String(year)+'-'+String(month||1).padStart(2,'0')+'-01'
  const to=new Date(Date.UTC(year,month||12,0)).toISOString().slice(0,10)
  return {from,to}
}

export function validDate(date:string,year:number){
  const time=Date.parse(date+'T00:00:00Z')
  return date.startsWith(year+'-')&&Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date
}

export async function sourceId(provider:Source, messageId:string) {
  const bytes=new TextEncoder().encode('nido-mail-v1:'+provider+':'+messageId)
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

export function pendingFor(budget:Budget,inbox:Suggestion[]){
  const seen=new Set([...(budget.ignoredMail??[]),...(budget.actuals??[]).map(a=>a.id)])
  return inbox.filter(m=>{
    if(seen.has(m.id)||!validDate(m.date,budget.year))return false
    seen.add(m.id)
    return true
  }).sort((a,b)=>b.date.localeCompare(a.date))
}

export function possibleDuplicate(row:Suggestion, budget:Budget) {
  return (budget.actuals??[]).find(a=>a.id!==row.id&&a.date===row.date&&a.kind===row.kind&&
    (row.currency===budget.currency&&a.amount===row.amount||
      a.original?.currency===row.currency&&a.original.amount===row.amount))
}

/** El presupuesto conserva sus partidas originales incluso al confirmar un aviso. */
export function recordActual(budget:Budget, row:Suggestion, personId:string, converted:number):Budget{
  const name=row.name.trim(),category=row.category.trim()
  if(!name||!category||!validDate(row.date,budget.year)||!budget.people.some(p=>p.id===personId)||
    !Number.isFinite(row.amount)||row.amount<=0||!Number.isFinite(converted)||converted<=0)
    throw new Error('Revisa el concepto, la persona, la fecha y el importe.')
  const previous=budget.actuals?.find(a=>a.id===row.id)
  const original=row.currency!==budget.currency?{amount:row.amount,currency:row.currency}:
    previous?.amount===converted?previous.original:undefined
  const actual:Actual={
    id:row.id,source:row.source,kind:row.kind,name,category,personId,date:row.date,amount:converted,
    ...(original?{original}:{})
  }
  return {...budget,actuals:[actual,...(budget.actuals??[]).filter(a=>a.id!==row.id)]}
}

export function dismiss(budget:Budget, id:string):Budget{
  return {...budget,ignoredMail:[...new Set([...(budget.ignoredMail??[]),id])]}
}

export function removeActual(budget:Budget,row:Actual){
  const next={...budget,actuals:budget.actuals?.filter(a=>a.id!==row.id)}
  return row.source==='manual'?next:dismiss(next,row.id)
}
