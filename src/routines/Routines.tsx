import { useState } from 'react'
import { CalendarCheck, Check, ChevronRight, CircleCheck, Clock3, LayoutGrid, Pencil, Plus } from 'lucide-react'
import { RoutineReminder } from '../CalendarReminder'
import { Dialog } from '../controls'
import type { Saved } from '../model'
import { canSaveRoutines } from '../storage'
import type { BudgetState } from '../useBook'
import { RoutineEditor } from './Editor'
import { dailyPlan, nextDate, routineLimits, toggleStep, updateRoutine, weekday, type Routine } from './model'
import { dayNames, frequency, icons, newRoutine, templates, type Template } from './plans'
import { RoutineArt } from './RoutineArt'
import { formatDay, useToday, Week } from './Week'
import '../../app/routines.css'

type Props={book:BudgetState,plans:Saved[],signedIn:boolean,initialDate?:string}

function Templates({choose}:{choose:(t:Template)=>void}) {
  return <div className="routine-templates">
    {templates.map(t=><button key={t.kind} onClick={()=>choose(t)} aria-label={'Usar plantilla de '+t.name.toLowerCase()}>
      <RoutineArt kind={t.kind}/>
      <span>
        <strong>{t.name}</strong>
        <small>{frequency(t.days)} · {t.time}</small>
        <ChevronRight size={19}/>
      </span>
    </button>)}
  </div>
}

function RoutineIcon({routine}:{routine:Routine}) {
  const [Icon]=icons[routine.kind]
  return <span className="routine-icon" data-routine={routine.kind}><Icon size={21}/></span>
}

type ChecklistProps={routine:Routine,date:string,future:boolean,toggle:(id:string)=>void,edit:()=>void}
function Checklist({routine,date,future,toggle,edit}:ChecklistProps) {
  const {name,time,steps}=routine
  const done=routine.done[date]??[]
  const complete=done.length===steps.length
  return <article className="panel routine-checklist">
    <div className="routine-info">
      <RoutineIcon routine={routine}/>
      <div>
        <h3>{name}</h3>
        <small><Clock3 size={14}/>{time||'Sin hora fija'} · {done.length} de {steps.length} {steps.length===1?'paso':'pasos'}</small>
      </div>
      {complete&&<CircleCheck className="routine-finished" size={21} aria-label="Rutina completada"/>}
      <button className="icon-button" aria-label={'Editar '+name} title="Editar rutina" onClick={edit}><Pencil size={17}/></button>
    </div>
    <div className="routine-steps">
      {steps.map(step=><label key={step.id}>
        <input type="checkbox" checked={done.includes(step.id)} disabled={future} onChange={()=>toggle(step.id)}/>
        <span><Check size={14} strokeWidth={3}/></span>{step.name}
      </label>)}
    </div>
  </article>
}

function Agenda({routines,date,today,edit,toggle,pick}:{
  routines:Routine[],date:string,today:string,edit:(r:Routine)=>void,
  toggle:(r:Routine,id:string)=>void,pick:(date:string)=>void
}) {
  const {list,count,done}=dailyPlan(routines,date)
  const future=date>today
  const title=(date===today?'Hoy':dayNames[weekday(date)])+', '+formatDay(date)
  return <div className="routine-agenda">
    <section>
      <div className="routine-day">
        <h2>{title}</h2>
        {!!count&&!future&&<div role="status" className={done===count?'routine-finished':''}>
          <span><i style={{width:100*done/count+'%'}}/></span>
          {done===count?'Todo listo':done+' de '+count+(count===1?' paso':' pasos')}
        </div>}
      </div>
      {future&&!!count&&<p className="routine-hint">Podrás marcar los pasos cuando llegue este día.</p>}
      {!list.length&&<div className="panel routine-empty">
        <CalendarCheck size={30}/>
        <h3>No hay rutinas para este día</h3>
        <p>Elige otra fecha o crea una rutina para el {dayNames[weekday(date)].toLowerCase()}.</p>
      </div>}
      {list.map(r=><Checklist key={r.id} routine={r} date={date} future={future}
        toggle={id=>toggle(r,id)} edit={()=>edit(r)}/>)}
    </section>
    <section className="panel routine-list">
      <h2>Mis rutinas <span>{routines.length}</span></h2>
      {routines.map(r=><div key={r.id} className="routine-info">
        <button aria-label={'Ver próxima fecha de '+r.name} title="Ver próxima fecha" onClick={()=>{
          pick(nextDate(r,today))
          window.scrollTo({top:0})
        }}>
          <RoutineIcon routine={r}/>
          <span><b>{r.name}</b><small>{frequency(r.days)}{r.time&&' · '+r.time}</small></span>
        </button>
        <RoutineReminder routine={r}/>
        <button className="icon-button" aria-label={'Configurar '+r.name} title="Editar rutina" onClick={()=>edit(r)}>
          <Pencil size={16}/>
        </button>
      </div>)}
    </section>
  </div>
}

