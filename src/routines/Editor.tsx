import { useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Check, Moon, Plus, Sun, Trash2, X } from 'lucide-react'
import { Dialog } from '../controls'
import type { Product } from './careData'
import { routineLimits, type Routine } from './model'
import { careFocus, dayNames, exerciseFocus, newStep, week } from './plans'
import '../../app/routines.css'
import '../../app/plan-editor.css'

type Props = {
  initial:Routine
  editing:boolean
  close:()=>void
  save:(value:Routine)=>void
  remove:()=>void
  error:string
  products?:Product[]
  legacy?:boolean
}

const metrics=[
  ['sets','Series','Series',1,30],
  ['reps','Reps.','Repeticiones',1,9999],
  ['kg','Peso (kg)','Peso en kg',0,2000],
  ['minutes','Minutos','Minutos',1,1440],
  ['rest','Descanso (s)','Descanso en segundos',0,3600]
] as const
type Metric=typeof metrics[number][0]
type Step=Routine['steps'][number]
// Al escribir un peso conserva la coma decimal y permite vaciar el campo.
type Row=Omit<Step,Metric>&Partial<Record<Metric,string|number>>
type Draft=Omit<Routine,'steps'>&{steps:Row[]}

function Targets({row,index,update}:{row:Row,index:number,update:(change:Partial<Row>)=>void}){
  return <div className="plan-targets">
    {metrics.map(([key,label,full])=><label key={key}>{label}
      <input className="control" name={key+index} aria-label={full+' '+(index+1)}
        inputMode={key==='kg'?'decimal':'numeric'} value={row[key]??''} placeholder="—"
        onChange={e=>update({[key]:e.target.value})}/>
    </label>)}
  </div>
}

