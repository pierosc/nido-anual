import test from 'node:test'
import assert from 'node:assert/strict'
import { newEvent, onDay, readEvents, validateEvent } from '../src/calendar/model.ts'
import { CalendarError, deleteGoogleEvent, listGoogleEvents, saveGoogleEvent } from '../src/calendar/google.ts'

const signal=new AbortController().signal
const endpoint='https://www.googleapis.com/calendar/v3/calendars/primary/events'
const token='prueba'
const local={...newEvent('2028-02-29'),title:'Entrenamiento'}
const day={...local,id:'abcd1',allDay:true,start:'2028-02-29',end:'2028-03-02'}
const entry={
  id:day.id,summary:day.title,etag:'"v1"',start:{date:day.start},end:{date:'2028-03-03'},
  organizer:{self:true},eventType:'default',htmlLink:'https://www.google.com/calendar/event?eid=abcd1',
}
const google={...day,etag:entry.etag,htmlLink:entry.htmlLink,recurring:false,readOnly:false}
const personal={...entry,visibility:'private',transparency:'opaque',reminders:{useDefault:true}}
const list=()=>listGoogleEvents(token,'2028-02-01','2028-04-01',signal)
function mockGoogle(t,...responses){
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url:new URL(url),...init,headers:new Headers(init.headers),body:init.body&&JSON.parse(init.body)})
    const result=responses.shift()
    if(result instanceof Error)throw result
    if(typeof result==='number')return new Response(null,{status:result})
    return Response.json(result)
  })
  return calls
}

test('los eventos tienen identificador estable y se validan según fecha, hora y duración',()=>{
  assert.match(local.id,/^[0-9a-f]{32}$/)
  assert.notEqual(local.id,newEvent(day.start).id)
  assert.equal(local.start,'2028-02-29T09:00')
  assert.equal(local.end,'2028-02-29T10:00')
  assert.equal(validateEvent(local),'')
  assert.equal(validateEvent({...day,end:day.start}),'')
  for(const changes of [{title:' '},{title:'x'.repeat(151)},{description:'x'.repeat(4001)},{location:'x'.repeat(301)},
    {start:'2027-02-29T09:00'},{end:'2028-02-29T24:00'},{start:'2028-02-29'},{end:local.start},{allDay:true}]){
    assert.ok(validateEvent({...local,...changes}))
  }
  assert.ok(validateEvent({...day,end:'2028-02-28'}))
})

test('al agendar para hoy se propone una hora próxima y se conserva la fecha seleccionada',()=>{
  const date='2028-02-29'
  const now=new Date(2028,1,29,11,43)
  assert.equal(newEvent(date,now).start,date+'T12:00')
  assert.equal(newEvent(date,now).end,date+'T13:00')
  assert.equal(newEvent('2028-03-01',now).start,'2028-03-01T09:00')
  const late=newEvent(date,new Date(2028,1,29,23,43))
  assert.ok(late.start.startsWith(date))
  assert.equal(late.end.slice(0,10),'2028-03-01')
  assert.equal(validateEvent({...late,title:'Cita nocturna'}),'')
})

test('las citas que acaban a medianoche y los últimos días completos ocupan las fechas correctas',()=>{
  const midnight={...local,end:'2028-03-02T00:00'}
  for(const event of [day,midnight]){
    assert.equal(onDay(event,'2028-02-28'),false)
    assert.equal(onDay(event,'2028-02-29'),true)
    assert.equal(onDay(event,'2028-03-01'),true)
    assert.equal(onDay(event,'2028-03-03'),false)
  }
  assert.equal(onDay(day,'2028-03-02'),true)
  assert.equal(onDay(midnight,'2028-03-02'),false)
  assert.equal(onDay({...midnight,end:'2028-03-02T00:01'},'2028-03-02'),true)
})

