import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize, convertBudget, exportCSV, exampleBudget, entryRange, appliesIn, monthNames } from '../src/budget.ts'

const income = (amount, month = 0) => ({ id: 'i', kind: 'income', amount, month, category: 'Sueldo', name: 'Trabajo' })
const cost = (amount, month = 0, category = 'Otros') => ({ id: 'g', kind: 'expense', amount, month, category, name: 'Gasto' })
const person = (...entries) => ({ id: 'a', name: 'Ana', saved: 8000, entries })

test('el ejemplo mantiene la capacidad de ahorro de la calculadora de vivienda', () => {
  const budget = exampleBudget(2032)
  assert.equal(budget.year, 2032)
  assert.equal(budget.currency, 'USD')
  assert.deepEqual(budget.people.map(p => p.saved), [14000, 10000])
  assert.deepEqual(budget.people.map(p => summarize([p]).monthly), [1000, 800])
  const group = summarize(budget.people)
  assert.equal(group.balance, 21600)
  assert.equal(group.monthly, 1800)
  assert.equal(group.categories.length, 5)
  assert.equal(group.categories.reduce((t, c) => t + c.value, 0), group.expenses)
  assert.notEqual(group.months[0].income, group.months[11].income)
  assert.notEqual(group.months[0].expenses, group.months[11].expenses)
})

test('separación de ingresos, egresos y ahorro previo con recurrencia y meses puntuales', () => {
  const result = summarize([
    person(income(100), cost(12, 0, 'Alimentación'), cost(10, 1)),
    person(income(50, 12), cost(8, 0, 'Alimentación'), cost(100, 6, 'Vivienda')),
  ])
  assert.equal(result.income, 1250)
  assert.equal(result.expenses, 350)
  assert.equal(result.balance, 900)
  assert.equal(result.rate, 72)
  assert.equal(result.monthly, 75)
  assert.equal(result.months.length, 12)
  assert.deepEqual(result.months[0], { income: 100, expenses: 30, balance: 70 })
  assert.deepEqual(result.months[5], { income: 100, expenses: 120, balance: -20 })
  assert.deepEqual(result.months[11], { income: 150, expenses: 20, balance: 130 })
  assert.deepEqual(result.categories, [
    { name: 'Alimentación', value: 240 }, { name: 'Vivienda', value: 100 }, { name: 'Otros', value: 10 },
  ])
})

test('gastos mensuales durante todo el año y solo en los meses de clases', () => {
  const netflix = { ...cost(12.99, 0, 'Ocio'), name: 'Netflix' }
  const tuition = { ...cost(500, 0, 'Educación'), id: 'u', name: 'Universidad', firstMonth: 3, lastMonth: 8 }
  const budget = { year: 2026, currency: 'USD', people: [person(income(1500), netflix, tuition)] }
  assert.deepEqual(entryRange(netflix), [1, 12])
  assert.deepEqual(monthNames.filter((_, i) => appliesIn(tuition, i + 1)),
    ['Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto'])
  const result = summarize(budget.people)
  assert.equal(result.income, 18000)
  assert.equal(result.expenses, 3155.88)
  assert.equal(result.balance, 14844.12)
  assert.equal(result.monthly, 14844.12 / 12)
  assert.deepEqual(result.categories, [{ name: 'Educación', value: 3000 }, { name: 'Ocio', value: 155.88 }])
  assert.deepEqual(result.months.map(m => m.expenses),
    [12.99, 12.99, 512.99, 512.99, 512.99, 512.99, 512.99, 512.99, 12.99, 12.99, 12.99, 12.99])
  const csv = exportCSV(budget)
  assert.ok(csv.includes('2026;"Total";Anual;"USD";18000.00;3155.88;14844.12;8000.00;1237.01'))
  assert.ok(csv.includes('2026;"Ana";Agosto;"USD";1500.00;512.99;987.01;;'))
  assert.ok(csv.includes('2026;"Ana";Septiembre;"USD";1500.00;12.99;1487.01;;'))
  assert.deepEqual(entryRange(convertBudget(budget, 'PEN', 3.75).people[0].entries[2]), [3, 8])
})

