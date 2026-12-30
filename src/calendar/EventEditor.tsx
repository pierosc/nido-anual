import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Bell, CalendarDays, Check, ChevronDown, ExternalLink, House, LoaderCircle, LockKeyhole, Plus, Trash2, X } from 'lucide-react'
import { currentReminder, eventLimits, localMinute, validateEvent, type CalendarEvent, type GoogleDraft, type GoogleEvent, type GoogleReminder } from './model'
import { leadLabel, leadTimes, preferredReminder } from './notifications'
import { shiftDay } from '../routines/model'
import '../../app/event-editor.css'

type CalendarAccount={
  key:string
  email:string
  primary:boolean
  visible:boolean
  color:number
  provider:'google'
  connected:boolean
}
type Props={
  initial:CalendarEvent|GoogleEvent
  editing:boolean
  connected:boolean
  accounts:CalendarAccount[]
  accountKey?:string
  accountEmail?:string
  chooseAccount:(key:string)=>void
  addAccount:()=>void
  connect:()=>void
  restoring?:boolean
  retry?:()=>void
  startInGoogle?:boolean
  busy:boolean
  error:string
  close:()=>void
  save:(value:GoogleDraft,google:boolean)=>void
  remove:()=>void
}

function reminderLabel(choice:GoogleReminder|'keep'){
  if(choice==='default')return 'Usar el de Google'
  if(choice==='none')return 'Sin avisos'
  if(choice==='keep')return 'Conservar avisos actuales'
  return leadLabel(choice)
}

function reminderSummary(event:GoogleEvent){
  const choice=currentReminder(event)
  if(choice!=='keep')return reminderLabel(choice)
  return event.reminderOverrides?.map(r=>(r.method==='email'?'Correo':'Notificación')+' '+leadLabel(r.minutes).toLowerCase())
    .join(' · ')||'Avisos personalizados en Google Calendar'
}

