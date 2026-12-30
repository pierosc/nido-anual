import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {validUpdate} from '../api/validation.mjs'
import {useBook} from '../src/useBook.ts'
import {dailyPlan,dateKey,nextDate,readRoutines,scheduled,shiftDay,toggleStep,updateRoutine,weekday} from '../src/routines/model.ts'
import {canSaveRoutines} from '../src/storage.ts'

const routine={
  id:'r1',name:'Cuidado facial',kind:'care',days:[1,3,5],time:'21:30',start:'2026-12-30',
  steps:[{id:'a',name:'Limpiar'},{id:'b',name:'Hidratar'}],done:{}
}

test('el día local se conserva a ambos lados de medianoche y los cálculos cruzan años y cambios de hora',()=>{
  assert.equal(dateKey(new Date(2026,0,1,0,1)),'2026-01-01')
  assert.equal(dateKey(new Date(2026,0,1,23,59)),'2026-01-01')
  assert.equal(shiftDay('2026-12-30',2),'2027-01-01')
  assert.equal(shiftDay('2028-03-01',-1),'2028-02-29')
  assert.equal(shiftDay('2026-03-08',1),'2026-03-09')
  assert.equal(shiftDay('2026-11-02',-1),'2026-11-01')
  assert.equal(weekday('2026-12-27'),0)
  assert.equal(weekday('2026-12-30'),3)
})

test('la planificación empieza en la fecha elegida y se repite sin depender del año del presupuesto',()=>{
  assert.equal(scheduled(routine,'2026-12-28'),false)
  assert.equal(scheduled(routine,routine.start),true)
  assert.equal(scheduled(routine,'2026-12-31'),false)
  assert.equal(scheduled(routine,'2027-01-01'),true)
  assert.equal(scheduled(routine,'2027-02-29'),false)
  assert.equal(nextDate(routine,'2026-12-26'),routine.start)
  assert.equal(nextDate(routine,'2026-12-31'),'2027-01-01')
  assert.equal(nextDate(routine,'2027-01-03'),'2027-01-04')
  assert.equal(nextDate({...routine,days:[0]},'2027-01-04'),'2027-01-10')
})

test('el resumen del día cuenta solo los pasos de esa fecha y muestra al final las rutinas sin hora',()=>{
  const date=routine.start
  const morning={...routine,id:'morning',time:'07:30'}
  const later=toggleStep(routine,date,'b')
  const flexible={...routine,id:'flexible',time:''}
  const list=[flexible,later,morning,{...routine,id:'other',days:[6]}]
  assert.deepEqual(dailyPlan(list,date),{list:[morning,later,flexible],count:6,done:1})
  assert.equal(dailyPlan(list,'2027-01-01').done,0)
  assert.equal(dailyPlan(list,'2026-12-31').count,0)
})

test('el límite de cuenta incluye las rutinas y descuenta las miniaturas que se suben aparte',()=>{
  const book={year:2026,years:{},wishes:{groups:[],items:[{id:'p',photo:'a'.repeat(1024*1024)}]}}
  assert.equal(canSaveRoutines(book,[],[routine]),true)
  const plans=[{title:'b'.repeat(1024*1024)}]
  assert.equal(canSaveRoutines(book,plans,[routine]),false)
  assert.equal(canSaveRoutines({...book,routines:[routine]},plans,[]),true)
})

test('los pasos se marcan y desmarcan por fecha sin modificar otros días',()=>{
  assert.equal(toggleStep(routine,'2026-12-31','a'),routine)
  assert.equal(toggleStep(routine,routine.start,'desconocido'),routine)
  const first=toggleStep(routine,routine.start,'a')
  const second=toggleStep(first,'2027-01-01','b')
  const third=toggleStep(second,routine.start,'a')
  assert.deepEqual(routine.done,{})
  assert.deepEqual(first.done,{'2026-12-30':['a']})
  assert.deepEqual(second.done,{'2026-12-30':['a'],'2027-01-01':['b']})
  assert.deepEqual(third.done,{'2027-01-01':['b']})
})

test('editar mantiene las marcas de los pasos que siguen, aunque cambie el nombre o el orden',()=>{
  const previous={...routine,done:{'2026-12-30':['a','b'],'2027-01-01':['b']}}
  const edited=updateRoutine(previous,{...routine,steps:[{id:'c',name:'Otro paso'},{id:'a',name:'Lavar'}]})
  assert.deepEqual(edited.done,{'2026-12-30':['a']})
  assert.deepEqual(previous.done,{'2026-12-30':['a','b'],'2027-01-01':['b']})
})

test('la lectura ignora rutinas inválidas, duplicados y marcas de días o pasos inexistentes',()=>{
  const dirty={...routine,kind:'otro',time:'24:00',days:[1,1,'2',-1,3,5,7,null],
    steps:[null,...routine.steps,...routine.steps,{id:'c',name:' '}],
    done:{'2026-12-30':['b','b','x'],'2026-02-29':['a'],'2027-01-01':null,foo:['b']}}
  assert.deepEqual(readRoutines({}),[])
  assert.deepEqual(readRoutines([null,{}, {...routine,name:' '},{...routine,steps:[]},{...routine,days:[]},
    {...routine,start:'2026-02-29'},dirty,routine]),
    [{...routine,kind:'custom',time:'',done:{'2026-12-30':['b']}}])
  const large=Array.from({length:101},(_,i)=>({...routine,id:String(i),name:'a'.repeat(100),
    steps:Array.from({length:31},(_,j)=>({id:String(j),name:'b'.repeat(200)}))}))
  const valid=readRoutines(large)
  assert.equal(valid.length,100)
  assert.equal(valid[0].name.length,80)
  assert.equal(valid[0].steps.length,30)
  assert.equal(valid[0].steps[0].name.length,160)
})

function loadBook(cloud=false,source,send){
  let state
  function Reader(){
    state=useBook(cloud,source,send)
    return null
  }
  renderToStaticMarkup(createElement(Reader))
  return state
}

test('una rutina sin presupuesto se recupera al recargar como invitado y queda separada de la cuenta',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const storage=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
  }})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  loadBook().saveRoutines([routine])
  const guest=loadBook()
  assert.deepEqual(guest.record.routines,[routine])
  assert.deepEqual(guest.years,{})
  guest.yearStart(2027)
  assert.equal(loadBook().budget.year,2027)
  assert.deepEqual(loadBook().record.routines,[routine])
  let saved
  const cloud=loadBook(true,{year:2026,years:{}},next=>{saved=next})
  assert.equal(cloud.record.routines,undefined)
  const updated=toggleStep(routine,routine.start,'a')
  cloud.saveRoutines([updated])
  assert.ok(validUpdate({revision:0,data:{book:saved,plans:[]}}))
  assert.deepEqual(loadBook(true,saved).record.routines,[updated])
  assert.deepEqual(loadBook().record.routines,[routine])
})
