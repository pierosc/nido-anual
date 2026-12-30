import { shiftDay } from '../routines/model'
import { leadTimes } from './notifications'
import { currentReminder, eventLimits, localMinute, validDay, validateEvent, type GoogleDraft, type GoogleEvent, type GoogleReminder, type ReminderOverride } from './model'

export type { GoogleEvent } from './model'
export type CalendarAlert={id:string,title:string,start:string,minutes:number,days?:number[]}

const endpoint='https://www.googleapis.com/calendar/v3/calendars/primary/events'
// Solo necesitamos saber si hay invitados, sin leer sus nombres ni direcciones.
const fields='id,etag,htmlLink,status,summary,description,location,start(date,dateTime),end(date,dateTime),'+
  'organizer(self),creator(self),attendees(self),attendeesOmitted,recurrence,recurringEventId,eventType,locked,endTimeUnspecified,'+
  'reminders(useDefault,overrides(method,minutes))'

type GoogleDate={date?:string,dateTime?:string}
type Entry={
  id:string,etag?:string,htmlLink?:string,status?:string,summary?:string,description?:string,location?:string,
  start?:GoogleDate,end?:GoogleDate,organizer?:{self?:boolean},creator?:{self?:boolean},attendees?:unknown[],
  attendeesOmitted?:boolean,recurrence?:string[],recurringEventId?:string,eventType?:string,locked?:boolean,endTimeUnspecified?:boolean,
  visibility?:string,transparency?:string,reminders?:{useDefault?:boolean,overrides?:ReminderOverride[]},
}
type Page={items?:Entry[],nextPageToken?:string}

const messages:Record<number,string>={
  400:'Revisa los datos del evento en Google Calendar.',
  401:'La conexión con Google Calendar venció. Vuelve a conectarte.',
  403:'Google Calendar no autorizó esta acción. Revisa los permisos de tu cuenta.',
  404:'El evento ya no está disponible. Actualiza el calendario.',
  409:'El evento ya existe en Google. Actualiza el calendario antes de volver a intentarlo.',
  410:'El evento se eliminó en Google. Actualiza el calendario.',
  412:'El evento cambió en Google. Actualiza el calendario para revisar la última versión.',
  429:'Google Calendar recibió demasiadas solicitudes. Vuelve a intentarlo en unos minutos.',
}
export class CalendarError extends Error{
  readonly status:number
  constructor(status:number,message=messages[status]??'No se pudo completar la solicitud a Google Calendar. Vuelve a intentarlo.'){
    super(message)
    this.name='CalendarError'
    this.status=status
  }
}

async function request<T>(token:string,url:URL,signal:AbortSignal,method='GET',data?:object,etag?:string):Promise<T>{
  signal.throwIfAborted()
  if(!token.trim())throw new CalendarError(401)
  const headers:Record<string,string>={Authorization:'Bearer '+token,Accept:'application/json'}
  if(data)headers['Content-Type']='application/json'
  if(etag)headers['If-Match']=etag
  try{
    const response=await fetch(url,{
      method,headers,body:data&&JSON.stringify(data),cache:'no-store',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
    })
    if(!response.ok)throw new CalendarError(response.status)
    if(method==='DELETE')return undefined as T
    const result=await response.json()
    if(!result||typeof result!=='object'||Array.isArray(result))throw new CalendarError(502)
    return result
  }catch(error){
    signal.throwIfAborted()
    if(error instanceof CalendarError)throw error
    throw new CalendarError(0,'No se pudo contactar con Google Calendar. Revisa tu conexión y actualiza el calendario.')
  }
}

function eventLink(link?:string){
  if(!link)return ''
  try{
    const url=new URL(link)
    if(['https://calendar.google.com','https://www.google.com'].includes(url.origin)&&!url.username&&!url.password&&
      /^\/calendar\/(?:u\/\d+\/)?(?:r\/)?(?:event|eventedit)(?:\/|$)/.test(url.pathname))return url.href
  }catch{ /* Se puede mostrar el evento aunque no haya un enlace válido. */ }
  return ''
}
const text=(value:unknown)=>typeof value==='string'?value:''
const validTag=(etag:string)=>!!etag&&!/[*,\s]/.test(etag)
const validId=(id:unknown)=>typeof id==='string'&&/^[a-v0-9]{5,1024}$/.test(id)

const validMinutes=(minutes:number)=>Number.isInteger(minutes)&&minutes>=0&&minutes<=40320

function readOverrides(reminders:Entry['reminders']):GoogleEvent['reminderOverrides']{
  if(reminders===undefined)return
  if(typeof reminders?.useDefault!=='boolean')return null
  const {useDefault,overrides=[]}=reminders
  if(!Array.isArray(overrides)||overrides.length>5)return null
  if(useDefault)return overrides.length?null:undefined
  if(overrides.some(r=>!r||!['popup','email'].includes(r.method)||!validMinutes(r.minutes)))return null
  return overrides.map(({method,minutes})=>({method,minutes}))
}

