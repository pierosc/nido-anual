import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyGuide, beginGuide, convertGuide, createFixedRow, guideEntries, monthlyAmount } from '../src/guide.ts'
import { convertBudget, copyYear, exampleBudget, summarize, withPayroll } from '../src/budget.ts'
import { defaultPayroll, netPayments } from '../src/payroll.ts'
import { budgetGoal } from '../src/useBook.ts'

const person = (...entries) => ({ id:'ana', name:'Ana', saved:0, entries })
const budget = (...people) => ({ year:2028, currency:'PEN', people })
const field = (draft, key) => draft.rows.find(row => row.key === key)
const save = (owner, draft, salary) => applyGuide(owner, draft, guideEntries(draft, salary))
const cost = (id, name, amount, month = 0) => ({ id, name, month, kind:'expense', category:'Otros', amount })

test('la guía calcula con los días de cada gasto y redondea el equivalente mensual en centavos', () => {
  const draft = beginGuide(person(), 2028)
  const work = field(draft, 'work')
  const food = field(draft, 'food')
  assert.equal(monthlyAmount({...work, value:12}), 260)
  assert.equal(monthlyAmount({...work, days:3, value:6.25}), 81.25)
  assert.equal(monthlyAmount({...food, value:10}), 303.33)
  assert.equal(monthlyAmount({...food, frequency:'week', value:13.25}), 57.42)
  assert.equal(monthlyAmount({...food, frequency:'month', value:13.25}), 13.25)
  assert.deepEqual(guideEntries(draft), [])
})

test('un guardado reúne ingresos, gastos y cumpleaños y lleva el saldo medio a la meta una sola vez', () => {
  const owner = person()
  const draft = beginGuide(owner, 2028)
  draft.net = 3000
  draft.saved = 700
  field(draft, 'work').value = 12
  Object.assign(field(draft, 'food'), {value:60, frequency:'week'})
  field(draft, 'rent').value = 800
  field(draft, 'netflix').value = 40
  draft.dates = [
    {id:'c1', name:' Mamá ', date:'2028-12-01', amount:50},
    {id:'c2', name:'José', date:'2028-02-29', amount:100},
    {id:'c3', name:'', date:'', amount:0},
  ]
  const result = save(owner, draft)
  assert.deepEqual(owner, person())
  assert.equal(result.entries.length, 7)
  const summary = summarize([result])
  assert.equal(summary.income, 36000)
  assert.equal(summary.expenses, 16470)
  assert.equal(summary.months[0].expenses, 1360)
  assert.equal(summary.months[1].expenses, 1460)
  assert.equal(summary.months[11].expenses, 1410)
  assert.deepEqual(budgetGoal(budget(result), 'ana').people, [{name:'Ana', saved:700, monthly:1627.5}])
  const reopened = beginGuide(result, 2028)
  assert.equal(field(reopened, 'food').frequency, 'week')
  assert.equal(field(reopened, 'food').value, 60)
  assert.deepEqual(reopened.dates.map(d => d.name), ['José','Mamá'])
  assert.deepEqual(save(result, reopened), result)
  const next = copyYear(budget(result), 2029).people[0]
  const copied = beginGuide(next, 2029)
  assert.deepEqual(copied.dates.map(d => d.date), ['2029-02-28','2029-12-01'])
  assert.deepEqual(save(next, copied), next)
  assert.equal(beginGuide(result, 2028).dates[0].date, '2028-02-29')
})

test('la guía reconoce presupuestos anteriores y conserva movimientos ajenos al editar a una persona', () => {
  const b = exampleBudget(2028)
  const before = structuredClone(b)
  const [owner, other] = b.people
  const draft = beginGuide(owner, b.year)
  assert.equal(field(draft, 'work').frequency, 'month')
  assert.equal(field(draft, 'work').value, 230)
  assert.equal(field(draft, 'groceries').value, 380)
  assert.deepEqual(save(owner, draft), owner)
  Object.assign(field(draft, 'work'), {frequency:'day', value:12, days:4})
  const result = save(owner, draft)
  const work = result.entries.find(e => e.name === 'Transporte diario')
  assert.equal(work.amount, 208)
  assert.equal(work.category, 'Transporte')
  assert.deepEqual(result.entries.map(e => e.id), owner.entries.map(e => e.id))
  assert.deepEqual(result.entries.filter(e => e.id !== work.id), owner.entries.filter(e => e.id !== work.id))
  assert.equal(summarize([result,other]).monthly, 1822)
  assert.deepEqual(b, before)
})

test('pagos parciales, conceptos repetidos y apuntes puntuales no se fusionan al cambiar una cuota', () => {
  const owner = person(
    {...cost('a','Universidad',300), firstMonth:3, lastMonth:6},
    {...cost('b','Universidad',320), firstMonth:8, lastMonth:11},
    cost('c','Universidad',100,2),
    {...cost('d','Trabajo extra',500), kind:'income', category:'Trabajo independiente'},
    {...cost('e','Sueldo',800,4), kind:'income', category:'Sueldo'},
  )
  const draft = beginGuide(owner, 2028)
  assert.deepEqual(save(owner, draft), owner)
  assert.equal(draft.net, 0)
  Object.assign(field(draft, 'school'), {value:350, from:4, to:5})
  const result = save(owner, draft)
  assert.deepEqual(result.entries.slice(1), owner.entries.slice(1))
  assert.deepEqual(summarize([result]).months.map(m => m.expenses), [0,100,0,350,350,0,0,320,320,320,320,0])
  assert.equal(summarize([result]).income, 6800)
})

