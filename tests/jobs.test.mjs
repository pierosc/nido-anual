import assert from 'node:assert/strict'
import {test} from 'node:test'
import {applyGuide,beginGuide,convertGuide,guideEntries,newExtra,newWage} from '../src/guide.ts'
import {copyYear,summarize,withPayroll} from '../src/budget.ts'
import {defaultPayroll} from '../src/payroll.ts'

const person=(...entries)=>({id:'m',name:'Ana',saved:1200,entries})
const job=(name,amount)=>({...newWage(),name,amount})
const save=(owner,draft)=>applyGuide(owner,draft,guideEntries(draft,draft.wage.payroll))

test('dos trabajos y un ingreso freelance conservan identidades y meses al volver a la guía',()=>{
  const a=job('Estudio',2000)
  const b=withPayroll(job('Instituto',0),{...defaultPayroll(2026),gross:1500,pension:'onp',benefit:'none'})
  const freelance={...newExtra('Diseño',5,0),category:'Freelance',amount:80}
  const fixed={...newExtra('Otros ingresos mensuales',0,0),amount:30}
  const owner=person(a,b,freelance,fixed)
  const draft=beginGuide(owner,2026)
  assert.deepEqual(draft.additionalWages,[b])
  assert.deepEqual(draft.untouched,[fixed])
  assert.equal(draft.rows.some(r=>r.key==='otherIncome'),false)
  const util={...newExtra('Utilidades',4,0,b.id),amount:875}
  const bonus={...newExtra('Bono',4,0,a.id),amount:130}
  draft.extras.push(util,bonus)
  const saved=save(owner,draft)
  const {months}=summarize([saved])
  assert.equal(months[0].income,3335)
  assert.equal(months[3].income,4340)
  assert.equal(months[4].income,3415)
  assert.equal(saved.saved,1200)
  assert.deepEqual(save(saved,beginGuide(saved,2026)),saved)
  const edit=beginGuide(saved,2026)
  const changed=applyGuide(saved,edit,guideEntries(edit,undefined,[a,{...b,name:'Colegio'}]))
  assert.equal(changed.entries.find(e=>e.id===util.id).jobId,b.id)
  assert.equal(changed.entries.find(e=>e.id===freelance.id).jobId,undefined)
  assert.equal(changed.entries.length,6)
})

test('el cambio de moneda y la copia de año conservan cada trabajo y sus cobros vinculados',()=>{
  const a=job('Tienda',2000)
  const b=job('Taller',3000)
  const owner=person(a,b,{...newExtra('Comisión',6,0,b.id),amount:400})
  const draft=convertGuide(beginGuide(owner,2026),'USD',.25,'PEN',{USD:.25})
  const converted=save(owner,draft)
  const next=copyYear({year:2026,currency:'USD',people:[converted]},2027).people[0]
  assert.deepEqual(next.entries.map(e=>e.amount),[500,750,100])
  assert.equal(next.saved,300)
  assert.equal(next.entries[2].jobId,b.id)
  assert.equal(summarize([next]).income,15100)
})
