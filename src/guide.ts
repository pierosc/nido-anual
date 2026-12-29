import type { FxRates } from './exchange'
import { budgetConverter, daysInMonth, entryRange, scheduledDay, withPayroll, type Entry, type Member, type Estimate } from './budget'
import type { Payroll } from './payroll'
export type DateRow = {
  id:string, name:string, date:string, amount:number, category?:string, intervalMonths?:number, desiredDay?:number
}

export function newPayment(category:string):DateRow {
  const annual=['Cumpleaños','Mantenimiento','Impuestos'].includes(category)
  return {id:crypto.randomUUID(),name:'',date:'',amount:0,category,
    intervalMonths:annual?12:category==='Seguros'?6:0}
}
export const emptyPayment=(row:DateRow)=>!row.name.trim()&&!row.date&&!row.amount
export const paymentField=(row:DateRow,part:string)=>'scheduled-'+row.id+'-'+part
export function paymentIssue(row:DateRow, year:number) {
  if (!row.name.trim()) return {id:paymentField(row,'name'),message:row.category==='Cumpleaños'?'Escribe un nombre.':'Escribe el concepto.'}
  const [y,m,d] = row.date.split('-').map(Number)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || y !== year || m < 1 || m > 12 || d < 1 || d > daysInMonth(y,m))
    return {id:paymentField(row,'date'),message:'Elige una fecha de ' + year + '.'}
  if (!Number.isFinite(row.amount) || row.amount <= 0)
    return {id:paymentField(row,'amount'),message:'Indica el importe por pago.'}
}
export function dateIssue(rows:DateRow[], year:number) {
  for (const row of rows) {
    if(emptyPayment(row))continue
    const issue=paymentIssue(row,year)
    if(issue)return issue
  }
}

type Section = 'daily'|'fixed'|'birthday'
type Suggestion = { key:string, label:string, category:string, section:Section, frequency?:Estimate['frequency'], days?:number, aliases?:string[] }
export type GuideRow = Suggestion & Estimate & {entry:Entry, from:number, to:number}
export type GuideDraft = {
  wage:Entry, additionalWages:Entry[], net:number, saved:number, extras:Entry[], rows:GuideRow[], dates:DateRow[], untouched:Entry[]
}

const suggestions:Suggestion[]=[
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
  {key:'chatgpt',label:'ChatGPT',category:'Suscripciones',section:'fixed',aliases:['Chat GPT']},
  {key:'spotify',label:'Spotify',category:'Suscripciones',section:'fixed'},
  {key:'apps',label:'Otras suscripciones',category:'Suscripciones',section:'fixed'},
  {key:'gym',label:'Gimnasio',category:'Salud',section:'fixed'},
  {key:'health',label:'Salud y seguros',category:'Salud',section:'fixed'},
  {key:'pets',label:'Mascotas',category:'Mascotas',section:'fixed'},
  {key:'extra',label:'Otros gastos fijos',category:'Otros',section:'fixed'},
  {key:'reserve',label:'Reserva mensual sin fecha',category:'Otros',section:'birthday',aliases:['Otros cumpleaños sin fecha']},
]

const simplify=(name:string)=>name.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const fresh=(name:string,category:string,kind:Entry['kind']):Entry=>({
  name, category, kind, amount:0, month:0, id:crypto.randomUUID()
})
export function createFixedRow(category:string,name=''):GuideRow {
  const entry={...fresh(name,category,'expense'),customFixed:true}
  return {key:'custom-'+entry.id,label:name,category,section:'fixed',entry,from:1,to:12,
    value:0,frequency:'month',days:7}
}

export const newWage=()=>fresh('Sueldo','Sueldo','income')

export function newExtra(name:string, month:number, regularNet:number, jobId?:string):Entry {
  const salary=name==='Sueldo extra'
  return {...fresh(name,salary||name==='Bono'?'Bonificaciones':name==='Utilidades'||name==='Comisión'?name:'Otros','income'),
    month,amount:salary?regularNet:0,...(jobId?{jobId}:{})}
}

export function extraIssue(extras:Entry[]){
  for(const e of extras){
    if(!e.name.trim())return {id:'extra-name-'+e.id,message:'Escribe el concepto de este ingreso.'}
    if(!Number.isFinite(e.amount)||e.amount<=0)return {id:'extra-amount-'+e.id,message:'Indica cuánto recibirás o quita este ingreso.'}
  }
}

const pad=(n:number)=>String(n).padStart(2,'0')
const spansYear=(e:Entry)=>e.month===0&&(e.firstMonth??1)===1&&(e.lastMonth??12)===12

