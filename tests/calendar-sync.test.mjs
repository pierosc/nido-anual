import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { calendarSync } from '../src/calendar/useGoogleEvents.ts'
import { readEvents } from '../src/calendar/model.ts'
import { dayItems } from '../src/calendar/month.ts'

const february=['2028-02-01','2028-03-01']
const march=['2028-03-01','2028-04-01']
const appointment={id:'abcd1',title:'Cita',description:'',location:'',allDay:true,start:'2028-02-29',end:'2028-02-29'}
const entry=summary=>({
  id:appointment.id,summary,etag:'"v1"',organizer:{self:true},start:{date:appointment.start},end:{date:'2028-03-01'},
})
const connection=key=>({
  provider:'google',key,email:key+'@example.org',primary:key==='a',visible:true,color:0,
  grant:{token:key,expires:Date.now()+3600000},
})

// Las respuestas pueden llegar en cualquier orden, incluso después de cancelar.
function fixture(t){
  const calls=[],expired=[]
  let view
  t.mock.method(globalThis,'fetch',(url,options)=>{
    const {promise,resolve}=Promise.withResolvers()
    calls.push({
      token:new Headers(options.headers).get('Authorization').slice(7),url:new URL(url),
      method:options.method,signal:options.signal,body:options.body&&JSON.parse(options.body),
      async reply(data){
        resolve(typeof data==='number'?new Response(null,{status:data}):Response.json(data))
        await setImmediate()
      },
    })
    return promise
  })
  const sync=calendarSync(next=>{view=next})
  t.after(()=>sync.stop())
  return {
    ...sync,calls,expired,get view(){return view},
    show(accounts,range=february){sync.configure(accounts,(key,grant)=>expired.push({key,grant}),...range)},
  }
}

test('dos calendarios con el mismo ID de evento conservan títulos, claves y estados independientes',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  sync.show([connection('a'),connection('b'),{...connection('c'),grant:undefined}])
  assert.deepEqual(calls.map(c=>c.token),['a','b'])
  await calls[1].reply({items:[entry('Reunión')]})
  assert.ok(sync.view.status.b.updated)
  assert.equal(sync.view.status.b.reading,false)
  assert.equal(sync.view.status.a.reading,true)
  await calls[0].reply({items:[entry('Entrenamiento')]})
  assert.equal(sync.view.reading,false)
  const {events}=sync.view
  assert.deepEqual(events.map(e=>[e.accountKey,e.title]),[['a','Entrenamiento'],['b','Reunión']])
  const slots=dayItems(appointment.start,[appointment],events,[])
  assert.equal(new Set(slots.map(s=>s.key)).size,3)
  assert.deepEqual(readEvents([...events,{...appointment,accountKey:'a'}]),[])
  const retry=sync.refresh('b')
  await sync.refresh('b')
  assert.deepEqual(calls.map(c=>c.token),['a','b','b'])
  await calls[2].reply(403)
  await retry
  assert.ok(sync.view.status.b.error)
  assert.equal(sync.view.status.a.error,'')
  assert.deepEqual(sync.view.events,events)
  const all=sync.refresh()
  await calls[3].reply({items:[]})
  await calls[4].reply({items:[entry('Reprogramada')]})
  await all
  assert.equal(sync.view.status.b.error,'')
  assert.deepEqual(sync.view.events.map(e=>e.title),['Reprogramada'])
})

test('al cambiar de mes o de autorización nunca se muestran lecturas antiguas ni se vence la nueva sesión',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  const a=connection('a'),b=connection('b')
  sync.show([a,b])
  await calls[0].reply({items:[entry('Febrero')]})
  sync.show([a,b],march)
  assert.ok(calls[1].signal.aborted)
  assert.deepEqual(sync.view.events,[])
  assert.equal(calls[2].url.searchParams.get('timeMin'),new Date('2028-03-01T00:00').toISOString())
  const replacement={...connection('a'),grant:{...a.grant,token:'nuevo'}}
  sync.show([replacement,b],march)
  assert.ok(calls[2].signal.aborted)
  assert.equal(calls[3].signal.aborted,false)
  assert.equal(calls[4].token,'nuevo')
  await calls[4].reply({items:[]})
  await calls[3].reply({items:[]})
  await calls[1].reply({items:[entry('Lectura tardía')]})
  await calls[2].reply(401)
  assert.deepEqual(sync.expired,[])
  assert.deepEqual(sync.view.events,[])
  assert.equal(sync.view.reading,false)
})

test('una autorización vencida o rechazada se retira solo de la cuenta correspondiente',async t=>{
  const sync=fixture(t)
  const a=connection('a'),b=connection('b'),c=connection('c')
  c.grant.expires=Date.now()-1
  sync.show([a,b,c])
  assert.equal(sync.calls.length,2)
  await sync.calls[0].reply(401)
  await sync.calls[1].reply({items:[entry('Otra cuenta')]})
  assert.deepEqual(sync.expired,[{key:'c',grant:c.grant},{key:'a',grant:a.grant}])
  assert.equal(sync.expired[1].grant,a.grant)
  assert.equal(sync.view.events[0].accountKey,'b')
  assert.ok(await sync.change('a',appointment))
  assert.equal(sync.calls.length,2)
})