test('la lista local solo incluye eventos válidos sin datos de la conexión de Google',()=>{
  assert.deepEqual(readEvents(null),[])
  assert.deepEqual(readEvents([null,{},google,{...day,token:'privado'},day,{...local,title:2},local]),[day,local])
  assert.equal(readEvents(Array.from({length:501},(_,i)=>({...local,id:String(i)}))).length,500)
})

test('viajar de Lima a Nueva York no borra una cita durante el salto de horario de verano',t=>{
  const original=process.env.TZ
  t.after(()=>{
    if(original===undefined)delete process.env.TZ
    else process.env.TZ=original
  })
  process.env.TZ='America/Lima'
  const appointment={...local,start:'2028-03-12T02:30',end:'2028-03-12T03:30'}
  assert.equal(validateEvent(appointment),'')
  const stored=JSON.stringify([appointment])
  process.env.TZ='America/New_York'
  assert.deepEqual(readEvents(JSON.parse(stored)),[appointment])
  assert.match(validateEvent(appointment),/zona horaria/)
  assert.equal(validateEvent({...appointment,start:'2028-03-12T03:00'}),'')
  for(const start of ['2028-03-12T01:60','2028-03-11T24:00','2028-03-12 01:20','2028-02-30T00:00']){
    assert.deepEqual(readEvents([{...appointment,start}]),[])
  }
})

test('los límites de los eventos dejan espacio para completar las semanas en los extremos de la cuadrícula',()=>{
  for(const date of ['1001-01-01','9998-12-31']){
    assert.equal(validateEvent({...day,start:date,end:date}),'')
    assert.equal(validateEvent({...newEvent(date),title:'Cita'}),'')
  }
  assert.ok(validateEvent({...day,start:'1000-12-31'}))
  assert.ok(validateEvent({...local,end:'9999-01-01T00:00'}))
})

test('la consulta usa medianoches locales, pagina incluso sin resultados iniciales y convierte zonas horarias',async t=>{
  const start=new Date(2028,1,29,23,57)
  const end=new Date(2028,2,1,0,20)
  const timed={...entry,id:'abcde',start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()},recurringEventId:'serie'}
  const calls=mockGoogle(t,{nextPageToken:'a + &',items:[]},{items:[entry,timed,{...entry,id:'x',status:'cancelled'}]})
  const events=await list()
  assert.equal(calls.length,2)
  for(const {method,url,headers,credentials,referrerPolicy,redirect,cache} of calls){
    assert.equal(method,'GET')
    assert.equal(url.origin+url.pathname,endpoint)
    assert.equal(url.searchParams.get('singleEvents'),'true')
    assert.equal(url.searchParams.get('timeMin'),new Date(2028,1,1).toISOString())
    assert.equal(url.searchParams.get('timeMax'),new Date(2028,3,1).toISOString())
    assert.equal(url.searchParams.get('timeZone'),Intl.DateTimeFormat().resolvedOptions().timeZone)
    assert.equal(headers.get('Authorization'),'Bearer '+token)
    assert.equal(url.href.includes(token),false)
    assert.deepEqual([credentials,referrerPolicy,redirect,cache],['omit','no-referrer','error','no-store'])
  }
  assert.equal(calls[1].url.searchParams.get('pageToken'),'a + &')
  assert.deepEqual(events,[google,{...google,id:timed.id,allDay:false,recurring:true,readOnly:true,
    start:'2028-02-29T23:57',end:'2028-03-01T00:20'}])
})

test('los eventos de terceros, especiales, recurrentes, bloqueados o con invitados solo se consultan',async t=>{
  const variants=[{organizer:{self:false}},{creator:{self:false}},{eventType:'birthday'},{locked:true},{recurrence:['RRULE:FREQ=WEEKLY']},
    {attendees:[{}]},{attendeesOmitted:true},{etag:undefined},{etag:'*'},{description:'x'.repeat(4001)}]
  const calls=mockGoogle(t,{items:variants.map((changes,i)=>({...entry,id:'item'+i,...changes}))})
  const events=await list()
  assert.equal(events.length,variants.length)
  for(const event of events){
    assert.equal(event.readOnly,true)
    await assert.rejects(saveGoogleEvent(token,{...day,id:event.id},event,signal),{status:403})
    await assert.rejects(deleteGoogleEvent(token,event,signal),{status:403})
  }
  assert.equal(calls.length,1)
})

