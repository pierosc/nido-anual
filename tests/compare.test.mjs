import test from 'node:test'
import assert from 'node:assert/strict'
import {compareBudget} from '../src/mail/compare.ts'
import {defaultPayroll} from '../src/payroll.ts'

function example() {
  return {
    year: 2026, currency: 'PEN',
    people: [
      {id:'a', name:'Andrea', saved:120, entries:[
        {id:'sal', name:'Sueldo', kind:'income', category:'Sueldo', month:0, amount:2200},
        {id:'food', name:'Comidas', kind:'expense', category:'Alimentación', month:0, amount:400},
        {id:'class', name:'Curso', kind:'expense', category:'Educación', month:0, firstMonth:3, lastMonth:7, amount:200},
        {id:'bike', name:'Bicicleta', kind:'expense', category:'Transporte', month:2, intervalMonths:3, paymentDay:8, amount:40}
      ]},
      {id:'b', name:'Blanca', saved:0, entries:[
        {id:'store', name:'Compras', kind:'expense', category:'Alimentación', month:5, amount:80}
      ]}
    ],
    actuals: [
      {id:'1', personId:'a', name:'Ingreso', kind:'income', date:'2026-05-31', category:'Sueldo', amount:2400},
      {id:'2', personId:'a', name:'Restaurante', kind:'expense', date:'2026-05-01', category:'alimentacion', amount:51.20},
      {id:'3', personId:'b', name:'Mercado', kind:'expense', date:'2026-05-03', category:'Alimentación ', amount:435.85},
      {id:'4', personId:'a', name:'Médico', kind:'expense', date:'2026-05-22', category:'Salud', amount:100},
      {id:'5', personId:'a', name:'Taxi', kind:'expense', date:'2026-06-01', category:'Transporte', amount:52.5},
    ]
  }
}

test('contrasta por mes, agrupa categorías y muestra gastos sin plan y planes sin confirmaciones',()=>{
  const budget=example()
  const before=structuredClone(budget)
  const result=compareBudget(budget,5,'')
  assert.equal(result.count,4)
  assert.deepEqual(result.income,{planned:2200,actual:2400,difference:200})
  assert.deepEqual(result.expenses,{planned:720,actual:587.05,difference:-132.95})
  assert.deepEqual(result.categories,[
    {name:'Alimentación',planned:480,actual:487.05,difference:7.05},
    {name:'Salud',planned:0,actual:100,difference:100},
    {name:'Educación',planned:200,actual:null,difference:null},
    {name:'Transporte',planned:40,actual:null,difference:null},
  ])
  assert.deepEqual(budget,before)
})

test('filtra a una persona tanto en el presupuesto como en los cobros y pagos reales',()=>{
  const a=compareBudget(example(),5,'a')
  assert.equal(a.count,3)
  assert.deepEqual(a.expenses,{planned:640,actual:151.2,difference:-488.8})
  const b=compareBudget(example(),5,'b')
  assert.equal(b.count,1)
  assert.deepEqual(b.income,{planned:0,actual:null,difference:null})
  assert.deepEqual(b.expenses,{planned:80,actual:435.85,difference:355.85})
})

test('el año respeta cuotas mensuales y trimestrales, fecha válida e importe confirmado una sola vez por id',()=>{
  const b=example()
  const taxi=b.actuals.at(-1)
  b.actuals.push(taxi,{...taxi,id:'6',date:'2027-05-01'},{...taxi,id:'7',date:'2026-02-29'})
  const result=compareBudget(b,0,'')
  assert.equal(result.count,5)
  assert.deepEqual(result.income,{planned:26400,actual:2400,difference:-24000})
  assert.deepEqual(result.expenses,{planned:6040,actual:639.55,difference:-5400.45})
  assert.deepEqual(result.categories.find(c=>c.name==='Transporte'),
    {name:'Transporte',planned:160,actual:52.5,difference:-107.5})
})

test('la falta de confirmaciones no se registra como ahorro y no modifica el plan de gastos',()=>{
  const b=example()
  delete b.actuals
  const result=compareBudget(b,6,'')
  assert.equal(result.count,0)
  assert.deepEqual(result.income,{planned:2200,actual:null,difference:null})
  assert.deepEqual(result.expenses,{planned:600,actual:null,difference:null})
})

test('el valor de referencia incluye los netos de la planilla y del pago adicional en su mes',()=>{
  const b=example()
  const person=b.people[0]
  person.entries[0].payroll={...defaultPayroll(2026),gross:4500,pension:'integra'}
  person.entries.push({id:'nov',name:'Extra',kind:'income',category:'Bonificaciones',jobId:'sal',month:11,
    amount:4500,grossExtra:{pension:true}})
  b.actuals.push({id:'6',personId:'a',name:'Abono de planilla',kind:'income',category:'Sueldo',date:'2026-11-30',amount:7199.57})
  assert.deepEqual(compareBudget(b,11,'a').income,{planned:7199.57,actual:7199.57,difference:0})
  assert.deepEqual(compareBudget(b,10,'a').income,{planned:3755.27,actual:null,difference:null})
})
