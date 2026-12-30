import { useState } from 'react'
import { Check, ChevronLeft, Pencil } from 'lucide-react'
import { Dialog } from '../controls'
import { RoutineReminder } from '../CalendarReminder'
import { RoutineEditor } from './Editor'
import { formatDay } from './Week'
import { planKind, scheduled, toggleStep, updateRoutine, type PlanKind, type Routine } from './model'
import type { Product } from './careData'
import { frequency, icons } from './plans'

type Props={
  routines:Routine[],products:Product[],initial:string,today:string,date:string,
  close:()=>void,save:(value:Routine[])=>boolean,moved:(kind:PlanKind)=>void
}

export default function PreviousActivities({routines,products,initial,today,date,close,save,moved}:Props){
  const [selected,pick]=useState(initial)
  const [editing,edit]=useState(false)
  const [error,fail]=useState('')
  const activities=routines.filter(r=>planKind(r)==='legacy')
  const current=activities.find(r=>r.id===selected)
  function persist(next:Routine[]){
    const ok=save(next)
    fail(ok?'':'No hay espacio suficiente en tu cuenta. Elimina datos que ya no necesites.')
    return ok
  }
  if(editing&&current)return <RoutineEditor initial={current} legacy products={products} editing error={error}
    close={()=>{edit(false);fail('')}}
    save={next=>{
      if(!persist(routines.map(r=>r===current?updateRoutine(current,next):r)))return
      const kind=planKind(next)
      if(kind!=='legacy'){moved(kind);close()}
      else edit(false)
    }}
    remove={()=>{if(persist(routines.filter(r=>r!==current)))close()}}/>
  return <Dialog title={current?.name??'Actividades anteriores'} close={close}>
    {current?<div className="past-activity">
      {!initial&&<button className="text-button" onClick={()=>pick('')}><ChevronLeft size={16}/>Volver a la lista</button>}
      <p>{frequency(current.days)}{current.time?' · '+current.time:''} · Desde el {formatDay(current.start)} de {current.start.slice(0,4)}</p>
      <h3>{formatDay(date)}</h3>
      {!scheduled(current,date)&&<p>Esta actividad no está programada para ese día.</p>}
      <div className="routine-steps">{current.steps.map(step=><label key={step.id}>
        <input type="checkbox" checked={!!current.done[date]?.includes(step.id)}
          disabled={date>today||!scheduled(current,date)}
          onChange={()=>persist(routines.map(r=>r===current?toggleStep(r,date,step.id):r))}/>
        <span><Check size={14}/></span>{step.name}
      </label>)}</div>
      <div className="actions">
        <RoutineReminder routine={current}/>
        <button className="btn primary" onClick={()=>edit(true)}><Pencil size={16}/>Editar actividad</button>
      </div>
    </div>:<>
      <p>Conservas aquí tus actividades de otras categorías. Abre una para ver sus pasos o moverla a Ejercicios o Cuidado corporal desde «Editar actividad».</p>
      <div className="routine-list">{activities.map(r=>{
        const [Icon]=icons[r.kind]
        return <div className="routine-info" key={r.id}>
          <button onClick={()=>pick(r.id)}>
            <span className="routine-icon" data-routine={r.kind}><Icon size={20}/></span>
            <span><b>{r.name}</b><small>{frequency(r.days)}{r.time?' · '+r.time:''}</small></span>
          </button>
        </div>
      })}</div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </Dialog>
}
