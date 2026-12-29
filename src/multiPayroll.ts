import type { Entry } from './budget.ts'
import { monthlyTaxes, netPayments, payroll, type Payroll } from './payroll.ts'

export type JobPay = {
  result: ReturnType<typeof payroll>
  /** Depósitos en la moneda del presupuesto. Los cálculos de planilla se hacen en soles. */
  payments: number[]
  combined: boolean
  primary: boolean
  /** Totales de todas las boletas incluidas en el cálculo de quinta. */
  uit: number
  annualGrossPEN: number
  annualTaxPEN: number
}

const cents = (value: number) => Math.round(value * 100)

/** Recibe los movimientos de una sola persona en un año. Los importes ya netos se excluyen. */
export function payrollForEntries(entries: Entry[]): Map<string, JobPay> {
  const jobs = new Map<string, JobPay>()
  const fixed: { config: Payroll, job: JobPay }[] = []
  for (const entry of entries) {
    const config = entry.payroll
    if (entry.kind !== 'income' || !config) continue
    const result = payroll(config)
    const job: JobPay = {
      result, payments: netPayments(config, result), combined: false, primary: false,
      uit: config.uit, annualGrossPEN: result.annualGross, annualTaxPEN: result.annualTax,
    }
    jobs.set(entry.id, job)
    // Las boletas de un mes o de un periodo parcial conservan su estimación individual.
    if (entry.month === 0 && (entry.firstMonth ?? 1) === 1 && (entry.lastMonth ?? 12) === 12 &&
        config.gross > 0 && config.uit > 0) fixed.push({ config, job })
  }
  if (fixed.length < 2) return jobs

  // SUNAT, art. 44. El empleador de mayor remuneración retiene sobre el total.
  // https://orientacion.sunat.gob.pe/obligaciones-si-cuentas-con-mas-de-un-empleador
  const main = fixed.reduce((a, b) => a.config.gross >= b.config.gross ? a : b)
  let ordinary = 0
  const bonuses = Array<number>(12).fill(0)
  for (const { job } of fixed) {
    job.result.months.forEach((m, i) => {
      ordinary += cents(m.gross) + cents(m.extra)
      bonuses[i] += cents(m.bonus)
    })
  }
  const { taxes, annualGross, annualTax } = monthlyTaxes(ordinary, bonuses, cents(main.config.uit))
  for (const { config, job } of fixed) {
    job.combined = true
    job.primary = job === main.job
    job.uit = main.config.uit
    job.annualGrossPEN = annualGross / 100
    job.annualTaxPEN = annualTax / 100
    // Cada resultado es una copia de trabajo. Solo cambia la retención y el neto.
    const { result } = job
    let total = 0
    result.months.forEach((m, i) => {
      const tax = job.primary ? taxes[i] : 0
      const net = cents(m.net) + cents(m.tax) - tax
      m.tax = tax / 100
      m.net = net / 100
      total += net
    })
    result.annualNet = total / 100
    result.annualTax = job.primary ? job.annualTaxPEN : 0
    job.payments = netPayments(config, result)
  }
  return jobs
}
