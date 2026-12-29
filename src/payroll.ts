/** Planilla peruana para un sueldo fijo de enero a diciembre.
 * Importes en soles salvo el resultado de netPayments. Ver fuentes en Salary.tsx.
 */
export const flowRates = { habitat: 1.47, integra: 1.55, prima: 1.60, profuturo: 1.69 } as const
export type Pension = 'onp' | 'saldo' | keyof typeof flowRates
export type Payroll = {
  year: number
  gross: number
  pension: Pension
  benefit: 'full' | 'half' | 'none'
  health: 'essalud' | 'eps' | 'none'
  other: number
  uit: number
  /** Soles por unidad de la moneda del presupuesto. */
  exchange: number
  /** Importe original antes de calcular la planilla en soles. En registros antiguos la moneda era la del presupuesto. */
  foreignGross?: number
  grossCurrency?: string
}
const uits: Record<number, number> = {
  2016: 3950, 2017: 4050, 2018: 4150, 2019: 4200, 2020: 4300, 2021: 4400,
  2022: 4600, 2023: 4950, 2024: 5150, 2025: 5350, 2026: 5500,
}
const caps: Record<number, number[]> = {
  2025: [12027.91, 12137.47, 12184.88, 12178.56],
  2026: [12209.11, 12598.91, 12672.65, 12732.70],
}

export function defaultPayroll(year: number): Payroll {
  return {year, gross:0, pension:'saldo', benefit:'full', health:'essalud', other:0, uit:uits[year] ?? uits[2026], exchange:1}
}

export function rates(p: Payroll) {
  return {
    contribution: p.pension === 'onp' ? 13 : 10,
    insurance: p.pension === 'onp' ? 0 : p.year === 2027 || p.year === 2028 ? 1.12 : 1.37,
    commission: p.pension === 'onp' || p.pension === 'saldo' ? 0 : flowRates[p.pension],
    bonus: p.health === 'essalud' ? 9 : p.health === 'eps' ? 6.75 : 0,
    cap: caps[p.year] ?? [12732.70, 12732.70, 12732.70, 12732.70],
    referenceUIT: uits[p.year],
    estimatedAFP: p.pension !== 'onp' && !caps[p.year],
  }
}

const cents = (amount: number) => Math.round(amount * 100 + 1e-7)
const percent = (base: number, rate: number) => Math.round(base * Math.round(rate * 100) / 10000)

// El impuesto se calcula sobre la remuneración bruta, antes de la pensión.
// Se suman los tramos en centésimas de céntimo para redondear una sola vez.
function taxCents(gross: number, uit: number) {
  let excess = Math.max(0, gross - 7 * uit)
  let tax = 0
  for (const [size, rate] of [[5,8], [15,14], [15,17], [10,20], [Infinity,30]]) {
    if (!excess) break
    const slice = Math.min(excess, size * uit)
    tax += slice * rate
    excess -= slice
  }
  return Math.round(tax / 100)
}

export function annualTax(annualGross: number, uit: number) {
  return taxCents(cents(annualGross), cents(uit)) / 100
}

/** Aportes del mes en céntimos, incluida la prima AFP con tope trimestral. */
export function pensionCents(base: number, month: number, r: ReturnType<typeof rates>) {
  const pension = percent(base, r.contribution)
  const commission = percent(base, r.commission)
  const insurance = percent(Math.min(base, cents(r.cap[Math.floor((month - 1) / 3)])), r.insurance)
  return { pension, commission, insurance, total: pension + commission + insurance }
}

// Art. 40 del Reglamento de la Ley del IR. El divisor determina también
// hasta qué mes se restan las retenciones anteriores, incluso dentro de un tramo.
const divisors = [12,12,12,9,8,8,8,5,4,4,4,1]

/** Todos los importes están en céntimos de sol. La base anual incluye gratificaciones ordinarias. */
export function monthlyTaxes(ordinaryAnnual: number, bonuses: number[], uit: number, additional: number[] = []) {
  let projected = ordinaryAnnual
  const withheld = [0]
  const extraTaxes: number[] = []
  const taxes = divisors.map((divisor, i) => {
    const baseTax = taxCents(projected, uit)
    // El redondeo del grupo no debe anticipar más que el impuesto pendiente.
    const ordinary = Math.min(baseTax - withheld[i], Math.round((baseTax - withheld[12 - divisor]) / divisor))
    // La bonificación extraordinaria tributa al pagarse y queda en la proyección posterior.
    projected += bonuses[i]
    const before = taxCents(projected, uit)
    projected += additional[i] ?? 0
    const after = taxCents(projected, uit)
    extraTaxes.push(after - before)
    const tax = ordinary + after - baseTax
    withheld.push(withheld[i] + tax)
    return tax
  })
  return { taxes, extraTaxes, annualGross: projected, annualTax: withheld[12] }
}

export function payroll(p: Payroll) {
  const r = rates(p)
  const salary = cents(p.gross)
  const other = cents(p.other)
  const uit = cents(p.uit)
  const benefit = p.benefit === 'full' ? salary : p.benefit === 'half' ? Math.round(salary / 2) : 0
  const extras = divisors.map((_, i) => i === 6 || i === 11 ? benefit : 0)
  const bonuses = extras.map(extra => percent(extra, r.bonus))
  const { taxes, annualGross, annualTax } = monthlyTaxes(salary * 12 + benefit * 2, bonuses, uit)
  let total = 0
  const months = taxes.map((tax, i) => {
    const { pension, commission, insurance } = pensionCents(salary, i + 1, r)
    const extra = extras[i]
    const bonus = bonuses[i]
    const net = salary + extra + bonus - pension - insurance - commission - tax - other
    total += net
    return {
      gross: salary / 100, extra: extra / 100, bonus: bonus / 100, pension: pension / 100,
      insurance: insurance / 100, commission: commission / 100, tax: tax / 100,
      other: other / 100, net: net / 100,
    }
  })
  return {months, annualGross: annualGross / 100, annualTax: annualTax / 100, annualNet: total / 100}
}

export function netPayments(p: Payroll, result = payroll(p)) {
  return result.months.map(m => cents(m.net / p.exchange) / 100)
}
