import { dateKey } from '../routines/model'

export type CalendarEvent={
  id:string
  title:string
  description:string
  location:string
  start:string
  end:string
  allDay:boolean
}
// Solo se envía a Google cuando el usuario elige un aviso distinto.
export type GoogleReminder='default'|'none'|number
export type GoogleDraft=CalendarEvent & {googleReminder?:GoogleReminder}
export type ReminderOverride={method:'email'|'popup',minutes:number}
export type GoogleEvent=CalendarEvent & {
  accountKey?:string
  etag:string
  htmlLink:string
  readOnly:boolean
  recurring:boolean
  // Ausente para los avisos predeterminados, [] para ninguno y null si el formato es desconocido.
  reminderOverrides?:ReminderOverride[]|null
}
export function currentReminder(event?:GoogleEvent):GoogleReminder|'keep'{
  const overrides=event?.reminderOverrides
  if(overrides===undefined)return 'default'
  if(overrides===null)return 'keep'
  if(!overrides.length)return 'none'
  return overrides.length===1&&overrides[0].method==='popup'?overrides[0].minutes:'keep'
}
// El primer y el último mes de la vista pueden incluir días del año contiguo.
export const eventLimits={title:150,description:4000,location:300,events:500,minDate:'1001-01-01',maxDate:'9998-12-31'} as const

export function newEvent(date:string,now?:Date):CalendarEvent{
  let start=date+'T09:00',end=date+'T10:00'
  if(now&&dateKey(now)===date&&now.getHours()>=9){
    // Al agendar para hoy, ofrece la próxima media hora sin cambiar de día.
    const next=new Date(now)
    next.setMinutes(now.getMinutes()<30?30:60,0,0)
    if(dateKey(next)!==date)next.setTime(new Date(date+'T23:59').getTime())
    start=localMinute(next)
    next.setHours(next.getHours()+1)
    end=localMinute(next)
  }
  return {
    id:crypto.randomUUID().replaceAll('-',''),title:'',description:'',location:'',
    start,end,allDay:false,
  }
}

export function validDay(value:unknown):value is string{
  if(typeof value!=='string'||!/^([1-9]\d{3})-\d\d-\d\d$/.test(value))return false
  const date=new Date(value)
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value
}
export function localMinute(date:Date){
  return dateKey(date)+'T'+String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')
}
function validMinute(value:string){
  return typeof value==='string'&&validDay(value.slice(0,10))&&/^T([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(10))
}

function validateFields(event:CalendarEvent):string{
  const {title,location,description,start,end,allDay}=event
  if(typeof title!=='string'||!title.trim())return 'Escribe un título para el evento.'
  if(title.length>eventLimits.title)return 'Usa hasta 150 caracteres para el título.'
  if(typeof location!=='string'||location.length>eventLimits.location)return 'Usa hasta 300 caracteres para el lugar.'
  if(typeof description!=='string'||description.length>eventLimits.description)return 'Usa hasta 4000 caracteres para la descripción.'
  if([title,location,description].some(value=>value.includes('\0')))return 'Quita los caracteres no válidos del evento.'
  if(typeof allDay!=='boolean'||(allDay?!validDay(start)||!validDay(end):!validMinute(start)||!validMinute(end)))
    return 'Revisa las fechas y horas del evento.'
  if(allDay?end<start:end<=start)return 'El evento debe terminar después de empezar.'
  if(start<eventLimits.minDate||end.slice(0,10)>eventLimits.maxDate)return 'Elige fechas entre los años 1001 y 9998.'
  return ''
}

export function validateEvent(event:CalendarEvent):string{
  const problem=validateFields(event)
  if(problem||event.allDay)return problem
  // Una hora puede existir donde se creó la cita y caer en un cambio de hora
  // al viajar. Solo se comprueba la zona del dispositivo al guardar una edición.
  if([event.start,event.end].some(value=>localMinute(new Date(value))!==value))
    return 'Esa hora no existe en tu zona horaria. Elige otra hora.'
  return ''
}

// El último día completo es inclusivo. Una cita que termina a medianoche
// pertenece al día anterior y no ocupa tiempo en la fecha siguiente.
export function onDay(event:CalendarEvent,date:string):boolean{
  return event.start.slice(0,10)<=date&&(event.allDay?event.end>=date:event.end>date+'T00:00')
}

export function readEvents(value:unknown):CalendarEvent[]{
  if(!Array.isArray(value))return []
  const events:CalendarEvent[]=[]
  const ids=new Set<string>()
  for(const row of value){
    if(!row||typeof row!=='object'||'accountKey' in row||'etag' in row||'htmlLink' in row||'readOnly' in row)continue
    const {id,title,description,location,start,end,allDay}=row
    if(typeof id!=='string'||!id.trim()||id.length>128||id.includes('\0')||ids.has(id))continue
    const event={id,title,description,location,start,end,allDay}
    if(validateFields(event))continue
    events.push({...event,title:title.trim()})
    ids.add(id)
    if(events.length===eventLimits.events)break
  }
  return events
}
