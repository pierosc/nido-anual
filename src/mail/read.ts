import type { MailNotice } from './parse'

export type Provider = 'gmail' | 'outlook'
type Message = MailNotice & {id:string}
type Result = {messages:Message[],truncated:boolean}
type Get = <T>(url:URL, optional?:boolean)=>Promise<T | undefined>
type Read = ()=>Promise<Message|undefined>
type Collect = (id:string,read:Read)=>boolean
type GmailPart = {
  mimeType?:string, filename?:string, headers?:{name:string,value:string}[],
  parts?:GmailPart[], body?:{data?:string,attachmentId?:string}
}
type GmailMessage = {internalDate:string,payload:GmailPart}
type OutlookHeader = {id:string,subject?:string|null,receivedDateTime:string,from?:{emailAddress?:{name?:string,address?:string}}}
type OutlookBody = {body?:{contentType?:string,content?:string}}

const google = 'https://gmail.googleapis.com/gmail/v1/users/me/messages'
const graph = 'https://graph.microsoft.com/v1.0/me'
const inbox = graph+'/mailFolders/inbox/messages'
const maxMessages = 100
const pageLimit = 10
// Cada autorización crea su propio conjunto de IDs. El cursor solo existe durante
// esa conexión y pertenece al intervalo exacto, incluido el proveedor.
const continuations = new WeakMap<ReadonlySet<string>,Map<string,URL>>()
const subjects = [
  'compra','compras','compraste','consumo','consumos','pago','pagos','pagaste','pagaron','recibo',
  'abono','depósito','deposito','cargo','cobro','retiro','transferencia','transferiste','enviaste',
  'recibiste','recibido','operación','operacion','movimiento','transacción','transaccion','reembolso',
  'devolución','devolucion','yape','yapeaste','yapearon','yapeó','plin','plinaste','sueldo','planilla','haberes','remuneración',
  'boleta','factura','suscripción','suscripcion','purchase','payment','paid','receipt','charged',
  'transaction','transfer','deposit','refund','invoice','subscription','withdrawal','payroll',
]
const senders = ['bcp','viabcp','bbva','interbank','scotiabank','banbif','bancofalabella','yape','plin','paypal','stripe']
const subjectPattern = new RegExp('(?:^|[^a-záéíóúñ])('+subjects.join('|')+')(?=$|[^a-záéíóúñ])','i')

export class MailReadError extends Error {
  readonly status:number
  constructor(status:number, message:string){
    super(message)
    this.name='MailReadError'
    this.status=status
  }
}

// La medianoche de Lima en UTC. Gmail interpreta los literales de fecha en horario del Pacífico.
function midnight(date:string){
  const time=Date.parse(date+'T00:00:00-05:00')
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date)
    throw new MailReadError(400,'Revisa las fechas de la búsqueda.')
  return time
}

function client(provider:Provider,token:string,signal:AbortSignal,send:typeof fetch):Get{
  const service=provider==='gmail'?'Gmail':'Outlook'
  const headers:Record<string,string>={Authorization:'Bearer '+token,Accept:'application/json'}
  if(provider==='outlook')headers.Prefer='IdType="ImmutableId", outlook.body-content-type="text"'
  return async <T>(url:URL,optional=false)=>{
    signal.throwIfAborted()
    try{
      const res=await send(url,{
        headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
      })
      if(optional&&res.status===404)return // El correo pudo moverse o eliminarse tras listar la bandeja.
      if(res.status===401)throw new MailReadError(401,'La conexión con '+service+' venció. Vuelve a conectarte.')
      if(res.status===403)throw new MailReadError(403,'Revisa el permiso de lectura de '+service+' y vuelve a conectarte.')
      if(res.status===429)throw new MailReadError(429,service+' recibió demasiadas consultas. Inténtalo en unos minutos.')
      if(!res.ok)throw new MailReadError(res.status,'No se pudo consultar '+service+'. Vuelve a intentarlo.')
      const data=await res.json()
      if(!data||typeof data!=='object')throw new Error()
      return data as T
    }catch(e){
      signal.throwIfAborted()
      if(e instanceof MailReadError)throw e
      throw new MailReadError(0,'No se pudo leer la respuesta de '+service+'. Revisa tu conexión e inténtalo de nuevo.')
    }
  }
}

