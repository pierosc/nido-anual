import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appliesIn, convertBudget, copyYear, daysInMonth, exportCSV, summarize } from '../src/budget.ts'
import { budgetGoal } from '../src/useBook.ts'

const makeBirthday = (name, birthdayDay, month, amount) => ({
  id:name, name, birthdayDay, month, amount, kind:'expense', category:'Cumpleaños',
})
function budget() {
  return { year:2028, currency:'PEN', people:[
    {id:'a', name:'Ana', saved:0, entries:[
      {id:'s', name:'Pago', category:'Sueldo', kind:'income', amount:1000, month:0},
      makeBirthday('Piero', 29, 2, 100.05), makeBirthday('Rosa', 31, 12, 50.55)]},
    {id:'b', name:'José', saved:0, entries:[makeBirthday('Julia', 29, 2, 80.4)]},
  ]}
}

test('el cumpleaños es un único gasto en el mes elegido por quien paga', () => {
  const b = budget()
  const s = summarize(b.people)
  assert.equal(s.expenses, 231)
  assert.equal(s.months[1].expenses, 180.45)
  assert.equal(s.months[11].expenses, 50.55)
  assert.equal(s.months[0].expenses, 0)
  assert.deepEqual(s.categories, [{name:'Cumpleaños',value:231}])
  assert.equal(summarize([b.people[0]]).expenses, 150.6)
  assert.equal(appliesIn(b.people[0].entries[1], 1), false)
  assert.equal(appliesIn(b.people[0].entries[1], 2), true)
  assert.equal(budgetGoal(b,'').people[0].monthly, 980.75)
  assert.match(exportCSV(b), /;"Total";Febrero;"PEN";1000\.00;180\.45;819\.55;/)
})

test('copiar a un año no bisiesto conserva los cumpleaños sin crear un 29 de febrero inválido', () => {
  const b = budget()
  assert.equal(daysInMonth(2028,2),29)
  assert.equal(daysInMonth(2029,2),28)
  assert.equal(daysInMonth(2029,4),30)
  const copy = copyYear(b, 2029)
  assert.equal(copy.people[0].entries[1].birthdayDay,28)
  assert.equal(copy.people[1].entries[0].birthdayDay,28)
  assert.equal(copy.people[0].entries[2].birthdayDay,31)
  assert.equal(b.people[0].entries[1].birthdayDay,29)
  assert.equal(copyYear(b,2032).people[0].entries[1].birthdayDay,29)
  assert.equal(summarize(copy.people).expenses,231)
})

test('al cambiar la moneda se conserva la fecha y se convierte el gasto previsto', () => {
  const copy = convertBudget(budget(),'USD',0.25)
  assert.equal(copy.people[0].entries[1].birthdayDay,29)
  assert.equal(copy.people[0].entries[1].month,2)
  assert.equal(copy.people[0].entries[1].amount,25.01)
})
