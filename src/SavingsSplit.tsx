import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, PiggyBank, ShieldCheck, SlidersHorizontal, Target } from 'lucide-react'
import { allocate, defaultPrefs, type Allocation, type AllocationPrefs } from './allocation'
import { monthNames } from './budget'
import { Dialog } from './controls'
import { money, num } from './model'
import type { DistributionPlan } from './useDistribution'
import '../app/savings-split.css'

type Props={
  plan:DistributionPlan, month?:number, compact?:boolean, update:(prefs:AllocationPrefs)=>void
  editor?:{open:boolean,setOpen:(open:boolean)=>void}
}
const portions=[
  {key:'goals',label:'Metas de ahorro',icon:Target},
  {key:'emergency',label:'Fondo de emergencia',icon:ShieldCheck},
  {key:'free',label:'Ahorro libre',icon:PiggyBank},
] as const

const totalAllocated=(values:Allocation)=>values.goals+values.emergency+values.free

function Breakdown({values,currency,compact}:{values:Allocation,currency:string,compact?:boolean}){
  const total=totalAllocated(values)
  return <>
    <div className="split-bar" aria-hidden="true">
      {portions.map(({key})=><i key={key} className={key} style={{flexGrow:values[key]}}/>)}
    </div>
    {portions.map(({key,label,icon:Icon})=><div className={'split-row '+key} key={key}>
      <span><Icon size={compact?15:19}/></span>
      <div>{compact&&key==='emergency'?'Emergencias':compact&&key==='goals'?'Metas':label}
        {total>0&&<small>{num(100*values[key]/total,1)}%</small>}</div>
      <strong>{money(values[key],currency)}</strong>
    </div>)}
  </>
}
function PlannedGoals({goals,currency,view,fold}:{goals:DistributionPlan['goals'],currency:string,view:Allocation,fold?:boolean}){
  if(!view.goals)return null
  const funded=goals.filter(g=>view.byId[g.id]>0)
  const list=<div className="split-goal-list">{funded.map(g=>
    <div key={g.id}><span>{g.title}{g.shared&&' · @'+g.shared.owner}</span><b>{money(view.byId[g.id],currency)}</b></div>)}</div>
  return fold?<details className="split-by-goal">
    <summary>Aportes por meta ({funded.length}) <ChevronDown size={15}/></summary>
    {list}
  </details>:list
}

export function AnnualSplit({plan}:{plan:DistributionPlan}){
  const {currency,goals,year,split,group}=plan
  const view=split.annual
  if(!totalAllocated(view))return null
  return <section className="split-preview">
    <h3 className="split-total"><span>Plan de ahorro de {year}{group?' · Todas las personas':''}</span><b>{money(totalAllocated(view),currency)}</b></h3>
    <Breakdown values={view} currency={currency} compact/>
    <PlannedGoals view={view} goals={goals} currency={currency}/>
    <p>Usa «Ajustar» en el resumen mensual para cambiar los porcentajes. El reparto es una proyección y no modifica el ahorro registrado.</p>
  </section>
}