// El analizador de Cheerio no crea nodos del navegador ni carga recursos remotos.
async function plain(content:string,html:boolean){
  let text=content.slice(0,250000)
  if(html){
    const {load}=await import('cheerio/slim')
    const $=load(text)
    $('head,script,style,noscript,template,iframe,object,svg,blockquote,.gmail_quote,[hidden],[aria-hidden=true]').remove()
    $('br,p,div,li,tr,section,h1,h2,h3').after('\n')
    $('td,th').after(' ')
    text=$.root().text()
  }
  return text.replace(/[\u200b-\u200f\ufeff]/g,'').replace(/[^\S\n]+/g,' ').replace(/ *\n[ \n]*/g,'\n').trim().slice(0,24000)
}

function header(part:GmailPart,key:string){
  return part.headers?.find(h=>h.name.toLowerCase()===key)?.value??''
}
function body(part:GmailPart,depth=0):{content:string,html:boolean}|undefined{
  if(depth>12||part.filename||part.body?.attachmentId||/^\s*attachment/i.test(header(part,'content-disposition')))return
  const type=part.mimeType?.split(';',1)[0].trim().toLowerCase()??''
  if(type.startsWith('multipart/')||!type&&part.parts){
    let rich,plainPart
    for(const child of part.parts??[]){
      const found=body(child,depth+1)
      if(found?.html)rich??=found
      else if(found){
        if(/(?:s\/|\b(?:pen|usd|soles|eur|cop|mxn|gbp)\b|[$€£])/i.test(found.content))return found
        plainPart??=found
      }
    }
    // Algunos bancos ofrecen un texto sin importe que solo invita a abrir la versión HTML.
    return rich??plainPart
  }
  const data=part.body?.data
  if(!data||!['text/plain','text/html'].includes(type))return
  const charset=header(part,'content-type').match(/charset\s*=\s*["']?([\w-]+)/i)?.[1]
  try{
    const raw=atob(data.slice(0,350000).replace(/-/g,'+').replace(/_/g,'/'))
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
    let decoder
    try{decoder=new TextDecoder(charset)}catch{decoder=new TextDecoder()}
    const content=decoder.decode(bytes).trim()
    if(content)return {content,html:type==='text/html'}
  }catch{ /* Parte MIME incompleta o mal codificada. */ }
}

async function gmail(get:Get,start:number,end:number,collect:Collect,full:()=>boolean,cursor?:URL){
  const terms=[...subjects.map(word=>'subject:'+word),...senders.map(word=>'from:'+word)]
  const url=new URL(google)
  url.searchParams.set('q','after:'+(start/1000-1)+' before:'+end/1000+' -in:sent -in:drafts -category:promotions {'+terms.join(' ')+'}')
  url.searchParams.set('fields','messages/id,nextPageToken')
  url.searchParams.set('maxResults','50')
  if(cursor)url.search=cursor.search
  for(let page=0;page<pageLimit;page++){
    const result=await get<{messages?:{id:string}[],nextPageToken?:string}>(url)
    for(const {id} of result?.messages??[]){
      const accepted=collect(id,async()=>{
        const single=new URL(google+'/'+encodeURIComponent(id))
        single.searchParams.set('format','full')
        single.searchParams.set('fields','internalDate,payload(mimeType,headers,body,parts)')
        const message=await get<GmailMessage>(single,true)
        const time=Number(message?.internalDate)
        if(!message?.payload||!(time>=start&&time<end))return
        const part=body(message.payload)
        return {id,receivedAt:new Date(time).toISOString(),subject:header(message.payload,'subject'),
          from:header(message.payload,'from'),text:part?await plain(part.content,part.html):''}
      })
      if(!accepted)return url
    }
    if(!result?.nextPageToken)return
    if(url.searchParams.get('pageToken')===result.nextPageToken)throw new MailReadError(0,'Gmail no pudo continuar la búsqueda.')
    url.searchParams.set('pageToken',result.nextPageToken)
    if(full())break
  }
  return url
}

async function outlook(get:Get,start:number,end:number,collect:Collect,full:()=>boolean,cursor?:URL){
  let url=new URL(inbox)
  url.searchParams.set('$select','id,subject,from,receivedDateTime')
  url.searchParams.set('$filter','receivedDateTime ge '+new Date(start).toISOString()+' and receivedDateTime lt '+new Date(end).toISOString())
  url.searchParams.set('$orderby','receivedDateTime desc')
  url.searchParams.set('$top','100')
  if(cursor)url=new URL(cursor)
  for(let page=0;page<pageLimit;page++){
    const result=await get<{value:OutlookHeader[],'@odata.nextLink'?:string}>(url)
    if(!Array.isArray(result?.value))throw new MailReadError(0,'No se pudo leer la bandeja de Outlook.')
    for(const item of result.value){
      const {id,receivedDateTime}=item
      const subject=item.subject??''
      const time=Date.parse(receivedDateTime)
      if(!(time>=start&&time<end))continue
      const email=item.from?.emailAddress
      const from=[email?.name,email?.address].filter(Boolean).join(' ')
      if(!subjectPattern.test(subject)&&!senders.some(name=>from.toLowerCase().includes(name)))continue
      const accepted=collect(id,async()=>{
        const single=new URL(graph+'/messages/'+encodeURIComponent(id))
        single.searchParams.set('$select','body')
        const message=await get<OutlookBody>(single,true)
        if(!message)return
        return {id,subject,from,receivedAt:new Date(time).toISOString(),
          text:await plain(message.body?.content??'',message.body?.contentType?.toLowerCase()==='html')}
      })
      if(!accepted)return url
    }
    const next=result['@odata.nextLink']
    if(!next)return
    // Usar el cursor sin modificarlo, únicamente si apunta a la misma bandeja de Graph.
    const linked=new URL(next)
    if(linked.origin!=='https://graph.microsoft.com'||linked.username||linked.password||url.href===linked.href||
        !/^\/v1\.0\/me\/mailFolders(?:\/inbox|\('inbox'\))\/messages\/?$/i.test(decodeURIComponent(linked.pathname)))
      throw new MailReadError(0,'Outlook devolvió una página no válida.')
    url=linked
    if(full())break
  }
  return url
}

/** Fechas inclusivas de Perú. Los IDs conocidos pertenecen solo a esta conexión. */
export async function readMail(provider:Provider,token:string,fromDate:string,toDate:string,signal:AbortSignal,
  send:typeof fetch=fetch,seen?:ReadonlySet<string>):Promise<Result>{
  signal.throwIfAborted()
  if(!token.trim())throw new MailReadError(401,'Vuelve a conectar tu correo.')
  const start=midnight(fromDate),end=midnight(toDate)+86400000
  if(start>=end)throw new MailReadError(400,'La fecha de inicio debe ser anterior o igual a la fecha de fin.')
  const cancel=new AbortController()
  const get=client(provider,token,AbortSignal.any([signal,cancel.signal]),send)
  const queue=new Map<string,Read>()
  const full=()=>queue.size>=maxMessages
  const key=[provider,fromDate,toDate].join(':')
  const pages=seen?continuations.get(seen)??new Map<string,URL>():undefined
  if(seen&&pages)continuations.set(seen,pages)
  function collect(id:string,read:Read){
    if(!id||typeof id!=='string'||id==='.'||id==='..'||seen?.has(id)||queue.has(id))return true
    if(full())return false
    queue.set(id,read)
    return true
  }
  try{
    const more=await (provider==='gmail'?gmail:outlook)(get,start,end,collect,full,pages?.get(key))
    const readers=Array.from(queue.values())
    const messages:Message[]=[]
    for(let i=0;i<readers.length;i+=4){
      const batch=await Promise.all(readers.slice(i,i+4).map(read=>read()))
      for(const message of batch)if(message&&(message.text||message.subject))messages.push(message)
    }
    signal.throwIfAborted()
    if(more)pages?.set(key,more)
    else pages?.delete(key)
    return {messages,truncated:!!more}
  }catch(e){
    signal.throwIfAborted()
    if(e instanceof MailReadError&&[400,404,410].includes(e.status))pages?.delete(key)
    if(e instanceof MailReadError)throw e
    throw new MailReadError(0,'No se pudieron procesar los avisos de correo. Vuelve a intentarlo.')
  }finally{cancel.abort()}
}
