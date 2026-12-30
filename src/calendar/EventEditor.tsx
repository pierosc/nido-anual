import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, Check, ExternalLink, House, LoaderCircle, LockKeyhole, Trash2, X } from 'lucide-react'
import { eventLimits, localMinute, validateEvent, type CalendarEvent, type GoogleEvent } from './model'
import { shiftDay } from '../routines/model'
import '../../app/event-editor.css'

type Props={
  initial:CalendarEvent|GoogleEvent
  editing:boolean
  connected:boolean
  accountEmail?:string
  connect:()=>void
  startInGoogle?:boolean
  busy:boolean
  error:string
  close:()=>void
  save:(value:CalendarEvent,google:boolean)=>void
  remove:()=>void
}

function fields(event:CalendarEvent){
  return {
    title:event.title,location:event.location,description:event.description,allDay:event.allDay,
    startDate:event.start.slice(0,10),endDate:event.end.slice(0,10),
    startTime:event.start.slice(11)||'09:00',endTime:event.end.slice(11)||'10:00',
  }
}

function values(draft:ReturnType<typeof fields>){
  return {
    start:draft.startDate+(draft.allDay?'':'T'+draft.startTime),
    end:draft.endDate+(draft.allDay?'':'T'+draft.endTime),
  }
}

function copyLink(event:CalendarEvent){
  const stamp=(value:string)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  const url=new URL('https://calendar.google.com/calendar/r/eventedit')
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const dates=event.allDay?(event.start+'/'+shiftDay(event.end,1)).replaceAll('-',''):
    stamp(event.start)+'/'+stamp(event.end)
  url.search=new URLSearchParams({action:'TEMPLATE',text:event.title,dates,stz:zone,etz:zone}).toString()
  if(event.description)url.searchParams.set('details',event.description)
  if(event.location)url.searchParams.set('location',event.location)
  return url.href
}

function dateLabel(value:string){
  const [day,time]=value.split('T')
  return day.split('-').reverse().join('/')+(time?' · '+time:'')
}

// Las fechas sin hora se calculan como días de calendario, sin desplazamientos de zona.
function reschedule(draft:ReturnType<typeof fields>,change:{startDate:string}|{startTime:string}){
  const next={...draft,...change}
  const {start,end}=values(draft)
  const updated=Date.parse(values(next).start)
  if(!Number.isFinite(updated))return next
  const duration=Date.parse(end)-Date.parse(start)
  const fallback=draft.allDay?0:3600000
  const finish=new Date(updated+(duration>0?duration:fallback))
  if(draft.allDay)return {...next,endDate:finish.toISOString().slice(0,10)}
  const [endDate,endTime]=localMinute(finish).split('T')
  return {...next,endDate,endTime}
}

