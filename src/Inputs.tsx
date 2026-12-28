import { useState } from 'react'
import { CalendarDays, Check, ChevronDown, CircleHelp, Minus, Pencil, Plus, SlidersHorizontal, Target, Trash2, Users } from 'lucide-react'
import { Amount, Choice, Heading } from './controls'
import { ListingInput } from './ListingInput'
import { ceilCent, money, span, symbol, types, type Draft, type Goal, type Listing } from './model'
import type { Person, Result } from './finance'

interface Props { plan: Draft, patch: (change: Partial<Draft>)=>void }
export function GoalInputs({plan:p,patch,onListing,title,rename}:Props & {onListing:(l:Listing)=>void,title:string,rename:(name:string)=>void}){
  const [advanced,setAdvanced]=useState(Boolean(p.costsPercent || p.annualGrowth || p.annualYield))
  const other=p.kind==='Otra meta'||p.kind==='Viaje'
  const priceLabel=other?'Monto de la meta':p.kind==='Auto'?'Precio del auto':'Precio de la propiedad'
  const placeholder={Casa:'Mi primera casa',Departamento:'Mi depa',Terreno:'Mi terreno',Auto:'Mi primer auto',Viaje:'Viaje a Cusco','Otra meta':'Fondo de emergencia'}[p.kind]
  return <section className="panel goal">
    <Heading icon={Target}>Tu objetivo</Heading>
    <div className="field-grid goal-description">
      <label>Nombre de la meta<input className="control" placeholder={'Ej. '+placeholder} value={title} maxLength={65} onChange={e=>rename(e.target.value)}/></label>
      <div><label>Tipo de meta</label>
        <Choice label="Tipo de meta" className="control" options={types.map(t=>[t,t])}
          value={p.kind} onSelect={v=>patch({kind:v as Goal,...(v==='Otra meta'||v==='Viaje'?{mode:'cash'}:{})})}/>
      </div>
    </div>
    <ListingInput other={other||p.kind==='Auto'} listing={p.listing} detach={()=>patch({listing:undefined})} onResult={onListing}/>
    <div className={'field-grid'+(other?' simple-price':'')}>
      <div>
        <label htmlFor="price">{priceLabel}</label>
        <Amount id="price" label={priceLabel} value={p.price} prefix={symbol(p.currency)} suffix={p.currency}
          onValue={price=>patch({price})}/>
      </div>
      {!other&&
      <div><label>Tipo de compra</label>
        <Choice className="control" value={p.mode} label="Tipo de compra" options={[['cash','Al contado'],['down','Cuota inicial']]} onSelect={value=>patch({mode:value==='down'?'down':'cash'})}/>
      </div>}
    </div>
    {p.mode==='down' && <div className="inline-setting down">
      <div><label htmlFor="down">Cuota inicial</label><small>{money(p.price*p.downPercent/100,p.currency)} antes de gastos</small></div>
      <Amount id="down" label="Porcentaje de cuota inicial" value={p.downPercent} minimum={1} limit={100} suffix="%" onValue={downPercent=>patch({downPercent})}/>
    </div>}
    <button className="advanced-trigger" onClick={()=>setAdvanced(!advanced)} aria-expanded={advanced}>
      <SlidersHorizontal size={16}/> Opciones avanzadas <ChevronDown size={15} className={advanced?'open':''}/>
    </button>
    {advanced && <div className="advanced">
      {([['costsPercent','Gastos adicionales','Sobre el precio total',100],['annualYield','Rendimiento del ahorro','Tasa efectiva anual',50],['annualGrowth','Aumento del precio','Variación anual estimada',50]] as const).map(([field,name,hint,limit])=>
        <div key={field} className="inline-setting">
          <div><label htmlFor={field}>{name}</label><small>{hint}</small></div>
          <Amount id={field} label={name} value={p[field]} limit={limit} suffix="%" onValue={n=>patch({[field]:n})}/>
        </div>)}
    </div>}
  </section>
}

