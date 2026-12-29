import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, Landmark, Check, ChevronLeft, ChevronRight, Copy, LayoutGrid, Pencil, Plus, UserPlus } from 'lucide-react'
import { GoalOptions } from './GoalOptions'
import { GoalInputs } from './Inputs'
import { Projection, Summary } from './Results'
import { money, num, span, type Draft, type Goal, type Listing, type Saved } from './model'
import { focusInvalid } from './controls'
import { housing, loanExample, ready, withLoan, type Savings } from './planning'
import { LoanPanel } from './LoanPanel'
import { SavingMethod, TermStep } from './SavingSteps'
import '../app/planning.css'
import '../app/wizard.css'

const labels={kind:'Tipo',price:'Monto',people:'Ahorro',term:'Plazo',loan:'Crédito',review:'Resumen'}
type Step=keyof typeof labels
const questions={kind:'¿Para qué quieres ahorrar?',price:'¿Cuál es el monto de tu meta?',people:'¿Qué quieres calcular?',term:'¿En cuánto tiempo quieres lograrlo?',loan:'¿Cuánto pagarías por el crédito?'}

type Props={
  team:Draft['people'], invite?:()=>void, inviteNeedsSave:boolean,
  plan:Draft, patch:(change:Partial<Draft>)=>void, result:Savings, active?:Saved, preselected:boolean,
  title:string, rename:(value:string)=>void, currency:ReactNode, onListing:(listing:Listing)=>void,
  canSave:boolean, save:(copy?:boolean)=>void, goals:()=>void, open:(item:Saved)=>void, create:()=>void,
  plans:Saved[], help:()=>void, budgetYear?:number, sync:()=>void, error:string
}

