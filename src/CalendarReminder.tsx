import { useState } from 'react'
import { createPortal } from 'react-dom'
import { BellPlus, CalendarDays, ExternalLink } from 'lucide-react'
import { monthNames } from './budget'
import { calendarEvent } from './calendar'
import { Dialog } from './controls'
import '../app/calendar-reminder.css'

type Props = { title:string, year:number, month:number, day:number }

export function CalendarReminder(props:Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="icon-button calendar-reminder" type="button" title="Recordatorio en Google Calendar"
      aria-label={'Recordatorio en Google Calendar para ' + props.title} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <BellPlus size={18}/>
    </button>
    {open && createPortal(<ReminderDialog {...props} close={() => setOpen(false)}/>, document.body)}
  </>
}

function ReminderDialog({ title, year, month, day, close }:Props & { close:()=>void }) {
  const [time, setTime] = useState('09:00')
  const [includeTitle, setIncludeTitle] = useState(false)
  const event = calendarEvent({ title, year, month, day, time, includeTitle })
  return <Dialog title="Recordatorio en Google Calendar" close={close}>
    <div className="reminder-details">
      <div className="reminder-date">
        <CalendarDays size={22}/>
        <div><b>{title}</b><span>{day} de {monthNames[month-1].toLowerCase()} de {year}</span></div>
      </div>
      <label>Hora del evento <span>{event?.zone}</span>
        <input type="time" className="control" value={time} onChange={e => setTime(e.target.value)}
          required aria-invalid={!event}/>
      </label>
      {!event && <small role="alert">Elige una hora válida para esta fecha.</small>}
      {event && event.start.getTime() < Date.now() && <small role="status">Esta fecha y hora ya pasaron. Revisa el evento antes de guardarlo.</small>}
      <label className="reminder-privacy">
        <input type="checkbox" checked={includeTitle} onChange={e => setIncludeTitle(e.target.checked)}/>
        Incluir el nombre del pago en Google Calendar
      </label>
      <p>En Google Calendar, elige <b>Añadir notificación</b>, indica con cuánta anticipación quieres el aviso y pulsa <b>Guardar</b>.</p>
      <span>Solo se prepara esta fecha. El monto queda en Nido y los cambios posteriores no se sincronizan.</span>
      <a className="btn primary" href={event?.url} aria-disabled={!event} target="_blank" rel="noopener noreferrer">
        Abrir Google Calendar <ExternalLink size={17}/>
      </a>
    </div>
  </Dialog>
}
