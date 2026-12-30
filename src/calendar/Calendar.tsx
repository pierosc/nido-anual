import { lazy, Suspense, useEffect, useState } from 'react'
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, MailPlus, MapPin, Plus } from 'lucide-react'
import { formatDay, useToday } from '../routines/Week'
import type { Meal } from '../food/types'
import { servingsText } from '../food/model'
import { planKind, planLabels, type PlanKind, type Routine } from '../routines/model'
import type { Product } from '../routines/careData'
import { dayNames, week } from '../routines/plans'
import { ConnectCalendar, type CalendarAccess } from './Access'
import { useGoogleEvents } from './useGoogleEvents'
import { CalendarAccounts } from './CalendarAccounts'
import { EventEditor } from './EventEditor'
import { eventLimits, newEvent, type CalendarEvent, type GoogleEvent } from './model'
import { calendarGrid, dayItems, moveMonth, timeLabel } from './month'
import '../../app/agenda.css'

const PreviousActivities=lazy(()=>import('../routines/PreviousActivities'))
type Props={
  events:CalendarEvent[], save:(events:CalendarEvent[])=>boolean, warning:boolean,
  meals:Meal[], openFood:(date:string)=>void,
  routines:Routine[], openPlan:(kind:PlanKind,date:string)=>void, access:CalendarAccess,
  products:Product[], saveRoutines:(routines:Routine[])=>boolean,
}
type Edit={item:CalendarEvent|GoogleEvent,editing:boolean,accountKey?:string}
const monthTitle=new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'UTC'})
const dayTitle=new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
const label=(key:string,format:Intl.DateTimeFormat)=>{
  const text=format.format(new Date(key))
  return text[0].toUpperCase()+text.slice(1)
}
const names={nido:'Nido',google:'Google Calendar',food:'Alimentación',...planLabels}
const category=(item:ReturnType<typeof dayItems>[number])=>item.source==='routine'?planKind(item.routine):item.source
const storageError='No hay espacio suficiente para guardar el evento. Acorta la descripción o elimina eventos que ya no necesites.'