test('solo se aceptan enlaces web de eventos de Google y no se repite un cursor indefinidamente',async t=>{
  const links=['https://calendar.google.com/calendar/u/0/r/eventedit/abc','https://calendar.google.com.example.org/calendar/event',
    'https://www.google.com/url?q=prueba','javascript:void(0)','https://otro@calendar.google.com/calendar/event']
  const calls=mockGoogle(t,{items:links.map((htmlLink,i)=>({...entry,id:'item'+i,htmlLink}))},
    {nextPageToken:'a'},{nextPageToken:'a'})
  assert.deepEqual((await list()).map(e=>e.htmlLink),[links[0],'','','',''])
  await assert.rejects(list(),{status:502})
  assert.equal(calls.length,3)
})

test('POST crea una cita privada y ocupada, sin invitados, con recordatorios del calendario y fin exclusivo',async t=>{
  const calls=mockGoogle(t,personal)
  const draft={...day,privateData:'ignorar',attendees:[{}],visibility:'public',transparency:'transparent',reminders:{useDefault:false}}
  assert.deepEqual(await saveGoogleEvent(token,draft,undefined,signal),google)
  assert.equal(calls[0].method,'POST')
  assert.deepEqual(calls[0].body,{
    id:day.id,summary:day.title,description:'',location:'',start:{date:'2028-02-29'},end:{date:'2028-03-03'},
    visibility:'private',transparency:'opaque',reminders:{useDefault:true},
  })
  assert.equal(calls[0].headers.has('If-Match'),false)
})

test('tras un 409 al crear, solo se recupera por ID la misma cita privada y ocupada',async t=>{
  const calls=mockGoogle(t,409,personal,409,{...personal,transparency:undefined})
  for(const attempt of [0,1]){
    const saved=await saveGoogleEvent(token,day,undefined,signal)
    assert.deepEqual(saved,google)
    const [post,get]=calls.slice(attempt*2)
    assert.equal(post.body.id,day.id)
    assert.equal(get.url.origin+get.url.pathname,endpoint+'/'+day.id)
    assert.match(get.url.searchParams.get('fields'),/visibility,transparency/)
    assert.equal(get.headers.get('Authorization'),'Bearer '+token)
    assert.equal(get.body,undefined)
  }
  assert.deepEqual(calls.map(c=>c.method),['POST','GET','POST','GET'])
})

test('un ID ocupado por un evento distinto no da permiso para sustituirlo o darlo por guardado',async t=>{
  const differences=[
    {id:'abcd2'},{summary:'Otro'},{summary:day.title+' '},{description:'Notas'},{location:'Casa'},
    {start:{date:'2028-02-28'}},{end:{date:'2028-03-02'}},{visibility:'public'},{visibility:undefined},
    {transparency:'transparent'},{reminders:{useDefault:false}},{attendees:[{}]},{attendeesOmitted:true},
    {organizer:{self:false}},{creator:{self:false}},{eventType:'birthday'},{locked:true},{recurringEventId:'serie'},
    {status:'cancelled'},{etag:undefined},
  ]
  const calls=mockGoogle(t,...differences.flatMap(change=>[409,{...personal,...change}]))
  for(const change of differences){
    await assert.rejects(saveGoogleEvent(token,day,undefined,signal),{status:409},JSON.stringify(change))
  }
  assert.deepEqual(calls.map(c=>c.method),differences.flatMap(()=>['POST','GET']))
})

