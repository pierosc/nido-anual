import assert from 'node:assert/strict'
import test from 'node:test'
import { asCurrency, empty } from '../src/model.ts'
import { purchase, ready, savings, withLoan } from '../src/planning.ts'

const home = {
  ...empty('USD'), price: 120_000, years: 2, mode: 'down', downPercent: 20,
  people: [
    { name: 'Luz', saved: 0, monthly: 700 },
    { name: 'Ana', saved: 0, monthly: 100 },
  ],
  loan: { tea: 0, years: 20, insurance: 0, fees: 0 },
}

test('alternar plazo y aporte conserva las cifras manuales y recalcula el calendario', () => {
  const draft = structuredClone(home)
  const planned = savings(draft)
  assert.equal(planned.target, 24_000)
  assert.equal(planned.months, 24)
  assert.equal(planned.monthly, 1000)
  assert.deepEqual(planned.amounts, [500, 500])
  assert.equal(planned.projectedSavings, 24_000)
  assert.deepEqual(draft, home)

  const manual = savings({ ...draft, strategy: 'monthly' })
  assert.deepEqual(manual.amounts, [700, 100])
  assert.equal(manual.monthly, 800)
  assert.equal(manual.months, 30)
  assert.equal(manual.series.at(-1).month, 30)
  assert.equal(manual.projectedSavings, 24_000)
})

test('una meta anterior sin estrategia conserva sus aportes y su fecha de llegada', () => {
  const { strategy, ...legacy } = home
  const state = savings({ ...legacy, people: [{ name: 'Luz', saved: 3500, monthly: 2000 }] })
  assert.deepEqual(state.amounts, [2000])
  assert.equal(state.months, 11)
  assert.equal(state.series.length, 12)
  assert.equal(state.projectedSavings, 25_500)
})

test('el reparto entre personas distribuye los centavos sin duplicar el redondeo', () => {
  const state = savings({
    ...empty('USD'), price: 1100, years: 1,
    people: ['A', 'B', 'C'].map((name, i) => ({ name, saved: i === 0 ? 100 : 0, monthly: 0 })),
  })
  assert.deepEqual(state.amounts, [27.78, 27.78, 27.78])
  const uneven = savings({
    ...home, price: 120_001, years: 2,
  })
  assert.deepEqual(uneven.amounts, [500.01, 500])
  assert.equal(uneven.monthly, 1000.01)
  assert.ok(uneven.projectedSavings >= uneven.projectedTarget)
  assert.ok(uneven.series.at(-2).savings < uneven.projectedTarget)
})

test('la rentabilidad anual y la subida del precio afectan al aporte sugerido', () => {
  const state = savings({
    ...home, annualYield: 5, annualGrowth: 10,
    people: [{ name: 'Ana', saved: 5000, monthly: 0 }],
  })
  assert.equal(state.months, 24)
  let saved = 5000
  for (let i = 0; i < 24; i++) saved = saved * 1.05 ** (1 / 12) + state.monthly
  const target = 24_000 * 1.1 ** 2
  assert.ok(saved >= target)
  assert.ok(saved - target < 0.26)
  assert.ok(Math.abs(state.projectedSavings - saved) < 1e-7)
})

test('la inicial ya disponible solo se aplica a una compra de vivienda financiada', () => {
  const draft = { ...home, initialReady: true, costsPercent: 3, annualGrowth: 10 }
  const state = savings(draft)
  assert.equal(state.months, 0)
  assert.equal(state.saved, 27_600)
  assert.equal(state.monthly, 0)
  assert.equal(state.progress, 100)
  assert.deepEqual(state.amounts, [])
  assert.equal(purchase(draft, state.months).price, 120_000)
  for (const kind of ['Casa', 'Departamento', 'Terreno']) {
    assert.ok(ready({ ...draft, kind }))
  }
  for (const overrides of [{ kind: 'Auto' }, { mode: 'cash' }, { loan: undefined }]) {
    const plan = { ...draft, ...overrides }
    assert.equal(withLoan(plan), false)
    assert.equal(ready(plan), false)
    assert.equal(savings(plan).saved, 0)
  }
})

test('la simulación enlaza el ahorro de la inicial con el capital y las cuotas', () => {
  const result = purchase(home, savings(home).months)
  assert.equal(result.down, 24_000)
  assert.equal(result.principal, 96_000)
  assert.equal(result.loan.months, 240)
  assert.equal(result.loan.monthly, 400)
  assert.equal(result.loan.interest, 0)
  assert.equal(result.overall, 120_000)
})

test('compra al mes previsto incluye gastos una vez y financia solo el saldo del precio', () => {
  const draft = {
    ...home, costsPercent: 5, annualGrowth: 10,
    loan: { tea: 8, years: 20, insurance: 12.50, fees: 2.50 },
  }
  const state = savings(draft)
  const result = purchase(draft, state.months)
  assert.equal(result.price, 145_200)
  assert.equal(result.down, 29_040)
  assert.equal(result.costs, 7260)
  assert.equal(result.principal, 116_160)
  assert.equal(result.loan.extras, 3600)
  assert.ok(result.loan.interest > 0)
  assert.equal(result.overall, Math.round((145_200 + 7260 + 3600 + result.loan.interest) * 100) / 100)
  assert.ok(Math.abs(state.projectedTarget - result.down - result.costs) < 1e-7)
})

test('con plazo elegido el cálculo usa el precio de ese mes aunque hoy se cubra la inicial', () => {
  const draft={...home, annualGrowth:10, people:[{name:'Luz',saved:24000,monthly:0}]}
  const later=savings(draft)
  assert.equal(later.months,24)
  assert.ok(Math.abs(later.remaining-5040)<1e-7)
  assert.equal(later.monthly,210)
  assert.equal(purchase(draft,later.months).principal,116160)
  const now=savings({...draft,initialReady:true})
  assert.equal(purchase(draft,now.months).principal,96000)
})

test('el cambio de moneda convierte también los seguros y cargos fijos, sin cambiar la TEA ni el plazo', () => {
  const draft = { ...home, loan: { tea: 7.45, years: 25, insurance: 18.11, fees: 3.21 } }
  const converted = asCurrency(draft, 'PEN', 3.75)
  assert.equal(converted.price, 450_000)
  assert.deepEqual(converted.loan, { tea: 7.45, years: 25, insurance: 67.91, fees: 12.04 })
  assert.equal(converted.people[0].monthly, 2625)
  assert.equal(draft.loan.insurance, 18.11)
  const listed = asCurrency(draft, 'PEN', 3.75, { price: 450_123, currency: 'PEN' })
  assert.equal(listed.price, 450_123)
  assert.deepEqual(listed.loan, converted.loan)
  assert.equal(asCurrency(empty('USD'), 'PEN', 3.75).loan, undefined)
})