test('cambiar la frecuencia y retirar importes actualiza las filas y respeta los cumpleaños con fecha', () => {
  const owner = person(
    {...cost('a','Beto',30,7), category:'Cumpleaños', birthdayDay:9},
    {...cost('b','Paola',50,7), category:'Cumpleaños', birthdayDay:9},
  )
  const first = beginGuide(owner, 2028)
  field(first,'work').value = 12
  field(first,'reserve').value = 25
  const result = save(owner, first)
  assert.equal(summarize([result]).months[6].expenses, 365)
  const edit = beginGuide(result, 2028)
  const work = field(edit,'work')
  Object.assign(work, {frequency:'month', value:90})
  field(edit,'reserve').value = 0
  edit.dates = [{...edit.dates.find(d => d.id === 'b'), date:'2028-04-11', amount:70}]
  const changed = save(result, edit)
  assert.deepEqual(changed.entries.map(e => e.id), ['b', work.entry.id])
  assert.equal(changed.entries[1].estimate, undefined)
  assert.equal(summarize([changed]).months[3].expenses, 160)
  assert.equal(summarize([changed]).months[6].expenses, 90)
  assert.deepEqual(save(changed, beginGuide(changed, 2028)), changed)
})

test('un sueldo bruto existente conserva sus netos al reabrir y admite pasar a neto fijo sin duplicarse', () => {
  const config = {...defaultPayroll(2026), gross:4500}
  const wage = withPayroll({...cost('s','Planilla',0), kind:'income', category:'Sueldo'}, config)
  const owner = person(wage)
  const draft = beginGuide(owner, 2026)
  const result = save(owner, draft, draft.wage.payroll)
  assert.deepEqual(result, owner)
  assert.deepEqual(summarize([result]).months.map(m => m.income), netPayments(config))
  draft.net = 3200
  const fixed = save(owner, draft)
  assert.equal(fixed.entries.length, 1)
  assert.equal(fixed.entries[0].id, wage.id)
  assert.equal(fixed.entries[0].payroll, undefined)
  assert.equal(summarize([fixed]).income, 38400)
})

test('la conversión conserva el mensual exacto al reabrir y recalcula al editar el unitario', () => {
  const owner = person()
  const draft = beginGuide(owner, 2028)
  field(draft, 'work').value = 10
  const result = save(owner, draft)
  const converted = convertBudget(budget(result), 'USD', 0.2731).people[0]
  assert.equal(converted.entries[0].amount, 59.17)
  const reopened = beginGuide(converted, 2028)
  assert.equal(field(reopened, 'work').value, 2.73)
  assert.deepEqual(save(converted, reopened), converted)
  field(reopened,'work').value = 3
  assert.equal(save(converted, reopened).entries[0].amount, 65)
})

test('un unitario convertido muy pequeño no borra un equivalente mensual positivo al guardar', () => {
  const owner = person()
  const draft = beginGuide(owner, 2028)
  field(draft, 'work').value = 1
  const b = {...budget(save(owner, draft)), currency:'COP'}
  const converted = convertBudget(b, 'USD', 0.00025).people[0]
  assert.equal(converted.entries[0].amount, 0.01)
  const result = save(converted, beginGuide(converted, 2028))
  assert.equal(result.entries.length, 1)
  assert.equal(result.entries[0].amount, 0.01)
})

test('cambiar la moneda de un borrador conserva los plazos y los pagos incompletos sin tocar el original', () => {
  const owner = person(cost('one','Evento',120,2))
  const draft = beginGuide(owner, 2028)
  draft.net = 3000
  draft.saved = 400
  field(draft, 'work').value = 12
  const extra = createFixedRow('Suscripciones','Revista')
  draft.rows.push({...extra, value:15, from:3, to:6})
  draft.dates.push({id:'future',category:'Seguros',name:'Seguro',date:'',amount:120,intervalMonths:3})
  const before = structuredClone(draft)
  const usd = convertGuide(draft, 'USD', 0.25)
  assert.deepEqual(draft, before)
  assert.equal(usd.net, 750)
  assert.equal(usd.saved, 100)
  assert.equal(field(usd,'work').value, 3)
  assert.equal(monthlyAmount(field(usd,'work')), 65)
  assert.deepEqual(usd.dates, [{...draft.dates[0],amount:30}])
  assert.equal(usd.untouched[0].amount, 30)
  usd.dates[0].date = '2028-01-31'
  const result = save(owner, usd)
  const bill = result.entries.find(e=>e.id===extra.entry.id)
  assert.deepEqual([bill.amount,bill.category,bill.firstMonth,bill.lastMonth], [3.75,'Suscripciones',3,6])
  const totals = summarize([result])
  assert.equal(totals.expenses, 65*12 + 3.75*4 + 30 + 30*4)
  assert.equal(totals.months[3].expenses, 98.75)
})