export function GoalWizard({plan:p,team,invite,inviteNeedsSave,patch,result:r,active,preselected,title,rename,currency,onListing,
  canSave,save,goals,open,plans,create,help,budgetYear,sync,error}:Props) {
  const together=team.length?{...p,people:[...p.people,...team]}:p
  const financing=withLoan(p)
  const skip=ready(p)
  const deadline=p.strategy==='deadline'
  const steps:Step[]=['kind','price']
  if(!skip){
    steps.push('people')
    if(deadline)steps.push('term')
  }
  if(financing)steps.push('loan')
  steps.push('review')
  const initial:Step=active?(canSave?'review':'price'):preselected?'price':'kind'
  const [current,move]=useState<Step>(initial)
  const step=steps.includes(current)?current:'people'
  const [visited,reach]=useState<Step[]>(()=>steps.slice(0,steps.indexOf(initial)+1))
  const [attempt,flag]=useState<Step>()
  const heading=useRef<HTMLHeadingElement>(null)
  const pos=steps.indexOf(step)
  const review=step==='review'
  const invalidPrice=!(p.price>0&&Number.isFinite(p.price))
  const invalidMonthly=!skip&&!deadline&&r.months===null&&r.monthly===0
  const invalidTerm=!skip&&deadline&&p.years<=0
  const index=plans.findIndex(item=>item.id===active?.id)
  const cash=(amount:number)=>money(amount,p.currency)
  const name=title.trim()||p.listing?.title||p.note||(p.kind==='Otra meta'?'Mi meta':'Mi '+p.kind.toLowerCase())
  const now=new Date()
  function go(destination:Step){
    const dest=steps.indexOf(destination)
    const invalid=dest>1&&invalidPrice?'price':dest>steps.indexOf('people')&&dest>1&&invalidMonthly?'people':
      invalidTerm&&dest>steps.indexOf('term')?'term':null
    if(invalid){
      flag(invalid)
      move(invalid)
      focusInvalid(invalid==='price'?'price':invalid==='people'?'monthly0':'term-years')
      return
    }
    flag(undefined)
    move(destination)
    reach(previous=>Array.from(new Set([...previous,destination])))
    window.scrollTo({top:0})
    requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}))
  }
  function select(kind:Goal) {
    if(kind!==p.kind)patch({kind,...(kind==='Viaje'||kind==='Otra meta'?{mode:'cash' as const}:{}),
      ...(!housing(kind)?{loan:undefined,initialReady:false}:{})})
    go('price')
  }
  const edit=(n:Step,label:string,details:ReactNode)=><button type="button" className="review-item"
    aria-label={'Editar '+(n==='people'?'aportes':labels[n].toLowerCase())} onClick={()=>go(n)}>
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
      {steps.map((key,i)=>{
        const available=visited.includes(key)||i<=pos
        return <li key={key} className={i<pos?'done':i===pos?'current':''}>
          <button disabled={!available} aria-current={step===key?'step':undefined} onClick={()=>go(key)}
            aria-label={'Paso '+(i+1)+' de '+steps.length+', '+labels[key]}>
            <span>{i<pos?<Check size={16}/>:i+1}</span>{labels[key]}
          </button>
        </li>
      })}
    </ol>
    <div className="wizard-heading">
      <span>{review?'Resumen':active?'Editar meta':step==='kind'?'Nueva meta':p.kind} · Paso {pos+1} de {steps.length}</span>
      <h1 ref={heading} tabIndex={-1}>{step==='review'?name:questions[step]}</h1>
      {step==='price'&&<p>Escribe el monto. Si tienes un anuncio, puedes importar su precio.</p>}
      {step==='people'&&<p>Elige qué dato ya conoces e indica cuánto tiene ahorrado cada persona en {p.currency}.</p>}
      {step==='term'&&<p>Elige el plazo para reunir {cash(r.series[0].target)}{p.mode==='down'?' de inicial'+(p.costsPercent?' y gastos':''):''} al precio de hoy.</p>}
      {step==='loan'&&<p>El préstamo empieza después del pago inicial. Su plazo es independiente del tiempo de ahorro.</p>}
    </div>
    {step==='kind'&&<GoalOptions selected={visited.includes('price')?p.kind:undefined} onChoose={select}/>}
    {step==='price'&&<div className="wizard-price">
      <div className="money-line"><strong>{p.kind}</strong>{currency}</div>
      <GoalInputs plan={p} patch={patch} onListing={onListing} title={title} rename={rename}
        issue={attempt==='price'&&invalidPrice?'Escribe un monto mayor que cero para continuar.':undefined}/>
    </div>}
    {step==='people'&&<SavingMethod plan={p} team={team} shareable={!!invite} invite={inviteNeedsSave?undefined:invite} patch={patch} r={r} budgetYear={budgetYear} sync={sync}
      issue={attempt==='people'&&invalidMonthly?'Indica un aporte mayor que cero o elige «Calcular mi aporte».':undefined}/>}
    {step==='term'&&<TermStep plan={together} r={r} patch={changes=>{
      // Al personalizar, cada invitado sigue controlando su propio importe.
      patch(changes.people?{...changes,people:changes.people.slice(0,p.people.length)}:changes)
      if(changes.strategy==='monthly')go('people')
    }}
      issue={attempt==='term'&&invalidTerm?'Elige al menos un mes.':undefined}/>}
    {step==='loan'&&<LoanPanel plan={p} r={r} patch={patch}/>}
    {review&&<div className="review-grid">
      <Summary plan={together} r={r} now={now}/>
      <section className="panel review-details">
        <h2>Detalles de la meta</h2>
        {edit('kind','Tipo de meta',p.kind)}
        {edit('price',p.mode==='down'?'Precio y cuota inicial':'Monto',<>
          {cash(p.price)} {p.currency}{p.mode==='down'?' · '+num(p.downPercent)+'% de inicial':''}
          {p.costsPercent>0?' · '+p.costsPercent+'% de gastos':''}
          {!skip&&p.annualYield>0?' · '+p.annualYield+'% de rendimiento':''}
          {!skip&&p.annualGrowth>0?' · '+p.annualGrowth+'% de aumento anual':''}
        </>)}
        {skip?<p className="plan-note">Tienes la inicial{p.costsPercent?' y los gastos de compra':''}. Puedes simular el préstamo desde hoy.</p>:<>
          {edit('people','Aportes',together.people.map((person,i)=><span className="review-person" key={i}>{person.name} · {cash(r.amounts[i])} al mes</span>))}
          {invite&&<button type="button" className="text-button review-invite" disabled={!canSave} onClick={invite}>
            <UserPlus size={17}/>{inviteNeedsSave?'Guardar e invitar':'Invitar por usuario'}
          </button>}
          {deadline&&edit('term','Plazo de ahorro',<>{span(Math.round(p.years*12))} · {cash(r.monthly)} al mes</>)}
        </>}
        {housing(p.kind)&&!financing&&<button className="btn subtle finance-link" onClick={()=>{
          patch({mode:'down',loan:loanExample,initialReady:false})
          go('price')
        }}><Landmark size={17}/>Simular inicial y crédito</button>}
      </section>
    </div>}
    {review&&financing&&<LoanPanel plan={p} r={r} patch={patch} edit={()=>go('loan')}/>}
    {error&&<p role="alert" className="error">{error}</p>}
    {pos>0&&<div className="wizard-actions">
      <button className="btn ghost" onClick={()=>go(steps[pos-1])}><ArrowLeft size={17}/>Atrás</button>
      {review?<div className="actions">
        {active&&<button className="btn subtle" onClick={()=>save(true)}><Copy size={16}/>Guardar una copia</button>}
        <button className="btn primary" disabled={!canSave} onClick={()=>save()}><Bookmark size={17}/>{active?'Guardar cambios':'Guardar meta'}</button>
      </div>:<button className="btn primary" onClick={()=>go(steps[pos+1])}>{steps[pos+1]==='review'?'Ver resumen':'Siguiente'}<ArrowRight size={17}/></button>}
    </div>}
    {review&&!skip&&<Projection plan={together} r={r} now={now}/>}
    {pos>0&&<footer>Las proyecciones son estimaciones en {p.currency}. <button className="text-button" onClick={help}>Ver cómo se calcula</button></footer>}
  </div>
}