function SplitEditor({plan,month,update,close,compact}:Props&{close:()=>void}){
  const [prefs,set]=useState(plan.prefs)
  const {targets,balances,year,currency,goals}=plan
  const split=allocate(balances,targets,prefs)
  const view=month?split.months[month-1]:split.annual
  function slider(key:'goals'|'emergency',label:string){
    const other=key==='goals'?'emergency':'goals'
    return <label className={'split-slider '+key}>
      <span>{key==='goals'?'Metas de ahorro':'Fondo de emergencia'}<b>{prefs[key]}%</b></span>
      <input type="range" min={0} max={100} value={prefs[key]} aria-label={label} aria-valuetext={prefs[key]+'%'}
        onChange={e=>{
          const value=Number(e.target.value)
          set({...prefs,[key]:value,[other]:Math.min(prefs[other],100-value)})
        }}/>
    </label>
  }
  return <Dialog title="Ajustar reparto" close={close}>
    <div className="split-edit">
      <p>Elige cómo repartir el saldo de cada mes de {year}. Los porcentajes se ajustan para sumar el 100 %.</p>
      {slider('goals','Porcentaje para metas')}
      {slider('emergency','Porcentaje para emergencias')}
      <div className="split-remnant">Ahorro libre <b>{100-prefs.goals-prefs.emergency}%</b></div>
      <p>{!targets.length&&!plan.note&&prefs.goals>0?
        'No tienes metas pendientes. Por ahora, el '+prefs.goals+' % para metas se suma a tu ahorro libre.':
        'Las metas pendientes reciben partes iguales. Cuando todas estén cubiertas, su parte pasará al ahorro libre.'}</p>
      <div className="split-preview">
        <h3 className="split-total"><span>{month?monthNames[month-1]+' de ': 'Todo el año '}{year}{plan.group?' · Todas las personas':''}</span>
          <b>{money(totalAllocated(view),currency)}</b></h3>
        <Breakdown values={view} currency={currency} compact/>
        <PlannedGoals view={view} goals={goals} currency={currency}/>
        {view.reserved>0&&<p>{money(view.reserved,currency)} aparte para cubrir meses con déficit.</p>}
        {plan.note&&<p>{plan.note}</p>}
      </div>
      <button type="button" className="text-button" onClick={()=>set(defaultPrefs)}>Restablecer porcentajes</button>
    </div>
    <div className="actions">
      <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
      <button type="button" className="btn primary" onClick={()=>{update(prefs);close()}}>{compact?'Aplicar al presupuesto':'Guardar reparto'}</button>
    </div>
  </Dialog>
}

export function SavingsSplit(props:Props){
  const [open,setOpen]=useState(false)
  const {open:editing,setOpen:show}=props.editor??{open,setOpen}
  const {month,plan,compact}=props
  const {currency,split,group}=plan
  const view=month?split.months[month-1]:split.annual
  const total=totalAllocated(view)
  const period=month?monthNames[month-1].toLowerCase():String(plan.year)
  const throughPeriod=split.months.slice(0,month??12)
  const goalsCovered=plan.targets.every(({id,remaining})=>
    throughPeriod.reduce((sum,m)=>sum+Math.round(m.byId[id]*100),0)>=Math.round(remaining*100))
  return <section className={compact?'split-mini':'panel split-panel'} aria-label="Reparto del saldo">
    <div className="split-header">
      {compact?<b>Reparto automático</b>:<h2>Reparto automático</h2>}
      <button type="button" className={compact?'text-button':'smallctl'} aria-label="Ajustar reparto" onClick={()=>show(true)}>
        <SlidersHorizontal size={15}/>Ajustar
      </button>
    </div>
    {total>0&&<>
      <div className="split-total"><span>Ahorro de {period}</span><b>{money(total,currency)}</b></div>
      <Breakdown values={view} currency={currency} compact={compact}/>
      {compact&&<PlannedGoals view={view} goals={plan.goals} currency={currency} fold/>}
    </>}
    <div className="split-note">
      {!total&&<div>En {period} no queda saldo para repartir.</div>}
      {view.reserved>0&&<div>{money(view.reserved,currency)} aparte para cubrir meses con déficit.</div>}
      {plan.note&&<div>{plan.note} {plan.reload&&<button type="button" className="text-button" onClick={plan.reload}>Reintentar</button>}</div>}
      {goalsCovered&&plan.prefs.goals>0&&view.free>0&&!plan.note&&<div>{plan.targets.length?
        'El plan ya cubre tus metas. El excedente va al ahorro libre.':
        'Sin metas pendientes, el '+plan.prefs.goals+' % para metas pasa al ahorro libre.'}</div>}
      {!compact&&<div>Es una proyección. No se transfiere dinero ni se cambia el ahorro registrado.</div>}
      {compact&&group&&<div>Incluye a todas las personas de {plan.year}.</div>}
    </div>
    {editing&&createPortal(<SplitEditor {...props} close={()=>show(false)}/>,document.body)}
  </section>
}
