import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarIdentity, DifferentCalendarAccount, verifyCalendarIdentity } from '../src/calendar/identity.ts'

const verification={status:'verified'}
const primaryEmailAddress={emailAddress:'Maria@Example.com',verification}
const google={provider:'google',emailAddress:'maria@example.com',providerUserId:'123456',verification}
const other={...google,emailAddress:'otro@example.com',providerUserId:'789'}
const expected={email:google.emailAddress,subject:google.providerUserId}

test('la cuenta de Google debe corresponder al correo principal verificado de la sesión',()=>{
  assert.deepEqual(calendarIdentity({primaryEmailAddress,externalAccounts:[other,google]}),expected)
  assert.deepEqual(calendarIdentity({primaryEmailAddress,externalAccounts:[other]}),{email:expected.email})
  assert.deepEqual(calendarIdentity({primaryEmailAddress,externalAccounts:[{...google,provider:'microsoft'}]}),{email:expected.email})
  assert.deepEqual(calendarIdentity({primaryEmailAddress,externalAccounts:[{...google,verification:null}]}),{email:expected.email})
  assert.deepEqual(calendarIdentity({externalAccounts:[google]}),expected)
})

test('sin una cuenta verificada inequívoca no hay destino de Calendar',()=>{
  assert.equal(calendarIdentity({externalAccounts:[other,google]}),undefined)
  assert.equal(calendarIdentity({}),undefined)
  assert.equal(calendarIdentity({primaryEmailAddress:{...primaryEmailAddress,verification:null},externalAccounts:[other]}),undefined)
  assert.equal(calendarIdentity({externalAccounts:[{...google,verification:{status:'unverified'}}]}),undefined)
})

const profile={sub:'123456',email:'Maria@Example.com',email_verified:true}
const signal=new AbortController().signal
test('al añadir otra cuenta se usa exclusivamente el correo verificado y el identificador de Google',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({
    ...profile,email:'Otra+Agenda@Example.ORG',sub:'789',name:'No guardar',picture:'https://example.org/foto',
  }))
  assert.deepEqual(await verifyCalendarIdentity('prueba',undefined,signal),{email:'otra+agenda@example.org',subject:'789'})
})

test('sin cuenta preseleccionada también se rechazan perfiles inválidos o sin verificar',async t=>{
  let info
  t.mock.method(globalThis,'fetch',async()=>Response.json(info))
  const invalid=['','maria','@example.org','x@','a@@example.org','a@b',' a@example.org','a b@example.org',
    'a@example.org\n','x'.repeat(250)+'@example.org',false,null]
  for(info of [null,{},[],{...profile,sub:''},{...profile,sub:123},{...profile,email_verified:'true'},
    {...profile,email_verified:false},...invalid.map(email=>({...profile,email}))]){
    await assert.rejects(verifyCalendarIdentity('prueba',undefined,signal),DifferentCalendarAccount)
  }
})

test('la verificación usa solo UserInfo de Google y el token temporal en el encabezado',async t=>{
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo')
    assert.equal(init.headers.Authorization,'Bearer prueba')
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.cache,'no-store')
    assert.equal(init.body,undefined)
    return Response.json(profile)
  })
  await verifyCalendarIdentity('prueba',expected,signal)
  await verifyCalendarIdentity('prueba',{email:expected.email},signal)
})

test('no se conecta otra cuenta, un correo sin verificar o un perfil incompleto',async t=>{
  let info
  t.mock.method(globalThis,'fetch',async()=>Response.json(info))
  for(const changes of [{sub:'otra'},{email:'otro@example.com'},{sub:null},{email:null},{email_verified:false},{email_verified:'true'}]){
    info={...profile,...changes}
    await assert.rejects(verifyCalendarIdentity('ejemplo',expected,signal),DifferentCalendarAccount)
  }
})

test('una comprobación rechazada o cancelada nunca abre el calendario',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('texto privado',{status:401}))
  await assert.rejects(verifyCalendarIdentity('ejemplo',expected,signal),e=>!e.message.includes('privado'))
  t.mock.method(globalThis,'fetch',async()=>Response.json(profile))
  await assert.rejects(verifyCalendarIdentity('ejemplo',expected,AbortSignal.abort()),{name:'AbortError'})
})