export function Routines({book,plans,signedIn,initialDate}:Props) {
  const today=useToday()
  const [selected,select]=useState(initialDate===today?'':initialDate??'')
  const [editor,open]=useState<Routine|'templates'|null>(null)
  const [error,fail]=useState('')
  const routines=book.record.routines??[]
  const date=selected||today
  const limit=routines.length>=routineLimits.routines
  const pick=(key:string)=>select(key===today?'':key)
  function show(next:typeof editor) {
    fail('')
    open(next)
  }
  function persist(next:Routine[]) {
    if(signedIn&&!canSaveRoutines(book.record,plans,next)) {
      fail('Tu cuenta está cerca del límite de espacio. Acorta los pasos o elimina alguna rutina para seguir guardando.')
      return false
    }
    fail('')
    book.saveRoutines(next)
    return true
  }
  function save(routine:Routine) {
    const previous=routines.find(r=>r.id===routine.id)
    const next=previous?routines.map(r=>r===previous?updateRoutine(r,routine):r):[...routines,routine]
    if(!persist(next))return
    pick(nextDate(routine,date))
    window.scrollTo({top:0})
    show(null)
  }
  function choose(template:Template) {
    show(newRoutine(date,template))
  }
  return <div className="routines">
    <div className="intro">
      <div><h1>Rutinas</h1><p>Planifica tu semana y marca cada paso al terminarlo.</p></div>
      <div className="routine-actions">
        {!!routines.length&&<button className="btn outline" aria-label="Plantillas" title="Plantillas" disabled={limit} onClick={()=>show('templates')}><LayoutGrid size={17}/>Plantillas</button>}
        <button className="btn primary" disabled={limit} onClick={()=>show(newRoutine(date))}><Plus size={19}/>Nueva rutina</button>
      </div>
    </div>
    {limit&&<p className="notice">Tienes {routineLimits.routines} rutinas. Elimina una para crear otra.</p>}
    {book.warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña, se perderán.</p>}
    {error&&!editor&&<p className="notice" role="alert">{error}</p>}
    <Week {...{routines,date,today,pick}}/>
    {routines.length?<Agenda {...{routines,date,today,pick}} edit={show} toggle={(routine,id)=>{
      if(date<=today)persist(routines.map(r=>r===routine?toggleStep(r,date,id):r))
    }}/>:<section className="routine-starters">
      <h2>Empieza con una plantilla</h2>
      <p>Personaliza los días, la hora y los pasos de cada rutina.</p>
      <Templates choose={choose}/>
    </section>}
    {editor==='templates'?<Dialog title="Elige una plantilla" close={()=>show(null)}>
      <Templates choose={choose}/>
    </Dialog>:editor&&<RoutineEditor initial={editor} editing={routines.some(r=>r.id===editor.id)}
      close={()=>show(null)} save={save} error={error}
      remove={()=>{if(persist(routines.filter(r=>r.id!==editor.id)))show(null)}}/>}
  </div>
}
