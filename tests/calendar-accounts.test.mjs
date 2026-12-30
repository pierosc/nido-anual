import test from 'node:test'
import assert from 'node:assert/strict'
import {
  attachCalendar, calendarKey, disconnectCalendar, expireCalendar, initialCalendars,
  paletteSize, rememberedCalendars,
} from '../src/calendar/accounts.ts'

const personal={email:'ana@example.org',subject:'123'}
const work={email:'trabajo@example.org',subject:'456'}
const family={email:'familia@example.org',subject:'789'}
const primary=calendarKey(personal.email)
const secondary=calendarKey(work.email)
const one={token:'simulado-a',expires:123456}
const two={token:'simulado-b',expires:654321}
const connected=()=>attachCalendar(attachCalendar(initialCalendars(personal),personal,one,true),work,two,true)

test('solo se recuerdan las direcciones secundarias elegidas y nunca los permisos o eventos',()=>{
  const all=attachCalendar(connected(),family,{token:'ejemplo',expires:10},false)
  const saved=rememberedCalendars(all)
  assert.deepEqual(saved,[{email:work.email}])
  const restored=initialCalendars(personal,JSON.stringify(saved))
  assert.equal(restored.length,2)
  assert.deepEqual(restored[0],{...personal,key:primary,provider:'google',primary:true,visible:true,color:0})
  assert.deepEqual(restored[1],{email:work.email,key:secondary,provider:'google',primary:false,visible:true,color:1,remember:true})
  assert.deepEqual(rememberedCalendars(restored),saved)
})

test('restaurar ignora preferencias malformadas, datos ajenos y correos duplicados',()=>{
  for(const raw of [null,'','incompleto','null','false','{}','{"email":"ignorar@example.org"}']){
    assert.deepEqual(initialCalendars(personal,raw),initialCalendars(personal))
  }
  const saved=[null,{},false,{email:42},{email:'incorrecto'},{email:'a@@b.com'},{email:'a b@example.org'},
    {email:'ANA@example.org',subject:'otro',grant:two},{email:'TRABAJO@EXAMPLE.ORG',primary:true,
      provider:'otro',color:99,visible:false,subject:'otro',grant:one,events:[{}]},work]
  assert.deepEqual(initialCalendars(personal,JSON.stringify(saved)),initialCalendars(personal,JSON.stringify([{email:work.email}])))
  const guest=initialCalendars(undefined,JSON.stringify([personal,work]))
  assert.equal(guest.length,2)
  assert.ok(guest.every(a=>!a.primary&&!a.grant&&!a.subject))
})

test('reconectar sustituye la autorización sin duplicar correos, cambiar colores o modificar otra cuenta',()=>{
  const saved=connected()
  assert.equal(calendarKey('  ANA@Example.ORG  '),primary)
  const hidden=saved.map(a=>a.key===secondary?{...a,visible:false}:a)
  const renewed={token:'nuevo',expires:765432}
  const next=attachCalendar(hidden,{...work,email:work.email.toUpperCase()},renewed,false)
  assert.equal(next.length,2)
  assert.equal(next[0],saved[0])
  assert.equal(next[1].key,secondary)
  assert.equal(next[1].color,saved[1].color)
  assert.equal(next[1].visible,true)
  assert.equal(next[1].grant,renewed)
  assert.deepEqual(rememberedCalendars(next),[])
  assert.equal(hidden[1].grant,two)
  assert.equal(hidden[1].visible,false)
})

test('un correo asociado no puede cambiar de identificador ni aparecer en otra cuenta con el mismo identificador',()=>{
  const accounts=connected()
  for(const profile of [{...personal,subject:work.subject},{...work,subject:family.subject},{...family,subject:work.subject}]){
    assert.throws(()=>attachCalendar(accounts,profile,one,true),/no coincide/)
  }
  assert.deepEqual(accounts,connected())
  const remembered=initialCalendars(personal,JSON.stringify([{email:work.email}]))
  assert.equal(attachCalendar(remembered,work,two,true)[1].subject,work.subject)
})

test('una caducidad se aplica solo a la cuenta y la autorización originales, incluso tras reconectar',()=>{
  const accounts=connected()
  assert.equal(expireCalendar(accounts,primary,two),accounts)
  assert.equal(expireCalendar(accounts,secondary,{...two}),accounts)
  const expired=expireCalendar(accounts,secondary,two)
  assert.equal(expired[0],accounts[0])
  assert.equal(expired[1].grant,undefined)
  assert.equal(expired[1].expired,true)
  assert.deepEqual(rememberedCalendars(expired),[{email:work.email}])
  const renewed=attachCalendar(expired,work,{...two},true)
  assert.ok(!renewed[1].expired)
  assert.equal(expireCalendar(renewed,secondary,two),renewed)
  assert.equal(expireCalendar(renewed,primary,one)[1],renewed[1])
})

test('desconectar mantiene el destino principal, retira las demás cuentas y libera sus colores',()=>{
  const accounts=connected()
  const detached=disconnectCalendar(expireCalendar(accounts,primary,one),primary)
  assert.equal(detached[0].primary,true)
  assert.equal(detached[0].email,personal.email)
  assert.equal(detached[0].grant,undefined)
  assert.equal(detached[0].expired,false)
  assert.equal(detached[1],accounts[1])
  const withFamily=attachCalendar(accounts,family,{...one},false)
  const remaining=disconnectCalendar(withFamily,secondary)
  assert.deepEqual(remaining.map(a=>a.email),[personal.email,family.email])
  assert.deepEqual(rememberedCalendars(remaining),[])
  assert.equal(attachCalendar(remaining,work,two,true)[2].color,accounts[1].color)
  assert.equal(disconnectCalendar(attachCalendar([],work,two,true),secondary).length,0)
})

test('los calendarios agotan la paleta antes de reutilizar colores',()=>{
  const saved=Array.from({length:paletteSize+1},(_,i)=>({email:'agenda'+i+'@example.org'}))
  const accounts=initialCalendars(undefined,JSON.stringify(saved))
  assert.equal(new Set(accounts.slice(0,paletteSize).map(a=>a.color)).size,paletteSize)
  assert.ok(accounts.every(a=>a.color>=0&&a.color<paletteSize))
})
