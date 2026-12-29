import assert from 'node:assert/strict'
import test from 'node:test'
import { allocate, defaultPrefs, normalizePrefs } from '../src/allocation.ts'

const goal = (id, remaining) => ({ id, remaining })
const onlyGoals = { goals: 100, emergency: 0 }
const cents = value => Math.round(value * 100)

test('respeta los saldos reales de cada mes y no modifica metas ni ahorros', () => {
  const targets = [goal('viaje', 5000), goal('casa', 9000)]
  const { months, annual } = allocate([1000, 2000], targets)
  assert.deepEqual(months[0], {
    goals: 700, emergency: 200, free: 100, reserved: 0, byId: { viaje: 350, casa: 350 },
  })
  assert.deepEqual(months[1].byId, { viaje: 700, casa: 700 })
  assert.deepEqual(annual, {
    goals: 2100, emergency: 600, free: 300, reserved: 0, byId: { viaje: 1050, casa: 1050 },
  })
  assert.deepEqual(targets, [goal('viaje', 5000), goal('casa', 9000)])
})

test('reserva proporcionalmente los déficits antes de destinar ahorros', () => {
  const { months, annual } = allocate([1000, -300, 500, 0], [goal('viaje', 5000)])
  assert.deepEqual(months.map(m => m.reserved), [200, 0, 100, 0])
  assert.deepEqual(months.map(m => m.goals), [560, 0, 280, 0])
  assert.deepEqual(annual, {
    goals: 840, emergency: 240, free: 120, reserved: 300, byId: { viaje: 840 },
  })
  assert.deepEqual(allocate([-200, 100, -10], []).annual,
    { goals: 0, emergency: 0, free: 0, reserved: 100, byId: {} })
  assert.deepEqual(allocate([], []).annual,
    { goals: 0, emergency: 0, free: 0, reserved: 0, byId: {} })
})

test('redistribuye al completar metas y conserva el sobrante en ahorro libre', () => {
  const { months, annual } = allocate([100, 100, 100],
    [goal('a', 5), goal('b', 45), goal('c', 80), goal('lista', -2)])
  assert.deepEqual(months.map(m => m.byId), [
    { a: 5, b: 32.5, c: 32.5, lista: 0 },
    { a: 0, b: 12.5, c: 47.5, lista: 0 },
    { a: 0, b: 0, c: 0, lista: 0 },
  ])
  assert.deepEqual(annual, {
    goals: 130, emergency: 60, free: 110, reserved: 0, byId: { a: 5, b: 45, c: 80, lista: 0 },
  })
  assert.deepEqual(allocate([100], []).annual,
    { goals: 0, emergency: 20, free: 80, reserved: 0, byId: {} })
})

test('ajusta los porcentajes al saldo disponible y admite el 100 % de emergencia', () => {
  assert.deepEqual(normalizePrefs(), defaultPrefs)
  assert.deepEqual(normalizePrefs({ goals: 83.5, emergency: 25 }), { goals: 84, emergency: 16 })
  assert.deepEqual(normalizePrefs({ goals: -5, emergency: 130 }), { goals: 0, emergency: 100 })
  assert.deepEqual(normalizePrefs({ goals: NaN, emergency: Infinity }), defaultPrefs)
  assert.deepEqual(allocate([25], [goal('viaje', 100)], { goals: 0, emergency: 100 }).annual,
    { goals: 0, emergency: 25, free: 0, reserved: 0, byId: { viaje: 0 } })
})

test('los centavos sobrantes rotan entre metas y las fracciones se compensan entre meses', () => {
  const goals = [goal('a', 400), goal('b', 400), goal('c', 400)]
  const { months, annual } = allocate([100, 100, 100], goals, onlyGoals)
  assert.deepEqual(months[0].byId, { a: 33.34, b: 33.33, c: 33.33 })
  assert.deepEqual(annual.byId, { a: 100, b: 100, c: 100 })
  assert.deepEqual(allocate(Array(10).fill(0.01), [goal('x', 1)]).annual,
    { goals: 0.07, emergency: 0.02, free: 0.01, reserved: 0, byId: { x: 0.07 } })
})

test('las asignaciones mensuales y anuales cuadran al centavo con múltiples topes y déficits', () => {
  const balances = [800.09, 1.01, -10.03, 0.07, 0, 900, -1400.13, 567, -0.78, 0.04, 2000, 99.93]
  const targets = [goal('a', 0.04), goal('b', 10.73), goal('c', 1489.95), goal('d', 2400)]
  for (const prefs of [onlyGoals, defaultPrefs, { goals: 33, emergency: 67 }, { goals: 41, emergency: 27 }]) {
    const { months, annual } = allocate(balances, targets, prefs)
    months.forEach((m, index) => {
      assert.equal(cents(m.goals) + cents(m.emergency) + cents(m.free) + cents(m.reserved),
        Math.max(cents(balances[index]), 0))
      assert.equal(cents(m.goals), Object.values(m.byId).reduce((sum, n) => sum + cents(n), 0))
      assert.ok(Math.min(m.free, m.emergency, m.goals, m.reserved) >= 0)
    })
    for (const { id, remaining } of targets) {
      assert.ok(annual.byId[id] <= remaining)
      assert.equal(cents(annual.byId[id]), months.reduce((sum, m) => sum + cents(m.byId[id]), 0))
    }
    assert.equal(cents(annual.goals) + cents(annual.emergency) + cents(annual.free),
      balances.reduce((sum, n) => sum + cents(n), 0))
  }
})
