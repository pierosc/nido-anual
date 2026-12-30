import test from 'node:test'
import assert from 'node:assert/strict'
import { exerciseHistory, readResult, readTraining, recorded, results, saveSets, totals } from '../src/routines/exerciseLog.ts'
import { readRoutines, toggleStep, updateRoutine } from '../src/routines/model.ts'

const date='2027-01-01',before='2026-12-31',after='2027-01-02'
const curl={id:'a',name:'Curl',sets:3,reps:10,kg:4.5,rest:60}
const run={id:'b',name:'Correr',minutes:10}
const plan={id:'x',name:'Entrenamiento',kind:'exercise',start:before,days:[4,5,6],time:'',steps:[curl,run],done:{}}
const first=[{reps:8,kg:2.5},{reps:6,kg:3}]

test('se guardan las series parciales sin alterar metas ni el avance de otro día',()=>{
  const active=toggleStep(plan,before,'a')
  const partial=saveSets(active,date,'a',first,false)
  assert.deepEqual(partial.done,{[before]:['a']})
  assert.equal(active.training,undefined)
  assert.equal(recorded(partial,before,'a').length,0)
  assert.deepEqual(recorded(partial,date,'a'),first)
  const completed=saveSets(partial,date,'a',[...first,{reps:10,kg:0}],true)
  assert.equal(recorded(completed,date,'a').length,3)
  assert.deepEqual(completed.done,{[before]:['a'],[date]:['a']})
  assert.deepEqual(readRoutines(JSON.parse(JSON.stringify([completed]))),[completed])
  assert.deepEqual(completed.steps[0],curl)
})

test('la marca rápida conserva las series y se pueden eliminar los resultados por separado',()=>{
  const logged=saveSets(plan,date,'a',first,true)
  const undone=toggleStep(logged,date,'a')
  assert.deepEqual(undone.done,{})
  assert.deepEqual(recorded(undone,date,'a'),first)
  assert.deepEqual(saveSets(logged,date,'a',[],true),toggleStep(plan,date,'a'))
  const second=saveSets(logged,date,'b',[{minutes:25.5}],true)
  const removeOne=saveSets(second,date,'a',[],false)
  assert.deepEqual(recorded(removeOne,date,'b'),[{minutes:25.5}])
  assert.deepEqual(removeOne.done,{[date]:['b']})
})

test('al editar ejercicios se conservan resultados por ID y se retiran los de ejercicios eliminados',()=>{
  const logged=saveSets(plan,date,'a',first,true)
  const renamed=updateRoutine(logged,{...plan,steps:[run,{...curl,name:'Curl de bíceps'}]})
  assert.deepEqual(recorded(renamed,date,'a'),first)
  const removed=updateRoutine(logged,{...plan,steps:[run]})
  assert.equal(removed.training,undefined)
  assert.deepEqual(removed.done,{})
})

test('solo se cuentan registros históricos reales y las marcas heredadas no inventan pesos ni series',()=>{
  const active=toggleStep(plan,before,'a')
  const logged=saveSets(saveSets(active,date,'a',first,false),date,'b',[{minutes:2.1},{minutes:0.2}],true)
  const history=exerciseHistory([toggleStep(logged,after,'a')],date)
  assert.deepEqual(history.map(row=>[row.date,row.exercise.id,row.complete]),[[date,'a',false],[date,'b',true],[before,'a',true]])
  assert.deepEqual(totals(history),{complete:2,series:4,reps:14,kg:3,minutes:2.3})
  assert.equal(results([{reps:8,kg:0},{reps:8,kg:0}]),'2 × 8 rep. · 0 kg')
})

test('descarta entradas corruptas al recuperar fechas, identificadores y resultados de series',()=>{
  const valid={stepId:'a',sets:first}
  const invalid=[null,{},'abc',{kg:5},{reps:-1},{reps:10.5},{minutes:NaN},{minutes:0.001},{reps:10,kg:2001},{minutes:1,kg:Infinity}]
  assert.ok(invalid.every(set=>!readResult(set)))
  assert.equal(readTraining(null,plan.steps),undefined)
  const dirty={bad:[valid],'2027-02-29':[valid],[before]:[null,{stepId:'missing',sets:first}],
    [date]:[{stepId:'a',sets:invalid},valid,valid], [after]:[{stepId:'b',sets:Array(32).fill({minutes:5})}]}
  const clean=readTraining(dirty,plan.steps)
  assert.deepEqual(Object.keys(clean),[date,after])
  assert.deepEqual(clean[date],[valid])
  assert.equal(clean[after][0].sets.length,30)
})