export function People({plan:p,patch}:Props) {
  const [editing,edit]=useState<number|null>(null)
  function change(index:number,part:Partial<Person>) {
    patch({people:p.people.map((person,i)=>i===index?{...person,...part}:person)})
  }
  function add(){
    const index=p.people.length
    patch({people:[...p.people,{name:'Persona '+(index+1),saved:0,monthly:0}]})
    edit(index)
  }
  return <section className="panel people">
    <Heading icon={Users} tool={<button className="text-button add" onClick={add}><Plus size={17} strokeWidth={2.4}/>Agregar persona</button>}>
      ¿Quiénes ahorran?
    </Heading>
    <div className="people-grid people-labels">
      <span>Persona</span><span>Ahorro actual</span><span>Aporte mensual</span>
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
        <div className="person-value"><label htmlFor={'monthly'+i}>Aporte mensual</label>
          <Amount id={'monthly'+i} label={'Aporte mensual de '+name} prefix={symbol(p.currency)} value={person.monthly} onValue={monthly=>change(i,{monthly})}/>
        </div>
        {p.people.length>1 && <button className="icon-button remove" title={'Quitar a '+name} aria-label={'Quitar a '+name} onClick={()=>{edit(null);patch({people:p.people.filter((_,idx)=>i!==idx)})}}><Trash2 size={17}/></button>}
      </div>
    })}
  </section>
}

export function Horizon({plan:p,patch,r}:Props & {r:Result}){
  const cash=(n:number)=>money(n,p.currency)
  const monthly=ceilCent(r.neededMonthly)
  const canReach=r.monthly>=monthly
  const [open,setOpen]=useState(false)
  const [yearInput,editYear]=useState<string|null>(null)
  const setYears=(years:number)=>patch({years:Math.max(1,Math.min(100,Math.round(years)))})
  return <section className="panel horizon">
    <Heading icon={CalendarDays} tool={<div className="stepper">
      <button aria-label="Restar un año" disabled={p.years===1} onClick={()=>setYears(p.years-1)}><Minus size={16}/></button>
      <label><input type="text" inputMode="numeric" aria-label="Plazo en años" maxLength={3}
        style={{width:p.years===100?'3ch':'2ch'}} value={yearInput??p.years}
        onFocus={e=>e.target.select()} onBlur={()=>editYear(null)}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
        onChange={e=>{
          const next=e.target.value.replace(/\D/g,'')
          editYear(+next>100?'100':next)
          if(next)setYears(+next)
        }}/>{p.years===1?'año':'años'}</label>
      <button aria-label="Sumar un año" disabled={p.years>=100} onClick={()=>setYears(p.years+1)}><Plus size={16}/></button>
    </div>}>
      Plazo deseado
    </Heading>
    <input className="track" type="range" aria-label="Años para alcanzar el objetivo" min={1} max={Math.max(30,p.years)} value={p.years}
      style={{background:'linear-gradient(to right, var(--blue) '+(p.years-1)/(Math.max(30,p.years)-1)*100+'%, #e4eaf4 0)'}}
      onChange={e=>setYears(+e.target.value)}/>
    <div className="bounds"><span>1 año</span><span>{Math.max(30,p.years)} años</span></div>
    {p.price>0 && <div className={'hint'+(canReach?' ok':'')}>
      {canReach?<Check size={19}/>:<CircleHelp size={19}/>}
      <div>
        <p>{monthly===0?'Tu ahorro actual cubre la meta en el plazo elegido.':<>Para llegar en {span(p.years*12)}, {p.people.length>1?'necesitan ahorrar':'necesitas ahorrar'} <b>{cash(monthly)} al mes</b>{p.people.length>1?' en total':''}.</>}</p>
        {monthly>0&&<p>{canReach?'Con el aporte actual se cumple el plazo.':<>Faltan <b>{cash(ceilCent(monthly-r.monthly))}</b> al mes.</>}</p>}
        {p.people.length>1 && monthly>0 && <button className="text-button breakdown" aria-expanded={open} onClick={()=>setOpen(!open)}>Ver aporte por persona <ChevronDown size={15} className={open?'open':''}/></button>}
        {open&&p.people.length>1&&monthly>0&&<div className="shares">
          En partes iguales, {cash(ceilCent(monthly/p.people.length))} al mes por persona.
          {r.monthly>0&&<><p>Con la proporción actual</p>{p.people.map((person,i)=><div key={i}><span>{person.name}</span> <b>{cash(ceilCent(person.monthly/r.monthly*monthly))}/mes</b></div>)}</>}
        </div>}
      </div>
    </div>}
  </section>
}
