import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellPlus, CalendarDays, CheckCircle2, ExternalLink, LoaderCircle, MailPlus } from 'lucide-react'
import { calendarEvent } from './calendar'
import { CalendarContext, ConnectCalendar, type CalendarAccess } from './calendar/Access'
import { CalendarError, saveCalendarAlert } from './calendar/google'
import { localMinute } from './calendar/model'
import { alertId, leadLabel, leadTimes, upcomingRoutine } from './calendar/notifications'
import { Dialog } from './controls'
import type { Routine } from './routines/model'
import { frequency } from './routines/plans'
import '../app/calendar-reminder.css'

type Payment={paymentId:string,title:string,year:number,month:number,day:number}
type Source={routine:Routine}|{payment:Payment}

export function CalendarReminder(payment:Payment){
  return <Reminder payment={payment}/>
}

export function RoutineReminder({routine}:{routine:Routine}){
  return <Reminder routine={routine}/>
}

function Reminder(source:Source){
  const [open,setOpen]=useState(false)
  const access=useContext(CalendarContext)
  const label='routine' in source?'Aviso para '+source.routine.name:'Recordatorio en Google Calendar para '+source.payment.title
  return <>
    <button className="icon-button calendar-reminder" type="button" title="Aviso en el celular"
      aria-label={label} aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <BellPlus size={18}/>
    </button>
    {open&&access&&createPortal(<ReminderDialog source={source} access={access} key={access.owner} close={()=>setOpen(false)}/>,document.body)}
  </>
}

const dateLabel=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})

