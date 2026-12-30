import { useState } from 'react'
import {
  ArrowRight, BookHeart, CalendarCheck, CalendarDays, ChartNoAxesCombined, Check, CircleCheck,
  Clock3, Copy, LayoutGrid, PackageOpen, Pencil, Plus
} from 'lucide-react'
import { Dialog } from '../controls'
import { RoutineReminder } from '../CalendarReminder'
import type { Saved } from '../model'
import { canSaveCare, canSaveRoutines } from '../storage'
import type { BudgetState } from '../useBook'
import { CareJournal, Products } from './Care'
import { emptyCare, productStatus, type Care, type Product } from './careData'
import { RoutineEditor } from './Editor'
import { Library, PlanIcon, Starters } from './PlanLibrary'
import { TrainingHistory, TrainingSteps } from './Training'
import {
  dailyPlan, nextDate, planLabels, routineLimits, toggleStep, unlinkProducts, updateRoutine,
  weekday, type PlanKind, type Routine
} from './model'
import { dayNames, frequency, newRoutine, type Template } from './plans'
import { formatDay, useToday, Week } from './Week'
import '../../app/planner.css'

type Props={dirty:boolean,markDirty:(dirty:boolean)=>void,kind:PlanKind,book:BudgetState,plans:Saved[],signedIn:boolean,initialDate?:string}
const tabs=[
  ['agenda','Agenda',CalendarDays],['library','Plantillas',LayoutGrid],['history','Progreso',ChartNoAxesCombined],
  ['products','Productos',PackageOpen],['diary','Diario',BookHeart]
] as const
type Tab=typeof tabs[number][0]
const noSpace='No hay espacio para guardar este cambio. Acorta las notas o elimina datos que ya no necesites.'
const quantity=(n:number,exercise:boolean)=>n+(exercise?n===1?' ejercicio':' ejercicios':n===1?' paso':' pasos')

function CareSteps({plan,date,today,products,save}:{
  plan:Routine,date:string,today:string,products:Product[],save:(value:Routine)=>boolean
}){
  return <div className="routine-steps">
    {plan.steps.map((step,i)=>{
      const product=products.find(p=>p.id===step.productId)
      const status=product&&productStatus(product,today)
      return <label key={step.id}>
        <input type="checkbox" aria-label={step.name} checked={!!plan.done[date]?.includes(step.id)}
          disabled={date>today} onChange={()=>save(toggleStep(plan,date,step.id))}/>
        <span><Check size={14} strokeWidth={3}/></span>
        <span className="care-task">
          <strong>{i+1}. {step.name}</strong>
          {product&&<small>{product.name}{product.brand?' · '+product.brand:''}{status&&<b>{status}</b>}</small>}
          {step.note&&<small>{step.note}</small>}
        </span>
      </label>
    })}
  </div>
}
type AgendaProps={
  kind:PlanKind,routines:Routine[],date:string,today:string,care:Care,limit:boolean,
  edit:(r:Routine)=>void,save:(r:Routine)=>boolean,pick:(date:string)=>void,show:(tab:Tab)=>void
}

