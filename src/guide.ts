import { entryRange, withPayroll, type Entry, type Member, type Estimate } from './budget'
import type { Payroll } from './payroll'
import type { DateRow } from './GuideDates'

type Section = 'income'|'daily'|'fixed'|'birthday'
type Suggestion = { key:string, label:string, category:string, section:Section, frequency?:Estimate['frequency'], days?:number, aliases?:string[] }
export type GuideRow = Suggestion & Estimate & {entry:Entry, from:number, to:number}
export type GuideDraft = {
  wage:Entry, net:number, saved:number, rows:GuideRow[], dates:DateRow[], untouched:Entry[]
}

const suggestions:Suggestion[]=[
  {key:'otherIncome',label:'Otros ingresos mensuales',category:'Otros',section:'income'},
  {key:'work',label:'Movilidad al trabajo',category:'Transporte',section:'daily',frequency:'day',days:5,
    aliases:['Transporte diario','Movilidad','Transporte al trabajo']},
  {key:'food',label:'Comida',category:'Alimentación',section:'daily',frequency:'day',days:7,
    aliases:['Comida diaria','Almuerzo','Almuerzos']},
  {key:'groceries',label:'Mercado y supermercado',category:'Alimentación',section:'daily',frequency:'week',
    aliases:['Compras de alimentos','Supermercado','Mercado']},
  {key:'fun',label:'Salidas y antojos',category:'Ocio',section:'daily',frequency:'week',aliases:['Salidas','Antojos']},
  {key:'transport',label:'Otra movilidad',category:'Transporte',section:'daily',frequency:'week',aliases:['Taxis','Gasolina']},
  {key:'rent',label:'Alquiler',category:'Vivienda',section:'fixed',aliases:['Renta']},
  {key:'bills',label:'Luz y agua',category:'Servicios',section:'fixed'},
  {key:'internet',label:'Internet',category:'Servicios',section:'fixed'},
  {key:'phone',label:'Celular',category:'Servicios',section:'fixed'},
  {key:'school',label:'Universidad',category:'Educación',section:'fixed'},
  {key:'loans',label:'Cuotas y deudas',category:'Deudas',section:'fixed',aliases:['Préstamos','Deudas']},
  {key:'netflix',label:'Netflix',category:'Suscripciones',section:'fixed'},
  {key:'apps',label:'Otras suscripciones',category:'Suscripciones',section:'fixed'},
  {key:'gym',label:'Gimnasio',category:'Salud',section:'fixed'},
  {key:'health',label:'Salud y seguros',category:'Salud',section:'fixed'},
  {key:'pets',label:'Mascotas',category:'Otros',section:'fixed'},
  {key:'extra',label:'Otros gastos fijos',category:'Otros',section:'fixed'},
  {key:'reserve',label:'Otros cumpleaños sin fecha',category:'Cumpleaños',section:'birthday'},
]

const simplify=(name:string)=>name.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const fresh=(name:string,category:string,kind:Entry['kind']):Entry=>({
  name, category, kind, amount:0, month:0, id:crypto.randomUUID()
})
const pad=(n:number)=>String(n).padStart(2,'0')
const spansYear=(e:Entry)=>e.month===0&&(e.firstMonth??1)===1&&(e.lastMonth??12)===12

export function beginGuide(person:Member,year:number):GuideDraft {
  const rest=new Set(person.entries)
  const salary=person.entries.find(e=>e.kind==='income'&&e.category==='Sueldo'&&spansYear(e))
  const wage=salary??fresh('Sueldo','Sueldo','income')
  rest.delete(wage)
  const dates:DateRow[]=[]
  for(const e of rest)if(e.kind==='expense'&&e.birthdayDay&&e.month){
    dates.push({id:e.id,name:e.name,amount:e.amount,date:year+'-'+pad(e.month)+'-'+pad(e.birthdayDay)})
    rest.delete(e)
  }
  function row(item:Suggestion,existing?:Entry):GuideRow {
    const entry=existing??fresh(item.label,item.category,item.section==='income'?'income':'expense')
    const [from,to]=entryRange(entry)
    const estimate=entry.estimate
    const daily=item.section==='daily'
    return {...item,entry,from,to,
      value:daily&&estimate?estimate.value:entry.amount,
      frequency:daily&&existing?estimate?.frequency??'month':item.frequency??'month',
      days:estimate?.days??item.days??7,
    }
  }
  const rows=suggestions.map(item=>{
    const labels=[item.label,...(item.aliases??[])].map(simplify)
    const existing=Array.from(rest).find(e=>e.month===0&&!e.payroll&&
      e.kind===(item.section==='income'?'income':'expense')&&labels.includes(simplify(e.name)))
    if(existing)rest.delete(existing)
    return row(item,existing)
  })
  // Los pagos anteriores conservan su identidad, su categoría y sus meses activos.
  for(const e of rest)if(e.kind==='expense'&&e.month===0&&!e.payroll&&!e.estimate){
    rows.push(row({key:'custom-'+e.id,label:e.name,category:e.category,section:'fixed'},e))
    rest.delete(e)
  }
  return {wage,net:wage.amount,saved:person.saved,rows,dates:dates.sort((a,b)=>a.date.localeCompare(b.date)),untouched:[...rest]}
}

export function monthlyAmount(row:GuideRow):number {
  const {entry,value,days,frequency}=row
  const old=entry.estimate
  // Si cambió la moneda, conservar los centavos del importe mensual ya convertido.
  if(old&&old.value===value&&old.frequency===frequency&&old.days===days)return entry.amount
  const units=frequency==='day'?days*52:frequency==='week'?52:12
  return Math.round(Math.round(value*100)*units/12)/100
}

function recurring(row:GuideRow):Entry {
  const {entry,value,days,frequency,from,to}=row
  const result={...entry,amount:monthlyAmount(row)}
  if(row.section==='daily'&&frequency!=='month')result.estimate={value,days,frequency}
  else delete result.estimate
  if(from!==1||entry.firstMonth)result.firstMonth=from
  if(to!==12||entry.lastMonth)result.lastMonth=to
  return result
}

export function guideEntries(draft:GuideDraft,payroll?:Payroll):Entry[] {
  const {wage,net,dates,rows,untouched}=draft
  const salary={...wage,amount:net}
  delete salary.payroll
  const entries=untouched.slice()
  if(payroll)entries.push(withPayroll(salary,payroll))
  else if(net>0)entries.push(salary)
  for(const row of rows)if(row.value>0&&row.to>=row.from)entries.push(recurring(row))
  for(const {id,date,name,amount} of dates){
    const [,month,birthdayDay]=date.split('-').map(Number)
    if(name.trim()&&month&&birthdayDay&&amount>0)entries.push({
      id,name:name.trim(),month,birthdayDay,amount,kind:'expense',category:'Cumpleaños'
    })
  }
  return entries
}

export function applyGuide(person:Member,draft:GuideDraft,entries:Entry[]):Member {
  const next=new Map(entries.map(e=>[e.id,e]))
  // Mantener el orden de Movimientos para que los apuntes existentes no salten de página.
  const ordered:Entry[]=[]
  for(const old of person.entries){
    const item=next.get(old.id)
    if(item){ordered.push(item);next.delete(old.id)}
  }
  return {...person,saved:draft.saved,entries:[...ordered,...next.values()]}
}
