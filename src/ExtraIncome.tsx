import { Banknote, CircleAlert, Plus, Trash2 } from 'lucide-react'
import { type Entry } from './budget'
import { Amount, Choice } from './controls'
import { extraIssue, newExtra } from './guide'
import { monthOptions } from './MonthlyExpenses'
import { symbol } from './model'
import '../app/extra-income.css'

type Props={
  extras:Entry[], update:(extras:Entry[])=>void, currency:string, regularNet:number,
  month:number, selectMonth:(n:number)=>void, attempted:boolean, benefits:boolean
}

export function ExtraIncome({extras,update,currency,regularNet,month,selectMonth,attempted,benefits}:Props){
  const issue=attempted?extraIssue(extras):undefined
  function add(name:string){
    const item=newExtra(name,month,regularNet)
    update([...extras,item])
    requestAnimationFrame(()=>{
      const target=document.getElementById((name?'extra-month-':'extra-name-')+item.id)
      target?.scrollIntoView({block:'nearest'})
      const field=target?.querySelector('select')??target
      field?.focus({preventScroll:true})
    })
  }
  function change(item:Entry,part:Partial<Entry>){
    update(extras.map(e=>e===item?{...item,...part}:e))
    selectMonth(part.month??item.month)
  }
  return <section className="extra-income" id="extra-income" aria-label="Ingresos extra">
    <h2><Banknote size={21}/>Ingresos extra</h2>
    <p>Agrega el monto neto de cada pago en {currency}. Se sumará solo en el mes que elijas.</p>
    <div className="extra-presets">
      {['Sueldo extra','Bono','Comisión',''].map(name=>
        <button type="button" className="btn subtle" key={name} onClick={()=>add(name)}>
          <Plus size={16}/>{name||'Otro ingreso'}
        </button>)}
    </div>
    {extras.map((item,i)=>{
      const id='extra-name-'+item.id
      const amount='extra-amount-'+item.id
      const label=item.name.trim()||'ingreso '+(i+1)
      return <div className="extra-row" key={item.id} role="group" aria-label={'Ingreso extra '+(i+1)}>
        <div className="extra-name">
          <label htmlFor={id}>Concepto</label>
          <input id={id} className="control" aria-label={'Concepto del ingreso '+(i+1)} maxLength={70}
            aria-invalid={issue?.id===id} aria-describedby={issue?.id===id?id+'-error':undefined}
            value={item.name} placeholder="Ej. Utilidades" autoComplete="off"
            onChange={e=>change(item,{name:e.target.value})}/>
          {issue?.id===id&&<small className="field-error" role="alert" id={id+'-error'}><CircleAlert size={15}/>{issue.message}</small>}
        </div>
        <div id={'extra-month-'+item.id}>
          <label>Mes</label>
          <Choice className="control" label={'Mes del ingreso '+(i+1)} options={monthOptions}
            value={String(item.month)} onSelect={n=>change(item,{month:+n})}/>
        </div>
        <div className="extra-amount">
          <label htmlFor={amount}>Monto neto</label>
          <Amount id={amount} label={'Monto del ingreso '+(i+1)} value={item.amount}
            prefix={symbol(currency)} onValue={value=>change(item,{amount:value})}
            error={issue?.id===amount?issue.message:undefined}/>
        </div>
        <button type="button" className="icon-button remove" aria-label={'Quitar '+label} title={'Quitar '+label}
          onClick={()=>{selectMonth(item.month);update(extras.filter(e=>e!==item))}}><Trash2 size={17}/></button>
      </div>
    })}
    {(regularNet>0||benefits)&&<small>
      {regularNet>0&&'«Sueldo extra» copia el neto de enero como referencia. Puedes ajustar el monto. '}
      {benefits&&'Las gratificaciones de julio y diciembre ya están incluidas en la planilla.'}
    </small>}
  </section>
}