function accountLabel(account:CalendarAccount){
  return [account.email,account.primary&&'Principal',!account.visible&&'Oculta',!account.connected&&'Sin conexión']
    .filter(Boolean).join(' · ')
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

export function EventEditor({initial,editing,connected,accounts,accountKey,accountEmail,chooseAccount,addAccount,
  connect,restoring,retry,startInGoogle,busy,error,close,save,remove}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useId()
  const reminderHelp=useId()
  const remote='etag' in initial?initial:undefined
  const [google,choose]=useState(editing?!!remote:connected||!!startInGoogle)
  const original=currentReminder(remote)
  const [reminder,selectReminder]=useState<GoogleReminder|'keep'>(()=>remote?original:preferredReminder())
  const [replace,allowReplace]=useState(false)
  const replacing=original==='keep'&&reminder!=='keep'
  const [draft,setDraft]=useState(()=>fields(initial))
  const [message,fail]=useState('')
  const [confirm,ask]=useState(false)
  const calendars=accounts.filter(a=>a.provider==='google')
  const selected=calendars.find(a=>accountKey?a.key===accountKey:a.email===accountEmail)
  const email=selected?.email||accountEmail
  const moving=editing&&!remote&&google
  const canCopy=editing&&!google&&!connected&&!busy&&JSON.stringify(draft)===JSON.stringify(fields(initial))
  const locked=google&&(!connected||remote?.readOnly||(!remote&&calendars.length>0&&!selected))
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
    if(busy||locked||confirm||(replacing&&!replace))return
    const event:GoogleDraft={
      id:initial.id,title:draft.title.trim(),description:draft.description,location:draft.location.trim(),
      allDay:draft.allDay,...values(draft),
    }
    const problem=validateEvent(event)
    if(problem)return fail(problem)
    if(google&&reminder!=='keep'&&reminder!==original)event.googleReminder=reminder
    save(event,google)
  }
  const link=remote?.htmlLink&&<a href={remote.htmlLink} target="_blank" rel="noreferrer">
    Abrir en Google Calendar <ExternalLink size={14}/>
  </a>
  const disconnected=google&&!connected
  const connectButton=!disconnected?null:restoring?<p role="status">Restaurando conexión…</p>:
    retry?<button type="button" className="btn outline" disabled={busy} onClick={retry}>Reintentar</button>:
    <button type="button" className="btn outline" disabled={busy} onClick={connect}>
    Conectar Google Calendar <ArrowRight size={16}/>
  </button>
  return <dialog ref={dialog} className="event-editor" aria-labelledby={heading} aria-busy={busy}
    onCancel={e=>{e.preventDefault();dismiss()}}
    onClick={e=>{if(e.target===dialog.current)dismiss()}}>
    <div className="modal-inner">
      <div className="modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="icon-button" type="button" aria-label="Cerrar" disabled={busy} onClick={dismiss}><X size={21}/></button>
      </div>
      {remote&&<div className="event-origin" data-cal-color={selected?.color}>
        <CalendarDays size={17}/>
        <div>Google Calendar{email&&<bdi>{email}</bdi>}</div>
        {!confirm&&link}
        {disconnected&&<div className="event-reconnect">
          {!restoring&&<p className="event-problem" role="alert">{retry?'No se pudo renovar la conexión.':'Vuelve a conectar esta cuenta para continuar.'}</p>}
          {connectButton}
        </div>}
      </div>}
      {confirm?<div className="event-confirm">
        <p>Se eliminará «{initial.title}» de {google?(email||'Google Calendar')+' y de la vista de Nido':'tu calendario de Nido'}.</p>
        {error&&!disconnected&&<p className="event-problem" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={dismiss}>Cancelar</button>
          <button type="button" className="btn danger" disabled={busy||locked} onClick={remove}>{busy?'Eliminando…':'Eliminar'}</button>
        </div>
      </div>:<form onSubmit={submit}>
        {!remote&&<div className="event-calendar">
          <div className="event-destination" role="group" aria-label="Guardar en">
            <button type="button" aria-pressed={google} disabled={busy} onClick={()=>choose(true)}>
              <CalendarDays size={17}/>Google Calendar
            </button>
            <button type="button" aria-pressed={!google} disabled={busy} onClick={()=>choose(false)}><House size={17}/>Nido</button>
          </div>
          {google?<div className="event-google" data-cal-color={selected?.color}>
            <div className="event-account">
              <strong><LockKeyhole size={15}/>Cuenta de Google</strong>
              <button type="button" className="text-button" disabled={busy} onClick={addAccount}>
                <Plus size={16}/>Agregar correo
              </button>
            </div>
            {calendars.length>0?<div className="choice control event-picker">
              <bdi aria-hidden="true">{selected?accountLabel(selected):email||'Elige una cuenta'}</bdi>
              <ChevronDown size={16}/>
              <select aria-label="Cuenta de calendario" disabled={busy} value={selected?.key??''}
                onChange={e=>chooseAccount(e.target.value)}>
                {!selected&&<option value="" disabled>{email||'Elige una cuenta'}</option>}
                {calendars.map(account=><option key={account.key} value={account.key}>{accountLabel(account)}</option>)}
              </select>
            </div>:email&&<bdi>{email}</bdi>}
            <p>Cita privada sin invitados en el calendario principal. Google marcará ese horario como ocupado.</p>
            {connectButton}
          </div>:<small>{editing?'Elige Google Calendar para mover esta cita.':'Se guardará solo en Nido.'}</small>}
        </div>}
        {remote?.readOnly?<div className="event-details">
          <h3>{initial.title||'Sin título'}</h3>
          <p>{[initial.start,initial.end].filter((v,i)=>!i||v!==initial.start).map(dateLabel).join(' – ')}{initial.allDay&&' · Todo el día'}</p>
          {initial.location&&<p>{initial.location}</p>}
          {initial.description&&<p>{initial.description}</p>}
          <small><Bell size={14}/> {reminderSummary(remote)}</small>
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
            {google&&<div className="event-reminder">
              <label><Bell size={16}/>Aviso de Google Calendar
                <select className="control" value={reminder} aria-describedby={reminderHelp} onChange={e=>{
                  const value=e.target.value
                  selectReminder(value==='default'||value==='none'||value==='keep'?value:Number(value))
                  allowReplace(false)
                }}>
                  {original==='keep'&&<option value="keep">{reminderLabel('keep')}</option>}
                  <option value="default">{reminderLabel('default')}</option>
                  <option value="none">{reminderLabel('none')}</option>
                  {typeof original==='number'&&!leadTimes.includes(original)&&<option value={original}>{leadLabel(original)}</option>}
                  {leadTimes.map(time=><option key={time} value={time}>{leadLabel(time)}</option>)}
                </select>
              </label>
              <small id={reminderHelp}>
                {remote&&original==='keep'&&<span>{reminderSummary(remote)}</span>}
                Para recibir avisos en tu celular, activa las notificaciones de Google Calendar para esta cuenta.
              </small>
              {replacing&&<label className="event-replace">
                <input type="checkbox" required checked={replace} onChange={e=>allowReplace(e.target.checked)}/>
                Reemplazar todos los avisos actuales de esta cita
              </label>}
            </div>}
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
            <button className="btn primary" disabled={busy||locked||(replacing&&!replace)}>
              {busy?<LoaderCircle className="spin" size={17}/>:<Check size={17}/>}
              {busy?'Guardando…':action}
            </button>
          </div>
        </>}
      </form>}
    </div>
  </dialog>
}
