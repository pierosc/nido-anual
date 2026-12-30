import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { validUpdate } from '../api/validation.mjs'
import { useBook } from '../src/useBook.ts'
import { canSaveSection } from '../src/storage.ts'
import { calendarGrid, dayItems, moveMonth, timeLabel } from '../src/calendar/month.ts'
import { dateKey, shiftDay, weekday } from '../src/routines/model.ts'

const note={id:'n',title:'Lista',text:'Llaves\nCámara',color:'mint',pinned:true,updated:123}
const event={id:'a',title:'Cena',description:'',location:'Casa',allDay:false,start:'2026-12-31T21:00',end:'2027-01-01T00:30'}
const routine={id:'a',kind:'care',name:'Cuidado personal',days:[5],time:'09:30',start:'2027-01-01',
  steps:[{id:'s',name:'Lavar'}],done:{'2027-01-01':['s']}}
const wishes={groups:[{id:'g',name:'Regalos',icon:'🎁'}],items:[]}

// Un montaje nuevo del hook simula cargar la última versión en otra página.
function books(t){
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const local=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>local.get(key),setItem:(key,value)=>local.set(key,value)
  }})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  let account={year:2026,years:{}}
  return (cloud=false)=>{
    let state
    function Reader(){
      state=useBook(cloud,cloud?account:undefined,next=>{account=structuredClone(next)})
      return null
    }
    renderToStaticMarkup(createElement(Reader))
    return state
  }
}

for(const [section,save,value,label] of [['notes','saveNotes',note,'una nota'],['events','saveEvents',event,'un evento']]){
  test('el invitado recupera '+label+' sin crear un presupuesto ni otros datos',t=>{
    const load=books(t)
    load()[save]([value])
    const guest=load()
    assert.deepEqual(guest.record[section],[value])
    assert.deepEqual(guest.years,{})
    assert.equal(load(true).record[section],undefined)
  })
}

test('editar una nota o una cita y cambiar de año conserva los demás módulos en cada espacio',t=>{
  const load=books(t)
  for(const cloud of [false,true]){
    const book=()=>load(cloud)
    const name=cloud?'Cuenta':'Invitado'
    book().saveNotes([note])
    book().saveEvents([event])
    book().saveWishes(wishes)
    book().saveRoutines([routine])
    book().yearStart(2026)
    const previous=book().budget
    book().yearStart(2027,true)
    const next=book().budget
    book().saveNotes([{...note,title:name}])
    book().saveEvents([{...event,description:name}])
    const record=book().record
    assert.deepEqual(record,{
      year:2027,years:{2026:previous,2027:next},routines:[routine],wishes,
      notes:[{...note,title:name}],events:[{...event,description:name}],
    })
    assert.ok(validUpdate({revision:0,data:{book:record,plans:[]}}))
  }
  assert.equal(load().record.notes[0].title,'Invitado')
  assert.equal(load().record.events[0].description,'Invitado')
  load().saveNotes([])
  load().saveEvents([])
  assert.equal(load(true).record.notes[0].title,'Cuenta')
  assert.equal(load(true).record.events[0].description,'Cuenta')
})

test('el límite mide todo el libro en bytes, sustituye las fotos por sus claves y permite liberar espacio',()=>{
  const book={year:2026,years:{},wishes:{...wishes,items:[{id:'foto',photo:'a'.repeat(1024*1024)}]}}
  const large=Array.from({length:24},(_,i)=>({...note,id:String(i),text:'á'.repeat(20000)}))
  assert.equal(canSaveSection(book,[],'notes',[note]),true)
  assert.equal(canSaveSection(book,[],'events',[event]),true)
  assert.equal(canSaveSection(book,[],'notes',large),false)
  const full={...book,notes:large,events:[event]}
  assert.equal(canSaveSection(full,[],'events',[event,{...event,id:'otra'}]),false)
  assert.equal(canSaveSection(full,[],'events',[]),true)
  assert.equal(canSaveSection(full,[],'notes',large.slice(1)),true)
  assert.equal(canSaveSection(book,[{title:'x'.repeat(1024*1024)}],'notes',[note]),false)
})

test('avanzar o retroceder conserva el número del día y se ajusta al último día disponible',()=>{
  assert.equal(moveMonth('2026-12-31',1),'2027-01-31')
  assert.equal(moveMonth('2027-01-01',-1),'2026-12-01')
  assert.equal(moveMonth('2027-03-31',-1),'2027-02-28')
  assert.equal(moveMonth('2028-01-31',1),'2028-02-29')
  assert.equal(moveMonth('2028-02-29',12),'2029-02-28')
})

test('la cuadrícula incluye semanas completas de lunes a domingo y excluye el lunes siguiente',()=>{
  for(const [date,from,until,count] of [
    ['2027-01-01','2026-12-28','2027-02-01',35],
    ['2027-02-14','2027-02-01','2027-03-01',28],
    ['2027-05-31','2027-04-26','2027-06-07',42],
    ['2028-02-29','2028-01-31','2028-03-06',35],
  ]){
    const grid=calendarGrid(date)
    assert.equal(grid.from,from)
    assert.equal(grid.until,until)
    assert.equal(weekday(grid.from),1)
    assert.equal(weekday(grid.days.at(-1)),0)
    assert.equal(grid.days.length,count)
    assert.deepEqual(grid.days,Array.from({length:count},(_,i)=>shiftDay(from,i)))
    assert.equal(grid.days.includes(date),true)
    assert.equal(grid.days.includes(until),false)
  }
})

test('la agenda local distingue las fuentes aunque compartan ID y ordena las citas y rutinas por hora',()=>{
  const today=dateKey(new Date(2027,0,1,0,1))
  const yesterday=dateKey(new Date(2026,11,31,23,59))
  const remote={...event,title:'Viaje',allDay:true,start:yesterday,end:today,etag:'"1"',readOnly:false,recurring:false,htmlLink:''}
  const late={...event,id:'b',title:'Café',start:today+'T15:00',end:today+'T16:00'}
  const midnight={...event,id:'c',title:'Fin de año',end:today+'T00:00'}
  const agenda=date=>dayItems(date,[late,midnight,event],[remote],[routine])
  const items=agenda(today)
  assert.deepEqual(items.map(i=>[i.title,i.source,i.time]),[
    ['Cena','nido',''],['Viaje','google',''],['Cuidado personal','routine','09:30'],['Café','nido','15:00'],
  ])
  assert.equal(new Set(items.map(i=>i.key)).size,4)
  assert.deepEqual(items.map(i=>timeLabel(i,today)),['Hasta las 00:30','Todo el día','09:30','15:00 – 16:00'])
  assert.equal(timeLabel(agenda(yesterday).find(i=>i.event===event),yesterday),'Desde las 21:00')
  assert.deepEqual(agenda('2027-01-02'),[])
  assert.deepEqual(agenda('2027-01-08').map(i=>i.routine),[routine])
})