export function Calendar({events,save,warning,routines,openPlan,products,saveRoutines,access,meals,openFood}:Props){
  const today=useToday()
  const [selected,select]=useState('')
  const [editing,edit]=useState<Edit>()
  const [connecting,connect]=useState<{key?:string,adding:boolean}>()
  const [error,fail]=useState('')
  const [showFood,setShowFood]=useState(true)
  const [enabled,setEnabled]=useState({exercise:true,care:true,legacy:true})
  const [legacy,openLegacy]=useState<string>()
  const groups=(['exercise','care','legacy'] as const).filter(kind=>routines.some(r=>planKind(r)===kind))
  const shown=routines.filter(r=>enabled[planKind(r)])
  const [confirmation,confirm]=useState('')
  useEffect(()=>{
    if(!confirmation)return
    const timer=window.setTimeout(()=>confirm(''),5000)
    return ()=>clearTimeout(timer)
  },[confirmation])
  const date=selected||today
  const month=date.slice(0,7)
  const {days,from,until}=calendarGrid(date)
  const google=useGoogleEvents(access,from,until)
  const {accounts}=access
  const visible=accounts.filter(a=>a.grant&&a.visible)
  const preferred=visible[0]??accounts[0]
  const active=accounts.find(a=>a.key===editing?.accountKey)
  const accountFor=(item:ReturnType<typeof dayItems>[number])=>item.source==='google'?
    accounts.find(a=>a.key===item.event.accountKey):undefined
  const openConnection=(key?:string)=>{fail('');connect({key,adding:false})}
  const addAccount=()=>{fail('');connect({adding:true})}
  function chooseAccount(key:string){
    fail('')
    edit(current=>current&&!('etag' in current.item)?{...current,accountKey:key}:current)
  }
  const entries=(key:string)=>dayItems(key,events,google.events,shown,showFood?meals:[])
  function openActivity(r:Routine){
    const kind=planKind(r)
    if(kind==='legacy')openLegacy(r.id)
    else openPlan(kind,date)
  }
  const agenda=entries(date)
  const pick=(key:string)=>select(key===today?'':key)
  function close(){
    edit(undefined)
    fail('')
  }
  function create(){
    confirm('')
    edit({item:newEvent(date,preferred?.primary||preferred?.grant?new Date():undefined),editing:false,accountKey:preferred?.key})
  }
  async function change(event:CalendarEvent|null,remote:boolean){
    if(!editing)return
    const {item}=editing
    if(remote){
      if(!active?.grant)return fail('Conecta el correo elegido para continuar.')
      const issue=await google.change(active.key,event,'etag' in item?item:undefined)
      if(issue)return fail(issue)
      const moving=editing.editing&&!('etag' in item)
      if(moving&&!save(events.filter(e=>e.id!==item.id)))
        return fail('Google guardó la cita. No se pudo quitar la copia de Nido. Vuelve a intentar el traslado.')
      const action=!event?'Evento eliminado de ':moving?'Cita movida a ':editing.editing?'Evento actualizado en ':'Cita guardada en '
      confirm(action+active.email+(event&&!active.visible?' · Calendario oculto':''))
    }else{
      if(!editing.editing&&events.length>=eventLimits.events)
        return fail('Tienes '+eventLimits.events+' eventos en Nido. Elimina uno para crear otro.')
      const rest=events.filter(e=>e.id!==item.id)
      if(!save(event?[...rest,event]:rest))return fail(storageError)
    }
    if(event)pick(event.start.slice(0,10))
    close()
  }
  return <div className="agenda">
    <div className="intro">
      <div><h1>Calendario</h1><p>Reúne tus calendarios y reserva tiempo para ti.</p></div>
      <div className="agenda-buttons">
        {accounts.length?<button className="btn outline" onClick={addAccount}><MailPlus size={18}/>Agregar correo</button>:
          <button className="btn outline" onClick={()=>openConnection()}><CalendarDays size={18}/>Conectar Google Calendar</button>}
        <button className="btn primary" onClick={create}><Plus size={19}/>Nuevo evento</button>
      </div>
    </div>
    {warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña se perderán.</p>}
    {access.storageWarning&&<p className="notice" role="alert">No se pudo actualizar la lista de correos recordados en este navegador.</p>}
    {access.mode==='unavailable'&&<p className="notice" role="alert">No se pudieron consultar los calendarios guardados.{' '}
      <button className="text-button" onClick={()=>void access.retry()}>Reintentar</button></p>}
    {!!accounts.length&&<CalendarAccounts access={access} google={google} connect={openConnection}/>}
    {confirmation&&<div className="agenda-confirmation" role="status">{confirmation}</div>}
    <div className="agenda-layout">
      <section className="panel agenda-month">
        <div className="agenda-toolbar">
          <h2 aria-live="polite">{label(date,monthTitle)}</h2>
          <button className="btn subtle" onClick={()=>pick(today)}>Hoy</button>
          <button className="icon-button" aria-label="Mes anterior" disabled={month<=eventLimits.minDate.slice(0,7)} onClick={()=>pick(moveMonth(date,-1))}><ChevronLeft size={19}/></button>
          <button className="icon-button" aria-label="Mes siguiente" disabled={month>=eventLimits.maxDate.slice(0,7)} onClick={()=>pick(moveMonth(date,1))}><ChevronRight size={19}/></button>
        </div>
        <div className="agenda-grid">
          {week.map(d=><span key={d}>{dayNames[d].slice(0,3)}</span>)}
          {days.map(key=>{
            const items=entries(key)
            const count=items.length
            return <button key={key} className={key.startsWith(month)?'':'adjacent'}
              aria-label={label(key,dayTitle)+(count?', '+count+(count===1?' actividad':' actividades'):'')}
              aria-current={key===today?'date':undefined} aria-pressed={key===date}
              disabled={key<eventLimits.minDate||key>eventLimits.maxDate} onClick={()=>pick(key)}>
              <b>{Number(key.slice(8))}</b>
              <span className="agenda-chips">
                {items.slice(0,2).map(item=><span key={item.key} data-agenda={category(item)} data-cal-color={accountFor(item)?.color}
                  title={item.title+(accountFor(item)?' · '+accountFor(item)?.email:'')}>{item.title}</span>)}
                {count>2&&<small>+{count-2}</small>}
              </span>
              <span className="agenda-dots">{items.slice(0,3).map(item=><i key={item.key} data-agenda={category(item)} data-cal-color={accountFor(item)?.color}/>)}</span>
            </button>
          })}
        </div>
        <div className="agenda-legend">
          <span data-agenda="nido">Nido</span>
          {visible.map(a=><span key={a.key} data-agenda="google" data-cal-color={a.color} title={a.email}>
            {visible.length===1?'Google Calendar':a.email}
          </span>)}
          {!!meals.length&&<label data-agenda="food">
            <input type="checkbox" checked={showFood} onChange={e=>setShowFood(e.target.checked)}/>Comidas
          </label>}
          {groups.map(kind=><label key={kind} data-agenda={kind}>
            <input type="checkbox" checked={enabled[kind]} onChange={e=>setEnabled({...enabled,[kind]:e.target.checked})}/>{names[kind]}
          </label>)}
          {groups.includes('legacy')&&<button className="text-button" onClick={()=>openLegacy('')}>Actividades anteriores <ChevronRight size={16}/></button>}
        </div>
      </section>
      <section className="panel agenda-day">
        <div className="agenda-toolbar">
          <h2>{date===today?'Hoy':dayNames[new Date(date).getUTCDay()]}
            <small>{formatDay(date)}</small>
          </h2>
          <button className="icon-button" aria-label="Añadir evento a este día" onClick={create}><Plus size={19}/></button>
        </div>
        {!agenda.length?<div className="agenda-empty">
          <span><CalendarPlus size={29}/></span>
          <h3>{google.reading||access.mode==='loading'||accounts.some(a=>a.renewing)?'Buscando eventos…':'Sin actividades'}</h3>
          <button className="text-button" onClick={create}>Crear evento <ChevronRight size={16}/></button>
        </div>:agenda.map(item=><button key={item.key} data-agenda={category(item)} data-cal-color={accountFor(item)?.color} className="agenda-item"
          aria-label={'Abrir '+item.title} onClick={()=>item.source==='routine'?openActivity(item.routine):item.source==='food'?openFood(date):edit({item:item.event,editing:true,
            accountKey:item.source==='google'?item.event.accountKey:preferred?.key})}>
          <span>
            <small>{timeLabel(item,date)}</small>
            <strong>{item.title}</strong>
            {'event' in item&&item.event.location&&<small className="agenda-place"><MapPin size={13}/>{item.event.location}</small>}
            <small>{accountFor(item)?.email??names[category(item)]}{item.source==='food'&&' · '+servingsText(item.meal.servings)}{item.source==='routine'&&' · '+(item.routine.done[date]?.length??0)+' de '+item.routine.steps.length+(item.routine.kind==='exercise'?' ejercicios':' pasos')}</small>
          </span>
          <ChevronRight size={16}/>
        </button>)}
      </section>
    </div>
    {legacy!==undefined&&<Suspense fallback={<p role="status">Cargando actividades…</p>}>
      <PreviousActivities {...{routines,products,today,date}} initial={legacy} close={()=>openLegacy(undefined)}
        save={saveRoutines} moved={kind=>confirm('Actividad guardada en '+names[kind]+'.')}/>
    </Suspense>}
    {editing&&<EventEditor initial={editing.item} editing={editing.editing} connected={!!active?.grant} busy={google.saving}
      accounts={accounts.map(({key,email,primary,visible,color,provider,grant})=>({key,email,primary,visible,color,provider,connected:!!grant}))}
      accountKey={active?.key} accountEmail={active?.email} chooseAccount={chooseAccount} addAccount={addAccount}
      connect={()=>openConnection(active?.key)} startInGoogle={!!active?.primary}
      restoring={access.mode==='loading'||active?.renewing} retry={active?.retry?()=>void access.renew(active.key):undefined}
      error={error} close={close} save={change} remove={()=>void change(null,'etag' in editing.item)}/>}
    {connecting&&<ConnectCalendar access={access} adding={connecting.adding} target={accounts.find(a=>a.key===connecting.key)}
      close={()=>connect(undefined)} connected={key=>{chooseAccount(key);connect(undefined)}}/>}
  </div>
}
