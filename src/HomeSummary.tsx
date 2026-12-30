import { useState } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, BellPlus, CalendarDays, ChartColumn, ChevronLeft, ChevronRight, Plus, Target } from 'lucide-react'
import { appliesIn, monthNames, occurrences, summarize, type Budget } from './budget'
import { CalendarReminder } from './CalendarReminder'
import { Choice } from './controls'
import { Gallery } from './Gallery'
import { GoalOptions } from './GoalOptions'
import { GoalArt } from './GoalArt'
import { money, num, types, type Saved, type Goal } from './model'
import { monthOptions } from './MonthlyExpenses'
import { useNetwork } from './Network'
import { Bars, Highlights } from './Overview'
import { paymentFor, payrollForEntries } from './multiPayroll'
import { SavingsSplit } from './SavingsSplit'
import { Comparison } from './mail/Comparison'
import { SharedDialog } from './Sharing'
import type { BudgetState } from './useBook'
import { dailyPlan, planLabels } from './routines/model'
import { useToday } from './routines/Week'
import { useDistribution, type DistributionPlan } from './useDistribution'
import '../app/home.css'

export type Period={month:number,annual:boolean}
type Props={
  book:BudgetState, plans:Saved[], signedIn:boolean, period:Period, change:(next:Period)=>void,
  edit:(month:number)=>void, exercise:()=>void, care:()=>void, open:(item:Saved)=>void, create:(kind?:Goal)=>void, goals:()=>void, budget:()=>void, guide:()=>void
}

function PeriodPicker({book,period,change}:Pick<Props,'book'|'period'|'change'>){
  const {year}=book.budget
  const {annual,month}=period
  const years=Array.from(new Set([...Object.keys(book.years).map(Number),year])).sort((a,b)=>a-b)
  const yearSelector=years.length>1?<Choice label="Año del resumen" value={String(year)}
    options={years.map(y=>[String(y),String(y)])} onSelect={v=>book.yearStart(+v)}>{year}</Choice>:<span>{year}</span>
  function adjacent(n:number){
    const next=month+n
    if(next>12||next<1)book.yearStart(year+n)
    change({annual:false,month:next>12?1:next<1?12:next})
  }
  return <div className="home-period">
    <div className="home-date-picker">
      {!annual&&<button className="icon-button" aria-label="Mes anterior" disabled={month===1&&!book.years[year-1]} onClick={()=>adjacent(-1)}><ChevronLeft size={19}/></button>}
      <CalendarDays size={17}/>
      {!annual&&<Choice label="Mes del resumen" value={String(month)} options={monthOptions}
        onSelect={v=>change({annual,month:+v})}/>}
      {yearSelector}
      {!annual&&<button className="icon-button" aria-label="Mes siguiente" disabled={month===12&&!book.years[year+1]} onClick={()=>adjacent(1)}><ChevronRight size={19}/></button>}
    </div>
    <div className="home-switch" role="group" aria-label="Vista del resumen">
      <button aria-pressed={!annual} onClick={()=>change({month,annual:false})}>Mensual</button>
      <button aria-pressed={annual} onClick={()=>change({month,annual:true})}>Anual</button>
    </div>
  </div>
}