export function EventEditor({initial,editing,connected,accountEmail,connect,startInGoogle,busy,error,close,save,remove}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useId()
  const remote='etag' in initial?initial:undefined
  const [google,choose]=useState(editing?!!remote:connected||!!startInGoogle)
  const [draft,setDraft]=useState(()=>fields(initial))
  const [message,fail]=useState('')
  const [confirm,ask]=useState(false)
  const moving=editing&&!remote&&google
  const canCopy=editing&&!google&&!connected&&!busy&&JSON.stringify(draft)===JSON.stringify(fields(initial))
  const locked=google&&(!connected||remote?.readOnly)
  const action=moving?'Mover a Google Calendar':editing?'Guardar cambios':'Guardar evento'
  const title=confirm?'¿Eliminar este evento?':!editing?'Nuevo evento':remote?.readOnly?'Detalles del evento':'Editar evento'
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  function dismiss(){
    if(busy)return
    if(confirm)ask(false)
    else close()
  }
  function patch(changes:Partial<typeof draft>){
    setDraft({...draft,...changes})
    fail('')
  }
  function submit(e:FormEvent){
    e.preventDefault()
    if(busy||locked||confirm)return
    const event={
      id:initial.id,title:draft.title.trim(),description:draft.description,location:draft.location.trim(),
      allDay:draft.allDay,...values(draft),
    }
    const problem=validateEvent(event)
    if(problem)return fail(problem)
    save(event,google)
  }
  const link=remote?.htmlLink&&<a href={remote.htmlLink} target="_blank" rel="noreferrer">
    Abrir en Google Calendar <ExternalLink size={14}/>
  </a>
  const disconnected=google&&!connected
  return <dialog ref={dialog} className="event-editor" aria-labelledby={heading} aria-busy={busy}
    onCancel={e=>{e.preventDefault();dismiss()}}
    onClick={e=>{if(e.target===dialog.current)dismiss()}}>
    <div className="modal-inner">
      <div className="modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="icon-button" type="button" aria-label="Cerrar" disabled={busy} onClick={dismiss}><X size={21}/></button>
      </div>
      {confirm?<div className="event-confirm">
        <p>Se eliminará «{initial.title}» de {google?'tu calendario principal de Google y de la vista de Nido':'tu calendario de Nido'}.</p>
        {(disconnected||error)&&<p className="event-problem" role="alert">{disconnected?'Se perdió la conexión con Google Calendar.':error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={dismiss}>Cancelar</button>
          <button type="button" className="btn danger" disabled={busy||locked} onClick={remove}>{busy?'Eliminando…':'Eliminar'}</button>
        </div>
      </div>:<form onSubmit={submit}>
        {remote?<div className="event-origin">
          <CalendarDays size={17}/>Google Calendar{link}
        </div>:<div className="event-calendar">
          <div className="event-destination" role="group" aria-label="Guardar en">
            <button type="button" aria-pressed={google} disabled={busy} onClick={()=>choose(true)}>
              <CalendarDays size={17}/>Google Calendar
            </button>
            <button type="button" aria-pressed={!google} disabled={busy} onClick={()=>choose(false)}><House size={17}/>Nido</button>
          </div>
          {google?<div className="event-google">
            <div role="status">
              <strong><LockKeyhole size={15}/>Calendario principal {accountEmail&&<bdi>{accountEmail}</bdi>}</strong>
              <p>Cita privada sin invitados. Google marcará ese horario como ocupado y usará tus recordatorios predeterminados.</p>
            </div>
            {disconnected&&<button type="button" className="btn outline" disabled={busy} onClick={connect}>
              Conectar Google Calendar <ArrowRight size={16}/>
            </button>}
          </div>:<small>{editing?'Elige Google Calendar para mover esta cita.':'Se guardará solo en Nido.'}</small>}
        </div>}
        {remote&&disconnected&&<p className="event-problem" role="alert">Se perdió la conexión con Google Calendar. Vuelve a conectarte para guardar en Google.</p>}
        {remote?.readOnly?<div className="event-details">
          <h3>{initial.title||'Sin título'}</h3>
          <p>{[initial.start,initial.end].filter((v,i)=>!i||v!==initial.start).map(dateLabel).join(' – ')}{initial.allDay&&' · Todo el día'}</p>
          {initial.location&&<p>{initial.location}</p>}
          {initial.description&&<p>{initial.description}</p>}
          <small>{remote.recurring?'Este evento se repite. ':''}Puedes gestionarlo desde Google Calendar.</small>
          <div className="actions"><button type="button" className="btn primary" onClick={dismiss}>Listo</button></div>
        </div>:<>
          <fieldset disabled={busy||!!remote&&disconnected}>
            <label>Título
              <input className="control" required maxLength={eventLimits.title} value={draft.title}
                placeholder="Ej. Cena con amigos" onChange={e=>patch({title:e.target.value})}/>
            </label>
            <div className="event-timing">
              <label><input type="checkbox" checked={draft.allDay} onChange={e=>patch({allDay:e.target.checked})}/>Todo el día</label>
              {!draft.allDay&&<small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>}
            </div>
            <div className="event-dates">
              <label>Fecha de inicio
                <input type="date" required min={eventLimits.minDate} max={eventLimits.maxDate} className="control" value={draft.startDate}
                  onChange={e=>patch(reschedule(draft,{startDate:e.target.value}))}/>
              </label>
              {!draft.allDay&&<label>Hora de inicio
                <input type="time" required className="control" value={draft.startTime}
                  onChange={e=>patch(reschedule(draft,{startTime:e.target.value}))}/>
              </label>}
              <label>Fecha de fin
                <input type="date" required min={draft.startDate||eventLimits.minDate} max={eventLimits.maxDate} className="control"
                  value={draft.endDate} onChange={e=>patch({endDate:e.target.value})}/>
              </label>
              {!draft.allDay&&<label>Hora de fin
                <input type="time" required className="control" value={draft.endTime} onChange={e=>patch({endTime:e.target.value})}/>
              </label>}
            </div>
            <label>Lugar <small>(opcional)</small>
              <input aria-label="Lugar" className="control" maxLength={eventLimits.location} value={draft.location}
                placeholder="Dirección o enlace" onChange={e=>patch({location:e.target.value})}/>
            </label>
            <label>Descripción <small>(opcional)</small>
              <textarea aria-label="Descripción" rows={3} maxLength={eventLimits.description} value={draft.description}
                placeholder="Añade detalles del evento" onChange={e=>patch({description:e.target.value})}/>
            </label>
          </fieldset>
          {canCopy&&<div className="event-copy">
            <a href={copyLink(initial)} target="_blank" rel="noreferrer">
              Crear copia en Google Calendar <ExternalLink size={14}/>
            </a>
            <small>Copia sin sincronización</small>
          </div>}
          {moving&&<p className="event-transfer">
            Tendrás una sola cita en Google Calendar. Nido eliminará la cita local cuando Google confirme que se guardó.
          </p>}
          {(message||error)&&<p className="event-problem" role="alert">{message||error}</p>}
          <div className="actions">
            {editing&&!moving&&<button className="icon-button event-remove" type="button" aria-label="Eliminar evento"
              disabled={busy||locked} title="Eliminar evento" onClick={()=>ask(true)}><Trash2 size={18}/></button>}
            <button type="button" className="btn ghost" disabled={busy} onClick={dismiss}>Cancelar</button>
            <button className="btn primary" disabled={busy||locked}>
              {busy?<LoaderCircle className="spin" size={17}/>:<Check size={17}/>}
              {busy?'Guardando…':action}
            </button>
          </div>
        </>}
      </form>}
    </div>
  </dialog>
}
