import { useState } from 'react'
import { Banknote, ChevronDown, Landmark, Pencil, Percent, Plus, SlidersHorizontal, Trash2, Users } from 'lucide-react'
import { Amount, Heading } from './controls'
import { ListingInput } from './ListingInput'
import { money, symbol, type Draft, type Listing } from './model'
import type { Person } from './finance'
import { housing, loanExample, ready, withLoan } from './planning'

interface Props { plan: Draft, patch: (change: Partial<Draft>)=>void }
export function GoalInputs({plan:p,patch,onListing,title,rename,issue}:Props & {issue?:string,onListing:(l:Listing)=>void,title:string,rename:(name:string)=>void}){
  const [advanced,setAdvanced]=useState(Boolean(p.costsPercent || p.annualGrowth || p.annualYield))
  const other=p.kind==='Otra meta'||p.kind==='Viaje'
  const priceLabel=other?'Monto de la meta':p.kind==='Auto'?'Precio del auto':'Precio de la propiedad'
  const placeholder={Casa:'Mi primera casa',Departamento:'Mi depa',Terreno:'Mi terreno',Auto:'Mi primer auto',Viaje:'Viaje a Cusco','Otra meta':'Fondo de emergencia'}[p.kind]
  return <section className="panel goal">
    <div className="field-grid goal-description">
      <label>Nombre de la meta <span className="optional">(opcional)</span><input aria-label="Nombre de la meta" className="control" placeholder={'Ej. '+placeholder} value={title} maxLength={65} onChange={e=>rename(e.target.value)}/></label>
      <div>
        <label htmlFor="price">{priceLabel} <span className="required-tag">Obligatorio</span></label>
        <Amount id="price" required error={issue} label={priceLabel} value={p.price} prefix={symbol(p.currency)} suffix={p.currency}
          onValue={price=>patch({price})}/>
      </div>
    </div>
    <ListingInput other={other||p.kind==='Auto'} listing={p.listing} detach={()=>patch({listing:undefined})} onResult={onListing}/>
    {!other&&<fieldset className="purchase">
      <legend>Tipo de compra</legend>
      <div>
        <button aria-pressed={p.mode==='cash'} onClick={()=>patch({mode:'cash',loan:undefined,initialReady:false})}><Banknote size={18}/>Al contado</button>
        <button aria-pressed={p.mode==='down'&&!withLoan(p)} onClick={()=>patch({mode:'down',loan:undefined,initialReady:false})}><Percent size={17}/>Cuota inicial</button>
        {housing(p.kind)&&<button aria-pressed={withLoan(p)} onClick={()=>patch({mode:'down',loan:p.loan??loanExample})}><Landmark size={18}/>Inicial + crédito</button>}
      </div>
    </fieldset>}
    {housing(p.kind)&&<p className="purchase-help">{withLoan(p)?'Calcula primero la inicial y luego las cuotas del préstamo.':p.mode==='down'?'Calcula solo el ahorro para la inicial y los gastos de compra.':'Calcula cuánto tardarás en reunir el precio completo.'}</p>}
    {p.mode==='down' && <div className="field-grid down-fields">
      <div><label htmlFor="down">Porcentaje de inicial</label>
        <Amount id="down" label="Porcentaje de cuota inicial" value={p.downPercent} minimum={1} limit={100} suffix="%" onValue={downPercent=>patch({downPercent})}/>
      </div>
      {p.price>0&&<div><label htmlFor="down-cash">Inicial al precio de hoy</label>
        <Amount id="down-cash" label="Monto de la inicial" value={p.price*p.downPercent/100}
          minimum={Math.min(p.price,Math.ceil(p.price)/100)} limit={p.price} prefix={symbol(p.currency)}
          onValue={value=>patch({downPercent:Math.min(100,value/p.price*100)})}/>
      </div>}
    </div>}
    {withLoan(p)&&<label className="ready-choice">
      <input type="checkbox" checked={ready(p)} onChange={e=>patch({initialReady:e.target.checked})}/>
      <span>Ya tengo la inicial{p.costsPercent>0?' y los gastos':''}<small>{p.price>0?'Cuento con '+money(p.price*(p.downPercent+p.costsPercent)/100,p.currency)+'. ':''}Pasar directamente al crédito.</small></span>
    </label>}
    <button className="advanced-trigger" onClick={()=>setAdvanced(!advanced)} aria-expanded={advanced}>
      <SlidersHorizontal size={16}/> Opciones avanzadas <ChevronDown size={15} className={advanced?'open':''}/>
    </button>
    {advanced && <div className="advanced">
      {([['costsPercent','Gastos adicionales','Sobre el precio total',100],['annualYield','Rendimiento del ahorro','Tasa efectiva anual',50],['annualGrowth','Aumento del precio','Variación anual estimada',50]] as const).filter(([field])=>!ready(p)||field==='costsPercent').map(([field,name,hint,limit])=>
        <div key={field} className="inline-setting">
          <div><label htmlFor={field}>{name}</label><small>{hint}</small></div>
          <Amount id={field} label={name} value={p[field]} limit={limit} suffix="%" onValue={n=>patch({[field]:n})}/>
        </div>)}
    </div>}
  </section>
}