function googleReminders(choice:GoogleReminder='default'){
  if(choice==='default')return {useDefault:true}
  if(choice==='none')return {useDefault:false,overrides:[]}
  if(!validMinutes(choice))throw new CalendarError(400,'Revisa el aviso de Google Calendar.')
  return {useDefault:false,overrides:[{method:'popup',minutes:choice}]}
}

const weekdays=['SU','MO','TU','WE','TH','FR','SA']

// Los avisos son copias en Google. Un ID repetido nunca debe modificar una
// copia que el usuario ya haya ajustado directamente en su calendario.
export async function saveCalendarAlert(token:string,alert:CalendarAlert,signal:AbortSignal):Promise<{htmlLink:string}>{
  signal.throwIfAborted()
  if(!alert||!validId(alert.id)||!leadTimes.includes(alert.minutes))
    throw new CalendarError(400,'Revisa los datos del aviso.')
  const {id,start,days,minutes}=alert
  const summary=text(alert.title).trim()
  if(!summary||summary.length>eventLimits.title||/[\u0000-\u001f\u007f]/.test(summary))
    throw new CalendarError(400,'Revisa el título del aviso.')
  const from=new Date(text(start))
  const to=new Date(from.getTime()+15*60000)
  const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone
  if(!Number.isFinite(from.getTime())||localMinute(from)!==start||start<eventLimits.minDate||
    localMinute(to).slice(0,10)>eventLimits.maxDate||!timeZone||/^[+-]/.test(timeZone))
    throw new CalendarError(400,'Revisa la fecha, la hora y la zona horaria del aviso.')
  if(days!==undefined&&(!Array.isArray(days)||!days.length||days.length>7||new Set(days).size!==days.length||
    [...days].some(day=>!Number.isInteger(day)||day<0||day>6)||!days.includes(from.getDay())))
    throw new CalendarError(400,'Elige los días de la rutina e incluye el día de inicio.')
  const body={
    id,summary,visibility:'private',transparency:'transparent',reminders:googleReminders(minutes),
    start:{dateTime:from.toISOString(),timeZone},end:{dateTime:to.toISOString(),timeZone},
    ...(days&&{recurrence:['RRULE:FREQ=WEEKLY;BYDAY='+days.map(day=>weekdays[day]).join(',')]}),
  }
  const url=new URL(endpoint)
  url.searchParams.set('fields','id,htmlLink')
  try{
    const saved=await request<Entry>(token,url,signal,'POST',body)
    if(saved.id!==id)throw new CalendarError(502,'Revisa en Google Calendar si se creó el aviso.')
    return {htmlLink:eventLink(text(saved.htmlLink))}
  }catch(error){
    if(error instanceof CalendarError&&error.status===409)
      throw new CalendarError(409,'Este aviso ya existe. Para cambiar o eliminar la copia, abre Google Calendar.')
    throw error
  }
}

function parseEntry(item:Entry):GoogleEvent|undefined{
  if(!item||!text(item.id)||item.status==='cancelled'||!item.start||!item.end)return
  const allDay=!!item.start.date
  let start:string,end:string
  if(allDay){
    if(!validDay(item.start.date)||!validDay(item.end.date)||item.end.date<=item.start.date)return
    start=item.start.date
    end=shiftDay(item.end.date,-1)
  }else{
    if(!item.start.dateTime||!item.end.dateTime)return
    const from=new Date(item.start.dateTime),to=new Date(item.end.dateTime)
    if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<from)return
    start=localMinute(from)
    end=localMinute(to)
  }
  const event={
    id:item.id,title:text(item.summary).trim()||'Sin título',description:text(item.description),
    location:text(item.location),start,end,allDay,
  }
  const etag=text(item.etag)
  const recurring=!!(item.recurringEventId||item.recurrence?.length)
  const readOnly=recurring||!!item.locked||!!item.endTimeUnspecified||!validTag(etag)||!item.organizer?.self||
    !!(item.creator&&!item.creator.self)||!!(item.eventType&&item.eventType!=='default')||
    !!item.attendeesOmitted||!!item.attendees?.length||!!validateEvent(event)
  const reminderOverrides=readOverrides(item.reminders)
  return {...event,etag,htmlLink:eventLink(item.htmlLink),readOnly,recurring,
    ...(reminderOverrides!==undefined&&{reminderOverrides})}
}

export async function listGoogleEvents(token:string,from:string,until:string,signal:AbortSignal):Promise<GoogleEvent[]>{
  if(!validDay(from)||!validDay(until)||from>=until)throw new CalendarError(400,'Revisa las fechas del calendario.')
  const params=new URLSearchParams({
    timeMin:new Date(from+'T00:00').toISOString(),timeMax:new Date(until+'T00:00').toISOString(),
    timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,singleEvents:'true',orderBy:'startTime',
    maxResults:'500',fields:'nextPageToken,items('+fields+')',
  })
  const events=new Map<string,GoogleEvent>()
  const pages=new Set<string>()
  while(true){
    const page=await request<Page>(token,new URL(endpoint+'?'+params),signal)
    if(page.items!==undefined&&!Array.isArray(page.items))throw new CalendarError(502)
    for(const item of page.items??[]){
      const event=parseEntry(item)
      if(event)events.set(event.id,event)
    }
    if(!page.nextPageToken)return [...events.values()]
    if(typeof page.nextPageToken!=='string'||pages.has(page.nextPageToken))
      throw new CalendarError(502,'No se pudo continuar la lectura de Google Calendar. Actualiza el calendario.')
    pages.add(page.nextPageToken)
    params.set('pageToken',page.nextPageToken)
  }
}