function Agenda({kind,routines,date,today,care,limit,edit,save,pick,show}:AgendaProps){
  const {list,count,done}=dailyPlan(routines,date)
  const future=date>today
  const exercise=kind==='exercise'
  const flagged=care.products.filter(p=>productStatus(p,today))
  const title=(date===today?'Hoy':dayNames[weekday(date)])+', '+formatDay(date)
  const openNext=(r:Routine)=>{
    pick(nextDate(r,today))
    window.scrollTo({top:0})
  }
  function duplicate(r:Routine){
    edit({...r,id:crypto.randomUUID(),name:(r.name+' (copia)').slice(0,routineLimits.name),start:date,
      steps:r.steps.map(s=>({...s,id:crypto.randomUUID()})),training:undefined,done:{}})
  }
  return <div className="routine-agenda">
    <section>
      <div className="routine-day">
        <h2>{title}</h2>
        {!!count&&!future&&<div role="status" className={done===count?'routine-finished':''}>
          <span><i style={{width:100*done/count+'%'}}/></span>
          {done===count?'Todo listo':done+' de '+quantity(count,exercise)}
        </div>}
      </div>
      {future&&!!count&&<p className="routine-hint">Podrás marcar tu avance cuando llegue este día.</p>}
      {!list.length&&<div className="panel routine-empty">
        <CalendarCheck size={30}/>
        <h3>{exercise?'Día sin entrenamientos':'No hay cuidados programados'}</h3>
        <p>Elige otra fecha o agrega un plan para el {dayNames[weekday(date)].toLowerCase()}.</p>
        <button className="text-button" onClick={()=>show('library')}>Ver plantillas <ArrowRight size={16}/></button>
      </div>}
      {list.map(r=>{
        const marked=r.done[date]?.length??0
        return <article className="panel routine-checklist" key={r.id}>
          <div className="routine-info">
            <PlanIcon plan={r}/>
            <div>
              <h3>{r.name}</h3>
              <small><Clock3 size={14}/>{r.time||'Sin hora fija'}{r.focus&&' · '+r.focus} · {marked}/{r.steps.length}</small>
            </div>
            {marked===r.steps.length&&<CircleCheck className="routine-finished" size={21} aria-label="Plan completado"/>}
            <button className="icon-button" aria-label={'Editar '+r.name} onClick={()=>edit(r)}><Pencil size={17}/></button>
          </div>
          {exercise?<TrainingSteps key={date} routine={r} date={date} future={future} save={save}/>:
            <CareSteps plan={r} date={date} today={today} products={care.products} save={save}/>}
        </article>
      })}
    </section>
    <aside className="plan-side">
      <section className="panel routine-list">
        <h2>{exercise?'Mis entrenamientos':'Mis cuidados'} <span>{routines.length}</span></h2>
        {routines.map(r=><div key={r.id} className="routine-info">
          <button aria-label={'Ver próxima fecha de '+r.name} title="Ver próxima fecha" onClick={()=>openNext(r)}>
            <span><b>{r.name}</b><small>{frequency(r.days)}{r.time&&' · '+r.time}</small></span>
          </button>
          <RoutineReminder routine={r}/>
          <button className="icon-button" aria-label={'Duplicar '+r.name} title="Duplicar plan" disabled={limit} onClick={()=>duplicate(r)}>
            <Copy size={16}/>
          </button>
          <button className="icon-button" aria-label={'Configurar '+r.name} title="Editar plan" onClick={()=>edit(r)}>
            <Pencil size={16}/>
          </button>
        </div>)}
      </section>
      {exercise?<button className="panel plan-shortcut" onClick={()=>show('history')}>
        <ChartNoAxesCombined size={22}/><span><strong>Mi progreso</strong><small>Revisa tus series y sesiones anteriores</small></span><ArrowRight size={17}/>
      </button>:<>
        <button className="panel plan-shortcut" onClick={()=>show('products')}>
          <PackageOpen size={22}/><span><strong>Mis productos</strong>
            <small>{flagged.length?'Revisar · '+flagged.map(p=>p.name).slice(0,3).join(', '):
              care.products.length?'Ver existencias y vencimientos':'Agrega tus productos para vincularlos a cada paso'}</small>
          </span><ArrowRight size={17}/>
        </button>
        {!future&&<button className="panel plan-shortcut" onClick={()=>show('diary')}>
          <BookHeart size={22}/><span><strong>Diario del {formatDay(date)}</strong>
            <small>{care.journal[date]?'Revisar mi anotación':'Anotar cómo me sentí'}</small></span><ArrowRight size={17}/>
        </button>}
      </>}
    </aside>
  </div>
}

