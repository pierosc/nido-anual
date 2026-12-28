import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, ChartColumn, Check, ChevronLeft, ChevronRight, Copy, LayoutGrid, Pencil, Plus } from 'lucide-react'
import { GoalOptions } from './GoalOptions'
import { GoalInputs, Horizon, People } from './Inputs'
import { Projection, Summary } from './Results'
import { ceilCent, money, span, type Draft, type Goal, type Listing, type Saved } from './model'
import type { Result } from './finance'
import '../app/wizard.css'

const steps=['Tipo','Monto','Aportes','Plazo','Resumen']
const questions=['¿Para qué quieres ahorrar?', '¿Cuál es el monto de tu meta?', '¿Cuánto pueden aportar?', '¿En cuánto tiempo quieres lograrlo?']

type Props={
  plan:Draft, patch:(change:Partial<Draft>)=>void, result:Result, active?:Saved, preselected:boolean,
  title:string, rename:(value:string)=>void, currency:ReactNode, onListing:(listing:Listing)=>void,
  canSave:boolean, save:(copy?:boolean)=>void, goals:()=>void, open:(item:Saved)=>void, create:()=>void,
  plans:Saved[], help:()=>void, budgetYear?:number, sync:()=>void, error:string
}

export function GoalWizard({plan:p,patch,result:r,active,preselected,title,rename,currency,onListing,
  canSave,save,goals,open,plans,create,help,budgetYear,sync,error}:Props) {
  const initial=active?(canSave?4:1):preselected?1:0
  const [step,move]=useState(initial)
  const [visited,reach]=useState(initial)
  const heading=useRef<HTMLHeadingElement>(null)
  const review=step===4
  const index=plans.findIndex(item=>item.id===active?.id)
  const cash=(amount:number)=>money(amount,p.currency)
  const name=title.trim()||p.listing?.title||p.note||(p.kind==='Otra meta'?'Mi meta':'Mi '+p.kind.toLowerCase())
  const monthly=ceilCent(r.neededMonthly)
  const now=new Date()
  function go(n:number){
    move(n)
    reach(previous=>Math.max(n,previous))
    window.scrollTo({top:0})
    requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}))
  }
  function select(kind:Goal) {
    if(kind!==p.kind)patch({kind,...(kind==='Viaje'||kind==='Otra meta'?{mode:'cash' as const}:{})})
    go(1)
  }
  const edit=(n:number,label:string,details:ReactNode)=><button type="button" className="review-item"
    aria-label={'Editar '+steps[n].toLowerCase()} onClick={()=>go(n)}>
    <span><strong>{label}</strong>{details}</span><Pencil size={16}/>
  </button>
  return <div className={'wizard'+(review?' reviewing':'')}>
    <div className="goal-path">
      <button className="text-button" onClick={goals}><LayoutGrid size={16}/>Todas las metas</button>
      {active&&plans.length>1&&<div className="switch-goal">
        <button aria-label="Meta anterior" className="icon-button" onClick={()=>open(plans[(index+plans.length-1)%plans.length])}><ChevronLeft size={19}/></button>
        <span>{index+1} de {plans.length}</span>
        <button aria-label="Meta siguiente" className="icon-button" onClick={()=>open(plans[(index+1)%plans.length])}><ChevronRight size={19}/></button>
      </div>}
      {active&&review&&<button className="text-button add-goal" onClick={create}><Plus size={17}/>Nueva meta</button>}
    </div>
    <ol className="wizard-steps" aria-label="Pasos de la meta">
      {steps.map((label,i)=>{
        const available=i<=visited&&(canSave||i<2)
        return <li key={label} className={i<step?'done':i===step?'current':''}>
          <button disabled={!available} aria-current={step===i?'step':undefined} onClick={()=>go(i)}
            aria-label={'Paso '+(i+1)+' de 5, '+label}>
            <span>{i<step?<Check size={16}/>:i+1}</span>{label}
          </button>
        </li>
      })}
    </ol>
    <div className="wizard-heading">
      <span>{review?'Resumen':active?'Editar meta':step===0?'Nueva meta':p.kind} · Paso {step+1} de 5</span>
      <h1 ref={heading} tabIndex={-1}>{review?name:step===2&&p.people.length===1?'¿Cuánto puedes aportar?':questions[step]}</h1>
      {step===1&&<p>Escribe el monto o pega un enlace para importar el precio.</p>}
      {step===2&&<p>Indica los ahorros y el aporte de cada persona en {p.currency}. Si aún no sabes cuánto aportar, déjalo en cero.</p>}
      {step===3&&<p>Elige un plazo para calcular el ahorro mensual necesario.</p>}
    </div>
    {step===0&&<GoalOptions selected={visited>0?p.kind:undefined} onChoose={select}/>}
    {step===1&&<div className="wizard-price">
      <div className="money-line"><strong>{p.kind}</strong>{currency}</div>
      <GoalInputs plan={p} patch={patch} onListing={onListing} title={title} rename={rename}/>
    </div>}
    {step===2&&<div className="wizard-people">
      <People plan={p} patch={patch}/>
      {budgetYear&&<button className="text-button budget-link" onClick={sync}><ChartColumn size={17}/>Usar presupuesto de {budgetYear}</button>}
      <div className="people-total">
        <span>Ahorrado <strong>{cash(r.saved)}</strong></span>
        <span>Aporte mensual <strong>{cash(r.monthly)}</strong></span>
      </div>
    </div>}
    {step===3&&<Horizon plan={p} patch={patch} r={r}/>}
    {review&&<div className="review-grid">
      <Summary plan={p} r={r} now={now}/>
      <section className="panel review-details">
        <h2>Detalles de la meta</h2>
        {edit(0,'Tipo de meta',p.kind)}
        {edit(1,p.mode==='down'?'Precio y cuota inicial':'Monto',<>
          {cash(p.price)} {p.currency}{p.mode==='down'?' · '+p.downPercent+'% de inicial':''}
          {p.costsPercent>0?' · '+p.costsPercent+'% de gastos':''}
          {p.annualYield>0?' · '+p.annualYield+'% de rendimiento':''}
          {p.annualGrowth>0?' · '+p.annualGrowth+'% de aumento anual':''}
        </>)}
        {edit(2,'Aportes',p.people.map((person,i)=><span className="review-person" key={i}>{person.name} · {cash(person.monthly)} al mes</span>))}
        {edit(3,'Plazo deseado',<>{span(p.years*12)} · {monthly?cash(monthly)+' al mes para llegar a tiempo':'Cubierto con tu ahorro actual'}</>)}
      </section>
    </div>}
    {error&&<p role="alert" className="error">{error}</p>}
    {step>0&&<div className="wizard-actions">
      <button className="btn ghost" onClick={()=>go(step-1)}><ArrowLeft size={17}/>Atrás</button>
      {review?<div className="actions">
        {active&&<button className="btn subtle" onClick={()=>save(true)}><Copy size={16}/>Guardar una copia</button>}
        <button className="btn primary" disabled={!canSave} onClick={()=>save()}><Bookmark size={17}/>{active?'Guardar cambios':'Guardar meta'}</button>
      </div>:<>
        {step===1&&!canSave&&<small>Indica un monto mayor que cero.</small>}
        <button className="btn primary" disabled={!canSave} onClick={()=>go(step+1)}>{step===3?'Ver resumen':'Siguiente'}<ArrowRight size={17}/></button>
      </>}
    </div>}
    {review&&<Projection plan={p} r={r} now={now}/>}
    {step>0&&<footer>Las proyecciones son estimaciones en {p.currency}. <button className="text-button" onClick={help}>Ver cómo se calcula</button></footer>}
  </div>
}
