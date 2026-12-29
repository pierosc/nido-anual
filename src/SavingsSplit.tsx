import { useState } from 'react'
import { createPortal } from 'react-dom'
import { PiggyBank, ShieldCheck, SlidersHorizontal, Target } from 'lucide-react'
import { allocate, defaultPrefs, type Allocation, type AllocationPrefs } from './allocation'
import { monthNames } from './budget'
import { Dialog } from './controls'
import { money, num } from './model'
import type { DistributionPlan } from './useDistribution'
import '../app/savings-split.css'

type Props={
  plan:DistributionPlan, month?:number, compact?:boolean, update:(prefs:AllocationPrefs)=>void
}
const portions=[
  {key:'goals',label:'Metas de ahorro',icon:Target},
  {key:'emergency',label:'Fondo de emergencia',icon:ShieldCheck},
  {key:'free',label:'Ahorro libre',icon:PiggyBank},
] as const

function Breakdown({values,currency,compact}:{values:Allocation,currency:string,compact?:boolean}){
  const total=values.goals+values.emergency+values.free
  return <>
    <div className="split-bar" aria-hidden="true">
      {portions.map(({key})=><i key={key} className={key} style={{flexGrow:values[key]}}/>)}
    </div>
    {portions.map(({key,label,icon:Icon})=><div className={'split-row '+key} key={key}>
      <span><Icon size={compact?15:19}/></span>
      <div>{compact&&key==='emergency'?'Emergencias':label}{!compact&&total>0&&<small>{num(100*values[key]/total,1)}%</small>}</div>
      <strong>{money(values[key],currency)}</strong>
    </div>)}
  </>
}
function PlannedGoals({goals,currency,view}:{goals:DistributionPlan['goals'],currency:string,view:Allocation}){
  if(!view.goals)return null
  return <div className="split-goal-list">{goals.filter(g=>view.byId[g.id]>0).map(g=>
    <div key={g.id}>{g.title}<b>{money(view.byId[g.id],currency)}</b></div>)}</div>
}

export function AnnualSplit({plan}:{plan:DistributionPlan}){
  const {currency,goals,year,split,group}=plan
  const view=split.annual
  if(view.goals+view.free+view.emergency===0)return null
  return <section className="split-preview">
    <h3>Plan de ahorro de {year}{group?' · Todas las personas':''}</h3>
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
      <p>Elige cómo repartir el saldo disponible de cada mes de {year}. Si los porcentajes superan el 100 %, el otro se reduce.</p>
      {slider('goals','Porcentaje para metas')}
      {slider('emergency','Porcentaje para emergencias')}
      <div className="split-remnant">Ahorro libre <b>{100-prefs.goals-prefs.emergency}%</b></div>
      <p>Las metas pendientes reciben partes iguales hasta cubrir lo que falta. Si alguna se completa, el resto pasa a las demás. Si ya no quedan metas, va al ahorro libre.</p>
      <div className="split-preview">
        <h3>{month?monthNames[month-1]+' de ': 'Todo el año '}{year}{plan.group?' · Todas las personas':''}</h3>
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
  const [editing,show]=useState(false)
  const {month,plan,compact}=props
  const {currency,split,group}=plan
  const view=month?split.months[month-1]:split.annual
  const positive=view.goals+view.emergency+view.free>0
  const period=month?monthNames[month-1].toLowerCase():String(plan.year)
  return <section className={compact?'split-mini':'panel split-panel'} aria-label="Reparto del saldo">
    <div className="split-header">
      {compact?<b>{group?'Reparto conjunto':'Reparto del mes'}</b>:<h2>Reparto del saldo</h2>}
      <button type="button" className={compact?'text-button':'smallctl'} aria-label="Ajustar reparto" onClick={()=>show(true)}>
        <SlidersHorizontal size={15}/>{compact?'Ajustar':'Ajustar reparto'}
      </button>
    </div>
    {positive&&<Breakdown values={view} currency={currency} compact={compact}/>}
    <div className="split-note">
      {!positive&&<div>En {period} no queda saldo para repartir.</div>}
      {view.reserved>0&&<div>{money(view.reserved,currency)} aparte para cubrir los meses con déficit del año.</div>}
      {plan.note&&<div>{plan.note} {plan.reload&&<button type="button" className="text-button" onClick={plan.reload}>Reintentar</button>}</div>}
      {positive&&!view.goals&&plan.prefs.goals>0&&!plan.note&&<div>{plan.targets.length?'Cuando el plan ya cubre las metas, el resto pasa al ahorro libre.':'Sin metas pendientes, su parte pasa al ahorro libre.'}</div>}
      {!compact&&<div>Es una proyección. No se mueve dinero ni se modifican los ahorros registrados.</div>}
      {compact&&group&&<div>Incluye a todas las personas de {plan.year}.</div>}
    </div>
    {editing&&createPortal(<SplitEditor {...props} close={()=>show(false)}/>,document.body)}
  </section>
}
