import { Banknote, CircleAlert, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { monthNames, type Entry } from './budget'
import { ExtraMode, ExtraResult } from './ExtraBasis'
import type { Salaries } from './useSalaries'
import { Amount, Choice } from './controls'
import { extraIssue, newExtra } from './guide'
import { monthOptions } from './MonthlyExpenses'
import { symbol } from './model'

type Props={
  job:Salaries['jobs'][number], extras:Entry[], update:(extras:Entry[])=>void,
  month:number, selectMonth:(n:number)=>void, attempted:boolean, viewSplit:(month:number)=>void
}

export function ExtraIncome({job,extras,update,month,selectMonth,attempted,viewSplit}:Props){
  const {id:jobId,currency,grossMode}=job
  const config=grossMode?job.config:undefined
  const gross=config&&!job.missing?Math.round(config.gross/config.exchange*100)/100:0
  const regularNet=job.payment(1)
  const issue=attempted?extraIssue(extras):undefined
  function add(name:string){
    const item=newExtra(name,month,0,jobId)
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
  return <section className="extra-income" aria-label="Pagos de este trabajo">
    <h2><Banknote size={21}/>Pagos de este trabajo <small>Opcional</small></h2>
    <p>Elige el mes de cobro e indica el importe en {currency}. {grossMode?
      'Usa el bruto para estimar descuentos o el neto si ya sabes cuánto recibes.':
      'Para calcular descuentos en un extra, selecciona «Sueldo bruto» arriba.'}</p>
    <div className="extra-presets">
      {['Utilidades','Bono','Comisión','Sueldo extra',''].map(name=>
        <button type="button" className="btn subtle" key={name} onClick={()=>add(name)}>
          <Plus size={16}/>{name==='Sueldo extra'?'Pago extra':name||'Otro'}
        </button>)}
    </div>
    {extras.map((item,i)=>{
      const id='extra-name-'+item.id
      const amount='extra-amount-'+item.id
      const label=item.name.trim()||'ingreso '+(i+1)
      const pay=job.slip?.extras.get(item.id)
      const copy=item.grossExtra?gross:regularNet
      return <div className="extra-row" key={item.id} role="group" aria-label={'Ingreso extra '+(i+1)}>
        <div className="extra-bar">
          <ExtraMode item={item} config={config} update={part=>change(item,part)}/>
          {item.name==='Sueldo extra'&&copy>0&&<button className="text-button copy-net" type="button"
            onClick={()=>change(item,{amount:copy})}>{item.grossExtra?'Usar sueldo bruto':'Usar neto de enero'}</button>}
          <button type="button" className="icon-button remove" aria-label={'Quitar '+label} title={'Quitar '+label}
            onClick={()=>{selectMonth(item.month);update(extras.filter(e=>e!==item))}}><Trash2 size={17}/></button>
        </div>
        <div className="extra-name">
          <label htmlFor={id}>Concepto</label>
          <input id={id} className="control" aria-label={'Concepto del ingreso '+(i+1)} maxLength={70}
            aria-invalid={issue?.id===id} aria-describedby={issue?.id===id?id+'-error':undefined}
            value={item.name} placeholder="Ej. Premio anual" autoComplete="off"
            onChange={e=>change(item,{name:e.target.value})}/>
          {issue?.id===id&&<small className="field-error" role="alert" id={id+'-error'}><CircleAlert size={15}/>{issue.message}</small>}
        </div>
        <div id={'extra-month-'+item.id}>
          <label>Mes</label>
          <Choice className="control" label={'Mes del ingreso '+(i+1)} options={monthOptions}
            value={String(item.month)} onSelect={n=>change(item,{month:+n})}/>
        </div>
        <div className="extra-amount">
          <label htmlFor={amount}>Monto {item.grossExtra?'bruto':'neto'}</label>
          <Amount id={amount} label={'Monto del ingreso '+(i+1)} value={item.amount}
            prefix={symbol(currency)} onValue={value=>change(item,{amount:value})} limit={999999999}
            error={issue?.id===amount?issue.message:attempted&&item.grossExtra&&!(pay&&pay.net>0)?
              'Revisa el sueldo bruto y el importe del pago.':undefined}/>
        </div>
        <ExtraResult config={config} item={item} pay={pay} currency={currency} update={part=>change(item,part)}/>
        {(item.grossExtra?pay?.net??0:item.amount)>0&&<button className="text-button extra-share" type="button"
          onClick={()=>viewSplit(item.month)}>
          <PiggyBank size={17}/>Ver reparto de {monthNames[item.month-1].toLowerCase()}
        </button>}
      </div>
    })}
    {grossMode&&extras.some(e=>e.month===5||e.month===11)&&<small>
      Si el depósito es tu <a href="https://personas.sunat.gob.pe/trabajador-dependiente/rentas-quinta-categoria" target="_blank" rel="noreferrer">CTS</a>, está exento de quinta. Registra como neto solo lo que usarás en tu presupuesto.
    </small>}
    {grossMode&&job.form.benefit!=='none'&&<small>Las gratificaciones de julio y diciembre ya están incluidas en la planilla.</small>}
  </section>
}
