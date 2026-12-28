import assert from 'node:assert/strict'
import test from 'node:test'
import { calculate, MAX_MONTHS } from '../src/finance.ts'

const plan = {
  price: 150_000,
  mode: 'down',
  downPercent: 20,
  costsPercent: 5,
  years: 5,
  annualYield: 0,
  annualGrowth: 0,
  people: [
    { name: 'Luz', saved: 5_000, monthly: 750 },
    { name: 'Ana', saved: 2_500, monthly: 500 },
  ],
}

function single(saved, monthly, changes = {}) {
  return calculate({
    ...plan,
    mode: 'cash',
    price: 10_000,
    costsPercent: 0,
    years: 1,
    people: [{ name: 'Ana', saved, monthly }],
    ...changes,
  })
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} ≠ ${expected}`)
}

test('la inicial y los gastos se calculan sobre el precio completo', () => {
  const r = calculate(plan)
  assert.equal(r.target, 37_500)
  assert.equal(r.saved, 7_500)
  assert.equal(r.monthly, 1_250)
  assert.equal(r.remaining, 30_000)
  assert.equal(r.progress, 20)
  assert.equal(r.months, 24)
  assert.equal(r.neededMonthly, 500)
  assert.equal(r.projectedSavings, 82_500)
  assert.equal(r.projectedTarget, 37_500)
  assert.equal(r.series.length, 61)
  assert.deepEqual(r.series[0], { month: 0, savings: 7_500, target: 37_500 })
  assert.deepEqual(r.series[24], { month: 24, savings: 37_500, target: 37_500 })
})

test('la compra al contado puede tardar más que el plazo de la gráfica', () => {
  const r = calculate({ ...plan, mode: 'cash' })
  assert.equal(r.target, 157_500)
  assert.equal(r.months, 120)
  assert.equal(r.series.at(-1).month, 60)
  assert.equal(r.neededMonthly, 2_500)
})

test('el primer mes incluye su aporte y las fracciones de año se convierten a meses', () => {
  const r = single(9_999, 200, { years: 0.5, annualYield: 12 })
  assert.equal(r.months, 1)
  assert.equal(r.series.length, 7)
  near(r.series[1].savings, 9_999 * (1.12 ** (1 / 12)) + 200)
})

test('la proyección coincide con el cálculo mes a mes y el aporte requerido llega a la meta', () => {
  const settings = { annualYield: 6.5, annualGrowth: 4, years: 3 }
  const r = single(2_000, 200, settings)
  let savings = 2_000
  let target = 10_000
  for (const point of r.series) {
    near(point.savings, savings)
    near(point.target, target)
    savings = savings * (1.065 ** (1 / 12)) + 200
    target *= 1.04 ** (1 / 12)
  }
  near(r.projectedTarget, 10_000 * 1.04 ** 3)
  const adjusted = single(2_000, r.neededMonthly, settings)
  near(adjusted.projectedSavings, adjusted.projectedTarget)
  assert.equal(adjusted.months, 36)
})

test('se detecta una primera oportunidad de compra aunque el precio luego supere al ahorro', () => {
  const r = single(0, 1_200, { annualGrowth: 60, years: 5 })
  assert.equal(r.months, 15)
  assert.ok(r.projectedTarget > r.projectedSavings)
})

test('las metas cubiertas tienen avance del 100 % y el ahorro excedente se conserva', () => {
  const r = single(15_000, 50)
  assert.equal(r.months, 0)
  assert.equal(r.remaining, 0)
  assert.equal(r.neededMonthly, 0)
  assert.equal(r.progress, 100)
  assert.equal(r.projectedSavings, 15_600)
})

test('sin aportes la rentabilidad puede bastar, y sin ahorro no se alcanza la meta', () => {
  assert.equal(single(5_000, 0, { annualYield: 100 }).months, 12)
  assert.equal(single(0, 0, { annualYield: 100 }).months, null)
  assert.equal(calculate({ ...plan, people: [] }).months, null)
})

test('el límite de 100 años incluye el mes 1200', () => {
  const r = single(0, 10, { price: 12_000, years: 200 })
  assert.equal(r.months, 1200)
  assert.equal(r.series.length, MAX_MONTHS + 1)
  assert.equal(single(0, 10, { price: 12_001 }).months, null)
})

test('los decimales y las tasas casi nulas no retrasan un mes la compra', () => {
  assert.equal(single(0, 0.1, { price: 0.3 }).months, 3)
  near(single(0, 100, { annualYield: 1e-12 }).projectedSavings, 1_200)
  assert.equal(single(0, 100, { price: 1_200.01 }).months, 13)
})

test('las tasas negativas se aplican al saldo previo al aporte de cada mes', () => {
  const r = single(8_000, 200, { annualYield: -100, annualGrowth: -10 })
  assert.equal(r.projectedSavings, 200)
  near(r.projectedTarget, 9_000)
  near(r.neededMonthly, 9_000)
})

test('los campos vacíos, negativos o no finitos no contaminan la proyección', () => {
  const r = single(NaN, -3, { price: -5, years: 0, annualYield: NaN })
  assert.equal(r.target, 0)
  assert.equal(r.saved, 0)
  assert.equal(r.monthly, 0)
  assert.equal(r.progress, 100)
  assert.equal(r.neededMonthly, 0)
  assert.equal(r.series.length, 2)
})