export default function Planner({kind,book,plans,signedIn,initialDate,dirty,markDirty}:Props) {
  const today=useToday()
  const [selected,select]=useState(initialDate===today?'':initialDate??'')
  const [tab,setTab]=useState<Tab>('agenda')
  const [editor,open]=useState<Routine>()
  const [pending,ask]=useState<Tab>()
  const [error,fail]=useState('')
  const all=book.record.routines??[]
  const routines=all.filter(r=>r.kind===kind)
  const care=book.record.care??emptyCare()
  const date=selected||today
  const exercise=kind==='exercise'
  const label=planLabels[kind]
  const limit=all.length>=routineLimits.routines
  function pick(key:string){select(key===today?'':key)}
  function show(next:Tab){
    if(next==='diary')select(date>today?today:date)
    else if(tab==='diary'&&date===today)select('')
    fail('')
    setTab(next)
    window.scrollTo({top:0})
  }
  function edit(plan?:Routine){fail('');open(plan)}
  function persist(next:Routine[]) {
    if(signedIn&&!canSaveRoutines(book.record,plans,next)){
      fail(noSpace)
      return false
    }
    fail('')
    book.saveRoutines(next)
    return true
  }
  function saveCare(value:Care){
    const linked=unlinkProducts(all,value)
    if(signedIn&&!canSaveCare(book.record,plans,value,linked))return false
    book.saveCare(value,linked)
    return true
  }
  function save(plan:Routine){
    const previous=routines.find(r=>r.id===plan.id)
    if(!previous&&limit)return fail('Alcanzaste el límite de planes.')
    const next=previous?all.map(r=>r===previous?updateRoutine(r,plan):r):[...all,plan]
    if(!persist(next))return
    pick(nextDate(plan,date))
    show('agenda')
    edit()
  }
  const choose=(template:Template)=>edit(newRoutine(date,kind,template))
  return <div className="routines" data-routine={kind}>
    <div className="intro">
      <div><h1>{label}</h1><p>{exercise?'Organiza tus sesiones y sigue tu progreso serie a serie.':
        'Planifica tus cuidados y lleva un diario de cómo te sientes.'}</p></div>
      {(tab==='agenda'||tab==='library')&&<div className="routine-actions">
        <button className="btn primary" disabled={limit} onClick={()=>edit(newRoutine(date,kind))}>
          <Plus size={18}/>{exercise?'Nuevo entrenamiento':'Nuevo cuidado'}
        </button>
      </div>}
    </div>
    <nav className="plan-tabs" aria-label={'Secciones de '+label.toLowerCase()}>
      {tabs.filter(([key])=>exercise?key!=='products'&&key!=='diary':key!=='history').map(([key,name,Icon])=>
        <button key={key} aria-current={tab===key?'page':undefined} onClick={()=>{if(key!==tab)dirty?ask(key):show(key)}}>
          <Icon size={19}/>{name}
        </button>)}
    </nav>
    {limit&&<p className="notice">Ya tienes {routineLimits.routines} planes y actividades. Elimina uno para crear otro.</p>}
    {book.warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña, se perderán.</p>}
    {error&&!editor&&<p className="notice" role="alert">{error}</p>}
    {tab==='agenda'&&<>
      <Week {...{routines,date,today,pick,label}}/>
      {routines.length?<Agenda {...{kind,routines,date,today,care,limit,edit,pick,show}}
        save={plan=>persist(all.map(r=>r.id===plan.id?plan:r))}/>:
        <Starters {...{kind,choose,limit}} showAll={()=>show('library')}/>}
    </>}
    {tab==='library'&&<Library {...{kind,choose,limit}}/>}
    {tab==='history'&&<TrainingHistory routines={routines} today={today} pick={key=>{pick(key);show('agenda')}}/>}
    {tab==='products'&&<Products {...{care,routines,today}} save={saveCare}/>}
    {tab==='diary'&&<CareJournal {...{care,today,date,markDirty}} pick={select} save={saveCare}/>}
    {pending&&<Dialog title="Cambios sin guardar" close={()=>ask(undefined)}>
      <p>Si sales del diario, perderás los cambios de esta entrada.</p>
      <div className="actions">
        <button className="btn ghost" onClick={()=>ask(undefined)}>Seguir editando</button>
        <button className="btn danger" onClick={()=>{markDirty(false);show(pending);ask(undefined)}}>Descartar cambios</button>
      </div>
    </Dialog>}
    {editor&&<RoutineEditor initial={editor} editing={routines.some(r=>r.id===editor.id)}
      close={()=>edit()} products={care.products} save={save} error={error}
      remove={()=>{if(persist(all.filter(r=>r.id!==editor.id)))edit()}}/>}
  </div>
}
