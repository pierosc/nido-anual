import type { Entry } from './budget.ts'
import { monthlyTaxes, netPayments, payroll, pensionCents, rates, type Payroll } from './payroll.ts'

export type ExtraPay = {
  month: number
  grossPEN: number
  taxPEN: number
  pensionPEN: number
  netPEN: number
  /** Neto en la moneda del presupuesto. */
  net: number
}

export type JobPay = {
  result: ReturnType<typeof payroll>
  /** Depósitos en la moneda del presupuesto. Los cálculos de planilla se hacen en soles. */
  payments: number[]
  /** Se muestran por separado del sueldo mensual y se suman una sola vez. */
  extras: Map<string, ExtraPay>
  combined: boolean
  primary: boolean
  /** Totales de todas las boletas incluidas en el cálculo de quinta. */
  uit: number
  annualGrossPEN: number
  annualTaxPEN: number
}

const cents = (value: number) => Math.round(value * 100 + 1e-7)

export function paymentFor(jobs: Map<string, JobPay>, entry: Entry, month: number) {
  if (entry.grossExtra) return jobs.get(entry.jobId ?? '')?.extras.get(entry.id)?.net ?? 0
  return jobs.get(entry.id)?.payments[month - 1] ?? entry.amount
}

export function asNet(entry: Entry, jobs: Map<string, JobPay>): Entry {
  if (!entry.grossExtra) return entry
  const { grossExtra, ...rest } = entry
  return { ...rest, amount: paymentFor(jobs, entry, entry.month) }
}

/** Recibe los movimientos de una sola persona en un año. Los importes ya netos se excluyen. */
export function payrollForEntries(entries: Entry[]): Map<string, JobPay> {
  const jobs = new Map<string, JobPay>()
  const fixed: { id: string, config: Payroll, job: JobPay }[] = []
  for (const entry of entries) {
    const config = entry.payroll
    if (entry.kind !== 'income' || !config) continue
    const result = payroll(config)
    const job: JobPay = {
      result, payments: netPayments(config, result), extras: new Map(), combined: false, primary: false,
      uit: config.uit, annualGrossPEN: result.annualGross, annualTaxPEN: result.annualTax,
    }
    jobs.set(entry.id, job)
    // Las boletas de un mes o de un periodo parcial conservan su estimación individual.
    if (entry.month === 0 && (entry.firstMonth ?? 1) === 1 && (entry.lastMonth ?? 12) === 12 &&
        config.gross > 0 && config.uit > 0) fixed.push({ id: entry.id, config, job })
  }
  if (!fixed.length) return jobs

  const byId = new Map(fixed.map(item => [item.id, item]))
  const additional = Array<number>(12).fill(0)
  const pending = entries.flatMap(e => {
    const work = e.jobId && byId.get(e.jobId)
    if (!work || !e.grossExtra || e.kind !== 'income' || !Number.isInteger(e.month) ||
        e.month < 1 || e.month > 12 || !(e.amount > 0) || !Number.isFinite(e.amount)) return []
    const gross = cents(e.amount * work.config.exchange)
    additional[e.month - 1] += gross
    return [{ work, id: e.id, month: e.month, gross, pension: e.grossExtra.pension }]
  })
  if (fixed.length === 1 && !pending.length) return jobs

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
  const { taxes, extraTaxes, annualGross, annualTax } = monthlyTaxes(ordinary, bonuses, cents(main.config.uit), additional)

  // El impuesto adicional del mes se reparte en proporción a los brutos. El redondeo
  // acumulado mantiene la suma exacta incluso al registrar varios pagos el mismo día.
  const applied = Array<number>(12).fill(0)
  const charged = Array<number>(12).fill(0)
  const bases = new Map(fixed.map(work => [work.id, Array<number>(12).fill(cents(work.config.gross))]))
  for (const { work, id, month, gross, pension } of pending) {
    const i = month - 1
    const { config, job } = work
    applied[i] += gross
    const share = additional[i] ? Math.round(extraTaxes[i] * applied[i] / additional[i]) : 0
    const tax = share - charged[i]
    charged[i] = share
    let contribution = 0
    if (pension) {
      const base = bases.get(work.id)!
      const r = rates(config)
      contribution = pensionCents(base[i] + gross, month, r).total - pensionCents(base[i], month, r).total
      base[i] += gross
    }
    const net = gross - contribution - tax
    job.extras.set(id, {
      month, grossPEN: gross / 100, taxPEN: tax / 100, pensionPEN: contribution / 100,
      netPEN: net / 100, net: cents(net / 100 / config.exchange) / 100,
    })
  }
  for (const { config, job } of fixed) {
    job.combined = fixed.length > 1
    job.primary = job === main.job
    job.uit = main.config.uit
    job.annualGrossPEN = annualGross / 100
    job.annualTaxPEN = annualTax / 100
    // La retención adicional ya se restó al extra al obtener su neto.
    const { result } = job
    let total = 0
    result.months.forEach((m, i) => {
      const tax = job.primary ? taxes[i] - extraTaxes[i] : 0
      const net = cents(m.net) + cents(m.tax) - tax
      m.tax = tax / 100
      m.net = net / 100
      total += net
    })
    result.annualNet = total / 100
    result.annualTax = job.primary ? (annualTax - extraTaxes.reduce((a, b) => a + b, 0)) / 100 : 0
    job.payments = netPayments(config, result)
  }
  return jobs
}