function ReminderDialog({source,access,close}:{source:Source,access:CalendarAccess,close:()=>void}){
  const routine='routine' in source?source.routine:undefined
  const payment='payment' in source?source.payment:undefined
  const title='routine' in source?source.routine.name:source.payment.title
  const itemId='routine' in source?source.routine.id:source.payment.paymentId
  const {accounts}=access
  const [key,choose]=useState(()=>(accounts.find(a=>a.grant&&a.visible)??accounts[0])?.key)
  const account=accounts.find(a=>a.key===key)
  const [connecting,connect]=useState<'add'|'current'>()
  const [time,setTime]=useState(routine?.time||'09:00')
  const [minutes,advance]=useState(routine?0:30)
  const [includeTitle,include]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [saved,confirm]=useState<{email:string,link:string}>()
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  const event=payment&&calendarEvent({...payment,time,includeTitle})
  const start=routine?upcomingRoutine(routine,time,minutes):event?localMinute(event.start):undefined
  const past=start&&Date.parse(start)-minutes*60000<=Date.now()
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const when=start?dateLabel.format(new Date(start.slice(0,10))):''
  function select(id:string){choose(id);connect(undefined);fail('')}
  async function activate(){
    if(!start||!account?.grant||pending.current)return
    if(Date.parse(start)-minutes*60000<=Date.now())return fail('Elige una hora de aviso futura.')
    const {grant,email}=account
    const controller=new AbortController()
    pending.current=controller
    wait(true)
    fail('')
    try{
      const id=await alertId(itemId,payment?start.slice(0,10):undefined)
      if(grant.expires<=Date.now())throw new CalendarError(401)
      const {htmlLink}=await saveCalendarAlert(grant.token,{
        id,start,minutes,title:includeTitle?title.trim():routine?'Actividad · Nido':'Pago programado · Nido',
        days:routine?.days,
      },controller.signal)
      if(!controller.signal.aborted)confirm({email,link:htmlLink})
    }catch(e){
      if(controller.signal.aborted)return
      if(e instanceof CalendarError&&e.status===401){
        access.expire(account.key,grant)
        if(account.persistent)return fail('Vuelve a intentar activar el aviso cuando se renueve el acceso.')
      }
      fail(e instanceof CalendarError?e.message:'No se pudo confirmar el aviso. Revisa tu calendario antes de volver a intentarlo.')
    }finally{
      pending.current=null
      if(!controller.signal.aborted)wait(false)
    }
  }
  return <>
    <Dialog title={saved?'Aviso activado':routine?'Aviso semanal':'Recordatorio en Google Calendar'} close={close} busy={busy}>
      {saved?<div className="reminder-details">
        <div className="reminder-date" role="status"><CheckCircle2 size={22}/>
          <div><b>{saved.email}</b><span>{routine?frequency(routine.days):when} · {time} · {leadLabel(minutes)}</span></div>
        </div>
        <p>Google Calendar te avisará en los dispositivos donde tengas activadas las notificaciones para esta cuenta.</p>
        <p>Para cambiar o quitar {routine?'la serie':'el aviso'}, abre el evento en Google Calendar.</p>
        {saved.link&&<a target="_blank" rel="noreferrer" href={saved.link}>Abrir en Google Calendar <ExternalLink size={15}/></a>}
        <button className="btn primary" onClick={close}>Listo</button>
      </div>:<div className="reminder-details">
        <div className="reminder-date"><CalendarDays size={22}/>
          <div><b>{title}</b><span>{routine?frequency(routine.days)+(when?' · Desde el '+when:''):when}</span></div>
        </div>
        <div className="reminder-time">
          <label>Hora del evento
            <input aria-label="Hora del evento" type="time" className="control" value={time} onChange={e=>{setTime(e.target.value);fail('')}}
              disabled={busy} required aria-invalid={!start}/>
          </label>
          <label>Avisarme
            <select aria-label="Avisarme" className="control" value={minutes} disabled={busy} onChange={e=>{advance(Number(e.target.value));fail('')}}>
              {leadTimes.map(m=><option key={m} value={m}>{leadLabel(m)}</option>)}
            </select>
          </label>
        </div>
        {!start?<small role="alert">Elige una hora válida para esta fecha.</small>:past?
          <small role="status">La hora del aviso ya pasó. Elige una hora futura.</small>:<span>Zona horaria · {zone}</span>}
        <label className="reminder-privacy">
          <input type="checkbox" checked={includeTitle} disabled={busy} onChange={e=>include(e.target.checked)}/>
          Incluir el nombre {routine?'del plan':'del pago'} en Google Calendar
        </label>
        <div className="reminder-account">
          <div><b>Cuenta de Google</b>
            {!!accounts.length&&<button className="text-button" disabled={busy} onClick={()=>connect('add')}><MailPlus size={16}/>Agregar correo</button>}
          </div>
          {!!accounts.length&&<select className="control" aria-label="Cuenta de Google" value={key} disabled={busy} onChange={e=>select(e.target.value)}>
            {accounts.map(a=><option key={a.key} value={a.key}>{a.email}{a.renewing?' · Restaurando…':!a.grant?' · Sin conectar':''}</option>)}
          </select>}
        </div>
        <span>{routine?'Se creará una serie semanal privada sin los detalles del plan.':'Se creará un evento privado solo para esta fecha, sin el monto.'} Los cambios posteriores se gestionan en Google Calendar.</span>
        <p>Para recibir el aviso en el celular, permite las notificaciones de Google Calendar con esa cuenta.</p>
        {error&&<p role="alert">{error}</p>}
        {account?.grant?<button className="btn primary" disabled={!start||!!past||busy} onClick={activate}>
          {busy?<LoaderCircle className="spin" size={18}/>:<BellPlus size={18}/>}{busy?'Guardando…':'Activar aviso'}
        </button>:access.mode==='loading'||account?.renewing?<span role="status">Restaurando conexión…</span>:
          account?.retry?<button className="btn primary" onClick={()=>void access.renew(account.key)}>Reintentar</button>:
          <button className="btn primary" onClick={()=>connect('current')}>Conectar Google Calendar</button>}
        {event&&<details>
          <summary>Preparar el pago manualmente</summary>
          <span>Elige «Añadir notificación» en Google Calendar y guarda el evento allí.</span>
          <a className="btn outline" href={event.url} target="_blank" rel="noopener noreferrer">
            Abrir Google Calendar <ExternalLink size={16}/>
          </a>
        </details>}
      </div>}
    </Dialog>
    {connecting&&<ConnectCalendar access={access} target={connecting==='current'?account:undefined}
      adding={connecting==='add'} close={()=>connect(undefined)} connected={select}/>}
  </>
}
