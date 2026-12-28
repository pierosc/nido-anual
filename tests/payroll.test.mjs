import test from 'node:test'
import assert from 'node:assert/strict'
import { annualTax, defaultPayroll, netPayments, payroll } from '../src/payroll.ts'
import { summarize, withPayroll, convertBudget, copyYear, exportCSV } from '../src/budget.ts'
import { budgetGoal } from '../src/useBook.ts'

const salary = (overrides = {}) => ({
  ...defaultPayroll(2026), gross: 4500, pension: 'onp', ...overrides,
})
const total = (months, key) => months.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100

test('planilla inicial de 2026 y sueldo cero', () => {
  const p = defaultPayroll(2026)
  assert.equal(p.uit, 5500)
  assert.equal(p.pension, 'saldo')
  assert.equal(p.benefit, 'full')
  assert.equal(p.health, 'essalud')
  assert.equal(p.exchange, 1)
  assert.deepEqual(netPayments(p), Array(12).fill(0))
})

test('quinta deduce siete UIT del año y aplica cada tasa solo al exceso de su tramo', () => {
  assert.equal(annualTax(0, 5500), 0)
  assert.equal(annualTax(38500, 5350), 84)
  for (const [limit, tax, nextSol] of [
    [38500, 0, 0.08],
    [66000, 2200, 0.14],
    [148500, 13750, 0.17],
    [231000, 27775, 0.20],
    [286000, 38775, 0.30],
  ]) {
    assert.equal(annualTax(limit, 5500), tax)
    assert.equal(annualTax(limit + 1, 5500), tax + nextSol)
  }
  assert.equal(annualTax(300000, 5500), 42975)
})

test('ONP de S/ 4500 con dos gratificaciones y retención adicional en julio y diciembre', () => {
  const { months, annualGross, annualTax, annualNet } = payroll(salary())
  assert.equal(annualGross, 63810)
  assert.equal(annualTax, 2024.8)
  assert.equal(annualNet, 54765.2)
  assert.equal(months.length, 12)
  for (const [i, m] of months.entries()) {
    const extra = i === 6 || i === 11
    assert.equal(m.gross, 4500)
    assert.equal(m.extra, extra ? 4500 : 0)
    assert.equal(m.bonus, extra ? 405 : 0)
    assert.equal(m.pension, 585)
    assert.equal(m.insurance, 0)
    assert.equal(m.commission, 0)
    assert.equal(m.tax, extra ? 195.74 : i === 4 || i === 5 ? 163.34 : 163.33)
    assert.equal(m.net, extra ? 8624.26 : i === 4 || i === 5 ? 3751.66 : 3751.67)
  }
  assert.equal(total(months, 'tax'), annualTax)
  assert.equal(total(months, 'net'), annualNet)
})

test('las bonificaciones pueden hacer que la remuneración supere las siete UIT', () => {
  const p = salary({ gross: 2750 })
  const result = payroll(p)
  assert.equal(result.annualGross, 38995)
  assert.equal(result.annualTax, 39.6)
  assert.deepEqual(result.months.map(m => m.tax), [0, 0, 0, 0, 0, 0, 19.8, 0, 0, 0, 0, 19.8])
  const withoutBonus = payroll({ ...p, health: 'none' })
  assert.equal(withoutBonus.annualGross, 38500)
  assert.equal(withoutBonus.annualTax, 0)
})

test('EPS aplica 6,75 % solo a cada media gratificación, redondeada a céntimos', () => {
  const result = payroll(salary({ benefit: 'half', health: 'eps' }))
  assert.equal(result.months[6].extra, 2250)
  assert.equal(result.months[6].bonus, 151.88)
  assert.equal(result.months[11].bonus, 151.88)
  assert.equal(result.annualGross, 58803.76)
  assert.equal(result.annualTax, 1624.3)
  assert.equal(result.annualNet, 50159.46)
})

