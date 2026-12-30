import test from 'node:test'
import assert from 'node:assert/strict'
import { currentReminder, newEvent, readEvents } from '../src/calendar/model.ts'
import { listGoogleEvents, saveGoogleEvent } from '../src/calendar/google.ts'

const signal=new AbortController().signal
const draft={...newEvent('2028-02-29'),title:'Entrenamiento'}
const entry={
  id:draft.id,etag:'"v1"',organizer:{self:true},visibility:'private',summary:draft.title,
  start:{dateTime:new Date(draft.start).toISOString()},end:{dateTime:new Date(draft.end).toISOString()},
}
const alert=(minutes,method='popup')=>({method,minutes})
const custom=(...overrides)=>({useDefault:false,overrides})
const defaults={useDefault:true}
const list=()=>listGoogleEvents('sim','2028-02-01','2028-03-01',signal)
const save=(next,previous)=>saveGoogleEvent('sim',next,previous,signal)

function fixture(t,...results){
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls.push({method:init.method,fields:url.searchParams.get('fields'),match:init.headers['If-Match'],
      body:init.body&&JSON.parse(init.body)})
    const result=results.shift()
    return result===409?new Response(null,{status:409}):Response.json(result)
  })
  return calls
}

test('la lista distingue los avisos de la cuenta, ninguno, al inicio, por correo y varios',async t=>{
  const options=[defaults,{useDefault:false},custom(),custom(alert(0)),custom(alert(17)),
    custom(alert(60,'email')),custom(alert(5),alert(1440,'email')),custom(alert(-1)),custom(alert(5,'otro'))]
  const calls=fixture(t,{items:options.map((reminders,i)=>({...entry,id:'item'+i,reminders}))})
  const events=await list()
  assert.match(calls[0].fields,/reminders\(useDefault,overrides\(method,minutes\)\)/)
  assert.deepEqual(events.map(currentReminder),['default','none','none',0,17,'keep','keep','keep','keep'])
  assert.deepEqual(events[6].reminderOverrides,options[6].overrides)
  assert.deepEqual(readEvents([...events,{...draft,googleReminder:15}]),[draft])
})

test('al crear o mover se programa un aviso en la aplicación, los de la cuenta o ninguno',async t=>{
  const options=[[undefined,defaults],['default',defaults],['none',custom()],
    ...[0,5,10,15,30,60,120,1440,40320].map(minutes=>[minutes,custom(alert(minutes))])]
  const calls=fixture(t,...options.map(([,reminders])=>({...entry,reminders})))
  for(const [googleReminder,expected] of options){
    const saved=await save({...draft,googleReminder})
    const call=calls.at(-1)
    assert.equal(call.method,'POST')
    assert.equal(call.body.id,draft.id)
    assert.equal(call.body.visibility,'private')
    assert.deepEqual(call.body.reminders,expected)
    assert.match(call.fields,/reminders\(useDefault,overrides\(method,minutes\)\)/)
    assert.equal(currentReminder(saved),googleReminder??'default')
  }
})

test('editar el título deja intactos los avisos, incluidos los de correo o formato desconocido',async t=>{
  const options=[custom(alert(17)),custom(alert(10,'email')),custom(alert(10),alert(60,'email')),
    custom(alert(3,'otro')),{useDefault:false},defaults]
  const calls=fixture(t,...options.flatMap(reminders=>[
    {items:[{...entry,reminders}]},{...entry,reminders,summary:'Otra cita'},
  ]))
  for(const reminders of options){
    const [original]=await list()
    const saved=await save({...draft,title:'Otra cita'},original)
    assert.equal(calls.at(-1).method,'PATCH')
    assert.equal(calls.at(-1).match,entry.etag)
    assert.deepEqual(calls.at(-1).body,{summary:'Otra cita'})
    assert.equal(currentReminder(saved),currentReminder(original))
    const choice=currentReminder(saved)
    if(choice!=='keep')assert.equal(await save({...saved,googleReminder:choice},saved),saved)
  }
  assert.equal(calls.length,options.length*2)
})

test('una elección explícita sustituye solo los avisos y permite apagar o restaurar los predeterminados',async t=>{
  const options=[[0,custom(alert(0))],['none',custom()],['default',defaults]]
  const calls=fixture(t,{items:[{...entry,reminders:custom(alert(30),alert(5,'email'))}]},
    ...options.map(([,reminders])=>({...entry,reminders})))
  let [original]=await list()
  for(const [googleReminder,reminders] of options){
    original=await save({...draft,googleReminder},original)
    assert.deepEqual(calls.at(-1).body,{reminders})
    assert.equal(calls.at(-1).match,entry.etag)
    assert.equal(currentReminder(original),googleReminder)
  }
})

test('recuperar una creación tras un conflicto exige que coincida el aviso completo',async t=>{
  const options=[custom(alert(0)),custom(alert(0,'email')),custom(alert(5)),custom(alert(0),alert(5)),defaults,custom()]
  const calls=fixture(t,...options.flatMap(reminders=>[409,{...entry,reminders}]))
  const next={...draft,googleReminder:0}
  assert.equal(currentReminder(await save(next)),0)
  for(const _ of options.slice(1))await assert.rejects(save(next),{status:409})
  assert.deepEqual(calls.map(c=>c.method),options.flatMap(()=>['POST','GET']))
  assert.ok(calls.every(c=>c.fields.includes('reminders(useDefault,overrides(method,minutes))')))
})

test('se rechazan tiempos inválidos o instrucciones de aviso externas antes de transmitir la cita',async t=>{
  const calls=fixture(t)
  for(const googleReminder of [-1,40321,NaN,1.5,'0','keep',null,{},custom(alert(30,'email'))]){
    await assert.rejects(save({...draft,googleReminder}),{status:400})
  }
  assert.deepEqual(calls,[])
})
