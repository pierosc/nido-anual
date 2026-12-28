import { test } from 'node:test'
import assert from 'node:assert/strict'
import { budgetGoal } from '../src/useBook.ts'
import { exampleBudget } from '../src/budget.ts'
import { calculate } from '../src/finance.ts'

test('la meta usa los saldos del año sin sumar dos veces los ahorros',()=>{
  const budget=exampleBudget(2026)
  const goal=budgetGoal(budget,'')
  assert.equal(calculate(goal).saved,24000)
  assert.equal(calculate(goal).monthly,1800)
  assert.equal(calculate(goal).months,54)
  assert.equal(calculate(budgetGoal(budget,'alex')).monthly,800)
})
test('el aporte a una meta descuenta solo los meses con pensión de universidad',()=>{
  const budget=exampleBudget(2026)
  budget.people[1].entries.push({id:'u',name:'Universidad',category:'Educación',kind:'expense',
    month:0,firstMonth:3,lastMonth:6,amount:300})
  const goal=budgetGoal(budget,'')
  assert.deepEqual(goal.people.map(p=>p.monthly),[1000,700])
  assert.equal(calculate(goal).monthly,1700)
  assert.equal(calculate(budgetGoal(budget,'alex')).monthly,700)
})
test('un déficit reduce el saldo conjunto sin generar un aporte negativo',()=>{
  const budget=exampleBudget(2026)
  budget.people[1].entries=[{id:'2',name:'Gastos',category:'Otros',kind:'expense',month:0,amount:600}]
  assert.deepEqual(budgetGoal(budget,'').people.map(p=>p.monthly),[400,0])
  budget.people[1].entries[0].amount=1200
  assert.equal(calculate(budgetGoal(budget,'')).monthly,0)
})
