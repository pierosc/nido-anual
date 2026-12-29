import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPayroll, netPayments, payroll, annualTax } from '../src/payroll.ts'
import { payrollForEntries } from '../src/multiPayroll.ts'
import { summarize, convertBudget } from '../src/budget.ts'

function wage(id, gross, options = {}, timing = {}) {
  return {
    id, name: id, kind: 'income', category: 'Sueldo', month: 0, amount: 0,
    payroll: { ...defaultPayroll(2026), gross, ...options },
    ...timing,
  }
}

const sum = (rows, field) => rows.reduce((n, row) => n + Math.round(row[field] * 100), 0) / 100

test('unifica las siete UIT y concentra la quinta en la mayor remuneración mensual', () => {
  const a = wage('a', 1500, { benefit: 'none' })
  const b = wage('b', 2000, { benefit: 'none' }, { firstMonth: 1, lastMonth: 12 })
  const entries = [a, b]
  const before = structuredClone(entries)
  assert.equal(payroll(a.payroll).annualTax + payroll(b.payroll).annualTax, 0)
  const result = payrollForEntries(entries)
  assert.equal(result.get('a').primary, false)
  assert.equal(result.get('b').primary, true)
  for (const job of result.values()) {
    assert.equal(job.combined, true)
    assert.equal(job.annualGrossPEN, 42000)
    assert.equal(job.annualTaxPEN, 280)
    assert.equal(job.result.annualTax, job.primary ? 280 : 0)
    assert.equal(job.result.months[0].tax, job.primary ? 23.33 : 0)
    assert.equal(sum(job.result.months, 'tax'), job.result.annualTax)
    assert.equal(sum(job.result.months, 'net'), job.result.annualNet)
  }
  assert.deepEqual(entries, before)
})

test('aplica la retención extraordinaria al cobrar las bonificaciones de julio y diciembre', () => {
  const result = payrollForEntries([wage('a', 1750), wage('b', 1000)])
  assert.equal(result.get('a').annualGrossPEN, 38995)
  assert.deepEqual(result.get('a').result.months.map(m => m.tax),
    [0, 0, 0, 0, 0, 0, 19.8, 0, 0, 0, 0, 19.8])
  assert.ok(result.get('b').result.months.every(m => m.tax === 0))
})

test('conserva la pensión, el seguro, los descuentos y la gratificación de cada empleador', () => {
  const entries = [
    wage('a', 4500, { other: 15, pension: 'onp', exchange: 3.75 }),
    wage('b', 3800, { pension: 'integra', benefit: 'half', health: 'eps', exchange: 3.75, foreignGross: 1000, grossCurrency: 'USD' }),
  ]
  const result = payrollForEntries(entries)
  assert.equal(result.get('a').annualGrossPEN, 113466.50)
  assert.equal(result.get('a').annualTaxPEN, 8845.31)
  for (const e of entries) {
    const individual = payroll(e.payroll)
    const { result: joint, payments } = result.get(e.id)
    assert.equal(joint.annualGross, individual.annualGross)
    joint.months.forEach(({ net, tax, ...rest }, i) => {
      const { net: formerNet, tax: formerTax, ...expected } = individual.months[i]
      assert.deepEqual(rest, expected)
      assert.equal(net, Math.round((formerNet + formerTax - tax) * 100) / 100)
      assert.equal(payments[i], Math.round(net * 100 / 3.75) / 100)
    })
  }
})

test('deja intacta la estimación individual de sueldos parciales y omite ingresos ya netos', () => {
  const fixed = wage('normal', 5000)
  const partial = wage('parcial', 4200, {}, { firstMonth: 3 })
  const single = wage('único', 8000, {}, { month: 11 })
  const extras = ['Sueldo', 'Utilidades', 'Freelance', 'Bono'].map((category, i) =>
    ({ id: String(i), category, kind: 'income', month: i, amount: 9000 }))
  const result = payrollForEntries([fixed, partial, single, ...extras])
  assert.equal(result.size, 3)
  for (const e of [fixed, partial, single]) {
    const job = result.get(e.id)
    assert.equal(job.combined, false)
    assert.deepEqual(job.result, payroll(e.payroll))
    assert.deepEqual(job.payments, netPayments(e.payroll))
  }
})

test('único retenedor en empates y conciliación al centavo entre tres empleadores', () => {
  const entries = [wage('a', 3600.01), wage('b', 3600.01), wage('c', 2999.99, { benefit: 'half' })]
  const result = payrollForEntries(entries)
  assert.deepEqual([...result.values()].map(j => j.primary), [true, false, false])
  const statements = [...result.values()].map(j => j.result)
  assert.equal(sum(statements, 'annualTax'), annualTax(sum(statements, 'annualGross'), 5500))
  assert.equal(sum(statements.flatMap(s => s.months), 'tax'), sum(statements, 'annualTax'))
})

test('consolida solo dentro de la misma persona y suma el bono neto una vez en su mes', () => {
  const a = wage('a', 1500, { benefit: 'none' })
  const b = wage('b', 2000, { benefit: 'none' })
  const bonus = { id: 'c', jobId: 'a', category: 'Bonificaciones', kind: 'income', amount: 100, month: 4 }
  const person = { id: '1', name: 'Ana', saved: 0, entries: [a, b, bonus] }
  const joint = summarize([person])
  const separate = summarize([{ ...person, entries: [a, bonus] }, { ...person, id: '2', entries: [b] }])
  assert.equal(separate.income - joint.income, 280)
  assert.equal(joint.months[3].income, 3178.72)
  const usd = convertBudget({ year: 2026, currency: 'PEN', people: [person] }, 'USD', 1 / 4)
  const converted = summarize(usd.people)
  const jobs = payrollForEntries(usd.people[0].entries)
  assert.equal(jobs.get('b').annualTaxPEN, 280)
  for (const [i, row] of converted.months.entries()) {
    const total = jobs.get('a').payments[i] + jobs.get('b').payments[i] + (i === 3 ? 25 : 0)
    assert.equal(row.income, Math.round(total * 100) / 100)
  }
})
