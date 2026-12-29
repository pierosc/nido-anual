import { useState } from 'react'
import { Cake, CircleAlert, Trash2 } from 'lucide-react'
import { daysInMonth } from './budget'
import { Amount } from './controls'
import { money, symbol } from './model'
import '../app/guide-dates.css'

export type DateRow = { id:string, name:string, date:string, amount:number }
type Props = {
  rows: DateRow[], update: (rows:DateRow[])=>void, year:number, currency:string, error?:string
}

const empty = (row:DateRow) => !row.name.trim() && !row.date && row.amount === 0
const field = (i:number, part:string) => 'guide-birthday-' + i + '-' + part

function check(row:DateRow, i:number, year:number) {
  if (empty(row)) return
  if (!row.name.trim()) return {id:field(i,'name'),message:'Escribe un nombre.'}
  const [y,m,d] = row.date.split('-').map(Number)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || y !== year || m < 1 || m > 12 || d < 1 || d > daysInMonth(y,m))
    return {id:field(i,'date'),message:'Elige una fecha de ' + year + '.'}
  if (!Number.isFinite(row.amount) || row.amount <= 0)
    return {id:field(i,'amount'),message:'Indica un gasto mayor que cero.'}
}

export function dateIssue(rows:DateRow[], year:number) {
  for (const [i,row] of rows.entries()) {
    const issue = check(row,i,year)
    if (issue) return issue
  }
}

export function GuideDates({rows,update,year,currency,error}:Props) {
  const [spare,setSpare] = useState(()=>crypto.randomUUID())
  const [confirm,ask] = useState('')
  // La fila disponible conserva su clave y el foco cuando se empieza a escribir.
  const last = rows.at(-1)
  const visible = last && empty(last) ? rows : [...rows,{id:spare,name:'',date:'',amount:0}]
  const issue = error ? dateIssue(rows,year) : undefined
  const scheduled = rows.filter((row,i)=>!empty(row) && !check(row,i,year))
  const total = scheduled.reduce((sum,row)=>sum+Math.round(row.amount*100),0)/100

  function patch(i:number, changes:Partial<DateRow>) {
    ask('')
    const next = [...rows]
    next[i] = {...visible[i],...changes}
    if (i === rows.length) setSpare(crypto.randomUUID())
    update(next)
  }
  function remove(i:number) {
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
    <p>Escribe un nombre para abrir otra fila. Cada gasto se descuenta en el mes del cumpleaños.</p>
    {visible.map((row,i)=>{
      const name = field(i,'name')
      const date = field(i,'date')
      const amount = field(i,'amount')
      const label = 'cumpleaños ' + (row.name.trim() ? 'de '+row.name.trim() : i+1)
      return <div key={row.id} className="guide-date-row" role="group" aria-label={'Cumpleaños '+(i+1)}>
        <div className="guide-date-name">
          <label htmlFor={name}>Nombre</label>
          <input className="control" id={name} aria-label={'Nombre '+(i+1)} autoComplete="off"
            maxLength={70} placeholder={i?'Otra persona':'Ej. Andrea'} value={row.name}
            aria-invalid={issue?.id===name} aria-describedby={issue?.id===name?name+'-error':undefined}
            onChange={e=>patch(i,{name:e.target.value})}/>
          {warning(name)}
        </div>
        <div>
          <label htmlFor={date}>Fecha</label>
          <input className="control" id={date} type="date" aria-label={'Fecha '+(i+1)}
            min={year+'-01-01'} max={year+'-12-31'} value={row.date}
            aria-invalid={issue?.id===date} aria-describedby={issue?.id===date?date+'-error':undefined}
            onChange={e=>patch(i,{date:e.target.value})}/>
          {warning(date)}
        </div>
        <div>
          <label htmlFor={amount}>Gasto previsto</label>
          <Amount id={amount} label={'Gasto '+(i+1)} value={row.amount} prefix={symbol(currency)}
            error={issue?.id===amount?issue.message:undefined} onValue={value=>patch(i,{amount:value})}/>
        </div>
        {i < visible.length-1 && <button type="button" className="icon-button remove" aria-expanded={confirm===row.id}
          aria-label={'Quitar '+label} title={'Quitar '+label} onClick={()=>ask(confirm===row.id?'':row.id)}>
          <Trash2 size={17}/>
        </button>}
        {confirm===row.id && <div className="guide-date-confirm">
          <span>¿Quitar el {label} y su gasto?</span>
          <button type="button" className="text-button" onClick={()=>ask('')}>Cancelar</button>
          <button type="button" className="btn danger" onClick={()=>remove(i)}>Quitar</button>
        </div>}
      </div>
    })}
    <div className="guide-date-total" role="status">
      <Cake size={19}/><span>{scheduled.length===1?'1 cumpleaños':scheduled.length+' cumpleaños'} en {year}</span>
      <strong>{money(total,currency)}</strong>
    </div>
  </div>
}
