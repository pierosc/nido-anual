import { useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Check, Plus, Trash2, X } from 'lucide-react'
import { Dialog } from '../controls'
import { routineLimits, type Routine, type RoutineKind } from './model'
import { dayNames, icons, newStep, week } from './plans'

type Props = {
  initial: Routine
  editing: boolean
  close: () => void
  save: (value:Routine) => void
  remove: () => void
  error: string
}

export function RoutineEditor({initial,editing,close,save,remove,error}:Props) {
  const [draft,setDraft]=useState(initial)
  const [confirm,ask]=useState(false)
  const [message,fail]=useState('')
  const fields=useRef<HTMLDivElement>(null)
  const {days,steps}=draft
  function patch(changes:Partial<Routine>) {
    setDraft({...draft,...changes})
    fail('')
  }
  function toggle(day:number) {
    patch({days:days.includes(day)?days.filter(d=>d!==day):[...days,day]})
  }
  function move(index:number,offset:number) {
    const next=steps.slice()
    const [step]=next.splice(index,1)
    next.splice(index+offset,0,step)
    patch({steps:next})
  }
  function addStep() {
    if(steps.length>=routineLimits.steps)return
    patch({steps:[...steps,newStep()]})
    requestAnimationFrame(()=>fields.current?.querySelector<HTMLInputElement>(':scope > div:last-child input')?.focus())
  }
  function submit(event:FormEvent) {
    event.preventDefault()
    const name=draft.name.trim()
    if(!name)return fail('Escribe un nombre para la rutina.')
    if(!days.length)return fail('Elige al menos un día de la semana.')
    const rows=steps.map(step=>({...step,name:step.name.trim()}))
    const empty=rows.findIndex(step=>!step.name)
    if(empty>=0) {
      fields.current?.querySelectorAll('input')[empty]?.focus()
      return fail('Escribe el paso '+(empty+1)+(steps.length>1?' o quítalo de la lista.':'.'))
    }
    save({...draft,name,steps:rows})
  }
  if(confirm)return <Dialog key="remove" title="¿Eliminar esta rutina?" close={()=>ask(false)}>
    <p>Se eliminará «{initial.name}» junto con sus pasos y el progreso de todas las fechas. No se puede deshacer.</p>
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={remove}>Eliminar</button>
    </div>
  </Dialog>
  return <Dialog title={editing?'Editar rutina':'Nueva rutina'} close={close}>
    <form className="routine-form" onSubmit={submit}>
      <label>Nombre de la rutina
        <input className="control" required maxLength={routineLimits.name} value={draft.name}
          placeholder="Ej. Caminata por el parque" onChange={e=>patch({name:e.target.value})}/>
      </label>
      <div className="routine-icons" role="group" aria-label="Ícono de la rutina">
        {(Object.keys(icons) as RoutineKind[]).map(kind=>{
          const [Icon,label]=icons[kind]
          return <button type="button" data-routine={kind} key={kind} title={label} aria-label={label}
            aria-pressed={draft.kind===kind} onClick={()=>patch({kind})}><Icon size={20}/></button>
        })}
      </div>
      <div>
        <div className="routine-label">Repetir cada semana
          <button type="button" className="text-button" onClick={()=>patch({days:days.length===7?[]:week})}>
            {days.length===7?'Quitar selección':'Todos los días'}
          </button>
        </div>
        <div className="routine-repeat" role="group" aria-label="Días de la semana">
          {week.map(day=><button type="button" key={day} aria-pressed={days.includes(day)} aria-label={dayNames[day]}
            onClick={()=>toggle(day)}>{dayNames[day].slice(0,3)}</button>)}
        </div>
      </div>
      <div className="routine-when">
        <label>Empieza el
          <input type="date" required min="1000-01-01" max="9998-12-31" className="control" value={draft.start}
            onChange={e=>patch({start:e.target.value})}/>
        </label>
        <label>Hora <small>(opcional)</small>
          <input type="time" className="control" value={draft.time} onChange={e=>patch({time:e.target.value})}/>
        </label>
      </div>
      <div>
        <div className="routine-label">Pasos <small>{steps.length} de {routineLimits.steps}</small></div>
        <div className="routine-rows" ref={fields}>
          {steps.map((step,i)=><div key={step.id}>
            <span>{i+1}</span>
            <input className="control" maxLength={routineLimits.step} aria-label={'Paso '+(i+1)}
              placeholder={i?'Siguiente paso':'Ej. Caminar 20 minutos'} value={step.name}
              onKeyDown={e=>{
                if(e.key==='Enter'&&!e.nativeEvent.isComposing){
                  e.preventDefault()
                  if(i+1<steps.length)fields.current?.querySelectorAll('input')[i+1]?.focus()
                  else if(step.name.trim())addStep()
                }
              }}
              onChange={e=>patch({steps:steps.map(s=>s.id===step.id?{...s,name:e.target.value}:s)})}/>
            {steps.length>1&&<>
              <button type="button" aria-label={'Subir paso '+(i+1)} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button>
              <button type="button" aria-label={'Bajar paso '+(i+1)} disabled={i===steps.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button>
              <button type="button" aria-label={'Quitar paso '+(i+1)}
                onClick={()=>patch({steps:steps.filter(s=>s.id!==step.id)})}><X size={17}/></button>
            </>}
          </div>)}
        </div>
        {steps.length<routineLimits.steps&&<button className="text-button routine-add" type="button" onClick={addStep}>
          <Plus size={16}/>Añadir paso
        </button>}
      </div>
      {editing&&<small>Los cambios se aplican a todas las fechas. Si quitas un paso, se borrarán sus marcas.</small>}
      {(message||error)&&<small className="routine-error" role="alert">{message||error}</small>}
      <div className="actions">
        {editing&&<button className="icon-button routine-remove" type="button" aria-label="Eliminar rutina"
          title="Eliminar rutina" onClick={()=>ask(true)}><Trash2 size={18}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary"><Check size={17}/>{editing?'Guardar cambios':'Guardar rutina'}</button>
      </div>
    </form>
  </Dialog>
}
