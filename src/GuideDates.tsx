import { useState } from 'react'
import { CalendarCheck2, Cake, CircleAlert, Plus, ShieldCheck, Trash2, Wrench, ReceiptText } from 'lucide-react'
import { daysInMonth, monthNames, occurrences, paymentCategories, paymentIntervals } from './budget'
import { Amount, Choice } from './controls'
import { datedEntry } from './guide'
import { money, symbol } from './model'
import '../app/guide-dates.css'

export type DateRow = {
  id:string, name:string, date:string, amount:number, category?:string, intervalMonths?:number, desiredDay?:number
}
type Props = {
  selectMonth: (month:number)=>void, rows: DateRow[], update: (rows:DateRow[])=>void, year:number, currency:string, error?:string
}
const suggestions=[
  {name:'Cumpleaños',category:'Cumpleaños',interval:12,icon:Cake},
  {name:'Mantenimiento',category:'Mantenimiento',interval:12,icon:Wrench},
  {name:'Seguro',category:'Seguros',interval:6,icon:ShieldCheck},
  {name:'Impuesto',category:'Impuestos',interval:12,icon:ReceiptText},
  {name:'Otro pago',category:'Otros',interval:0,icon:Plus},
]
const empty=(row:DateRow)=>!row.name.trim()&&!row.date&&!row.amount
const field=(i:number,part:string)=>'scheduled-'+i+'-'+part
const fresh=():DateRow=>({id:crypto.randomUUID(),name:'',date:'',amount:0,category:'Otros',intervalMonths:0})

function check(row:DateRow, i:number, year:number) {
  if (empty(row)) return
  if (!row.name.trim()) return {id:field(i,'name'),message:'Escribe el concepto.'}
  const [y,m,d] = row.date.split('-').map(Number)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || y !== year || m < 1 || m > 12 || d < 1 || d > daysInMonth(y,m))
    return {id:field(i,'date'),message:'Elige una fecha de ' + year + '.'}
  if (!Number.isFinite(row.amount) || row.amount <= 0)
    return {id:field(i,'amount'),message:'Indica el importe por pago.'}
}

export function dateIssue(rows:DateRow[], year:number) {
  for (const [i,row] of rows.entries()) {
    const issue=check(row,i,year)
    if(issue)return issue
  }
}

