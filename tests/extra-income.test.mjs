import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyGuide, beginGuide, convertGuide, extraIssue, guideEntries, newExtra } from '../src/guide.ts'
import { appliesIn, exportCSV, summarize, withPayroll } from '../src/budget.ts'
import { defaultPayroll, netPayments } from '../src/payroll.ts'

const person=(...entries)=>({id:'p',name:'Ana',entries,saved:0})
const budget=(...people)=>({currency:'PEN',year:2026,people})
const save=(owner,draft,config)=>applyGuide(owner,draft,guideEntries(draft,config))

test('un sueldo extra se deposita en noviembre sin modificar la planilla ni las gratificaciones',()=>{
  const pay={...defaultPayroll(2026),gross:4500,pension:'integra'}
  const regular=netPayments(pay)
  const owner=person()
  const draft=beginGuide(owner,2026)
  const extra=newExtra('Sueldo extra',11,regular[0])
  assert.equal(extra.amount,3755.27)
  assert.equal(extra.category,'Bonificaciones')
  draft.extras.push(extra)
  draft.rows.find(e=>e.key==='chatgpt').value=34.92
  const saved=save(owner,draft,pay)
  const total=summarize([saved])
  assert.equal(total.income,54808.40+3755.27)
  assert.deepEqual(total.months.map(m=>m.income),regular.map((net,i)=>i===10?7510.54:net))
  assert.equal(total.months[0].balance,3720.35)
  assert.equal(total.months[10].balance,7475.62)
  assert.match(exportCSV(budget(saved)),/Noviembre;"PEN";7510\.54;34\.92;7475\.62/)
  assert.equal(appliesIn(extra,11),true)
  assert.equal(appliesIn(extra,12),false)
  assert.deepEqual(save(saved,beginGuide(saved,2026),pay),saved)
})

test('varios extras del mismo mes conservan sus identificadores al editar, mover y quitar',()=>{
  const first=newExtra('Bono',11,0)
  first.amount=150.73
  const second={...newExtra('Bono',11,0),amount:99.27}
  const old={...newExtra('Reembolso',10,0),category:'Otros',amount:25}
  const owner=person(first,second,old)
  const draft=beginGuide(owner,2026)
  assert.equal(draft.extras.length,3)
  assert.deepEqual(draft.untouched,[])
  assert.equal(summarize([save(owner,draft)]).months[10].income,250)
  draft.extras[0].month=6
  draft.extras[0].amount=200
  draft.extras.splice(1,1)
  const saved=save(owner,draft)
  assert.equal(first.amount,150.73)
  assert.equal(first.month,11)
  assert.deepEqual(saved.entries,[{...first,month:6,amount:200},old])
  const other=person({...newExtra('Comisión',11,0),amount:55})
  assert.equal(summarize([saved]).months[10].income,0)
  assert.equal(summarize([saved,other]).months[10].income,55)
})

test('los extras se convierten una vez y no incluyen boletas de un solo mes',()=>{
  const pay=withPayroll({...newExtra('Sueldo',5,0),category:'Sueldo'}, {...defaultPayroll(2026),gross:4000})
  const owner=person(pay)
  const draft=beginGuide(owner,2026)
  assert.deepEqual(draft.untouched,[pay])
  assert.equal(draft.extras.length,0)
  draft.extras.push({...newExtra('Comisión',10,0),amount:300})
  const converted=convertGuide(draft,'USD',0.25,'PEN')
  const result=save(owner,converted)
  const summary=summarize([result])
  assert.equal(summary.months[9].income,75)
  assert.equal(summary.months[10].income,0)
  assert.equal(result.entries.find(e=>e.id===pay.id).payroll.gross,4000)
  assert.deepEqual(save(result,beginGuide(result,2026)),result)
})

test('para guardar un extra se necesita el concepto y un importe neto positivo',()=>{
  const extra=newExtra('',11,0)
  assert.equal(extraIssue([extra]).id,'extra-name-'+extra.id)
  extra.name='Bono'
  for(const amount of [0,-1,NaN,Infinity]){
    assert.equal(extraIssue([{...extra,amount}]).id,'extra-amount-'+extra.id)
  }
  assert.equal(extraIssue([{...extra,amount:1}]),undefined)
})
