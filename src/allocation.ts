export type AllocationPrefs = { goals: number, emergency: number }
export const defaultPrefs: AllocationPrefs = { goals: 70, emergency: 20 }

export type Allocation = {
  goals: number
  emergency: number
  free: number
  byId: Record<string, number>
  /** Saldo positivo apartado para cubrir los meses en déficit del mismo año. */
  reserved: number
}

export function normalizePrefs(input?: AllocationPrefs): AllocationPrefs {
  const percent = (value: number | undefined, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : fallback
  const goals = percent(input?.goals, defaultPrefs.goals)
  const emergency = Math.min(100 - goals, percent(input?.emergency, defaultPrefs.emergency))
  return { goals, emergency }
}

function cents(value: number) {
  if (!Number.isFinite(value)) return 0
  const scaled = Math.abs(value) * 100
  return Math.sign(value) * Math.round(scaled + Math.min(1e-7, scaled * Number.EPSILON))
}

// Arrastrar la fracción de centavo al siguiente mes evita acumular redondeos.
function portion(part: number, total: number) {
  let carry = 0
  return (value: number) => {
    if (!part || !value) return 0
    const numerator = value * part + carry
    const share = Math.min(value, Math.max(0, Math.round(numerator / total)))
    carry = numerator - share * total
    return share
  }
}

/** Proyección del presupuesto en su propia moneda. No altera los ahorros registrados. */
export function allocate(
  balances: number[],
  targets: { id: string, remaining: number }[],
  prefs?: AllocationPrefs,
): { months: Allocation[], annual: Allocation } {
  const { goals, emergency } = normalizePrefs(prefs)
  const values = balances.map(cents)
  const positive = values.reduce((sum, n) => sum + Math.max(0, n), 0)
  const deficit = values.reduce((sum, n) => sum - Math.min(0, n), 0)
  const reserve = portion(Math.min(deficit, positive), positive)
  const forEmergency = portion(emergency, 100)
  const forGoals = portion(goals, 100 - emergency)
  const caps = new Map(targets.map(t => [t.id, Math.max(0, cents(t.remaining))]))
  const empty = (): Allocation => ({
    goals: 0, emergency: 0, free: 0, reserved: 0,
    byId: Object.fromEntries(Array.from(caps.keys(), id => [id, 0])),
  })
  const money = (a: Allocation): Allocation => ({
    goals: a.goals / 100, emergency: a.emergency / 100, free: a.free / 100, reserved: a.reserved / 100,
    byId: Object.fromEntries(Object.entries(a.byId).map(([id, n]) => [id, n / 100])),
  })

  const annual = empty()
  const months = values.map(value => {
    const month = empty()
    if (value <= 0) return month
    month.reserved = reserve(value)
    const available = value - month.reserved
    month.emergency = forEmergency(available)
    let pool = forGoals(available - month.emergency)

    // Primero reciben los centavos impares quienes llevan menos. Si una meta se
    // completa, se vuelve a repartir su excedente entre las que siguen activas.
    let active = Array.from(caps.keys()).filter(id => caps.get(id)! > annual.byId[id])
      .sort((a, b) => annual.byId[a] - annual.byId[b])
    while (pool > 0 && active.length) {
      const each = Math.floor(pool / active.length)
      const extra = pool % active.length
      active.forEach((id, index) => {
        const share = Math.min(caps.get(id)! - annual.byId[id], each + (index < extra ? 1 : 0))
        month.byId[id] += share
        annual.byId[id] += share
        month.goals += share
        pool -= share
      })
      active = active.filter(id => caps.get(id)! > annual.byId[id])
    }
    month.free = available - month.goals - month.emergency
    annual.goals += month.goals
    annual.emergency += month.emergency
    annual.free += month.free
    annual.reserved += month.reserved
    return money(month)
  })
  return { months, annual: money(annual) }
}
