import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Activity, Check, ChevronLeft, ChevronRight, CircleCheck, Dumbbell, ListPlus, Pause, Pencil, Play, Plus, RotateCcw, Timer, Trash2, X } from 'lucide-react'
import { Dialog } from '../controls'
import { scheduled, shiftDay, toggleStep, type PlanStep, type Routine } from './model'
import { exerciseHistory, maxSets, readResult, recorded, results, saveSets, target, totals, type Result } from './exerciseLog'
import '../../app/training.css'

type StepsProps={routine:Routine,date:string,future:boolean,save:(r:Routine)=>boolean}
type HistoryProps={routines:Routine[],today:string,pick:(date:string)=>void}
const dayFormat=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const dayTitle=(date:string)=>dayFormat.format(new Date(date))
const time=(seconds:number)=>[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')

// El plazo absoluto evita acumular retrasos al cambiar de pestaña.
function useRest(seconds:number){
  const [duration,change]=useState(String(seconds))
  const [end,until]=useState(0)
  const [left,show]=useState<number>()
  const valid=/^\d+$/.test(duration)&&+duration>0&&+duration<=3600
  useEffect(()=>{
    if(!end)return
    const tick=()=>{
      const n=Math.max(0,Math.ceil((end-Date.now())/1000))
      show(n)
      if(!n)until(0)
    }
    const timer=window.setInterval(tick,250)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[end])
  function start(n=Number(duration)){
    if(!valid)return
    show(n)
    until(Date.now()+n*1000)
  }
  function reset(){until(0);show(undefined)}
  const timer=<div className="training-clock">
    {left===undefined?<label>Descanso
      <input className="control" inputMode="numeric" aria-label="Segundos de descanso" value={duration} maxLength={4}
        onChange={e=>change(e.target.value)} onFocus={e=>e.target.select()}/>s
    </label>:<div><span role="status">{left===0?'¡Listo!':'Descanso'}</span><b role="timer">{time(left)}</b></div>}
    {end>0?<button type="button" className="icon-button" aria-label="Pausar descanso" onClick={()=>until(0)}><Pause size={17}/></button>:
      <button type="button" className="icon-button" aria-label={left?'Continuar descanso':'Iniciar descanso'} disabled={!valid}
        onClick={()=>start(left||undefined)}><Play size={17}/></button>}
    {left!==undefined&&<>
      <button type="button" className="icon-button" aria-label="Reiniciar descanso" onClick={()=>start()}><RotateCcw size={17}/></button>
      <button type="button" className="icon-button" aria-label="Cambiar duración del descanso" onClick={reset}><Pencil size={15}/></button>
    </>}
    {!valid&&<small role="alert">Indica de 1 a 3600 segundos.</small>}
  </div>
  return {timer,start,reset,active:left!==undefined}
}

const rowOf=(set:Result)=>({reps:String(set.reps??''),kg:String(set.kg??''),minutes:String(set.minutes??'')})
const fields=[['reps','Repeticiones','Rep.'],['kg','Peso en kg','Kg'],['minutes','Minutos','Min']] as const
function numberOf(raw:string){
  const value=raw.trim().replace(',','.')
  if(!value)return undefined
  return /^\d*\.?\d+$/.test(value)?Number(value):NaN
}
type EntryProps={
  exercise:PlanStep,sets:Result[],date:string,checked:boolean,close:()=>void,
  submit:(sets:Result[],complete:boolean)=>boolean,clock:ReturnType<typeof useRest>
}

function Editor({exercise,sets,date,checked,close,submit,clock}:EntryProps){
  const [rows,setRows]=useState(()=>sets.length?sets.map(rowOf):[rowOf(exercise)])
  const [complete,mark]=useState<boolean|undefined>(sets.length||checked?checked:undefined)
  const [error,fail]=useState('')
  const [confirm,ask]=useState(false)
  const grid=useRef<HTMLDivElement>(null)
  const goal=target(exercise)
  const completed=complete??rows.length>=(exercise.sets??1)
  function append(){
    setRows([...rows,{...rows[rows.length-1]}])
    requestAnimationFrame(()=>grid.current?.querySelector<HTMLInputElement>(':scope > div:last-child input')?.focus())
  }
  function send(next:Result[],done:boolean){
    if(submit(next,done))close()
    else fail('No se pudo guardar. Revisa el espacio disponible en tu cuenta.')
  }
  function save(event:FormEvent){
    event.preventDefault()
    const next:Result[]=[]
    for(const [i,row] of rows.entries()){
      const result=readResult({reps:numberOf(row.reps),kg:numberOf(row.kg),minutes:numberOf(row.minutes)})
      if(!result){
        grid.current?.children[i]?.scrollIntoView({block:'nearest'})
        return fail('Revisa la serie '+(i+1)+'. Indica de 1 a 9999 repeticiones o de 0.01 a 1440 minutos. El peso es opcional y admite de 0 a 2000 kg. Usa hasta dos decimales en peso y tiempo.')
      }
      next.push(result)
    }
    send(next,completed)
  }
  if(confirm)return <Dialog key="delete" title="¿Eliminar las series?" close={()=>ask(false)}>
    <p>Se borrarán los resultados de «{exercise.name}» del {dayTitle(date)}. La casilla de completado conservará su estado.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={()=>send([],checked)}>Eliminar</button>
    </div>
  </Dialog>
  return <Dialog title={sets.length?'Editar series':'Registrar series'} close={close}>
    <form className="training-form" onSubmit={save} onChange={()=>fail('')}>
      <div><strong>{exercise.name}</strong><small>{dayTitle(date)}{goal&&' · Objetivo de '+goal}</small></div>
      {clock.timer}
      <div>
        <div className="training-grid" aria-hidden="true"><span>#</span>{fields.map(([id,,label])=><span key={id}>{label}</span>)}</div>
        <div ref={grid}>
          {rows.map((row,i)=><div key={i} className="training-grid">
            <b>{i+1}</b>
            {fields.map(([id,name])=><input key={id} aria-label={name+' de la serie '+(i+1)} inputMode={id==='reps'?'numeric':'decimal'}
              className="control" value={row[id]} placeholder="–" maxLength={7}
              onFocus={e=>e.target.select()} onChange={e=>setRows(rows.map((r,j)=>j!==i?r:{...r,[id]:e.target.value}))}/>)}
            <button type="button" className="icon-button" aria-label={'Quitar serie '+(i+1)} disabled={rows.length===1}
              onClick={()=>setRows(rows.filter((_,j)=>i!==j))}><X size={17}/></button>
          </div>)}
        </div>
        <div className="training-append">
          {rows.length<maxSets&&<button className="text-button" type="button" onClick={append}><Plus size={16}/>Añadir serie</button>}
          {rows.length===1&&(exercise.sets??1)>1&&<button className="text-button" type="button"
            onClick={()=>setRows(Array.from({length:exercise.sets!},()=>({...rows[0]})))}>Repetir hasta {exercise.sets}</button>}
        </div>
      </div>
      <label className="training-complete">
        <input type="checkbox" checked={completed} onChange={e=>mark(e.target.checked)}/>Ejercicio completado
      </label>
      {error&&<small role="alert">{error}</small>}
      <div className="actions">
        {!!sets.length&&<button className="icon-button" type="button" aria-label="Eliminar series" onClick={()=>{fail('');ask(true)}}><Trash2 size={17}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary"><Check size={17}/>Guardar series</button>
      </div>
    </form>
  </Dialog>
}

function Exercise({routine,date,future,save,exercise}:StepsProps&{exercise:PlanStep}){
  const [editing,edit]=useState(false)
  const [resting,rest]=useState(false)
  const clock=useRest(exercise.rest||60)
  const goal=target(exercise)
  const {id,name,note}=exercise
  const checked=!!routine.done[date]?.includes(id)
  const sets=recorded(routine,date,id)
  return <div className="training-exercise">
    <div className="training-line">
      <label>
        <input aria-label={name} checked={checked} type="checkbox" disabled={future} onChange={()=>save(toggleStep(routine,date,id))}/>
        <span><strong>{name}</strong>{goal&&<small>{goal}</small>}{note&&<small>{note}</small>}</span>
      </label>
      {!future&&<div>
        <button className="icon-button" aria-label={'Descanso de '+name} title="Descanso" aria-expanded={resting}
          onClick={()=>{if(resting)clock.reset();else clock.start();rest(!resting)}}><Timer size={18}/></button>
        <button className="btn subtle" aria-label={(sets.length?'Editar series de ':'Registrar series de ')+name}
          onClick={()=>edit(true)}>{sets.length?<Pencil size={15}/>:<ListPlus size={17}/>}Series</button>
      </div>}
    </div>
    {!!sets.length&&<button className="training-record" disabled={future} onClick={()=>edit(true)}>
      {checked?<CircleCheck size={15}/>:<Activity size={15}/>}
      <span>{!checked&&'Parcial · '}{sets.length===1?'1 serie':sets.length+' series'} · {results(sets)}</span>
    </button>}
    {resting&&!future&&!editing&&clock.timer}
    {editing&&!future&&<Editor exercise={exercise} date={date} checked={checked} clock={clock} sets={sets}
      close={()=>{rest(clock.active);edit(false)}} submit={(next,done)=>save(saveSets(routine,date,id,next,done))}/>}
  </div>
}

export function TrainingSteps(props:StepsProps){
  return <div className="training-steps">
    {props.routine.steps.map(step=><Exercise key={JSON.stringify([props.date,step.id,step.rest])} {...props} exercise={step}/>)}
  </div>
}

const metrics=[['complete','Ejercicios completados'],['series','Series'],['reps','Repeticiones'],['kg','Peso máximo (kg)'],['minutes','Minutos']] as const
type Metric=typeof metrics[number][0]
const weekday=new Intl.DateTimeFormat('es-PE',{weekday:'short',timeZone:'UTC'})

export function TrainingHistory({routines,today,pick}:HistoryProps){
  const [exercise,filter]=useState('')
  const [metric,measure]=useState<Metric>('complete')
  const [offset,move]=useState(0)
  const [limit,more]=useState(8)
  const rows=exerciseHistory(routines,today)
  const options=[...new Set(rows.map(row=>row.exercise.name))].sort((a,b)=>a.localeCompare(b,'es'))
  const selected=rows.filter(row=>!exercise||exercise===row.exercise.name)
  const dates=[...new Set(selected.map(row=>row.date))]
  const summary=totals(selected)
  const days=Array.from({length:7},(_,i)=>shiftDay(today,i-6-offset))
  const bars=days.map(key=>totals(selected.filter(row=>row.date===key))[metric])
  const peak=Math.max(...bars,1)
  if(!rows.length)return <section className="panel training-empty">
    <span className="tile"><Activity size={23}/></span>
    <h2>Tu primer entrenamiento</h2>
    <p>Marca un ejercicio o registra tus series en el día que entrenaste. Aquí podrás comparar repeticiones, peso y tiempo.</p>
    <button className="btn subtle" onClick={()=>pick(today)}>Ver hoy <ChevronRight size={16}/></button>
  </section>
  return <div className="training-history">
    <section className="panel">
      <div className="training-head">
        <h2><span className="tile"><Dumbbell size={20}/></span>Tu historial</h2>
        <select aria-label="Filtrar por ejercicio" className="control" value={exercise}
          onChange={e=>{filter(e.target.value);more(8);move(0)}}>
          <option value="">Todos los ejercicios</option>
          {options.map(name=><option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="training-totals">
        <div>{dates.length===1?'Día activo':'Días activos'}<strong>{dates.length}</strong></div>
        <div>Series<strong>{summary.series}</strong></div>
        <div>Repeticiones<strong>{summary.reps}</strong></div>
        <div>Peso máx.<strong>{summary.kg} kg</strong></div>
        <div>Tiempo<strong>{summary.minutes} min</strong></div>
      </div>
      <div className="training-head">
        <select className="control" aria-label="Medida del gráfico" value={metric} onChange={e=>measure(e.target.value as Metric)}>
          {metrics.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <div className="training-range">
          <button className="icon-button" aria-label="Siete días anteriores" onClick={()=>move(offset+7)}
            disabled={days[0]<=dates[dates.length-1]}><ChevronLeft size={18}/></button>
          <span>{dayTitle(days[0])} – {dayTitle(days[6])}</span>
          <button className="icon-button" aria-label="Siete días siguientes" disabled={!offset} onClick={()=>move(offset-7)}><ChevronRight size={18}/></button>
        </div>
      </div>
      <div className="training-bars">
        {days.map((date,i)=><div key={date} data-today={date===today}>
          <strong>{bars[i]}</strong>
          <div><i style={{height:100*bars[i]/peak+'%'}}/></div>
          <span>{weekday.format(new Date(date))} <b>{Number(date.slice(8))}</b></span>
        </div>)}
      </div>
      <p>Las marcas rápidas cuentan como ejercicios completados. Los demás valores salen de las series registradas.</p>
    </section>
    <section className="panel training-entries">
      <h2>Registro por fecha</h2>
      {dates.slice(0,limit).map(date=>{
        const day=selected.filter(row=>row.date===date)
        return <div key={date}>
          {day.some(row=>scheduled(row.routine,date))?<button className="text-button" onClick={()=>pick(date)}>{dayTitle(date)} <ChevronRight size={16}/></button>:
            <strong>{dayTitle(date)}</strong>}
          {day.map(({exercise,routine,sets,complete})=><div className="training-entry" key={JSON.stringify([routine.id,exercise.id])}>
            {complete?<CircleCheck size={17} aria-label="Completado"/>:<Activity size={17} aria-label="Parcial"/>}
            <div><strong>{exercise.name}</strong><small>{routine.name}{!complete&&' · Parcial'}</small></div>
            <span>{sets.length?results(sets):'Completado'}</span>
          </div>)}
        </div>
      })}
      {dates.length>limit&&<button className="text-button" onClick={()=>more(limit+8)}>Ver fechas anteriores</button>}
    </section>
  </div>
}