test('la recuperación con hora compara los instantes exactos sin redondear los segundos',async t=>{
  const timed={...personal,id:local.id,start:{dateTime:new Date(local.start).toISOString()},end:{dateTime:new Date(local.end).toISOString()}}
  const other={...timed,start:{dateTime:new Date(Date.parse(local.start)+1000).toISOString()}}
  const calls=mockGoogle(t,409,timed,409,other)
  assert.deepEqual(await saveGoogleEvent(token,local,undefined,signal),{...google,...local})
  await assert.rejects(saveGoogleEvent(token,local,undefined,signal),{status:409})
  assert.deepEqual(calls.map(c=>c.method),['POST','GET','POST','GET'])
})

test('PATCH no impone las opciones de las citas nuevas ni recupera un conflicto de edición',async t=>{
  const outside={...entry,visibility:'public',transparency:'transparent',reminders:{useDefault:false}}
  const calls=mockGoogle(t,{items:[outside]},{...outside,summary:'Cambio'},409,409,401)
  const [original]=await list()
  const changes={...day,title:'Cambio'}
  await saveGoogleEvent(token,changes,original,signal)
  assert.deepEqual(calls[1].body,{summary:'Cambio'})
  await assert.rejects(saveGoogleEvent(token,changes,original,signal),{status:409})
  await assert.rejects(saveGoogleEvent(token,day,undefined,signal),{status:401})
  assert.deepEqual(calls.map(c=>c.method),['GET','PATCH','PATCH','POST','GET'])
})

test('PATCH cambia entre evento con hora y día completo, y DELETE exige la versión más reciente',async t=>{
  const start=new Date(2028,1,29,9).toISOString(),end=new Date(2028,1,29,10).toISOString()
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const calls=mockGoogle(t,{...entry,start:{dateTime:start},end:{dateTime:end},etag:'"v2"'},{...entry,etag:'"v3"'},204)
  const updated=await saveGoogleEvent(token,{...local,id:day.id},google,signal)
  assert.equal(updated.start,local.start)
  const reverted=await saveGoogleEvent(token,day,updated,signal)
  await deleteGoogleEvent(token,reverted,signal)
  assert.deepEqual(calls.map(c=>c.method),['PATCH','PATCH','DELETE'])
  assert.deepEqual(calls.map(c=>c.headers.get('If-Match')),['"v1"','"v2"','"v3"'])
  assert.ok(calls.every(c=>c.url.origin+c.url.pathname===endpoint+'/'+day.id))
  assert.deepEqual(calls[0].body,{start:{dateTime:start,date:null,timeZone:zone},end:{dateTime:end,date:null,timeZone:zone}})
  assert.deepEqual(calls[1].body,{start:{date:day.start,dateTime:null,timeZone:null},end:{date:'2028-03-03',dateTime:null,timeZone:null}})
  assert.equal(calls[2].body,undefined)
})

test('un error de permisos o conflicto se comunica sin repetir escrituras ni divulgar datos privados',async t=>{
  const calls=mockGoogle(t,401,403,409,entry,412,new Error('texto privado'))
  const check=status=>error=>error instanceof CalendarError&&error.status===status&&!error.message.includes('privado')
  await assert.rejects(list(),check(401))
  await assert.rejects(list(),check(403))
  await assert.rejects(saveGoogleEvent(token,day,undefined,signal),check(409))
  await assert.rejects(saveGoogleEvent(token,{...day,title:'Otro'},google,signal),check(412))
  assert.deepEqual(calls[4].body,{summary:'Otro'})
  await assert.rejects(list(),check(0))
  await assert.rejects(listGoogleEvents(token,day.start,day.end,AbortSignal.abort()),{name:'AbortError'})
  await assert.rejects(listGoogleEvents(token,day.end,day.start,signal),check(400))
  assert.deepEqual(calls.map(c=>c.method),['GET','GET','POST','GET','PATCH','GET'])
})
