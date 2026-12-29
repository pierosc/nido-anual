import { useImperativeHandle, useRef, useState, type FormEvent, type Ref } from 'react'
import {
  ArrowLeft, ArrowRight, BusFront, CalendarDays, Check, ChevronDown, CircleAlert,
  Lightbulb, Pencil, PiggyBank, ReceiptText, Save, UserRound, Wallet
} from 'lucide-react'
import { convertBudget, monthNames, scheduledDay, summarize, type Budget, type Entry, type Member, type Summary } from './budget'
import { money, symbol } from './model'
import { Amount, Choice, focusInvalid } from './controls'
import { applyGuide, beginGuide, convertGuide, guideEntries, type GuideDraft, type GuideRow } from './guide'
import { GuideGroups, groupIssue } from './GuideGroups'
import { GuideField } from './GuideFields'
import { GuideDates, dateIssue } from './GuideDates'
import { SalaryInputs, SalaryMode, SalarySlip, useSalary } from './Salary'
import '../app/guide.css'

const steps=['Ingresos','Día a día','Pagos fijos','Con fecha','Resumen']
const prompts=['¿Cuánto recibes al mes?','¿Cuánto gastas en tu día a día?','¿Qué pagas todos los meses?',
  '¿Qué pagos tienes programados?','Así queda tu presupuesto']
const descriptions=[
  'Usa montos aproximados. Puedes dejar en cero lo que no aplique y volver a cualquier paso.',
  'Elige cómo sueles calcular cada gasto. Incluye en comida solo lo que no hayas contado en el mercado.',
  'Indica cuánto pagas al mes. Usa el botón + de cada categoría para añadir gastos. Pulsa «Todo el año» para ajustar los meses.',
  '', 'Revisa los importes antes de guardar. Puedes volver a una sección para corregirla.',
]
const reminders=[
  'En los próximos pasos descontaremos tus gastos habituales y los de fechas especiales.',
  '¿Trabajas algunos días desde casa? Cuenta solo los días que te desplazas.',
  'Revisa los cobros automáticos de tu tarjeta. Las suscripciones pequeñas también se suman.',
  'Cada pago se descuenta en el mes que toca. Aquí ves el promedio de los 12 meses.',
  'Abre «Ver los 12 meses» para detectar los meses en que queda menos dinero.',
]
const pictures=['plan-mensual','plan-viaje','ahorro-estudios','plan-mensual','ahorro-casa']
const amount=(n:number,cur:string)=>(n<0?'−':'')+money(Math.abs(n),cur)

export type GuideCurrency={hasAmounts:boolean,convert:(to:string,rate:number)=>void}
type Props={
  ref:Ref<GuideCurrency>, signedIn:boolean,
  budget:Budget, person:Member, home:()=>void, close:()=>void, save:(next:Budget)=>void, mark:()=>void,
  onPerson:(id:string)=>void, onYear:(year:number)=>void, years:number[]
}

function Balance({totals,currency,person,step,year}:{
  totals:Summary,currency:string,person:string,step:number,year:number
}){
  const cash=(n:number)=>amount(n,currency)
  return <aside className="guide-balance panel" aria-label="Estimación del presupuesto">
    <div className="guide-art"><img alt="" src={'./'+pictures[step]+'.webp'}/></div>
    <div className="guide-balance-body">
      <h2><PiggyBank size={21}/>Tu mes en promedio</h2>
      <small>{person} · {year}</small>
      <dl>
        <div><dt>Ingresos</dt><dd>{cash(totals.income/12)}</dd></div>
        <div><dt>Gastos</dt><dd>{cash(totals.expenses/12)}</dd></div>
      </dl>
      <div className={'guide-surplus'+(totals.balance<0?' short':'')} aria-live="polite">
        <span>{totals.balance<0?'Te faltaría al mes':'Te quedaría al mes'}</span>
        <strong>{cash(Math.abs(totals.monthly))}</strong>
        <small>{totals.balance<0?'Déficit':'Ahorro'} anual de {cash(Math.abs(totals.balance))}</small>
      </div>
      <p>{reminders[step]}</p>
    </div>
  </aside>
}