test('ocultar cancela la lectura, permite crear y no muestra nada hasta volver a activar la cuenta',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  const a=connection('a'),b=connection('b')
  sync.show([a,b])
  await calls[0].reply({items:[entry('Visible')]})
  sync.show([a,{...b,visible:false}])
  assert.ok(calls[1].signal.aborted)
  await calls[1].reply({items:[entry('Oculta')]})
  await sync.refresh('b')
  assert.equal(calls.length,2)
  const pending=sync.change('b',appointment)
  assert.equal(calls[2].method,'POST')
  assert.equal(calls[2].token,'b')
  await calls[2].reply(entry('Cita'))
  assert.equal(await pending,'')
  assert.equal(sync.view.saving,false)
  assert.equal(calls.length,3)
  assert.deepEqual(sync.view.events.map(e=>e.title),['Visible'])
  sync.show([a,b])
  assert.equal(calls[3].token,'b')
  await calls[3].reply({items:[entry('Cita')]})
  assert.deepEqual(sync.view.events.map(e=>e.title),['Visible','Cita'])
})

test('editar y eliminar exige la cuenta original y no bloquea cambios simultáneos en otras cuentas',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  sync.show([connection('a'),connection('b')])
  await calls[0].reply({items:[entry('A')]})
  await calls[1].reply({items:[entry('B')]})
  const [a,b]=sync.view.events
  assert.ok(await sync.change('b',appointment,a))
  assert.ok(await sync.change('b',a,b))
  assert.ok(await sync.change('b',a))
  assert.ok(await sync.change('a',null,b))
  assert.ok(await sync.change('a',null,{...a,accountKey:undefined}))
  assert.ok(await sync.change('a',null))
  assert.equal(calls.length,2)
  const stale=sync.refresh('a')
  const update=sync.change('a',appointment,a)
  assert.ok(calls[2].signal.aborted)
  assert.ok(await sync.change('a',null,a))
  const remove=sync.change('b',null,b)
  assert.deepEqual(calls.slice(3).map(c=>[c.method,c.token]),[['PATCH','a'],['DELETE','b']])
  assert.deepEqual(calls[3].body,{summary:'Cita'})
  await calls[4].reply(204)
  assert.equal(await remove,'')
  assert.equal(sync.view.saving,true)
  assert.deepEqual(sync.view.events,[a])
  await calls[3].reply(entry('Cita'))
  assert.equal(await update,'')
  assert.equal(sync.view.saving,false)
  await calls[2].reply({items:[entry('A')]})
  await stale
  assert.deepEqual(sync.view.events.map(e=>[e.accountKey,e.title]),[['a','Cita']])
  assert.deepEqual(calls.slice(5).map(c=>[c.method,c.token]),[['GET','b'],['GET','a']])
  await calls[5].reply({items:[]})
  await calls[6].reply({items:[entry('Cita')]})
  assert.equal(sync.view.reading,false)
})

test('una escritura pendiente respeta el nuevo mes y se cancela si se desconecta su cuenta',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  const a=connection('a')
  sync.show([a])
  const first=sync.change('a',appointment)
  sync.show([a],march)
  assert.equal(calls[1].signal.aborted,false)
  await calls[1].reply(entry('Cita'))
  assert.equal(await first,'')
  assert.deepEqual(sync.view.events,[])
  assert.equal(calls[2].url.searchParams.get('timeMin'),new Date('2028-03-01T00:00').toISOString())
  const second=sync.change('a',appointment)
  sync.show([],march)
  assert.ok(calls[3].signal.aborted)
  await calls[3].reply(entry('Cita'))
  assert.ok(await second)
  assert.equal(calls.length,4)
  assert.deepEqual(sync.view.events,[])
  assert.equal(sync.view.saving,false)
})

test('renovar la misma cuenta durante una escritura conserva el envío y usa el permiso nuevo al refrescar',async t=>{
  const sync=fixture(t)
  const a={...connection('a'),subject:'persona',persistent:true}
  sync.show([a])
  const writing=sync.change('a',appointment)
  const renewed={...a,grant:{...a.grant,token:'actualizado'}}
  sync.show([renewed])
  assert.equal(sync.calls[1].signal.aborted,false)
  assert.equal(sync.calls.length,2)
  await sync.calls[1].reply(entry('Cita'))
  assert.equal(await writing,'')
  assert.deepEqual(sync.calls.map(c=>[c.method,c.token]),[['GET','a'],['POST','a'],['GET','actualizado']])
  const second=sync.change('a',appointment)
  sync.show([{...renewed,subject:'otra-persona',grant:{...renewed.grant,token:'otra'}}])
  assert.ok(sync.calls[3].signal.aborted)
  await sync.calls[3].reply(entry('Otra'))
  assert.ok(await second)
})

test('desmontar cancela todas las operaciones y evita que una respuesta tardía cambie otra sesión',async t=>{
  const sync=fixture(t)
  const {calls}=sync
  const a=connection('a'),b=connection('b')
  sync.show([a,b])
  const writing=sync.change('a',appointment)
  sync.stop()
  assert.ok(calls.every(call=>call.signal.aborted))
  sync.show([connection('c')])
  await calls[3].reply({items:[entry('Otro usuario')]})
  await calls[0].reply(401)
  await calls[1].reply({items:[entry('No mostrar')]})
  await calls[2].reply(401)
  assert.ok(await writing)
  assert.deepEqual(sync.expired,[])
  assert.deepEqual(sync.view.events.map(e=>e.title),['Otro usuario'])
})
