import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { calendarSession } from '../src/calendar/session.ts'
import { calendarKey, initialCalendars, rememberedCalendars } from '../src/calendar/accounts.ts'
import { DifferentCalendarAccount } from '../src/calendar/identity.ts'

const ana={email:'ana@example.org',subject:'persona'}
const work={email:'trabajo@example.org',subject:'oficina'}
const primary=calendarKey(ana.email)
const secondary=calendarKey(work.email)
const reject=status=>Promise.reject(Object.assign(new Error(),{status}))
const permission=(profile,token='temporal')=>({...profile,grant:{token,expires:Date.now()+3600000}})

function fixture(t,rows=[ana]){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()})
  const calls=[]
  const service={
    list:async()=>({enabled:true,accounts:rows}),
    refresh:async({subject})=>permission(rows.find(row=>row.subject===subject),'renovado'+calls.length),
    connect:async()=>permission(work),
    disconnect:async()=>({ok:true}),
  }
  const session=calendarSession(initialCalendars(ana),async(path,body,signal)=>{
    calls.push({path,body,signal})
    return service[path==='/calendar/connections'?'list':path.slice('/calendar/'.length)](body)
  })
  const account=(key=primary)=>session.getSnapshot().accounts.find(a=>a.key===key)
  t.after(()=>session.stop())
  return {session,account,calls,service,async tick(ms=0){t.mock.timers.tick(ms);await setImmediate()}}
}

test('iniciar sesión recupera cada correo por separado y los renueva sin mostrar un calendario oculto',async t=>{
  const {session,calls,account,tick}=fixture(t,[ana,work])
  await session.restore()
  await tick()
  assert.equal(session.getSnapshot().mode,'enabled')
  assert.deepEqual(calls.map(c=>[c.path,c.body]),[
    ['/calendar/connections',undefined],['/calendar/refresh',{subject:ana.subject}],['/calendar/refresh',{subject:work.subject}],
  ])
  const before=account(secondary)
  assert.notEqual(account().grant.token,before.grant.token)
  assert.deepEqual(rememberedCalendars(session.getSnapshot().accounts),[])
  session.toggle(secondary)
  await tick(3539999)
  assert.equal(calls.length,3)
  await tick(1)
  assert.equal(calls.length,5)
  assert.notEqual(account(secondary).grant.token,before.grant.token)
  assert.equal(account(secondary).visible,false)
  assert.equal(account(secondary).color,before.color)
  session.expire(secondary,before.grant)
  assert.equal(calls.length,5)
})

test('el canje envía solo el código y la identidad esperada y comprueba la respuesta',async t=>{
  const {session,calls,account,service}=fixture(t,[])
  await session.restore()
  const signal=new AbortController().signal
  await assert.rejects(session.exchange('uno',ana,signal),DifferentCalendarAccount)
  assert.equal(account().grant,undefined)
  service.connect=async()=>({...permission(ana),secret:'ignorado'})
  await session.exchange('dos',{...ana,key:primary,grant:'no enviar'},signal)
  assert.deepEqual(calls.at(-1).body,{code:'dos',...ana})
  assert.equal(account().persistent,true)
  assert.equal(account().grant.token,'temporal')
  assert.equal(account().secret,undefined)
  await session.disconnect(primary)
  assert.equal(account().grant,undefined)
  assert.ok(!account().persistent)
  assert.deepEqual(calls.at(-1).body,{subject:ana.subject})
})

test('el acceso temporal no guarda permisos en el servidor ni intenta renovarlos',async t=>{
  const {session,calls,account,tick}=fixture(t,[])
  await session.restore()
  const grant={token:'temporal',expires:Date.now()+5000}
  session.connect(work,grant,true)
  assert.deepEqual(rememberedCalendars(session.getSnapshot().accounts),[{email:work.email}])
  await tick(5000)
  assert.equal(account(secondary).expired,true)
  await session.disconnect(secondary)
  assert.deepEqual(calls.map(c=>c.path),['/calendar/connections'])
  const guest=calendarSession([])
  await guest.restore()
  assert.equal(guest.getSnapshot().mode,'temporary')
})