function Review({currency,person,totals,draft,entries,edit}:{
  currency:string, person:Member, totals:Summary, draft:GuideDraft, entries:Entry[], edit:(s:number)=>void
}){
  const cash=(n:number)=>amount(n,currency)
  const section=new Map(draft.rows.map(row=>[row.entry.id,row.section]))
  const lines=[
    {icon:Wallet,name:'Ingresos',entries:entries.filter(e=>e.kind==='income')},
    {icon:BusFront,name:'Día a día',entries:entries.filter(e=>section.get(e.id)==='daily')},
    {icon:ReceiptText,name:'Pagos fijos',entries:entries.filter(e=>section.get(e.id)==='fixed')},
    {icon:CalendarDays,name:'Pagos programados',entries:entries.filter(e=>scheduledDay(e)||section.get(e.id)==='birthday')},
  ]
  const held=draft.untouched.filter(e=>e.kind==='expense')
  const activeIds=new Set(entries.map(e=>e.id))
  const deleted=person.entries.filter(e=>!activeIds.has(e.id))
  return <>
    <div className="guide-review-head"><b>Concepto</b><b>Total del año</b></div>
    {lines.map(({icon:Icon,name,entries:items},i)=>{
      const sum=summarize([{...person,entries:items}])
      return <button key={name} type="button" className="guide-review-line" onClick={()=>edit(i)}
        aria-label={'Revisar '+name}>
        <Icon size={18}/><span><strong>{name}</strong><small>{items.map(e=>e.name).join(' · ')||'Sin importes'}</small></span>
        <b>{cash(i===0?sum.income:sum.expenses)}</b><Pencil size={15}/>
      </button>
    })}
    {!!held.length&&<p className="guide-note">Otros gastos ya registrados, incluidos en el saldo anual · <b>{cash(summarize([{...person,entries:held}]).expenses)}</b></p>}
    {!!draft.saved&&<p className="guide-note">Ahorro previo · <b>{cash(draft.saved)}</b>. Se conserva aparte del saldo del año.</p>}
    {!!deleted.length&&<div role="status" className="guide-warning"><CircleAlert size={17}/>Al guardar se quitarán los movimientos de {person.name} que dejaste en cero o eliminaste ({deleted.map(e=>e.name).join(', ')}).</div>}
    <details className="guide-months">
      <summary><CalendarDays size={17}/>Ver los 12 meses <ChevronDown size={16}/></summary>
      <table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Saldo</th></tr></thead>
        <tbody>{totals.months.map((m,i)=><tr key={i}>
          <th>{monthNames[i].slice(0,3)}</th><td>{cash(m.income)}</td><td>{cash(m.expenses)}</td>
          <td className={m.balance<0?'ledger-negative':'ledger-positive'}>{cash(m.balance)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>
}

export function BudgetGuide({ref,signedIn,budget:initial,person,mark,save,home,close,onPerson,onYear,years}:Props){
  const [budget,setBudget]=useState(initial)
  const [draft,setDraft]=useState(()=>beginGuide(person,budget.year))
  const currency=budget.currency
  const [page,move]=useState(0)
  const [visited,reach]=useState(0)
  const [attempt,flag]=useState(false)
  const heading=useRef<HTMLHeadingElement>(null)
  const salary=useSalary(budget,draft.wage)
  const {year}=budget
  const blank=budget.people.every(p=>!p.saved&&!p.entries.length)
  const hasAmounts=!blank||!!(draft.net||draft.saved||salary.form.gross||draft.rows.some(r=>r.value)||draft.dates.some(d=>d.amount))
  useImperativeHandle(ref,()=>({
    hasAmounts,
    convert:(to,rate)=>{
      setBudget(convertBudget(budget,to,rate))
      setDraft(convertGuide(draft,to,rate))
      if(salary.foreign){
        const gross=salary.validRate?salary.config.gross:Math.round(salary.form.gross*rate*100)/100
        salary.update({gross})
        salary.setForeign(!salary.validRate&&to!=='PEN')
      }
      const exchange=to==='PEN'?1:hasAmounts?salary.config.exchange/rate:0
      salary.setFx(exchange>0?String(+exchange.toFixed(10)):'')
      mark()
    }
  }))
  const review=page===4
  const pay=salary.grossMode&&!salary.error?salary.config:undefined
  const entries=guideEntries(salary.grossMode?{...draft,net:0}:draft,pay)
  const updated=applyGuide(person,draft,entries)
  const totals=summarize([updated])
  const fixedIssue=groupIssue(draft.rows)
  const issue=dateIssue(draft.dates,year)
  const noData=!entries.length&&!draft.saved&&!person.entries.length&&!person.saved
  const patch=(changes:Partial<GuideDraft>)=>{mark();setDraft(old=>({...old,...changes}))}
  const change=(row:GuideRow,part:Partial<GuideRow>)=>patch({rows:draft.rows.map(item=>item===row?{...item,...part}:item)})
  const fields=(part:GuideRow['section'])=>draft.rows.filter(row=>row.section===part).map(row=>
    <GuideField key={row.key} row={row} currency={currency} onChange={changes=>change(row,changes)}/>)
  function next(target:number){
    const invalidGross=salary.grossMode&&salary.error
    const badStep=target>0&&invalidGross?0:target>2&&fixedIssue?2:target>3&&issue?3:-1
    const step=badStep<0?target:badStep
    flag(badStep>=0)
    move(step)
    reach(n=>Math.max(n,step))
    if(badStep>=0){
      focusInvalid(badStep===0?'pay-'+(salary.error==='net'?'other':salary.error):badStep===2?fixedIssue!.id:issue!.id)
    }else {
      window.scrollTo({top:0})
      requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}))
    }
  }
  function submit(event:FormEvent){
    event.preventDefault()
    if(!review)return next(page+1)
    if(noData)return flag(true)
    save({...budget,currency,people:budget.people.map(p=>p.id===person.id?updated:p)})
  }
  return <div className="budget-guide">
    <div className="guide-options">
      {signedIn?<button className="text-button" onClick={blank?home:close}><ArrowLeft size={16}/>{blank?'Volver al inicio':'Volver al presupuesto'}</button>:
        <strong>Presupuesto guiado</strong>}
      <div>
        {budget.people.length>1&&<Choice label="Persona del presupuesto guiado" value={person.id}
          options={budget.people.map(p=>[p.id,p.name])} onSelect={onPerson}>
          <UserRound size={16}/><span>{person.name}</span>
        </Choice>}
        {blank&&years.length>1?<Choice label="Año del presupuesto" value={String(year)}
          options={years.map(y=>[String(y),String(y)])} onSelect={y=>onYear(+y)}>
          <CalendarDays size={16}/>{year}</Choice>:<span><CalendarDays size={16}/>{year}</span>}

      </div>
    </div>
    <ol className="wizard-steps guide-steps" aria-label="Pasos del presupuesto">
      {steps.map((name,i)=><li key={name} className={i<page?'done':i===page?'current':''}>
        <button type="button" aria-current={i===page?'step':undefined} disabled={i>visited}
          onClick={()=>next(i)} aria-label={'Paso '+(i+1)+' de 5, '+name}>
          <span>{i<page?<Check size={17}/>:i+1}</span>{name}
        </button>
      </li>)}
    </ol>
    <form className="guide-frame" onSubmit={submit} noValidate>
      <section className="panel guide-main">
        <div className="guide-heading">
          <span>Presupuesto guiado · Paso {page+1} de 5</span>
          <h1 tabIndex={-1} ref={heading}>{prompts[page]}</h1>
          {descriptions[page]&&<p>{descriptions[page]}</p>}
        </div>
        {page===0&&<>
          <div className="guide-pay ledger-form" onChangeCapture={mark} onClickCapture={e=>{
            if((e.target as Element).closest('.salary-mode button'))mark()
          }}>
            <SalaryMode s={salary} amount={draft.net}/>
            {salary.grossMode?<><SalaryInputs s={salary} attempted={attempt}/>
              <SalarySlip s={salary} month={0}/></>:<div className="guide-wage">
                <label htmlFor="guide-net">Sueldo neto mensual</label>
                <Amount id="guide-net" label="Sueldo neto mensual" prefix={symbol(currency)}
                  value={draft.net} onValue={net=>patch({net})}/>
              </div>}
            {fields('income')}
            <div><label htmlFor="guide-saved">Ahorro previo</label>
              <Amount id="guide-saved" label="Ahorro previo" prefix={symbol(currency)} value={draft.saved}
                onValue={saved=>patch({saved})}/></div>
          </div>
          {draft.untouched.some(e=>e.kind==='income')&&<p className="guide-note">Ya incluimos {draft.untouched.filter(e=>e.kind==='income').map(e=>e.name).join(', ')}. Evita contar esos ingresos otra vez.</p>}
          <div className="guide-tip"><Lightbulb size={18}/><span>Tu ahorro previo se suma al iniciar una meta. El saldo del año solo incluye ingresos y gastos de {year}.</span></div>
        </>}
        {page===1&&<>
          <div className="guide-routines">{fields('daily')}</div>
          <div className="guide-tip"><Lightbulb size={18}/>Para estimar un mes usamos 52 semanas entre 12 meses. Puedes ajustar los días de trabajo y de comida por separado.</div>
        </>}
        {page===2&&<GuideGroups rows={draft.rows} update={rows=>patch({rows})} currency={currency} error={attempt?fixedIssue?.id:undefined}/>}
        {page===3&&<>
          <GuideDates rows={draft.dates} year={year} currency={currency} update={dates=>patch({dates})} error={attempt?issue?.id:undefined}/>
          <div className="guide-undated">{fields('birthday')}
            <p>Para imprevistos o regalos que aún no tienen fecha. Al programarlos, ajusta esta reserva para evitar contarlos dos veces.</p>
          </div>
        </>}
        {review&&<Review person={person} currency={currency} entries={entries} totals={totals} draft={draft} edit={next}/>}
        {review&&noData&&<p className="guide-warning" role="alert"><CircleAlert size={17}/>Vuelve a una sección e indica al menos un importe para guardar.</p>}
      </section>
      <Balance step={page} totals={totals} person={person.name} currency={currency} year={year}/>
      <div className="guide-actions">
        {page===0&&blank&&<button type="button" className="text-button" onClick={close}>Usar registro manual</button>}
        {page>0&&<button type="button" className="btn ghost" onClick={()=>next(page-1)}><ArrowLeft size={16}/>Atrás</button>}
        <button type="submit" className="btn primary" disabled={review&&noData}>
          {review?<><Save size={17}/>Guardar presupuesto</>:<>{page===3?'Ver resumen':'Siguiente'}<ArrowRight size={17}/></>}
        </button>
      </div>
    </form>
  </div>
}