export function RoutineEditor({initial,editing,close,save,remove,error,products=[],legacy=false}:Props) {
  const [draft,setDraft]=useState<Draft>(initial)
  const [confirm,ask]=useState(false)
  const [message,fail]=useState('')
  const form=useRef<HTMLFormElement>(null)
  const {days,steps,kind}=draft
  const exercise=kind==='exercise',care=kind==='care'
  const noun=exercise?'entrenamiento':care?'cuidado':'actividad'
  const stepName=exercise?'Ejercicio':'Paso'
  const focusOptions=exercise?exerciseFocus:careFocus
  const title=legacy?'Editar actividad':(editing?'Editar ':'Nuevo ')+noun
  function patch(changes:Partial<Draft>) {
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
  function focus(field:string) {
    const target=form.current?.elements.namedItem(field)
    if(target instanceof HTMLElement)target.focus()
  }
  function addStep() {
    if(steps.length>=routineLimits.steps)return
    patch({steps:[...steps,newStep()]})
    requestAnimationFrame(()=>focus('step'+steps.length))
  }
  function invalid(field:string,text:string){
    fail(text)
    focus(field)
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name=draft.name.trim()
    if(!name)return invalid('name','Escribe un nombre.')
    if(!days.length)return invalid('day1','Elige al menos un día de la semana.')
    const rows:Step[]=[]
    for(const [i,row] of steps.entries()){
      const step:Step={id:row.id,name:row.name.trim()}
      if(!step.name)return invalid('step'+i,'Completa el '+stepName.toLowerCase()+' '+(i+1)+(steps.length>1?' o quítalo.':'.'))
      if(row.note?.trim())step.note=row.note.trim()
      if(care&&row.productId)step.productId=row.productId
      if(exercise)for(const [key,label,,min,max] of metrics){
        const raw=String(row[key]??'').trim().replace(',','.')
        if(!raw)continue
        const valid=key==='kg'?/^(?:\d+|\d*\.\d{1,2})$/.test(raw):/^\d+$/.test(raw)
        const value=Number(raw)
        if(!valid||value<min||value>max){
          const rule=key==='kg'?'un peso de 0 a 2000 kg con hasta dos decimales':'un número entero entre '+min+' y '+max
          return invalid(key+i,'Ejercicio '+(i+1)+' · '+label+'. Ingresa '+rule+' o deja el campo vacío.')
        }
        step[key]=value
      }
      rows.push(step)
    }
    save({...draft,name,steps:rows})
  }
  if(confirm)return <Dialog key="remove" title={legacy?'¿Eliminar esta actividad?':'¿Eliminar este '+noun+'?'} close={()=>ask(false)}>
    <p>Se eliminará «{initial.name}» junto con el progreso de todas las fechas. No se puede deshacer.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={remove}>Eliminar</button>
    </div>
  </Dialog>
  return <Dialog title={title} close={close}>
    <form className="routine-form plan-editor" ref={form} onSubmit={submit} data-routine={kind}>
      {legacy&&<label>Sección
        <select className="control" aria-label="Sección" value={kind} onChange={e=>patch({kind:e.target.value as Routine['kind'],focus:undefined})}>
          <option value={initial.kind}>Otras actividades</option>
          <option value="exercise">Ejercicios</option>
          <option value="care">Cuidado corporal</option>
        </select>
      </label>}
      <div className="plan-basics">
        <label>{exercise?'Nombre del entrenamiento':care?'Nombre del cuidado':'Nombre de la actividad'}
          <input className="control" name="name" required maxLength={routineLimits.name} value={draft.name}
            placeholder={exercise?'Ej. Tren superior':care?'Ej. Rostro de noche':'Nombre de la actividad'}
            onChange={e=>patch({name:e.target.value})}/>
        </label>
        {(exercise||care)&&<label>{exercise?'Tipo de entrenamiento':'Zona'}
          <select className="control" aria-label={exercise?'Tipo de entrenamiento':'Zona'} value={draft.focus??''}
            onChange={e=>patch({focus:e.target.value||undefined})}>
            <option value="">Sin especificar</option>
            {focusOptions.map(option=><option key={option}>{option}</option>)}
          </select>
        </label>}
      </div>
      <div>
        <div className="routine-label">Repetir cada semana
          <button type="button" className="text-button" onClick={()=>patch({days:days.length===7?[]:[...week]})}>
            {days.length===7?'Quitar selección':'Todos los días'}
          </button>
        </div>
        <div className="routine-repeat" role="group" aria-label="Días de la semana">
          {week.map(day=><button type="button" key={day} aria-pressed={days.includes(day)} aria-label={dayNames[day]}
            name={'day'+day} onClick={()=>toggle(day)}>{dayNames[day].slice(0,3)}</button>)}
        </div>
      </div>
      <div className="routine-when">
        <label>Empieza el
          <input type="date" required min="1000-01-01" max="9998-12-31" className="control" value={draft.start}
            onChange={e=>patch({start:e.target.value})}/>
        </label>
        <label>Hora <small>(opcional)</small>
          <input type="time" aria-label="Hora" className="control" value={draft.time} onChange={e=>patch({time:e.target.value})}/>
        </label>
        {care&&<div className="plan-moment">
          <button type="button" aria-pressed={draft.time==='07:00'} onClick={()=>patch({time:'07:00'})}><Sun size={15}/>Mañana</button>
          <button type="button" aria-pressed={draft.time==='21:00'} onClick={()=>patch({time:'21:00'})}><Moon size={15}/>Noche</button>
        </div>}
      </div>
      <div>
        <div className="routine-label">{stepName+'s'} <small>{steps.length} de {routineLimits.steps}</small></div>
        {exercise&&<small className="plan-hint">Completa solo las metas que uses en cada ejercicio.</small>}
        {care&&!products.length&&<small className="plan-hint">Guarda tus productos en «Productos» para vincularlos a cada paso.</small>}
        <div className="plan-rows">
          {steps.map((step,i)=>{
            const label=stepName+' '+(i+1)
            const update=(change:Partial<Row>)=>patch({steps:steps.map(s=>s===step?{...s,...change}:s)})
            return <div className="plan-step" key={step.id} role="group" aria-label={'Datos de '+label.toLowerCase()}>
              <div className="plan-step-head">
                <b>{i+1}</b>
                <input className="control" maxLength={routineLimits.step} aria-label={label} name={'step'+i}
                  placeholder={exercise?'Ej. Sentadillas':care?'Ej. Aplicar crema':'Nombre del paso'} value={step.name}
                  onKeyDown={e=>{
                    if(e.key==='Enter'&&!e.nativeEvent.isComposing){
                      e.preventDefault()
                      if(i+1<steps.length)focus('step'+(i+1))
                      else if(step.name.trim())addStep()
                    }
                  }}
                  onChange={e=>update({name:e.target.value})}/>
                {steps.length>1&&<div className="plan-step-tools">
                  <button type="button" aria-label={'Subir '+label.toLowerCase()} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button>
                  <button type="button" aria-label={'Bajar '+label.toLowerCase()} disabled={i===steps.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button>
                  <button type="button" aria-label={'Quitar '+label.toLowerCase()}
                    onClick={()=>patch({steps:steps.filter(s=>s!==step)})}><X size={17}/></button>
                </div>}
              </div>
              {exercise&&<Targets row={step} index={i} update={update}/>}
              {(exercise||care)&&<div className="plan-detail">
                {care&&products.length>0&&<label>Producto
                  <select className="control" aria-label={'Producto '+(i+1)} value={step.productId??''}
                    onChange={e=>update({productId:e.target.value})}>
                    <option value="">Sin producto</option>
                    {products.map(p=><option key={p.id} value={p.id}>{p.name}{p.brand&&' · '+p.brand}</option>)}
                  </select>
                </label>}
                <label>Nota <small>(opcional)</small>
                  <input className="control" aria-label={'Nota '+(i+1)} maxLength={240} value={step.note??''}
                    placeholder={exercise?'Ej. Con mancuernas':'Ej. Después de la ducha'} onChange={e=>update({note:e.target.value})}/>
                </label>
              </div>}
            </div>
          })}
        </div>
        {steps.length<routineLimits.steps&&<button className="text-button routine-add" type="button" onClick={addStep}>
          <Plus size={16}/>Añadir {stepName.toLowerCase()}
        </button>}
      </div>
      {editing&&<small>Los cambios se aplican a todas las fechas. Si quitas un {stepName.toLowerCase()}, se borrará su progreso.</small>}
      <div className="plan-footer">
        {(message||error)&&<small className="routine-error" role="alert">{message||error}</small>}
        <div className="actions">
          {editing&&<button className="icon-button routine-remove" type="button" aria-label={'Eliminar '+(legacy?'actividad':noun)}
            title={'Eliminar '+(legacy?'actividad':noun)} onClick={()=>ask(true)}><Trash2 size={18}/></button>}
          <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
          <button className="btn primary"><Check size={17}/>{editing?'Guardar cambios':'Guardar '+noun}</button>
        </div>
      </div>
    </form>
  </Dialog>
}