export function GuideDates({rows,update,year,currency,error,selectMonth}:Props) {
  const [spare,setSpare]=useState(fresh)
  const [confirm,ask]=useState('')
  const last=rows.at(-1)
  const visible=last&&empty(last)?rows:[...rows,spare]
  const issue=error?dateIssue(rows,year):undefined
  let payments=0, cents=0

  function patch(i:number,changes:Partial<DateRow>){
    ask('')
    const next=[...rows]
    next[i]={...visible[i],...changes}
    if(i===rows.length)setSpare(fresh())
    update(next)
  }
  function remove(i:number){
    ask('')
    update(rows.filter((_,index)=>index!==i))
    requestAnimationFrame(()=>document.getElementById(field(i,'name'))?.focus())
  }
  function warning(id:string) {
    return issue?.id === id && <small className="field-error" role="alert" id={id+'-error'}>
      <CircleAlert size={15} aria-hidden="true"/>{issue.message}
    </small>
  }
  return <div className="guide-dates">
    <p>Elige un ejemplo o escribe un concepto. Indica la primera fecha y cada cuánto se repite. Se abrirá otra fila al escribir.</p>
    <div className="payment-suggestions">
      {suggestions.map(({name,category,interval,icon:Icon})=>
        <button type="button" key={name} onClick={()=>{
          const index=visible.length-1
          patch(index,{category,intervalMonths:interval})
          requestAnimationFrame(()=>document.getElementById(field(index,'name'))?.focus())
        }}><Icon size={16}/>{name}</button>)}
    </div>
    {visible.map((row,i)=>{
      const name=field(i,'name'),date=field(i,'date'),amount=field(i,'amount')
      const category=row.category??'Cumpleaños'
      const n=row.intervalMonths??(category==='Cumpleaños'?12:0)
      const item=!check(row,i,year)&&datedEntry(row)
      const dates=item?occurrences(item,year):[]
      const cost=Math.round(row.amount*100)*dates.length
      payments+=dates.length
      cents+=cost
      const label=row.name.trim()||'pago '+(i+1)
      return <div key={row.id} className="guide-scheduled" role="group" aria-label={'Pago '+(i+1)}>
        <div className="scheduled-title">
          <strong>{empty(row)&&i>0?'Otro pago opcional':'Pago '+(i+1)}</strong>
          {!empty(row)&&<button type="button" className="icon-button remove" aria-expanded={confirm===row.id}
            aria-label={'Quitar '+label} title={'Quitar '+label} onClick={()=>ask(confirm===row.id?'':row.id)}>
            <Trash2 size={16}/>
          </button>}
        </div>
        <div className="scheduled-main">
          <div>
            <label htmlFor={name}>{category==='Cumpleaños'?'Nombre':'Concepto'}</label>
            <input className="control" id={name} aria-label={'Concepto '+(i+1)} autoComplete="off" maxLength={70}
              placeholder={category==='Cumpleaños'?'Ej. Andrea':category==='Mantenimiento'?'Ej. Mantenimiento anual':'Ej. Renovación de seguro'}
              value={row.name} aria-invalid={issue?.id===name} aria-describedby={issue?.id===name?name+'-error':undefined}
              onChange={e=>patch(i,{name:e.target.value})}/>
            {warning(name)}
          </div>
          <div><label>Categoría</label>
            <Choice className="control" label={'Categoría del pago '+(i+1)} value={category}
              options={Array.from(new Set([...paymentCategories,category])).map(c=>[c,c])}
              onSelect={c=>patch(i,{category:c,...(c==='Cumpleaños'?{intervalMonths:12}:{})})}/>
          </div>
        </div>
        <div className="scheduled-terms">
          <div>
            <label htmlFor={date}>Primera fecha</label>
            <input className="control" id={date} type="date" aria-label={'Fecha '+(i+1)}
              min={year+'-01-01'} max={year+'-12-31'} value={row.date}
              aria-invalid={issue?.id===date} aria-describedby={issue?.id===date?date+'-error':undefined}
              onChange={e=>{
                const date=e.target.value
                patch(i,{date,desiredDay:undefined})
                if(date&&e.target.validity.valid)selectMonth(Number(date.slice(5,7)))
              }}/>
            {warning(date)}
          </div>
          <div><label>Frecuencia</label>
            <Choice className="control" label={'Frecuencia del pago '+(i+1)} value={String(n)} options={paymentIntervals}
              onSelect={v=>patch(i,{intervalMonths:+v})}/>
          </div>
          <div>
            <label htmlFor={amount}>Monto por pago</label>
            <Amount id={amount} label={'Gasto '+(i+1)} value={row.amount} prefix={symbol(currency)}
              error={issue?.id===amount?issue.message:undefined} onValue={value=>patch(i,{amount:value})}/>
          </div>
        </div>
        {!!dates.length&&<div className="scheduled-preview">
          <b>{dates.length} {dates.length===1?'pago':'pagos'} · {money(cost/100,currency)}</b>
          <span>{dates.map(d=>d.day+' '+monthNames[d.month-1].slice(0,3).toLowerCase()).join(' · ')}</span>
        </div>}
        {confirm===row.id&&<div className="guide-date-confirm">
          <span>¿Quitar «{label}» y todas sus fechas?</span>
          <button type="button" className="text-button" onClick={()=>ask('')}>Cancelar</button>
          <button type="button" className="btn danger" onClick={()=>remove(i)}>Quitar</button>
        </div>}
      </div>
    })}
    <div className="guide-date-total" role="status">
      <CalendarCheck2 size={19}/><span>{payments===1?'1 pago':payments+' pagos'} en {year}</span>
      <strong>{money(cents/100,currency)}</strong>
    </div>
    <small>Al crear otro año, puedes copiar solo los pagos que se repiten. Si el día elegido no existe en un mes, se usa el último día de ese mes.</small>
  </div>
}