export function beginGuide(person:Member,year:number):GuideDraft {
  const rest=new Set(person.entries)
  const [wage=newWage(),...additionalWages]=person.entries.filter(e=>e.kind==='income'&&e.category==='Sueldo'&&spansYear(e))
  for(const job of [wage,...additionalWages])rest.delete(job)
  // Solo importes netos puntuales. Los sueldos con su propia boleta se editan en Movimientos.
  const extras:Entry[]=[]
  for(const e of rest)if(e.kind==='income'&&e.month>0&&e.month<=12&&!e.payroll&&!e.netSalary&&e.category!=='Sueldo'){
    extras.push({...e})
    rest.delete(e)
  }
  const dates:DateRow[]=[]
  for(const e of rest)if(scheduledDay(e)&&e.month){
    dates.push({id:e.id,name:e.name,amount:e.amount,date:year+'-'+pad(e.month)+'-'+pad(scheduledDay(e)!),
      category:e.category,intervalMonths:e.intervalMonths,...(e.desiredDay?{desiredDay:e.desiredDay}:{})})
    rest.delete(e)
  }
  function row(item:Suggestion,existing?:Entry):GuideRow {
    const entry=existing??fresh(item.label,item.category,'expense')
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
    const existing=Array.from(rest).find(e=>e.month===0&&!e.payroll&&!e.customFixed&&
      e.kind==='expense'&&labels.includes(simplify(e.name)))
    if(existing)rest.delete(existing)
    return row(item,existing)
  })
  // Los pagos anteriores conservan su identidad, su categoría y sus meses activos.
  for(const e of rest)if(e.kind==='expense'&&e.month===0&&!e.payroll&&!e.estimate){
    rows.push(row({key:'custom-'+e.id,label:e.name,category:e.category,section:'fixed'},e))
    rest.delete(e)
  }
  return {wage,additionalWages,net:wage.amount,saved:person.saved,extras,rows,dates:dates.sort((a,b)=>a.date.localeCompare(b.date)),untouched:[...rest]}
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
  if(row.key.startsWith('custom-'))result.name=entry.name.trim()
  if(row.section==='daily'&&frequency!=='month')result.estimate={value,days,frequency}
  else delete result.estimate
  if(from!==1||entry.firstMonth)result.firstMonth=from
  if(to!==12||entry.lastMonth)result.lastMonth=to
  return result
}

export function datedEntry(row:DateRow):Entry|undefined {
  const {id,date,name,amount,category='Cumpleaños',intervalMonths,desiredDay}=row
  const [,month,day]=date.split('-').map(Number)
  if(!name.trim()||!month||!day||amount<=0)return
  return {id,name:name.trim(),month,amount,kind:'expense',category,
    ...(category==='Cumpleaños'?{birthdayDay:day}:{paymentDay:day}),
    ...(intervalMonths===undefined?{}:{intervalMonths}),...(desiredDay?{desiredDay}:{})}
}

function fixedSalaries({wage,net,additionalWages}:GuideDraft,payroll?:Payroll):Entry[] {
  const salary={...wage,amount:net}
  delete salary.payroll
  const first=payroll?[withPayroll(salary,payroll)]:net>0?[salary]:[]
  return [...first,...additionalWages]
}

export function guideEntries(draft:GuideDraft,payroll?:Payroll,wages=fixedSalaries(draft,payroll)):Entry[] {
  const {dates,rows,untouched}=draft
  const entries=[...untouched,...wages]
  for(const e of draft.extras)if(e.amount>0)entries.push({...e,name:e.name.trim()})
  for(const row of rows)if(row.value>0&&row.to>=row.from)entries.push(recurring(row))
  for(const row of dates){
    const item=datedEntry(row)
    if(item)entries.push(item)
  }
  return entries
}

/** Convertir también las filas nuevas o incompletas sin perder el paso o los identificadores. */
export function convertGuide(draft:GuideDraft,currency:string,rate:number,from?:string,quotes?:FxRates):GuideDraft{
  const {convert,convertEntry}=budgetConverter(currency,rate,from,quotes)
  return {...draft,net:convert(draft.net),wage:convertEntry(draft.wage),additionalWages:draft.additionalWages.map(convertEntry),saved:convert(draft.saved),
    extras:draft.extras.map(convertEntry),
    dates:draft.dates.map(row=>({...row,amount:convert(row.amount)})),
    rows:draft.rows.map(row=>{
      const current=convertEntry(recurring(row))
      if(row.frequency!=='month'&&!current.estimate&&current.amount>0)
        return {...row,entry:current,value:current.amount,frequency:'month'}
      return {...row,entry:current,value:convert(row.value)}
    }),
    untouched:draft.untouched.map(convertEntry)}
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
