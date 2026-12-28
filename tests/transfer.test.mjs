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
test('un déficit reduce el saldo conjunto sin generar un aporte negativo',()=>{
  const budget=exampleBudget(2026)
  budget.people[1].entries=[{id:'2',name:'Gastos',category:'Otros',kind:'expense',month:0,amount:600}]
  assert.deepEqual(budgetGoal(budget,'').people.map(p=>p.monthly),[400,0])
  budget.people[1].entries[0].amount=1200
  assert.equal(calculate(budgetGoal(budget,'')).monthly,0)
})