export function People({plan:p,patch,issue}:Props & {issue?:string}) {
  const manual=p.strategy!=='deadline'
  const [editing,edit]=useState<number|null>(null)
  function change(index:number,part:Partial<Person>) {
    patch({people:p.people.map((person,i)=>i===index?{...person,...part}:person)})
  }
  function add(){
    const index=p.people.length
    patch({people:[...p.people,{name:'Persona '+(index+1),saved:0,monthly:0}]})
    edit(index)
  }
  return <section className={'panel people'+(manual?'':' saved-only')}>
    <Heading icon={Users} tool={<button className="text-button add" onClick={add}><Plus size={17} strokeWidth={2.4}/>Agregar persona</button>}>
      ¿Quiénes ahorran?
    </Heading>
    <div className="people-grid people-labels">
      <span>Persona</span><span>Ahorro actual</span>{manual&&<span>Aporte mensual</span>}
    </div>
    {p.people.map((person,i)=>{
      const name=person.name.trim()||'Persona '+(i+1)
      return <div className="people-grid person" key={i}>
        <div className="who">
          <span className={'avatar av'+i%4} aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>
          {editing===i?<input className="name-edit" value={person.name} maxLength={32} aria-label={'Nombre de persona '+(i+1)}
            ref={el=>{if(el && el!==document.activeElement){el.focus();el.select()}}}
            onChange={e=>change(i,{name:e.target.value})}
            onKeyDown={e=>{if(e.key==='Enter'||e.key==='Escape')e.currentTarget.blur()}}
            onBlur={()=>{edit(null);change(i,{name})}}/>:
            <button className="rename" aria-label={'Editar nombre de '+name} onClick={()=>edit(i)}>
              <span>{name}</span><Pencil size={14}/>
            </button>}
        </div>
        <div className="person-value"><label htmlFor={'saved'+i}>Ahorro actual</label>
          <Amount id={'saved'+i} label={'Ahorro actual de '+name} prefix={symbol(p.currency)} value={person.saved} onValue={saved=>change(i,{saved})}/>
        </div>
        {manual&&<div className="person-value"><label htmlFor={'monthly'+i}>Aporte mensual</label>
          <Amount id={'monthly'+i} error={i===0?issue:undefined} label={'Aporte mensual de '+name} prefix={symbol(p.currency)} value={person.monthly} onValue={monthly=>change(i,{monthly})}/>
        </div>}
        {p.people.length>1 && <button className="icon-button remove" title={'Quitar a '+name} aria-label={'Quitar a '+name} onClick={()=>{edit(null);patch({people:p.people.filter((_,idx)=>i!==idx)})}}><Trash2 size={17}/></button>}
      </div>
    })}
  </section>
}