test('los periodos admiten un solo mes o un extremo y no alteran los movimientos puntuales', () => {
  const once = { ...cost(30, 9), firstMonth: 3, lastMonth: 5 }
  assert.deepEqual(entryRange(once), [9, 9])
  assert.deepEqual(entryRange({ ...cost(1), lastMonth: 2 }), [1, 2])
  assert.deepEqual(entryRange({ ...cost(1), firstMonth: 11 }), [11, 12])
  const partial = { ...cost(10), firstMonth: 12, lastMonth: 12 }
  const result = summarize([person(once, partial, { ...income(100), firstMonth: 11 })])
  assert.equal(result.income, 200)
  assert.equal(result.expenses, 40)
  assert.equal(result.months[8].expenses, 30)
  assert.equal(result.months[11].expenses, 10)
})

test('un periodo inválido no genera cargos', () => {
  for (const [firstMonth, lastMonth] of [[8, 7], [0, 3], [1, 13], [2.5, 10], [4, 5.5]]) {
    const entry = { ...cost(100), firstMonth, lastMonth }
    assert.equal(appliesIn(entry, 5), false)
    assert.deepEqual(summarize([person(entry)]), summarize([]))
  }
})

test('los déficits se conservan aunque falten ingresos', () => {
  assert.equal(summarize([]).rate, 0)
  assert.equal(summarize([]).months.length, 12)
  const short = summarize([person(cost(50))])
  assert.equal(short.rate, 0)
  assert.equal(short.balance, -600)
  assert.equal(short.monthly, -50)
  assert.equal(summarize([person(income(40), cost(50))]).rate, -25)
})

test('centavos exactos, meses inválidos descartados y categoría por defecto', () => {
  const result = summarize([person(income(.1), income(.2), cost(.3, 0, ' '), cost(-100),
    income(Infinity), cost(200, -1), cost(200, 13), income(20, 1.1))])
  assert.equal(result.income, 3.6)
  assert.equal(result.balance, 0)
  assert.deepEqual(result.categories, [{ name: 'Otros', value: 3.6 }])
  assert.ok(result.months.every(m => m.balance === 0))
})

test('la conversión de moneda recalcula cada importe y conserva el original', () => {
  const budget = { year: 2027, currency: 'USD', people: [person(income(100), cost(10.01, 7))] }
  const result = convertBudget(budget, 'PEN', 3.75)
  assert.equal(result.currency, 'PEN')
  assert.equal(result.people[0].saved, 30000)
  assert.equal(result.people[0].entries[0].amount, 375)
  assert.equal(result.people[0].entries[1].amount, 37.54)
  assert.equal(convertBudget(budget, 'PEN', 3.5).people[0].entries[1].amount, 35.04)
  assert.equal(result.people[0].entries[1].month, 7)
  assert.equal(budget.people[0].entries[0].amount, 100)
  assert.equal(budget.people[0].saved, 8000)
  for (const rate of [0, -1, NaN, Infinity]) assert.throws(() => convertBudget(budget, 'PEN', rate), RangeError)
})

test('el CSV contiene filas anuales y mensuales con caracteres seguros', () => {
  const budget = exampleBudget(2028)
  budget.people[0].name = '\t=1+1;"Test"\r\n'
  const csv = exportCSV(budget)
  assert.ok(csv.startsWith('\uFEFFAño;'))
  assert.equal(csv.trimEnd().split('\r\n').length, 40)
  assert.ok(csv.includes('2028;"Total";Anual;"USD";70800.00;49200.00;21600.00;24000.00;1800.00'))
  assert.ok(csv.includes('2028;"Alex";Enero;"USD";2700.00;2180.00;520.00;;'))
  assert.ok(csv.includes('"\'=1+1;""Test"""'))
})
