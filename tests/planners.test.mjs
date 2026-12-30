import test from 'node:test'
import assert from 'node:assert/strict'
import { validUpdate } from '../api/validation.mjs'
import { dailyPlan, planKind, readRoutines, unlinkProducts, updateRoutine } from '../src/routines/model.ts'
import { newRoutine } from '../src/routines/plans.ts'
import { workouts, treatments } from '../src/routines/templates.ts'
import { emptyCare, readCare } from '../src/routines/careData.ts'
import { canSaveCare } from '../src/storage.ts'
import { alertId } from '../src/calendar/notifications.ts'
import { dayItems } from '../src/calendar/month.ts'

const date='2026-12-30'
const old={start:date,days:[3,5],time:'07:00',steps:[{id:'a',name:'Primero'}],done:{[date]:['a']}}
const previous=['exercise','care','study','home','rest','custom'].map(kind=>({...old,id:kind,name:'Plan '+kind,kind}))
const product={id:'p',name:'Crema de manos',level:55,zone:'Manos'}

test('los módulos separan los planes antiguos sin modificar identidades, fechas o avances',()=>{
  const rows=readRoutines(previous)
  assert.deepEqual(rows,previous)
  assert.deepEqual(rows.map(planKind),['exercise','care','legacy','legacy','legacy','legacy'])
  for(const kind of ['exercise','care']){
    const visible=rows.filter(r=>planKind(r)===kind)
    const {list,count,done}=dailyPlan(visible,date)
    assert.deepEqual([list[0].kind,count,done],[kind,1,1])
    assert.equal(dailyPlan(visible,'2026-12-31').count,0)
  }
  assert.deepEqual(dayItems(date,[],[],rows).map(s=>s.routine.id).sort(),previous.map(r=>r.id).sort())
})

test('mover una actividad a cuidados conserva el vínculo del aviso y las marcas por fecha',async()=>{
  const before=previous[3]
  const changed=updateRoutine(before,{...before,kind:'care',focus:'Manos',steps:[{...old.steps[0],productId:product.id}]})
  const [restored]=readRoutines([changed])
  assert.equal(planKind(restored),'care')
  assert.equal(await alertId(restored.id),await alertId(before.id))
  assert.deepEqual(restored.done,before.done)
  assert.equal(restored.steps[0].productId,'p')
})

test('cada plantilla genera una copia independiente que se puede guardar y recuperar',()=>{
  for(const t of [...workouts,...treatments]){
    const a=newRoutine(date,t.kind,t)
    const b=newRoutine(date,t.kind,t)
    assert.notEqual(a.id,b.id)
    assert.notEqual(a.steps[0].id,b.steps[0].id)
    assert.deepEqual(readRoutines([a,b]),[a,b])
    assert.deepEqual(a.done,{})
    a.steps[0].name='Otro nombre'
    assert.equal(b.steps[0].name,t.steps[0].name)
  }
})

test('borrar productos mantiene el avance, el diario y los vínculos de otros productos',()=>{
  const care=readCare({products:[product],journal:{[date]:{mood:'Bien',tags:['Frescura']}}})
  const plan={...previous[1],steps:[{...old.steps[0],productId:'retirado',note:'Conservar'},{id:'b',name:'Otro',productId:'p'}]}
  const routines=unlinkProducts([previous[0],plan],care)
  assert.deepEqual(routines[0],previous[0])
  assert.deepEqual(routines[1].done,old.done)
  assert.deepEqual(routines[1].steps,[{...old.steps[0],note:'Conservar'},plan.steps[1]])
  assert.equal(plan.steps[0].productId,'retirado')
  const book={year:2026,years:{},care,routines}
  assert.equal(validUpdate({revision:0,data:{book,plans:[]}}),true)
  assert.equal(canSaveCare(book,[],care,routines),true)
  assert.equal(canSaveCare(book,[],{...care,journal:{[date]:{note:'á'.repeat(470000)}}},routines),false)
  assert.equal(canSaveCare(book,['x'.repeat(950000)],emptyCare(),unlinkProducts(routines,emptyCare())),true)
})

test('se rechazan métricas inválidas y los pasos conservan solo los campos de su sección',()=>{
  const step={...old.steps[0],sets:31,reps:-1,kg:0,minutes:5000,rest:0,productId:'p',note:'  nota  '}
  const [exercise,care]=readRoutines(previous.slice(0,2).map(r=>({...r,steps:[step]})))
  assert.deepEqual(exercise.steps,[{...old.steps[0],note:'nota',kg:0,rest:0}])
  assert.deepEqual(care.steps,[{...old.steps[0],note:'nota',productId:'p'}])
})
