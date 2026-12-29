import { appliesIn, summarize, type Budget } from '../budget.ts'
import { dateRange, validDate } from './records.ts'

export type ComparisonLine = {
  planned: number
  actual: number | null
  difference: number | null
}

// No tener confirmaciones todavía es distinto de haber gastado cero.
function line(planned: number, actual: number | undefined): ComparisonLine {
  return {
    planned: planned / 100,
    actual: actual === undefined ? null : actual / 100,
    difference: actual === undefined ? null : (actual - planned) / 100,
  }
}

const cents = (amount: number) => Math.round(amount * 100 + 1e-7)

/** El mes 0 abarca el año completo. Los montos reales son los ya confirmados
 * en la moneda del presupuesto. El signo de la diferencia es real menos plan. */
export function compareBudget(budget: Budget, month: number, selected: string) {
  const people = budget.people.filter(p => !selected || p.id === selected)
  const summary = summarize(people)
  const plan = month ? summary.months[month-1] : summary
  const categories = new Map<string, {name: string, planned: number, actual?: number}>()

  function addCost(category: string, amount: number, field: 'planned' | 'actual') {
    if (amount <= 0 || !Number.isFinite(amount)) return
    const name = category.trim().replace(/\s+/g,' ') || 'Otros'
    const key = name.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    const row = categories.get(key) ?? {name, planned: 0}
    row[field] = (row[field] ?? 0) + cents(amount)
    categories.set(key, row)
  }
  if (month) {
    for (const person of people) {
      for (const e of person.entries) {
        if (e.kind === 'expense' && appliesIn(e, month)) addCost(e.category, e.amount, 'planned')
      }
    }
  } else {
    for (const c of summary.categories) addCost(c.name, c.value, 'planned')
  }

  const confirmed: {income?: number, expense?: number} = {}
  const seen = new Set<string>()
  const {from,to} = dateRange(budget.year, month)
  for (const entry of budget.actuals ?? []) {
    if ((selected && entry.personId !== selected) || seen.has(entry.id)) continue
    const {amount, kind, date} = entry
    if (!(amount > 0) || !Number.isFinite(amount) || (kind !== 'income' && kind !== 'expense')) continue
    if (typeof date !== 'string' || date < from || date > to || !validDate(date,budget.year)) continue
    seen.add(entry.id)
    confirmed[kind] = (confirmed[kind] ?? 0) + cents(amount)
    if (kind === 'expense') addCost(entry.category, amount, 'actual')
  }

  return {
    count: seen.size,
    income: line(cents(plan.income), confirmed.income),
    expenses: line(cents(plan.expenses), confirmed.expense),
    categories: [...categories.values()]
      .sort((a,b) => (b.actual ?? 0) - (a.actual ?? 0) || b.planned - a.planned || a.name.localeCompare(b.name, 'es'))
      .map(({name,planned,actual}) => ({name, ...line(planned, actual)})),
  }
}
