import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPayroll, netPayments } from '../src/payroll.ts'
import { convertBudget, summarize, withPayroll } from '../src/budget.ts'
import { originalSalary, salaryMoney, salaryCurrencies } from '../src/salaryMoney.ts'

const rates={PEN:1,USD:0.25,EUR:0.2,MXN:5,COP:1000}
const salary={id:'salary',kind:'income',name:'Sueldo',category:'Sueldo',amount:0,month:0}
const book=(currency,entry)=>({currency,year:2026,people:[{name:'Ana',id:'a',saved:0,entries:[entry]}]})
const row=b=>b.people[0].entries[0]
const form={...defaultPayroll(2026),pension:'onp'}
const original=originalSalary('PEN')

test('las cinco opciones conservan el neto original y lo convierten una sola vez',()=>{
  assert.deepEqual(salaryCurrencies,['PEN','USD','EUR','MXN','COP'])
  for(const unit of salaryCurrencies)for(const budget of salaryCurrencies){
    const net=3000*rates[unit]
    const input={original,unit,budget,grossMode:false,form,net}
    const {missing,converted,netSalary}=salaryMoney(input,rates)
    assert.equal(missing,false)
    assert.equal(converted,3000*rates[budget])
    const entry={...salary,amount:converted,netSalary}
    const again=originalSalary(budget,entry)
    assert.equal(again.unit,unit)
    assert.equal(again.net,net)
    assert.equal(salaryMoney({...input,original:again}).converted,converted)
    assert.equal(summarize(book(budget,entry).people).income,converted*12)
    const restored=row(convertBudget(book(budget,entry),unit,rates[unit]/rates[budget],rates))
    assert.equal(restored.amount,net)
    assert.equal(restored.netSalary,undefined)
  }
})

test('la planilla usa el bruto en PEN aunque el sueldo, el presupuesto y el cálculo tengan tres monedas distintas',()=>{
  for(const unit of salaryCurrencies)for(const budget of salaryCurrencies){
    const gross=4500*rates[unit]
    const input={original,unit,budget,grossMode:true,form:{...form,gross},net:0}
    const {config,missing}=salaryMoney(input,rates)
    assert.equal(missing,false)
    assert.equal(config.gross,4500)
    assert.equal(config.exchange,1/rates[budget])
    const entry=withPayroll({...salary,netSalary:{currency:'USD',amount:1}},config)
    assert.equal(entry.netSalary,undefined)
    const again=originalSalary(budget,entry)
    assert.equal(again.unit,unit)
    assert.equal(again.gross,gross)
    const reopened=salaryMoney({...input,original:again})
    assert.equal(reopened.missing,false)
    assert.deepEqual(netPayments(reopened.config),netPayments(config))
  }
})

test('un sueldo antiguo en moneda extranjera mantiene su bruto histórico al cambiar la moneda del presupuesto',()=>{
  const pay={...form,gross:3750,foreignGross:1000,exchange:3.75}
  const old=withPayroll(salary,pay)
  const initial=originalSalary('USD',old)
  assert.equal(initial.unit,'USD')
  const next=row(convertBudget(book('USD',old),'EUR',0.8,rates))
  assert.equal(next.payroll.grossCurrency,'USD')
  assert.equal(next.payroll.gross,3750)
  assert.equal(next.payroll.exchange,5)
  const guided=salaryMoney({original:initial,unit:'USD',budget:'EUR',grossMode:true,form:{...form,gross:1000},net:0},rates)
  assert.deepEqual(guided.config,next.payroll)
  assert.equal(originalSalary('EUR',next).gross,1000)
  assert.equal(originalSalary('USD',withPayroll(salary,{...form,gross:3000,exchange:4})).unit,'PEN')
})

test('hace falta una cotización solo si hay un monto que requiere conversión',()=>{
  const input={original,unit:'USD',budget:'PEN',grossMode:false,form,net:1000}
  assert.equal(salaryMoney(input).missing,true)
  assert.equal(salaryMoney({...input,budget:'USD'}).missing,false)
  assert.equal(salaryMoney({...input,net:0}).missing,false)
  assert.equal(salaryMoney({...input,unit:'PEN'}).converted,1000)
  assert.equal(salaryMoney({...input,budget:'USD',grossMode:true,form:{...form,gross:1000}}).missing,true)
})
