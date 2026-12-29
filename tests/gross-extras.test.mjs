import test from 'node:test'
import assert from 'node:assert/strict'
import { allocate } from '../src/allocation.ts'
import { convertBudget, summarize } from '../src/budget.ts'
import { payrollForEntries } from '../src/multiPayroll.ts'
import { defaultPayroll } from '../src/payroll.ts'

function wage(gross = 4500, options = {}, id = 'a') {
  return {
    id, name: id, kind: 'income', category: 'Sueldo', amount: 0, month: 0,
    payroll: { ...defaultPayroll(2026), pension: 'integra', gross, ...options },
  }
}

function extra(amount, options = {}) {
  return {
    id: 'extra', jobId: 'a', kind: 'income', category: 'Bonificaciones', name: 'Sueldo extra',
    month: 11, amount, grossExtra: { pension: true }, ...options,
  }
}

const person = entries => ({ id: '1', name: 'Ana', saved: 0, entries })
const sum = (rows, key) => rows.reduce((n, row) => n + Math.round(row[key] * 100), 0) / 100

test('sueldo extra de noviembre en bruto cruza de tramo, respeta los meses previos y ajusta diciembre', () => {
  const entries = [wage(), extra(4500)]
  const before = structuredClone(entries)
  const job = payrollForEntries(entries).get('a')
  const payment = job.extras.get('extra')
  // Antes del extra se proyectan S/ 63 405. Del pago, 2 595 tributan al 8 % y 1 905 al 14 %.
  assert.equal(payment.month, 11)
  assert.equal(payment.grossPEN, 4500)
  assert.equal(payment.taxPEN, 474.30)
  assert.equal(payment.pensionPEN, 581.40)
  assert.equal(payment.netPEN, 3444.30)
  assert.equal(job.annualGrossPEN, 68310)
  assert.equal(job.annualTaxPEN, 2523.40)
  assert.equal(job.result.months[10].tax, 163.33)
  assert.equal(job.payments[10], 3755.27)
  assert.equal(job.result.months[11].tax, 220.04)
  const totals = summarize([person(entries)])
  const regular = summarize([person([entries[0]])])
  assert.deepEqual(totals.months.slice(0, 10), regular.months.slice(0, 10))
  assert.equal(totals.months[10].income, 7199.57)
  assert.equal(totals.income, 58228.40)
  assert.deepEqual(entries, before)
})

test('las utilidades brutas sin pensión pagan quinta y se conservan íntegros los pagos netos anteriores', () => {
  const utilities = extra(4500, { category: 'Utilidades', name: 'Utilidades', grossExtra: { pension: false } })
  const existing = { id: 'old', name: 'Bono', category: 'Bonificaciones', jobId: 'a', kind: 'income', month: 11, amount: 110 }
  const entries = [wage(), utilities, existing]
  const job = payrollForEntries(entries).get('a')
  const payment = job.extras.get('extra')
  assert.equal(payment.pensionPEN, 0)
  assert.equal(payment.taxPEN, 474.30)
  assert.equal(payment.netPEN, 4025.70)
  assert.equal(job.annualTaxPEN, 2523.40)
  assert.equal(summarize([person(entries)]).months[10].income, 7890.97)
})

test('el pago del segundo trabajo usa su ONP y la base conjunta de quinta solo para esa persona', () => {
  const first = wage(2000, { benefit: 'none' })
  const second = wage(1000, { benefit: 'none', pension: 'onp' }, 'b')
  const bonus = extra(3500, { jobId: 'b' })
  const entries = [bonus, first, second]
  const jobs = payrollForEntries(entries)
  const payment = jobs.get('b').extras.get('extra')
  assert.equal(jobs.get('a').annualGrossPEN, 39500)
  assert.equal(jobs.get('a').annualTaxPEN, 80)
  assert.equal(payment.taxPEN, 80)
  assert.equal(payment.pensionPEN, 455)
  assert.equal(payment.netPEN, 2965)
  const together = summarize([person(entries)])
  const apart = summarize([person([first]), { ...person([second, bonus]), id: '2' }])
  assert.equal(together.months[10].income, 5576.60)
  assert.equal(apart.months[10].income, 5656.60)
})

test('dos extras del mismo mes comparten un solo tope de seguro AFP con el sueldo', () => {
  const salary = wage(12000, { benefit: 'none', pension: 'saldo' })
  const entries = [salary, extra(1200), extra(1200, { id: 'extra2' })]
  const rows = [...payrollForEntries(entries).get('a').extras.values()]
  // Fondo de S/ 240 más la prima por el tramo hasta S/ 12 732,70 del cuarto trimestre.
  assert.equal(sum(rows, 'pensionPEN'), 250.04)
  assert.equal(sum(rows, 'taxPEN'), 336)
  assert.equal(sum(rows, 'netPEN'), 1813.96)
  assert.deepEqual(summarize([person(entries)]), summarize([person([salary, extra(2400)])]))
})

test('al cambiar de moneda convierte el monto bruto, liquida en soles y deposita el neto en dólares', () => {
  const entries = [wage(3200, { benefit: 'none', pension: 'onp' }), extra(1600)]
  const usd = convertBudget({ year: 2026, currency: 'PEN', people: [person(entries)] }, 'USD', 0.25)
  const converted = usd.people[0].entries
  assert.equal(converted[1].amount, 400)
  const payment = payrollForEntries(converted).get('a').extras.get('extra')
  assert.equal(payment.grossPEN, 1600)
  assert.equal(payment.taxPEN, 120)
  assert.equal(payment.pensionPEN, 208)
  assert.equal(payment.netPEN, 1272)
  assert.equal(payment.net, 318)
  assert.equal(summarize(usd.people).months[10].income, 1014)
  assert.equal(summarize(usd.people).income, 8670)
})

test('el reparto de noviembre solo usa el neto extra que queda después de pagar los gastos', () => {
  const salary = wage(3200, { benefit: 'none', pension: 'onp' })
  const rent = { id: 'rent', name: 'Alquiler', kind: 'expense', category: 'Vivienda', month: 0, amount: 2784 }
  const { months } = summarize([person([salary, extra(1600), rent])])
  const split = allocate(months.map(m => m.balance), [{ id: 'casa', remaining: 15000 }])
  assert.equal(months[10].balance, 1272)
  assert.deepEqual(split.months[10], {
    goals: 890.40, emergency: 254.40, free: 127.20, byId: { casa: 890.40 }, reserved: 0,
  })
  assert.deepEqual(split.annual, split.months[10])
})
