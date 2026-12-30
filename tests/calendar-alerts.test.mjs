import test from 'node:test'
import assert from 'node:assert/strict'
import { CalendarError, saveCalendarAlert } from '../src/calendar/google.ts'

const token='permiso-de-prueba'
const alert={id:'abcd12345',title:'Aviso de pago',start:'2028-02-29T23:55',minutes:0}
const saved={id:alert.id,htmlLink:'https://calendar.google.com/calendar/event?eid=ejemplo'}
const save=(changes={},signal=new AbortController().signal)=>saveCalendarAlert(token,{...alert,...changes},signal)

function fixture(t,zone='America/Lima',...results){
  const previous=process.env.TZ
  process.env.TZ=zone
  t.after(()=>{
    if(previous===undefined)delete process.env.TZ
    else process.env.TZ=previous
  })
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls.push({...init,url:new URL(url),body:JSON.parse(init.body)})
    const result=results.shift()??saved
    if(result instanceof Error)throw result
    if(typeof result==='number')return Response.json({message:token},{status:result})
    return Response.json(result)
  })
  return calls
}

test('un pago crea un único aviso privado, libre y puntual de 15 minutos aunque cruce de mes',async t=>{
  const calls=fixture(t)
  const response=await save({amount:250,attendees:[{}],location:'privado',title:'  Aviso de pago  '})
  assert.deepEqual(response,{htmlLink:saved.htmlLink})
  assert.equal(calls.length,1)
  const [call]=calls
  assert.equal(call.method,'POST')
  assert.equal(call.url.origin+call.url.pathname,'https://www.googleapis.com/calendar/v3/calendars/primary/events')
  assert.equal(call.url.searchParams.get('fields'),'id,htmlLink')
  assert.equal(call.headers.Authorization,'Bearer '+token)
  assert.ok(!call.url.href.includes(token))
  assert.deepEqual([call.credentials,call.cache,call.referrerPolicy,call.redirect],['omit','no-store','no-referrer','error'])
  assert.deepEqual(call.body,{
    id:alert.id,summary:alert.title,visibility:'private',transparency:'transparent',
    start:{dateTime:'2028-03-01T04:55:00.000Z',timeZone:'America/Lima'},
    end:{dateTime:'2028-03-01T05:10:00.000Z',timeZone:'America/Lima'},
    reminders:{useDefault:false,overrides:[{method:'popup',minutes:0}]},
  })
})

test('las rutinas se repiten por día local y respetan la zona en los cambios de hora',async t=>{
  const calls=fixture(t,'America/New_York')
  await save({start:'2028-03-12T01:55',minutes:1440,days:[0,2,4,6]})
  await save({start:'2028-03-13T23:55',days:[1,2,3,4,5,6,0]})
  assert.deepEqual(calls[0].body.recurrence,['RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH,SA'])
  assert.deepEqual(calls[0].body.start,{dateTime:'2028-03-12T06:55:00.000Z',timeZone:'America/New_York'})
  assert.deepEqual(calls[0].body.end,{dateTime:'2028-03-12T07:10:00.000Z',timeZone:'America/New_York'})
  assert.deepEqual(calls[1].body.recurrence,['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU'])
  assert.equal(calls[1].body.start.dateTime,'2028-03-14T03:55:00.000Z')
  await assert.rejects(save({start:'2028-03-12T02:30',days:[0]}),{status:400})
  assert.equal(calls.length,2)
})

test('las antelaciones de pago y rutina producen un solo aviso de tipo popup',async t=>{
  const calls=fixture(t)
  for(const minutes of [0,5,10,15,30,60,120,1440]){
    await save({minutes,days:[2]})
    assert.deepEqual(calls.at(-1).body.reminders,{useDefault:false,overrides:[{method:'popup',minutes}]})
  }
})

test('los datos inválidos, la falta de autorización y la cancelación impiden cualquier envío',async t=>{
  const calls=fixture(t)
  const invalid=[
    {id:undefined},{id:'1234'},{id:'a'.repeat(1025)},{id:'abcdz'},{id:'ABC123'},
    {title:' '},{title:'x'.repeat(151)},{title:'a\0b'},{title:2},
    ...['2027-02-29T10:00','2028-02-29T24:00','2028-02-29T15:00Z','2028-02-29','sin hora',null].map(start=>({start})),
    ...[-1,1,5.5,NaN,'10',1441,null].map(minutes=>({minutes})),
    ...[[],[1],[2,2],[2,7],[2,-1],[2,0.5],[2,'MO'],[2,,3],null,'2'].map(days=>({days})),
  ]
  for(const changes of invalid)await assert.rejects(save(changes),{status:400},JSON.stringify(changes))
  await assert.rejects(saveCalendarAlert(' ',alert,new AbortController().signal),{status:401})
  await assert.rejects(save({},AbortSignal.abort()),{name:'AbortError'})
  assert.deepEqual(calls,[])
})

test('un 409 no actualiza la copia y los fallos no exponen mensajes privados',async t=>{
  const calls=fixture(t,'America/Lima',409,401,403,new Error(token),{...saved,id:'otro'})
  for(const status of [409,401,403,0,502]){
    await assert.rejects(save(),error=>{
      assert.ok(error instanceof CalendarError)
      assert.equal(error.status,status)
      assert.ok(!error.message.includes(token))
      if(status===409)assert.match(error.message,/copia.*Google Calendar/)
      return true
    })
  }
  assert.deepEqual(calls.map(c=>c.method),Array(5).fill('POST'))
})

test('solo se devuelven enlaces seguros a eventos de Google Calendar',async t=>{
  const links=['javascript:alert(1)','https://www.google.com/url?q=ejemplo',
    'https://calendar.google.com.example.org/calendar/event','https://usuario@calendar.google.com/calendar/event',null]
  fixture(t,'America/Lima',...links.map(htmlLink=>({...saved,htmlLink})))
  for(const _ of links)assert.deepEqual(await save(),{htmlLink:''})
})
