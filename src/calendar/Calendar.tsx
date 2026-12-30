import { useEffect, useState } from 'react'
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, CircleAlert, CloudCheck, LoaderCircle, MapPin, Plus, RefreshCw, Unplug } from 'lucide-react'
import { formatDay, useToday } from '../routines/Week'
import type { Routine } from '../routines/model'
import { dayNames, week } from '../routines/plans'
import { ConnectCalendar, type CalendarAccess } from './Access'
import { useGoogleEvents } from './useGoogleEvents'
import { EventEditor } from './EventEditor'
import { eventLimits, newEvent, type CalendarEvent, type GoogleEvent } from './model'
import { calendarGrid, dayItems, moveMonth, timeLabel } from './month'
import '../../app/agenda.css'

type Props={
  events:CalendarEvent[], save:(events:CalendarEvent[])=>boolean, warning:boolean,
  routines:Routine[], openRoutines:(date:string)=>void, access:CalendarAccess,
}
type Edit={item:CalendarEvent|GoogleEvent,editing:boolean}
const monthTitle=new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'UTC'})
const dayTitle=new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
const label=(key:string,format:Intl.DateTimeFormat)=>{
  const text=format.format(new Date(key))
  return text[0].toUpperCase()+text.slice(1)
}
const names={nido:'Nido',google:'Google Calendar',routine:'Rutina'}
const storageError='No hay espacio suficiente para guardar el evento. Acorta la descripción o elimina eventos que ya no necesites.'

export function Calendar({events,save,warning,routines,openRoutines,access}:Props){
  const today=useToday()
  const [selected,select]=useState('')
  const [editing,edit]=useState<Edit>()
  const [connecting,connect]=useState(false)
  const [error,fail]=useState('')
  const [showRoutines,show]=useState(true)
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
  const connected=!!access.grant
  const accountEmail=access.identity?.email
  const openConnection=()=>{fail('');connect(true)}
  const entries=(key:string)=>dayItems(key,events,google.events,showRoutines?routines:[])
  const agenda=entries(date)
  const pick=(key:string)=>select(key===today?'':key)
  function close(){
    edit(undefined)
    fail('')
  }
  function create(){
    confirm('')
    edit({item:newEvent(date,accountEmail||connected?new Date():undefined),editing:false})
  }
  async function change(event:CalendarEvent|null,remote:boolean){
    if(!editing)return
    const {item}=editing
    if(remote){
      const issue=await google.change(event,'etag' in item?item:undefined)
      if(issue)return fail(issue)
      const moving=editing.editing&&!('etag' in item)
      if(moving&&!save(events.filter(e=>e.id!==item.id)))
        return fail('Google guardó la cita. No se pudo quitar la copia de Nido. Vuelve a intentar el traslado.')
      confirm(!event?'Evento eliminado de Google Calendar.':moving?'Cita movida a Google Calendar.':
        editing.editing?'Evento actualizado en Google Calendar.':'Cita guardada en tu calendario de Google.')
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
      <div><h1>Calendario</h1><p>{accountEmail?'Reserva tiempo para ti y consulta tu agenda diaria.':'Organiza tus eventos y consulta la agenda de cada día.'}</p></div>
      <div className="agenda-buttons">
        {!connected&&<button className="btn outline" onClick={openConnection}><CalendarDays size={18}/>Conectar Google Calendar</button>}
        <button className="btn primary" onClick={create}><Plus size={19}/>Nuevo evento</button>
      </div>
    </div>
    {warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña se perderán.</p>}
    {!connected&&accountEmail&&<div className="agenda-profile">
      <CalendarDays size={21}/>
      <div><strong>Tu calendario de Google</strong><bdi>{accountEmail}</bdi></div>
      <p>Conéctalo para crear citas privadas sin invitados.</p>
    </div>}
    {connected&&<div className="agenda-sync">
      <CloudCheck size={20}/>
      <div><strong>Google Calendar</strong>{accountEmail&&<bdi>{accountEmail}</bdi>}</div>
      <span role="status">{google.reading?'Sincronizando…':google.error?'Sin actualizar':google.updated?
        'Actualizado a las '+new Date(google.updated).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'}):'Conectado'}</span>
      <button className="icon-button" title="Sincronizar" aria-label="Sincronizar Google Calendar"
        disabled={google.reading||google.saving} onClick={()=>void google.refresh()}>
        {google.reading?<LoaderCircle size={18} className="spin"/>:<RefreshCw size={17}/>}
      </button>
      <button className="icon-button" aria-label="Desconectar Google Calendar" title="Desconectar" onClick={access.disconnect}>
        <Unplug size={17}/>
      </button>
    </div>}
    {connected&&confirmation&&<div className="agenda-confirmation" role="status">{confirmation}</div>}
    {(google.error||access.expired)&&<div className="agenda-error" role="alert">
      <CircleAlert size={17}/>{access.expired?'La conexión venció. Vuelve a conectar Google Calendar para ver tus eventos.':google.error}
    </div>}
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
                {items.slice(0,2).map(item=><span key={item.key} data-agenda={item.source} title={item.title}>{item.title}</span>)}
                {count>2&&<small>+{count-2}</small>}
              </span>
              <span className="agenda-dots">{items.slice(0,3).map(item=><i key={item.key} data-agenda={item.source}/>)}</span>
            </button>
          })}
        </div>
        <div className="agenda-legend">
          <span data-agenda="nido">Nido</span>
          {connected&&<span data-agenda="google">Google Calendar</span>}
          {!!routines.length&&<label data-agenda="routine">
            <input type="checkbox" checked={showRoutines} onChange={e=>show(e.target.checked)}/>Rutinas
          </label>}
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
          <h3>{google.reading?'Buscando eventos…':'Sin actividades'}</h3>
          <button className="text-button" onClick={create}>Crear evento <ChevronRight size={16}/></button>
        </div>:agenda.map(item=><button key={item.key} data-agenda={item.source} className="agenda-item"
          aria-label={'Abrir '+item.title} onClick={()=>item.source==='routine'?openRoutines(date):edit({item:item.event,editing:true})}>
          <span>
            <small>{timeLabel(item,date)}</small>
            <strong>{item.title}</strong>
            {item.source!=='routine'&&item.event.location&&<small className="agenda-place"><MapPin size={13}/>{item.event.location}</small>}
            <small>{names[item.source]}{item.source==='routine'&&' · '+(item.routine.done[date]?.length??0)+' de '+item.routine.steps.length+' pasos'}</small>
          </span>
          <ChevronRight size={16}/>
        </button>)}
      </section>
    </div>
    {editing&&<EventEditor initial={editing.item} editing={editing.editing} connected={connected} busy={google.saving}
      accountEmail={accountEmail} connect={openConnection} startInGoogle={!!accountEmail}
      error={error} close={close} save={change} remove={()=>void change(null,'etag' in editing.item)}/>}
    {connecting&&<ConnectCalendar key={access.owner} close={()=>connect(false)} access={access}/>}
  </div>
}
