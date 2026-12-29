import { useState } from 'react'
import {
  Cake, CalendarCheck2, Check, CircleAlert, GraduationCap, HeartPulse, Layers, PartyPopper,
  PawPrint, Pencil, Plane, ReceiptText, ShieldCheck, Trash2, Wallet, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { monthNames, occurrences, paymentCategories, paymentFrequency, paymentIntervals } from './budget'
import { Amount, Choice, focusInvalid } from './controls'
import { datedEntry, emptyPayment, newPayment, paymentField, paymentIssue, type DateRow } from './guide'
import { CategoryHeader, categoryKey, NewCategory } from './GuideCategory'
import { money, symbol } from './model'
import '../app/guide-dates.css'

type Props = {
  selectMonth:(month:number)=>void, rows:DateRow[], update:(rows:DateRow[])=>void,
  year:number, currency:string, error?:string
}
type Description=[LucideIcon,string,string]
const descriptions=new Map<string,Description>([
  ['Cumpleaños',[Cake,'rose','Regalos para familia y amigos']],
  ['Mantenimiento',[Wrench,'blue','Casa, auto o equipos']],
  ['Seguros',[ShieldCheck,'green','Pólizas y renovaciones']],
  ['Impuestos',[ReceiptText,'orange','Predial o vehicular']],
  ['Salud',[HeartPulse,'rose','Citas y exámenes']],
  ['Educación',[GraduationCap,'blue','Matrícula y útiles']],
  ['Viajes',[Plane,'violet','Pasajes y reservas']],
  ['Celebraciones',[PartyPopper,'orange','Bodas y aniversarios']],
  ['Mascotas',[PawPrint,'green','Vacunas y controles']],
  ['Otros',[Wallet,'violet','Otros pagos con fecha']],
])
const categoryOf=(row:DateRow)=>row.category??'Cumpleaños'
const fallback:Description=[Layers,'blue','']
const fmt=({month,day}:{month:number,day:number})=>day+' '+monthNames[month-1].slice(0,3).toLowerCase()
const editId=(row:DateRow)=>paymentField(row,'edit')
const focus=(id:string)=>requestAnimationFrame(()=>document.getElementById(id)?.focus())

export function GuideDates({rows,update,year,currency,error,selectMonth}:Props) {
  const [active,open]=useState('')
  const [attempt,flag]=useState('')
  const [confirm,ask]=useState('')
  const groups=new Map(paymentCategories.map(name=>[categoryKey(name),{name,items:[] as number[]}]))
  let payments=0, cents=0
  const data=rows.map((row,i)=>{
    const category=categoryOf(row)
    const key=categoryKey(category)
    if(!groups.has(key))groups.set(key,{name:category,items:[]})
    groups.get(key)!.items.push(i)
    const invalid=paymentIssue(row,year)
    const item=!invalid&&datedEntry(row)
    const dates=item?occurrences(item,year):[]
    const cost=Math.round(row.amount*100)*dates.length
    payments+=dates.length
    cents+=cost
    return {row,invalid,dates,cost}
  })
  const list=Array.from(groups.values())

  function edit(row:DateRow){
    open(row.id)
    ask('')
    flag('')
    if(row.date&&row.date.startsWith(year+'-'))selectMonth(Number(row.date.slice(5,7)))
    focus(paymentField(row,'name'))
  }
  function add(category:string){
    const blank=rows.find(row=>emptyPayment(row)&&categoryOf(row)===category)
    if(blank)return edit(blank)
    const next=newPayment(category)
    update([...rows.filter(row=>!emptyPayment(row)),next])
    edit(next)
  }
  function patch(row:DateRow,changes:Partial<DateRow>){
    ask('')
    update(rows.map(item=>item===row?{...row,...changes}:item))
  }
  function remove(row:DateRow){
    update(rows.filter(item=>item!==row))
    open('')
    ask('')
    flag('')
    requestAnimationFrame(()=>{
      const id='payment-group-'+encodeURIComponent(categoryOf(row))
      document.getElementById(id)?.querySelector('button')?.focus()
    })
  }
  function payment(i:number) {
    const {row,invalid,dates,cost}=data[i]
    const category=categoryOf(row)
    const birthday=category==='Cumpleaños'
    const interval=row.intervalMonths??(birthday?12:0)
    const label=row.name.trim()||'pago '+(i+1)
    const name=paymentField(row,'name'),date=paymentField(row,'date'),amount=paymentField(row,'amount')
    const issue=invalid&&(attempt===row.id||error===invalid.id)?invalid:undefined
    const blank=emptyPayment(row)
    function finish(){
      if(invalid){
        flag(row.id)
        focusInvalid(invalid.id)
        return
      }
      open('')
      ask('')
      flag('')
      focus(editId(row))
    }
    function warning(id:string) {
      return issue?.id===id&&<small className="field-error" role="alert" id={id+'-error'}>
        <CircleAlert size={14}/>{issue.message}
      </small>
    }
    if(active!==row.id&&!invalid)return <button type="button" key={row.id} className="date-line"
      id={editId(row)} aria-label={'Editar '+label+' · '+fmt(dates[0])} onClick={()=>edit(row)}>
      <span><b>{label}</b><small>{fmt(dates[0])} · {paymentFrequency(interval)}</small></span>
      <span><b>{money(row.amount,currency)}</b>
        {dates.length>1&&<small>{dates.length} pagos · {money(cost/100,currency)}</small>}
      </span>
      <Pencil size={14}/>
    </button>
    return <div key={row.id} className="date-editor" role="group" aria-label={category+' · Pago '+(i+1)}
      onKeyDown={e=>{
        if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();finish()}
      }}>
      <div>
        <label htmlFor={name}>{birthday?'Nombre':'Concepto'}</label>
        <input className="control" id={name} aria-label={'Concepto '+(i+1)} autoComplete="off" maxLength={70}
          placeholder={birthday?'Ej. Andrea':'Nombre del pago'} value={row.name}
          aria-invalid={issue?.id===name} aria-describedby={issue?.id===name?name+'-error':undefined}
          onChange={e=>patch(row,{name:e.target.value})}/>
        {warning(name)}
      </div>
      <div>
        <label htmlFor={amount}>{birthday?'Presupuesto':'Monto por pago'}</label>
        <Amount id={amount} label={'Gasto '+(i+1)} value={row.amount} prefix={symbol(currency)}
          error={issue?.id===amount?issue.message:undefined} onValue={value=>patch(row,{amount:value})}/>
      </div>
      <div>
        <label htmlFor={date}>{birthday||!interval?'Fecha':'Primera fecha'}</label>
        <input className="control" id={date} type="date" aria-label={'Fecha '+(i+1)}
          min={year+'-01-01'} max={year+'-12-31'} value={row.date}
          aria-invalid={issue?.id===date} aria-describedby={issue?.id===date?date+'-error':undefined}
          onChange={e=>{
            const date=e.target.value
            patch(row,{date,desiredDay:undefined})
            if(date&&e.target.validity.valid)selectMonth(Number(date.slice(5,7)))
          }}/>
        {warning(date)}
      </div>
      <div><label>Frecuencia</label>
        <Choice className="control" label={'Frecuencia del pago '+(i+1)} value={String(interval)}
          options={paymentIntervals} onSelect={n=>patch(row,{intervalMonths:+n})}/>
      </div>
      {dates.length>1&&<div className="date-preview">
        <strong>{dates.length} pagos · {money(cost/100,currency)}</strong>
        <span>{dates.map(fmt).join(' · ')}</span>
      </div>}
      {confirm===row.id?<div className="bill-confirm">
        <span>¿Quitar «{label}»{dates.length>1?' y todas sus fechas':''}?</span>
        <button type="button" className="text-button" onClick={()=>ask('')}>Cancelar</button>
        <button type="button" className="btn danger" onClick={()=>remove(row)}>Quitar</button>
      </div>:<div className="date-actions">
        <button type="button" className="icon-button remove" title={blank?'Cancelar':'Quitar '+label}
          aria-label={blank?'Cancelar nuevo pago':'Quitar '+label} onClick={()=>blank?remove(row):ask(row.id)}>
          {blank?<X size={17}/>:<Trash2 size={16}/>}
        </button>
        {!blank&&<Choice className="date-move" label={'Categoría del pago '+(i+1)} value={category}
          options={list.map(g=>[g.name,g.name])} onSelect={next=>{
            patch(row,{category:next,...(next==='Cumpleaños'?{intervalMonths:12}:{intervalMonths:interval})})
            edit(row)
          }}>Mover</Choice>}
        <button type="button" className="btn subtle" onClick={finish}><Check size={16}/>Listo</button>
      </div>}
    </div>
  }
  return <div className="guide-dates guide-groups">
    <div className="bill-groups">
      {list.map(({name,items})=>{
        const [icon,tone,hint]=descriptions.get(name)??fallback
        // No reordenar una fila mientras se está escribiendo la fecha.
        if(items.every(i=>!data[i].invalid&&rows[i].id!==active)){
          items.sort((a,b)=>rows[a].date.localeCompare(rows[b].date))
        }
        return <section className="bill-group" id={'payment-group-'+encodeURIComponent(name)} aria-label={name} key={name}>
          <CategoryHeader name={name} icon={icon} tone={tone} label={'Agregar pago en '+name} add={()=>add(name)}/>
          {items.length?items.map(payment):<p className="date-hint">{hint}</p>}
        </section>
      })}
    </div>
    <NewCategory groups={list} add={add} choices={['Transporte','Vivienda','Suscripciones','Deportes']}/>
    {payments>0&&<>
      <div className="guide-date-total" role="status">
        <CalendarCheck2 size={19}/><span>{payments===1?'1 pago':payments+' pagos'} en {year}</span>
        <strong>{money(cents/100,currency)}</strong>
      </div>
      <small>Al crear otro año, puedes copiar los pagos que se repiten. Si falta un día en un mes corto, se usará el último de ese mes.</small>
    </>}
  </div>
}
