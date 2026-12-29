import { useState } from 'react'
import { createPortal } from 'react-dom'
import { BriefcaseBusiness, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { monthNames, type Entry } from './budget'
import { Dialog } from './controls'
import { ExtraIncome } from './ExtraIncome'
import { extraIssue } from './guide'
import { money } from './model'
import { paymentFor } from './multiPayroll'
import { SalaryAmount, SalaryInputs, SalaryMode, SalarySlip } from './Salary'
import type { Salaries } from './useSalaries'
import '../app/guide-jobs.css'

type Job=Salaries['jobs'][number]
type Props={
  salaries:Salaries,extras:Entry[],update:(items:Entry[])=>void,
  month:number,selectMonth:(month:number)=>void,attempted:boolean,viewSplit:(month:number)=>void
}

function optional(job:Job,salaries:Salaries,extras:Entry[]){
  return salaries.jobs.length===1&&(!job.name.trim()||job.name==='Sueldo')&&!extras.length&&!job.grossMode
}

export function jobIssue(salaries:Salaries,extras:Entry[]){
  for(const job of salaries.jobs){
    const linked=extras.filter(e=>e.jobId===job.id)
    if(job.error||(!job.amount&&!optional(job,salaries,linked))){
      const field=!job.grossMode?'guide-net':job.error==='net'?'pay-other':job.error==='uit'?'pay-uit':'pay-gross'
      return {job:job.id,field}
    }
    const issue=extraIssue(linked)
    if(issue)return {job:job.id,field:issue.id}
    const invalid=linked.find(e=>e.grossExtra&&!(paymentFor(salaries.slips,e,e.month)>0))
    if(invalid)return {job:job.id,field:'extra-amount-'+invalid.id}
  }
}

export function GuideJobs({salaries,extras,month,selectMonth,update,attempted,viewSplit}:Props){
  const {jobs,active,add,remove,select}=salaries
  const [pending,ask]=useState<Job>()
  function focus(id:string){
    requestAnimationFrame(()=>{
      const input=document.getElementById('job-name-'+id)
      input?.scrollIntoView({block:'center'})
      input?.focus({preventScroll:true})
      if(input instanceof HTMLInputElement)input.select()
    })
  }
  function discard(job:Job){
    remove(job.id)
    update(extras.filter(e=>e.jobId!==job.id))
    ask(undefined)
  }
  const gross=jobs.filter(job=>job.grossMode&&job.amount>0)
  return <div className="guide-jobs">
    <div className="job-tools">
      <h2>Sueldos fijos</h2>
      <button className="btn subtle" type="button" onClick={()=>focus(add())}><Plus size={17}/>Agregar sueldo</button>
    </div>
    {gross.length>1&&<p className="job-notice">La quinta de tus sueldos fijos se calcula en conjunto y se descuenta en el trabajo que más paga. Para mostrar cuánto te deja cada extra bruto, su quinta adicional aparece junto al pago. Los montos netos se suman directamente.</p>}
    {!jobs.length&&<p className="job-notice">Puedes continuar sin sueldo fijo. Si recibes un pago por un proyecto, regístralo en Movimientos cuando sepas el monto.</p>}
    {jobs.map((s,i)=>{
      const linked=extras.filter(e=>e.jobId===s.id)
      const expanded=active===s.id
      const title=s.name.trim()||'Trabajo '+(i+1)
      const net=linked.filter(e=>e.month===month).reduce((n,e)=>n+Math.round(paymentFor(salaries.slips,e,month)*100),Math.round(s.payment(month)*100))/100
      return <section className={'job-card'+(expanded?' expanded':'')} key={s.id}>
        <div className="job-header">
          <button type="button" className="job-title" aria-expanded={expanded} aria-controls={expanded?'job-form-'+s.id:undefined}
            onClick={()=>select(expanded?'':s.id)}>
            <span className="job-icon"><BriefcaseBusiness size={18}/></span>
            <span className="job-caption"><b>{title}</b>
              <small>Trabajo {i+1}{linked.length>0?' · '+linked.length+(linked.length===1?' pago adicional':' pagos adicionales'):''}</small>
            </span>
            {s.amount>0&&!s.error&&<span className="job-deposit">{money(net,s.currency)}<small>Total de {monthNames[month-1].toLowerCase()}</small></span>}
            <ChevronDown size={18}/>
          </button>
          <button className="icon-button remove" type="button" aria-label={'Quitar trabajo '+title}
            onClick={()=>s.amount||linked.length?ask(s):discard(s)}><Trash2 size={17}/></button>
        </div>
        {expanded&&<div id={'job-form-'+s.id} className="guide-pay ledger-form">
          <div className="job-name">
            <label htmlFor={'job-name-'+s.id}>Nombre del trabajo <small>Opcional</small></label>
            <input className="control" id={'job-name-'+s.id} aria-label="Nombre del trabajo" value={s.name}
              onChange={e=>s.setName(e.target.value)} placeholder="Ej. Estudio de diseño" maxLength={70} autoComplete="off"
              onFocus={e=>e.target.select()}/>
          </div>
          <SalaryMode s={s}/>
          {s.grossMode?<SalaryInputs s={s} attempted={attempted}/>:
            <SalaryAmount s={s} id="guide-net" label="Sueldo neto mensual" attempted={attempted} required={!optional(s,salaries,linked)}/>}
          <ExtraIncome job={s} extras={linked} month={month} selectMonth={selectMonth} attempted={attempted} viewSplit={viewSplit}
            update={items=>update([...extras.filter(e=>e.jobId!==s.id),...items])}/>
          {s.grossMode&&<SalarySlip s={s} month={0} preview={month} onPreview={selectMonth}/>}
        </div>}
      </section>
    })}
    {pending&&createPortal(<Dialog title="¿Quitar este trabajo?" close={()=>ask(undefined)}>
      <p>Al guardar el presupuesto se quitarán el sueldo de «{pending.name||'este trabajo'}» y sus pagos adicionales de este año.</p>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={()=>ask(undefined)}>Cancelar</button>
        <button type="button" className="btn danger" onClick={()=>discard(pending)}>Quitar trabajo</button>
      </div>
    </Dialog>,document.body)}
  </div>
}