function GoalProgress({plan,month,open,create,goals}:Pick<Props,'open'|'create'|'goals'>&{plan:DistributionPlan,month?:number}){
  const [dialog,show]=useState('')
  const selected=useNetwork().incoming.find(row=>row.id===dialog)
  const values=month?plan.split.months[month-1]:plan.split.annual
  const period=month?monthNames[month-1].toLowerCase():String(plan.year)
  const list=plan.goals
  const caps=new Map(plan.targets.map(t=>[t.id,Math.round(t.remaining*100)]))
  const cumulative=plan.split.months.slice(0,month??12)
  const projected=cumulative.some(m=>m.goals>0)
  return <section className="panel home-goals">
    <div className="graphhead">
      <h2>Progreso de metas</h2>
      {list.length>0&&<button className="text-button" onClick={goals} aria-label="Ver mis metas">Ver todas <ArrowRight size={16}/></button>}
    </div>
    {list.length===0?<div className="home-no-goals">
      <span><Target size={31}/></span>
      <p>¿Para qué quieres ahorrar?</p>
      <small>Crea una meta para incluirla en el reparto del saldo.</small>
      <button className="btn primary" onClick={()=>create()}><Plus size={17}/>Nueva meta</button>
    </div>:<>
      <div className="home-goal-list">
        {list.map(g=>{
          const planned=values.byId[g.id]??0
          const assigned=cumulative.reduce((sum,m)=>sum+Math.round((m.byId[g.id]??0)*100),0)
          const cap=caps.get(g.id)??0
          const additional=cap?Math.min(1,assigned/cap)*(100-g.progress):0
          const projectedPercent=assigned===cap?100:Math.min(99.9,g.progress+additional)
          const label=g.remaining>0&&g.progress>99.9?'99.9':num(g.progress,1)
          return <button className="home-goal" key={g.id} onClick={()=>g.item?open(g.item):show(g.shared.id)}>
            <span className="home-goal-scene"><GoalArt kind={types.includes(g.kind)?g.kind:'Otra meta'}/></span>
            <span className="home-goal-body">
              <span><b>{g.title}{g.shared&&<small> · @{g.shared.owner}</small>}</b><strong>{label}%{additional>0&&<em> → {num(projectedPercent,1)}%</em>}</strong></span>
              <span className="home-track" role="progressbar" aria-label={'Progreso de '+g.title} aria-valuenow={g.progress}>
                <i style={{width:g.progress+'%'}}/>{additional>0&&<i style={{width:additional+'%'}}/>}
              </span>
              <span className="home-goal-facts">
                <span>{money(g.saved,g.currency)} de {money(g.target,g.currency)} {g.currency}</span>
                {planned>0?<em>Plan de {period} · +{money(planned,plan.currency)}</em>:g.target>0&&!g.remaining?<em>Meta alcanzada</em>:cap>0&&assigned>=cap&&<em>Cubierta en el plan</em>}
              </span>
            </span>
            <ChevronRight size={17}/>
          </button>
        })}
      </div>
      <div className="home-goal-actions"><button className="text-button" onClick={()=>create()}><Plus size={16}/>Nueva meta</button>
        {projected?<small className="home-legend"><span>Ahorrado hoy</span><span>Proyección {month?'hasta '+period:'de '+period}</span></small>:
          <small>El avance refleja lo ahorrado hasta hoy.</small>}</div>
    </>}
    {selected&&<SharedDialog row={selected} close={()=>show('')}/>}
  </section>
}

function Dates({budget,month,guide}:{budget:Budget,month?:number,guide:()=>void}){
  const events=budget.people.flatMap(person=>person.entries.flatMap(entry=>occurrences(entry,budget.year)
    .filter(when=>!month||when.month===month).map(when=>({...when,entry,person}))))
    .sort((a,b)=>a.month-b.month||a.day-b.day)
  return <section className="panel home-dates">
    <div className="graphhead"><h2>Pagos programados</h2><CalendarDays size={19}/></div>
    {!events.length?<div className="home-no-dates">
      <p>No hay pagos con fecha {month?'en '+monthNames[month-1].toLowerCase():'en '+budget.year}.</p>
      <button className="text-button" onClick={guide}>Abrir presupuesto guiado <ArrowRight size={15}/></button>
    </div>:<>
      <div className="home-list">{events.map(({day,month:m,entry,person})=>
        <div key={person.id+':'+entry.id+':'+m}>
          <span className="home-day">{day}<small>{monthNames[m-1].slice(0,3)}</small></span>
          <div><b>{entry.name}</b><small>{entry.category}{budget.people.length>1?' · '+person.name:''}</small></div>
          <strong>{money(entry.amount,budget.currency)}</strong>
          <CalendarReminder paymentId={entry.id} title={entry.name} day={day} month={m} year={budget.year}/>
        </div>)}
      </div>
      <p className="home-hint"><BellPlus size={15}/>Pulsa la campana para recibir un aviso en el celular.</p>
    </>}
  </section>
}