test('otros descuentos no reducen la base de quinta y se restan una vez al mes', () => {
  const result = payroll(salary({ benefit: 'none', other: 35.25 }))
  assert.equal(result.annualGross, 54000)
  assert.equal(result.annualTax, 1240)
  assert.equal(result.annualNet, 45317)
  assert.ok(result.months.every(m => m.extra === 0 && m.bonus === 0 && m.other === 35.25))
})

test('AFP separa fondo, seguro y comisión de flujo, sin descontar comisión sobre saldo del pago', () => {
  for (const [pension, commission] of [
    ['saldo', 0], ['habitat', 66.15], ['integra', 69.75], ['prima', 72], ['profuturo', 76.05],
  ]) {
    const result = payroll(salary({ pension }))
    for (const m of result.months) {
      assert.equal(m.pension, 450)
      assert.equal(m.insurance, 61.65)
      assert.equal(m.commission, commission)
    }
    assert.equal(result.annualTax, 2024.8)
    assert.equal(result.annualNet, total(result.months, 'net'))
  }
})

test('los topes trimestrales de 2026 limitan solo la prima de seguro AFP', () => {
  const { months } = payroll(salary({ gross: 20000, pension: 'profuturo' }))
  for (const [i, month] of months.entries()) {
    assert.equal(month.insurance, [167.26, 172.61, 173.62, 174.44][Math.floor(i / 3)])
    assert.equal(month.pension, 2000)
    assert.equal(month.commission, 338)
  }
})

test('la conversión de moneda divide cada depósito neto en soles, sin alterar el impuesto', () => {
  const p = salary({ exchange: 3.75 })
  assert.equal(payroll(p).annualTax, 2024.8)
  assert.deepEqual(netPayments(p), [
    1000.45, 1000.45, 1000.45, 1000.45, 1000.44, 1000.44, 2299.8,
    1000.45, 1000.45, 1000.45, 1000.45, 2299.8,
  ])
})

test('el ajuste de diciembre concilia los centavos retenidos durante todo el año', () => {
  const edge = payroll(salary({ gross: 2750.02, health: 'none' }))
  assert.equal(total(edge.months, 'tax'), 0.02)
  assert.ok(edge.months.every(month => month.tax >= 0))
  for (const gross of [1088.49, 2749.99, 2830.13, 4654.51, 9103.79, 17330.01, 35000.88]) {
    const result = payroll(salary({ gross }))
    assert.equal(total(result.months, 'tax'), annualTax(result.annualGross, 5500), String(gross))
    assert.equal(total(result.months, 'net'), result.annualNet, String(gross))
  }
})

function book(month = 0) {
  const entry = withPayroll({id:'w', kind:'income', name:'Trabajo', category:'Sueldo', month}, salary())
  return {currency:'PEN', year:2026, people:[{id:'u', name:'Ana', saved:0, entries:[entry]}]}
}

test('el presupuesto usa cada depósito neto una vez, incluido el CSV y los aportes a metas', () => {
  const b = book()
  const s = summarize(b.people)
  assert.equal(s.income, 54765.2)
  assert.equal(s.expenses, 0)
  assert.equal(s.months[6].income, 8624.26)
  assert.equal(budgetGoal(b,'').people[0].monthly, 4563.77)
  assert.match(exportCSV(b), /Julio;"PEN";8624\.26;/)
  const july = book(7)
  assert.equal(summarize(july.people).income, 8624.26)
  assert.equal(july.people[0].entries[0].amount, 8624.26)
})

test('conversión de divisas y copia de año conservan la base en PEN y recalculan el neto', () => {
  const b = book()
  const usd = convertBudget(b,'USD',1/3.75)
  assert.equal(summarize(usd.people).months[0].income, 1000.45)
  const restored = convertBudget(usd,'PEN',3.75)
  assert.equal(summarize(restored.people).income, 54765.2)
  const copy = copyYear(b,2025)
  assert.equal(copy.people[0].entries[0].payroll.uit, 5350)
  assert.equal(b.people[0].entries[0].payroll.uit, 5500)
  assert.ok(summarize(copy.people).income < summarize(b.people).income)
})
