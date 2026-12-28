import assert from 'node:assert/strict'
import test from 'node:test'
import { mortgage } from '../src/mortgage.ts'

const loan = { tea: 12, years: 1, insurance: 0, fees: 0 }
const cents = amount => Math.round(amount * 100)

function checkSchedule(principal, options, result) {
  const extras = cents(options.insurance) + cents(options.fees)
  const monthlyRate = Math.pow(1 + options.tea / 100, 1 / 12) - 1
  assert.equal(result.schedule.length, options.years * 12)
  assert.equal(result.schedule.length, result.months)
  let balance = cents(principal)
  let interest = 0
  let payments = 0
  for (const [index, row] of result.schedule.entries()) {
    assert.equal(row.month, index + 1)
    assert.equal(cents(row.interest), Math.round(balance * monthlyRate))
    assert.ok(row.principal >= 0 && row.balance >= 0)
    balance -= cents(row.principal)
    assert.equal(cents(row.balance), balance)
    assert.equal(cents(row.payment), cents(row.principal) + cents(row.interest) + extras)
    interest += cents(row.interest)
    payments += cents(row.payment)
  }
  assert.equal(balance, 0)
  assert.equal(cents(result.interest), interest)
  assert.equal(cents(result.extras), extras * result.months)
  assert.equal(cents(result.total), payments)
  assert.equal(payments, cents(principal) + interest + cents(result.extras))
}

test('la TEA se convierte a su tasa mensual equivalente y el saldo se cancela en la última cuota', () => {
  const result = mortgage(100_000, loan)
  assert.equal(result.payment, 8856.21)
  assert.equal(result.monthly, result.payment)
  assert.equal(result.interest, 6274.48)
  assert.equal(result.total, 106274.48)
  assert.deepEqual(result.schedule[0], {
    month: 1, principal: 7907.33, interest: 948.88, payment: 8856.21, balance: 92092.67,
  })
  assert.equal(result.schedule.at(-1).payment, 8856.17)
  checkSchedule(100_000, loan, result)
})

test('sin intereses, los seguros y cargos siguen siendo mensuales y el último pago recoge los centavos', () => {
  const options = { ...loan, tea: 0, insurance: 20.75, fees: 3.01 }
  const result = mortgage(1000, options)
  assert.equal(result.payment, 83.33)
  assert.equal(result.monthly, 107.09)
  assert.equal(result.interest, 0)
  assert.equal(result.extras, 285.12)
  assert.equal(result.total, 1285.12)
  assert.equal(result.schedule.at(-1).payment, 107.13)
  checkSchedule(1000, options, result)
})

test('el crédito de 20 años suma una vez los seguros y cargos a cada pago', () => {
  const options = { tea: 8, years: 20, insurance: 45.01, fees: 2.12 }
  const result = mortgage(200_000, options)
  assert.equal(result.payment, 1638.30)
  assert.equal(result.monthly, 1685.43)
  assert.equal(result.interest, 193192.27)
  assert.equal(result.extras, 11311.20)
  assert.equal(result.total, 404503.47)
  assert.ok(result.schedule.slice(0, -1).every(row => row.payment === result.monthly))
  checkSchedule(200_000, options, result)
})

test('el redondeo no genera una cuota final desproporcionada en plazos o tasas extremos', () => {
  for (const tea of [0, 1e-12, 8.5, 25, 100]) {
    const options = { ...loan, years: 50, tea }
    const result = mortgage(145_896.12, options)
    checkSchedule(145_896.12, options, result)
    assert.ok(Math.abs(result.monthly - result.schedule.at(-1).payment) <= 6)
  }
})

test('sin importe financiado tampoco hay cargos ni cuotas', () => {
  for (const principal of [0, -5, NaN, Infinity]) {
    assert.deepEqual(mortgage(principal, { ...loan, insurance: 11, fees: 5 }), {
      payment: 0, monthly: 0, interest: 0, total: 0, extras: 0, months: 0, schedule: [],
    })
  }
})

test('normaliza valores fuera de rango y campos sin completar', () => {
  assert.deepEqual(mortgage(5000, { years: 0, tea: -1, insurance: NaN, fees: -3 }),
    mortgage(5000, { ...loan, tea: 0 }))
  assert.deepEqual(mortgage(5000, { ...loan, years: 75, tea: 120 }),
    mortgage(5000, { ...loan, years: 50, tea: 100 }))
})