test('la autorización rechazada por Google se renueva una vez sin caer en un bucle de 401',async t=>{
  const {session,calls,account,tick}=fixture(t)
  await session.restore()
  await tick()
  session.expire(primary,account().grant)
  await tick()
  assert.equal(calls.length,3)
  assert.ok(account().grant)
  session.expire(primary,account().grant)
  await tick(30000)
  assert.equal(calls.length,3)
  assert.equal(account().expired,true)
  assert.equal(account().grant,undefined)
})

test('un error temporal se reintenta y una autorización revocada o incorrecta requiere reconexión',async t=>{
  const {session,service,account,calls,tick}=fixture(t)
  service.refresh=async()=>reject(503)
  await session.restore()
  await tick()
  assert.ok(account().retry)
  service.refresh=async()=>permission(ana)
  await tick(30000)
  assert.ok(account().grant)
  for(const code of [403,409,410]){
    service.refresh=async()=>reject(code)
    await session.renew(primary)
    assert.equal(account().expired,true)
    const count=calls.length
    await tick(120000)
    assert.equal(calls.length,count)
    service.refresh=async()=>permission(ana)
    await session.restore()
    await tick()
    assert.ok(account().grant)
  }
  service.refresh=async()=>permission(work)
  await session.renew(primary)
  assert.equal(account().grant,undefined)
  assert.equal(account().expired,true)
})

test('un calendario no existe más en esta sesión si otro dispositivo lo retiró',async t=>{
  const rows=[ana,work]
  const {session,service,account,tick}=fixture(t,rows)
  await session.restore()
  await tick()
  service.refresh=async()=>reject(404)
  await session.renew(secondary)
  assert.equal(account(secondary),undefined)
  rows.length=0
  await session.restore()
  assert.equal(account().primary,true)
  assert.ok(!account().persistent)
  assert.equal(account().grant,undefined)
})

test('una respuesta tardía al renovar o consultar no puede deshacer una desconexión',async t=>{
  const {session,service,account,calls,tick}=fixture(t,[work])
  const refresh=Promise.withResolvers()
  service.refresh=()=>refresh.promise
  await session.restore()
  const pending=calls.at(-1)
  const list=Promise.withResolvers()
  service.list=()=>list.promise
  const restoring=session.restore()
  const listing=calls.at(-1)
  await session.disconnect(secondary)
  assert.ok(pending.signal.aborted&&listing.signal.aborted)
  refresh.resolve(permission(work))
  list.resolve({enabled:true,accounts:[work]})
  await restoring
  await tick()
  assert.equal(account(secondary),undefined)
})

test('volver a la pestaña en pleno borrado no vuelve a registrar la cuenta eliminada',async t=>{
  const {session,service,account,tick}=fixture(t,[work])
  await session.restore()
  await tick()
  const removal=Promise.withResolvers()
  const query=Promise.withResolvers()
  service.disconnect=()=>removal.promise
  service.list=()=>query.promise
  const deleting=session.disconnect(secondary)
  const restoring=session.restore()
  removal.resolve({ok:true})
  await deleting
  query.resolve({enabled:true,accounts:[work]})
  await restoring
  await tick()
  assert.equal(account(secondary),undefined)
})

test('al fallar Desconectar la cuenta se conserva y se permite volver a intentar',async t=>{
  const {session,service,account,tick}=fixture(t,[work])
  await session.restore()
  await tick()
  const previous=account(secondary).grant
  service.disconnect=()=>reject(503)
  await session.disconnect(secondary)
  assert.equal(account(secondary).grant,previous)
  assert.ok(account(secondary).removeFailed)
  service.disconnect=async()=>({ok:true})
  await session.disconnect(secondary)
  assert.equal(account(secondary),undefined)
})

test('cerrar sesión cancela consultas y reintentos incluso aunque el servidor responda tarde',async t=>{
  const {session,service,account,calls,tick}=fixture(t)
  const pending=Promise.withResolvers()
  service.refresh=()=>pending.promise
  await session.restore()
  session.stop()
  assert.ok(calls.at(-1).signal.aborted)
  pending.resolve(permission(ana))
  await tick(3600000)
  assert.equal(calls.length,2)
  assert.equal(account().grant,undefined)
})
