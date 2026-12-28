export type Person = {
  name: string
  saved: number
  monthly: number
}

export type Plan = {
  price: number
  mode: 'cash' | 'down'
  downPercent: number
  costsPercent: number
  years: number
  annualYield: number
  annualGrowth: number
  people: Person[]
}

export type ProjectionPoint = {
  month: number
  savings: number
  target: number
}

export type Result = {
  target: number
  saved: number
  monthly: number
  remaining: number
  months: number | null
  neededMonthly: number
  projectedSavings: number
  projectedTarget: number
  progress: number
  series: ProjectionPoint[]
}

export const MAX_MONTHS = 100 * 12

function bounded(value: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
}

// Las tasas son porcentajes efectivos anuales. El máximo evita desbordamientos
// al proyectar los 100 años, incluso con importes muy elevados.
function monthlyLogRate(percent: number) {
  const rate = Number.isFinite(percent) ? bounded(percent, -100, 10_000) : 0
  return Math.log1p(rate / 100) / 12
}

function shortfall(target: number, savings: number) {
  const gap = target - savings
  // Una diferencia por redondeo binario no debe sumar un mes al plazo.
  return gap > 16 * Number.EPSILON * target ? gap : 0
}

/**
 * Los gastos se calculan sobre el precio completo, aun al ahorrar para la
 * inicial. Las tasas son constantes y los aportes se hacen a fin de mes.
 * Todos los importes están en la misma moneda y se redondean solo en la UI.
 * months es el primer mes en que se cubre la meta o null al superar 100 años.
 * neededMonthly es el aporte total mensual para cubrir la meta al vencimiento.
 */
export function calculate(input: Plan): Result {
  const horizon = bounded(Math.round(input.years * 12), 1, MAX_MONTHS)
  const share = input.mode === 'cash' ? 100 : bounded(input.downPercent, 0, 100)
  const target = bounded(input.price) * (share + bounded(input.costsPercent)) / 100
  const saved = input.people.reduce((sum, person) => sum + bounded(person.saved), 0)
  const monthly = input.people.reduce((sum, person) => sum + bounded(person.monthly), 0)
  const remaining = shortfall(target, saved)
  const progress = remaining === 0 ? 100 : 100 * saved / target

  const growth = monthlyLogRate(input.annualGrowth)
  const yieldRate = monthlyLogRate(input.annualYield)
  const monthlyRate = Math.expm1(yieldRate)
  const series: ProjectionPoint[] = [{ month: 0, savings: saved, target }]
  let months: number | null = remaining === 0 ? 0 : null
  let neededMonthly = 0

  // El precio puede volver a superar al ahorro. Revisamos cada mes para
  // detectar la primera oportunidad de compra, incluso si es transitoria.
  for (let month = 1; month <= MAX_MONTHS; month++) {
    const goal = target * Math.exp(month * growth)
    const principal = saved * Math.exp(month * yieldRate)
    const factor = monthlyRate === 0 ? month : Math.expm1(month * yieldRate) / monthlyRate
    const savings = principal + monthly * factor

    if (month <= horizon) series.push({ month, savings, target: goal })
    if (month === horizon) neededMonthly = shortfall(goal, principal) / factor
    if (months === null && shortfall(goal, savings) === 0) months = month
    if (month >= horizon && months !== null) break
  }

  const end = series[horizon]!
  return {
    target, saved, monthly, remaining, months, neededMonthly, progress, series,
    projectedSavings: end.savings,
    projectedTarget: end.target,
  }
}