function editableURL(event:GoogleEvent){
  if(event.readOnly||event.recurring||!validTag(event.etag)||!event.id||event.id==='.'||event.id==='..')
    throw new CalendarError(403,'Este evento solo se puede gestionar en Google Calendar.')
  return new URL(endpoint+'/'+encodeURIComponent(event.id))
}

// PATCH conserva los campos ausentes. Al cambiar de formato hay que retirar
// explícitamente el anterior para que no se mezclen date y dateTime.
function googleDate(key:string,allDay:boolean,changeType:boolean){
  if(allDay)return {date:key,...(changeType?{dateTime:null,timeZone:null}:{})}
  return {
    dateTime:new Date(key).toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(changeType?{date:null}:{}),
  }
}

// Si se perdió la respuesta de una creación, el mismo ID puede estar ya en
// Google. Solo se acepta la cita esperada. Nunca se modifica la que encontramos.
async function recoverCreation(token:string,event:GoogleDraft,signal:AbortSignal):Promise<GoogleEvent>{
  const url=new URL(endpoint+'/'+encodeURIComponent(event.id))
  url.searchParams.set('fields',fields+',visibility,transparency')
  const item=await request<Entry>(token,url,signal)
  const saved=parseEntry(item)
  // Google puede omitir transparency cuando aplica su valor por defecto, opaque.
  if(!saved||saved.readOnly||saved.id!==event.id||item.visibility!=='private'||
    (item.transparency!==undefined&&item.transparency!=='opaque')||currentReminder(saved)!==(event.googleReminder??'default')||
    item.summary!==event.title.trim()||(item.description??'')!==event.description||(item.location??'')!==event.location||
    saved.allDay!==event.allDay||saved.start!==event.start||saved.end!==event.end)throw new CalendarError(409)
  // El modelo de la vista trabaja en minutos. Contrastar también los instantes
  // evita aceptar otros segundos o la segunda ocurrencia de una hora repetida.
  if(!event.allDay&&(Date.parse(item.start?.dateTime??'')!==Date.parse(event.start)||
    Date.parse(item.end?.dateTime??'')!==Date.parse(event.end)))throw new CalendarError(409)
  return saved
}

export async function saveGoogleEvent(token:string,event:GoogleDraft,previous:GoogleEvent|undefined,signal:AbortSignal):Promise<GoogleEvent>{
  const problem=validateEvent(event)
  if(problem)throw new CalendarError(400,problem)
  if(previous?event.id!==previous.id:!validId(event.id))throw new CalendarError(400)
  if(event.allDay&&event.end==='9999-12-31')throw new CalendarError(400,'Elige una fecha de fin anterior.')
  const url=previous?editableURL(previous):new URL(endpoint)
  url.searchParams.set('fields',fields)
  const changeType=!!previous&&previous.allDay!==event.allDay
  const body:Record<string,unknown>=previous?{}:{
    id:event.id,visibility:'private',transparency:'opaque',
  }
  // PATCH sustituye todos los avisos al incluir reminders. Sin una elección
  // explícita conservamos los que tenga la cita, incluso si incluyen correo.
  if(!previous||(event.googleReminder!==undefined&&event.googleReminder!==currentReminder(previous)))
    body.reminders=googleReminders(event.googleReminder)
  if(event.title!==previous?.title)body.summary=event.title.trim()
  if(event.description!==previous?.description)body.description=event.description
  if(event.location!==previous?.location)body.location=event.location
  if(event.start!==previous?.start)body.start=googleDate(event.start,event.allDay,changeType)
  if(event.end!==previous?.end)body.end=googleDate(event.allDay?shiftDay(event.end,1):event.end,event.allDay,changeType)
  if(previous&&!Object.keys(body).length)return previous
  let saved:Entry
  try{
    saved=await request<Entry>(token,url,signal,previous?'PATCH':'POST',body,previous?.etag)
  }catch(error){
    if(!previous&&error instanceof CalendarError&&error.status===409)return recoverCreation(token,event,signal)
    throw error
  }
  const result=parseEntry(saved)
  if(!result||result.id!==event.id)throw new CalendarError(502,'Actualiza el calendario para comprobar si se guardó el evento.')
  return result
}

export async function deleteGoogleEvent(token:string,event:GoogleEvent,signal:AbortSignal):Promise<void>{
  return request<void>(token,editableURL(event),signal,'DELETE',undefined,event.etag)
}
