export type Loan = {
  tea: number
  years: number
  insurance: number
  fees: number
}

type Installment = {
  month: number
  principal: number
  interest: number
  payment: number
  balance: number
}

function positive(n: number) {
  return Number.isFinite(n) ? Math.max(0, n) : 0
}

function cents(amount: number) {
  const value = positive(amount)
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round((value + Number.EPSILON) * 100))
}

/**
 * Cuotas mensuales vencidas, doce períodos iguales por año y TEA fija.
 * payment excluye los cargos. monthly y cada pago del cronograma los incluyen.
 * Los seguros y cargos son importes fijos mensuales. La inicial queda fuera.
 */
export function mortgage(principal: number, loan: Loan) {
  const capital = cents(principal)
  const years = Math.min(50, Math.max(1, Math.round(positive(loan.years))))
  const months = capital ? 12 * years : 0
  const extrasPerMonth = capital ? cents(loan.insurance) + cents(loan.fees) : 0
  const logRate = Math.log1p(Math.min(100, positive(loan.tea)) / 100) / 12
  const rate = Math.expm1(logRate)

  // Valor presente de una renta mensual unitaria, estable incluso cerca de 0 %.
  const annuity = (n: number) => rate ? -Math.expm1(-n * logRate) / rate : n
  const factor = annuity(months)
  const payment = months ? Math.round(capital / factor) : 0

  function scheduleFor(adjustRounding: boolean) {
    const schedule: Installment[] = []
    let balance = capital
    let interest = 0
    for (let month = 1; month <= months; month++) {
      const charge = Math.round(balance * rate)
      let paid = Math.min(balance, Math.max(0, payment - charge))
      if (month === months) paid = balance
      else if (adjustRounding) {
        const next = Math.round(capital * (annuity(months - month) / factor))
        paid = balance - next
      }
      balance -= paid
      interest += charge
      schedule.push({
        month, principal: paid / 100, interest: charge / 100,
        payment: (paid + charge + extrasPerMonth) / 100, balance: balance / 100,
      })
    }
    return { schedule, interest }
  }

  // Normalmente el redondeo se compensa en la última cuota. A tasas o plazos
  // altos unos centavos acumulados pueden impedir amortizar el préstamo.
  // Si la diferencia supera el 1 % de la cuota, se redondean los saldos
  // teóricos en cada período para repartir el ajuste a lo largo del plazo.
  let result = scheduleFor(false)
  const last = result.schedule.at(-1)
  if (last && Math.abs(cents(last.payment) - extrasPerMonth - payment) > payment * 0.01)
    result = scheduleFor(true)

  const extras = months * extrasPerMonth
  return {
    payment: payment / 100,
    monthly: (payment + extrasPerMonth) / 100,
    interest: result.interest / 100,
    total: (capital + result.interest + extras) / 100,
    extras: extras / 100,
    months,
    schedule: result.schedule,
  }
}
