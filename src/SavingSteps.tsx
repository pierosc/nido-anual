import { ArrowRight, CalendarDays, ChartColumn, Clock3, PiggyBank, UserPlus } from 'lucide-react'
import { Amount } from './controls'
import { People } from './Inputs'
import { dateAt, money, span, type Draft } from './model'
import { type Savings } from './planning'

type Props={plan:Draft,patch:(value:Partial<Draft>)=>void,r:Savings,issue?:string}

export function SavingMethod({plan:p,patch,r,budgetYear,sync,issue,team,shareable,invite}:Props & {
  budgetYear?:number,sync:()=>void,team:Draft['people'],shareable:boolean,invite?:()=>void
}){
  const deadline=p.strategy==='deadline'
  const cash=(value:number)=>money(value,p.currency)
  return <>
    <div role="group" aria-label="Qué quieres calcular" className="solve-options">
      <button aria-label="Calcular mi aporte" aria-pressed={deadline} onClick={()=>patch({strategy:'deadline'})}>
        <PiggyBank/><span><strong>Calcular mi aporte</strong>Elijo un plazo y veo cuánto ahorrar al mes.</span>
      </button>
      <button aria-label="Calcular mi plazo" aria-pressed={!deadline} onClick={()=>patch({strategy:'monthly'})}>
        <Clock3/><span><strong>Calcular mi plazo</strong>Indico mis aportes y veo cuándo llego.</span>
      </button>
    </div>
    <div className="wizard-people">
      <People plan={p} patch={patch} issue={issue}/>
      {shareable&&<div className="wizard-team">
        {team.map(person=><div className="team-row" key={person.name}>
          <strong>{person.name}</strong><span>{cash(person.saved)} ahorrados{deadline?'':' · '+cash(person.monthly)+'/mes'}</span>
        </div>)}
        {team.length>0&&<small>Cada persona invitada actualiza sus importes desde su cuenta.</small>}
        {invite?<button type="button" className="text-button" onClick={invite}><UserPlus size={17}/>Invitar por usuario</button>
          :<small>En el resumen podrás guardar e invitar a alguien por su @usuario. Cuenta a cada persona una sola vez.</small>}
      </div>}
      {budgetYear&&<>
        <button className="text-button budget-link" onClick={sync}><ChartColumn size={17}/>Usar presupuesto de {budgetYear}</button>
        {!deadline&&<p className="budget-mean">El aporte sugerido es el saldo anual dividido entre 12. Incluye ingresos extra. Ajústalo a lo que puedas ahorrar cada mes.</p>}
      </>}
      <div className="people-total" aria-live="polite">
        <span>Ahorrado <strong>{cash(r.saved)}</strong></span>
        <span>{deadline?'Falta ahorrar':'Aporte mensual'} <strong>{cash(deadline?r.remaining:r.monthly)}</strong></span>
      </div>
    </div>
    {!deadline&&<div className="plan-note" role="status">
      {r.months===null?(r.monthly?'Con estos importes no alcanzarías la meta en los próximos 100 años. Revisa el aporte o el aumento del precio.':'Escribe un aporte mensual o elige «Calcular mi aporte».'):
        r.months===0?'Tu ahorro ya cubre la meta.':<>Llegarías en <b>{span(r.months)}</b> · {dateAt(r.months,new Date())}</>}
    </div>}
  </>
}

export function TermStep({plan:p,patch,r,issue}:Props){
  const months=Math.round(p.years*12)
  const years=Math.floor(months/12)
  const set=(n:number)=>patch({years:Math.min(1200,n)/12})
  const cash=(n:number)=>money(n,p.currency)
  return <div className="panel term-step">
    <div className="term-heading"><CalendarDays size={22}/>Plazo de ahorro</div>
    <div className="field-grid">
      <div><label htmlFor="term-years">Años</label>
        <Amount label="Plazo en años" id="term-years" value={years} limit={100} integer onValue={n=>set(n*12+months%12)} error={issue}/>
      </div>
      <div><label htmlFor="term-months">Meses adicionales</label>
        <Amount label="Meses adicionales" id="term-months" value={months%12} integer limit={years===100?0:11} onValue={n=>set(years*12+n)}/>
      </div>
    </div>
    <div className="presets" role="group" aria-label="Plazos frecuentes">
      {[6,12,24,36,60,120].map(n=><button key={n} aria-pressed={n===months} onClick={()=>set(n)}>{span(n)}</button>)}
    </div>
    {months>0&&<div className="contribution-estimate" aria-live="polite">
      <span>Aporte mensual {p.people.length>1?'del grupo':''}</span>
      <strong>{cash(r.monthly)}</strong>
      <p>{r.monthly?<>Para reunir {cash(r.projectedTarget)} en {span(months)} · {dateAt(months,new Date())}</>:'Tu ahorro actual y su rendimiento cubren la meta al final del plazo.'}</p>
      {p.people.length>1&&<div className="portion-list">
        <b>Reparto en partes iguales</b>
        {p.people.map((person,i)=><div key={i}><span>{person.name}</span><b>{cash(r.amounts[i])} al mes</b></div>)}
      </div>}
    </div>}
    {months===0&&<p className="plan-note">El plazo mínimo es un mes.</p>}
    <button className="text-button use-estimate" disabled={!months} onClick={()=>{
      patch({strategy:'monthly',people:p.people.map((m,i)=>({...m,monthly:r.amounts[i]}))})
    }}>Personalizar los aportes <ArrowRight size={15}/></button>
  </div>
}
