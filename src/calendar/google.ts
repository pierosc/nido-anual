import { shiftDay } from '../routines/model'
import { localMinute, validDay, validateEvent, type CalendarEvent, type GoogleEvent } from './model'

export type { GoogleEvent } from './model'

const endpoint='https://www.googleapis.com/calendar/v3/calendars/primary/events'
// Solo necesitamos saber si hay invitados, sin leer sus nombres ni direcciones.
const fields='id,etag,htmlLink,status,summary,description,location,start(date,dateTime),end(date,dateTime),'+
  'organizer(self),creator(self),attendees(self),attendeesOmitted,recurrence,recurringEventId,eventType,locked,endTimeUnspecified'

type GoogleDate={date?:string,dateTime?:string}
type Entry={
  id:string,etag?:string,htmlLink?:string,status?:string,summary?:string,description?:string,location?:string,
  start?:GoogleDate,end?:GoogleDate,organizer?:{self?:boolean},creator?:{self?:boolean},attendees?:unknown[],
  attendeesOmitted?:boolean,recurrence?:string[],recurringEventId?:string,eventType?:string,locked?:boolean,endTimeUnspecified?:boolean,
  visibility?:string,transparency?:string,reminders?:{useDefault?:boolean},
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
  return {...event,etag,htmlLink:eventLink(item.htmlLink),readOnly,recurring}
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
async function recoverCreation(token:string,event:CalendarEvent,signal:AbortSignal):Promise<GoogleEvent>{
  const url=new URL(endpoint+'/'+encodeURIComponent(event.id))
  url.searchParams.set('fields',fields+',visibility,transparency,reminders(useDefault)')
  const item=await request<Entry>(token,url,signal)
  const saved=parseEntry(item)
  // Google puede omitir transparency cuando aplica su valor por defecto, opaque.
  if(!saved||saved.readOnly||saved.id!==event.id||item.visibility!=='private'||
    (item.transparency!==undefined&&item.transparency!=='opaque')||item.reminders?.useDefault===false||
    item.summary!==event.title.trim()||(item.description??'')!==event.description||(item.location??'')!==event.location||
    saved.allDay!==event.allDay||saved.start!==event.start||saved.end!==event.end)throw new CalendarError(409)
  // El modelo de la vista trabaja en minutos. Contrastar también los instantes
  // evita aceptar otros segundos o la segunda ocurrencia de una hora repetida.
  if(!event.allDay&&(Date.parse(item.start?.dateTime??'')!==Date.parse(event.start)||
    Date.parse(item.end?.dateTime??'')!==Date.parse(event.end)))throw new CalendarError(409)
  return saved
}

export async function saveGoogleEvent(token:string,event:CalendarEvent,previous:GoogleEvent|undefined,signal:AbortSignal):Promise<GoogleEvent>{
  const problem=validateEvent(event)
  if(problem)throw new CalendarError(400,problem)
  if(previous?event.id!==previous.id:!/^[a-v0-9]{5,1024}$/.test(event.id))throw new CalendarError(400)
  if(event.allDay&&event.end==='9999-12-31')throw new CalendarError(400,'Elige una fecha de fin anterior.')
  const url=previous?editableURL(previous):new URL(endpoint)
  url.searchParams.set('fields',fields)
  const changeType=!!previous&&previous.allDay!==event.allDay
  const body:Record<string,unknown>=previous?{}:{
    id:event.id,visibility:'private',transparency:'opaque',reminders:{useDefault:true},
  }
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
