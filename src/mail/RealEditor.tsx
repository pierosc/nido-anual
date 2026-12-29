import { useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { Amount, Choice, Dialog } from '../controls'
import { currencyList, money, symbol } from '../model'
import type { Budget } from '../budget'
import { fxFactor, loadRates } from '../exchange'
import { possibleDuplicate, validDate, type Actual, type Suggestion } from './records'

const categories={
  income:['Sueldo','Bonificaciones','Utilidades','Comisión','Freelance','Trabajo independiente','Inversiones','Otros'],
  expense:['Vivienda','Alimentación','Transporte','Salud','Educación','Ocio','Suscripciones','Servicios','Deudas','Cumpleaños','Mantenimiento','Seguros','Impuestos','Viajes','Mascotas','Otros']
}

type Props={
  budget:Budget, selected:string, row:Suggestion, previous?:Actual, close:()=>void,
  save:(item:Suggestion,person:string,converted:number)=>void
}
export function RealEditor({budget,selected,row,previous,close,save}:Props){
  const [item,set]=useState(row)
  const patch=(part:Partial<Suggestion>)=>{set(r=>({...r,...part}));accept(false)}
  const [person,assign]=useState(budget.people.find(p=>p.id===(previous?.personId||selected))?.id||budget.people[0].id)
  const [attempted,flag]=useState(false)
  const [agreed,accept]=useState(false)
  const [fx,quote]=useState<{key:string,rate?:number}>()
  const {amount,currency,kind,date}=item
  const local=budget.currency
  const key=currency+local
  const same=currency===local
  useEffect(()=>{
    if(same)return
    let live=true
    loadRates(currency,local).then(table=>{if(live)quote({key,rate:fxFactor(table,currency,local)})})
      .catch(()=>{if(live)quote({key})})
    return ()=>{live=false}
  },[key])
  const converted=same?amount:fx?.key===key&&fx.rate?Math.round(amount*fx.rate*100)/100:0
  const duplicate=possibleDuplicate(item,budget)
  const options=Array.from(new Set([...categories[kind],...budget.people.flatMap(p=>p.entries.filter(e=>e.kind===kind).map(e=>e.category)),item.category]))
  const valid=!!item.name.trim()&&validDate(date,budget.year)&&amount>0&&converted>0&&Number.isSafeInteger(Math.round(converted*100))
  function submit(e:FormEvent){
    e.preventDefault()
    flag(true)
    if(valid&&(!duplicate||agreed))save(item,person,converted)
  }
  return <Dialog title={previous?'Editar movimiento real':row.source==='manual'?'Registrar movimiento real':'Revisar movimiento'} close={close}>
    <form onSubmit={submit} noValidate>
      <div className="ledger-form">
        <div className="ledger-switch" role="group" aria-label="Tipo de movimiento real">
          {(['income','expense'] as const).map(k=><button key={k} type="button" aria-pressed={kind===k}
            onClick={()=>{if(kind!==k)patch({kind:k,category:'Otros'})}}>{k==='income'?'Ingreso':'Gasto'}</button>)}
        </div>
        <label>Concepto<input className="control" autoFocus maxLength={80} required value={item.name}
          placeholder="Ej. Compras en el mercado" onChange={e=>patch({name:e.target.value})}/></label>
        <div className="ledger-form-pair">
          <div><label>Persona</label><Choice className="control" label="Persona del movimiento real" value={person}
            options={budget.people.map(p=>[p.id,p.name])} onSelect={assign}/></div>
          <div><label>Categoría</label><Choice className="control" label="Categoría real" value={item.category}
            options={options.map(c=>[c,c])} onSelect={category=>patch({category})}/></div>
          <div><label htmlFor="actual-amount">Monto</label><Amount id="actual-amount" label="Monto real" value={amount} prefix={symbol(currency)}
            required limit={999999999} error={attempted&&!amount?'Indica un monto mayor que cero.':undefined} onValue={v=>patch({amount:v})}/></div>
          <div><label>Moneda</label><Choice label="Moneda del movimiento real" className="control" value={currency}
            options={Array.from(new Set([local,currency,...currencyList])).map(c=>[c,c])} onSelect={v=>patch({currency:v})}/></div>
        </div>
        {!same&&<small>{converted?money(converted,local)+' en el presupuesto con el cambio de referencia actual.':fx?.key===key?
          'Sin conversión disponible. Puedes indicar el monto de tu cuenta en '+local+'.':'Calculando el equivalente…'}</small>}
        <label>Fecha de la operación<input type="date" className="control" value={date} required min={budget.year+'-01-01'}
          max={budget.year+'-12-31'} onChange={e=>patch({date:e.target.value})}/></label>
        {duplicate&&<div className="mail-duplicate"><b><AlertTriangle size={16}/>Posible duplicado</b>
          <p>«{duplicate.name}» ya tiene este importe y fecha.</p>
          <label><input type="checkbox" checked={agreed} onChange={e=>accept(e.target.checked)}/>Es otra operación</label>
        </div>}
        {attempted&&!valid&&<small role="alert" className="mail-error">Revisa el concepto, el importe y la fecha de {budget.year}.</small>}
        <small>Solo se suma al total real. Tu presupuesto se mantiene.</small>
      </div>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={!!duplicate&&!agreed||!same&&!converted}>
          <Check size={16}/>{previous?'Guardar cambios':'Confirmar movimiento'}</button>
      </div>
    </form>
  </Dialog>
}