function Activity({budget,month,view}:{budget:Budget,month:number,view:()=>void}){
  const items=budget.people.flatMap(person=>{
    const payrolls=payrollForEntries(person.entries)
    return person.entries.filter(e=>appliesIn(e,month)).map(entry=>({
      person,entry,amount:paymentFor(payrolls,entry,month),
      job:entry.jobId?person.entries.find(e=>e.id===entry.jobId)?.name:undefined
    }))
  })
  return <section className="panel home-activity">
    <div className="graphhead"><h2>Movimientos de {monthNames[month-1].toLowerCase()}</h2>
      <button className="text-button" onClick={view}>Editar <ArrowRight size={15}/></button></div>
    {!items.length&&<p>No hay movimientos este mes.</p>}
    <div className="home-list">
      {items.map(({entry:e,person,amount,job})=><div key={person.id+':'+e.id} className={e.kind}>
        <span>{e.kind==='income'?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</span>
        <div><b>{e.name}</b><small>{job||e.category}{budget.people.length>1?' · '+person.name:''}</small></div>
        <strong>{e.kind==='income'&&amount>=0?'+':'−'}{money(Math.abs(amount),budget.currency)}</strong>
      </div>)}
    </div>
  </section>
}

export function HomeSummary(props:Props){
  const {book,period,plans,signedIn,budget:view,goals,guide}=props
  const {budget}=book
  const {year,currency,people}=budget
  const {incoming,error,refresh}=useNetwork()
  const hasEntries=people.some(p=>p.entries.length)
  const hasPeople=!!budget.actuals?.length||people.length>1||people.some(p=>p.saved||p.name!=='Tú')
  const month=period.annual?undefined:period.month
  const summary=summarize(people)
  const plan=useDistribution(budget,summary,plans)
  const today=useToday()
  const routines=book.record.routines??[]
  return <div className="home-summary">
    <div className="home-heading">
      <div className="home-title">
        <h1>Resumen {month?'mensual':'anual'}</h1>
        <div className="home-subheading">
          {people.length>1&&<span>Todas las personas</span>}
          {hasEntries&&<button className="text-button" onClick={view}>Ver mi presupuesto <ArrowRight size={15}/></button>}
          {(['exercise','care'] as const).map(kind=>{
            const list=routines.filter(r=>r.kind===kind)
            if(!list.length)return null
            const {count,done}=dailyPlan(list,today)
            return <button key={kind} className="text-button" onClick={props[kind]}>
              {planLabels[kind]}{count?' hoy · '+done+' de '+count:''} <ArrowRight size={15}/>
            </button>
          })}
          {!signedIn&&<span>Solo en este navegador</span>}
        </div>
      </div>
      <PeriodPicker {...props}/>
    </div>
    {book.warning&&<p className="notice">El navegador bloqueó el guardado. Descarga tu presupuesto antes de salir.</p>}
    {error&&<div className="sharing-error">No se pudieron actualizar las metas compartidas. <button className="text-button" onClick={refresh}>Reintentar</button></div>}
    {incoming.some(i=>i.status==='pending')&&<button className="text-button" onClick={goals}>Tienes invitaciones a metas pendientes <ArrowRight size={16}/></button>}
    {hasEntries?
      <div className="home-balance" aria-live="polite"><Highlights summary={summary} cur={currency} month={month}/></div>:
      <section className="home-start">
        <Gallery start={2}/>
        <h2>Arma tu presupuesto de {year}</h2>
        <p>Registra tus ingresos y gastos para saber cuánto puedes destinar a tus metas cada mes.</p>
        <div>
          <button className="btn primary" onClick={guide}><ChartColumn size={17}/>Crear presupuesto</button>
          {hasPeople&&<button className="text-button" onClick={view}>Ver mi presupuesto</button>}
        </div>
      </section>}
    <Comparison budget={budget} month={month??0} selected="" compact/>
    <div className={hasEntries?'analytics':'home-single'}>
      {!hasEntries&&!plan.goals.length?<section className="shortcuts">
        <div className="graphhead"><h2>¿Para qué quieres ahorrar?</h2>
          <button className="text-button" onClick={()=>props.create()}><Plus size={16}/>Nueva meta</button>
        </div>
        <GoalOptions onChoose={props.create}/>
      </section>:<GoalProgress {...props} plan={plan} month={month}/>}
      {hasEntries&&<SavingsSplit plan={plan} month={month} update={allocation=>book.commit({...budget,allocation})}/>}
    </div>
    {hasEntries&&<div className="analytics">
      {month?<Activity budget={budget} month={month} view={()=>props.edit(month)}/>:<Bars summary={summary} cur={currency}/>}
      <Dates budget={budget} month={month} guide={guide}/>
    </div>}
  </div>
}
