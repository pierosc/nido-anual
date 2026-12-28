import { useState, type ReactNode } from 'react'
import { CalendarDays, CalendarSync, Dumbbell, GraduationCap, House, Plus, Receipt, Smartphone, Tv, Wifi } from 'lucide-react'
import { appliesIn, entryRange, monthNames, summarize, type Entry, type Member, type Summary } from './budget'
import { Heading, Choice } from './controls'
import { money } from './model'
import '../app/monthly.css'

export type Template = Pick<Entry, 'name' | 'category'>
const templates = [
  { name: 'Netflix', category: 'Suscripciones', icon: Tv, tone: 'red' },
  { name: 'Universidad', category: 'Educación', icon: GraduationCap, tone: 'violet' },
  { name: 'Internet', category: 'Servicios', icon: Wifi, tone: 'blue' },
  { name: 'Alquiler', category: 'Vivienda', icon: House, tone: 'green' },
  { name: 'Gimnasio', category: 'Salud', icon: Dumbbell, tone: 'orange' },
  { name: 'Celular', category: 'Servicios', icon: Smartphone, tone: 'blue' },
]

export const monthOptions: [string, string][] = monthNames.map((month, i) => [String(i + 1), month])

export function periodLabel(entry: Entry, fullYear = 'Todo el año') {
  const [from, to] = entryRange(entry)
  if (to < from) return 'Revisar periodo'
  if (from === to) return monthNames[from - 1]
  if (from === 1 && to === 12) return fullYear
  return monthNames[from - 1] + ' – ' + monthNames[to - 1]
}

type Props = {
  people: Member[], year: number, cur: string, summary: Summary,
  add: (template: Template) => void,
  controls: (person: Member, entry: Entry) => ReactNode
}

export function MonthlyExpenses({ people, year, cur, summary, add, controls }: Props) {
  const [month, setMonth] = useState(() => year === new Date().getFullYear() ? new Date().getMonth() + 1 : 1)
  const recurring = people.map(person => ({
    ...person, entries: person.entries.filter(entry => entry.kind === 'expense' && entry.month === 0),
  }))
  const rows = recurring.flatMap(person => person.entries.map(entry => ({ person, entry })))
  const costs = summarize(recurring)
  const balance = summary.months[month - 1]!.balance
  return <section className="panel monthly-costs" aria-label="Gastos mensuales">
    <Heading icon={CalendarSync} tool={
      <button className="btn subtle" onClick={() => add({ name: '', category: 'Otros' })}>
        <Plus size={17}/>Agregar gasto mensual
      </button>
    }>Gastos mensuales</Heading>
    <p>Registra cada pago una vez. Se descontará de tu presupuesto en los meses que elijas.</p>
    <div className="cost-shortcuts">
      {templates.map(({ name, category, icon: Icon, tone }) =>
        <button key={name} onClick={() => add({ name, category })}>
          <Icon className={tone} size={18}/>{name}<Plus size={14}/>
        </button>
      )}
    </div>
    {rows.length > 0 && <>
      <div className="cost-summary">
        <Choice label="Mes de los gastos" options={monthOptions} value={String(month)} onSelect={n => setMonth(+n)}>
          <CalendarDays size={17}/>{monthNames[month - 1]} {year}
        </Choice>
        <div><span>Pagos del mes</span><strong>{money(costs.months[month - 1]!.expenses, cur)}</strong></div>
        <div><span>Saldo del mes</span><strong className={balance < 0 ? 'ledger-negative' : 'ledger-positive'}>
          {(balance < 0 ? '−' : '') + money(Math.abs(balance), cur)}
        </strong></div>
        <div><span>Pagos del año</span><strong>{money(costs.expenses, cur)}</strong></div>
      </div>
      <div className="cost-list">
        {rows.map(({ person, entry }) => {
          const template = templates.find(t => t.name.toLowerCase() === entry.name.toLowerCase())
          const Icon = template?.icon || Receipt
          return <div className="cost-row" key={person.id + '/' + entry.id}>
            <div className="cost-title">
              <Icon size={22} className={template?.tone || 'blue'}/>
              <div><strong>{entry.name}</strong><small>{person.name} · {entry.category}</small></div>
            </div>
            <div className="cost-period">{periodLabel(entry)}
              {!appliesIn(entry, month) && <small>Sin cobro en {monthNames[month - 1]!.toLowerCase()}</small>}
            </div>
            <div className="cost-value"><strong>{money(entry.amount, cur)}</strong> / mes</div>
            {controls(person, entry)}
          </div>
        })}
      </div>
      <small>El saldo del mes incluye todos tus ingresos y gastos. Los pagos de esta lista ya figuran en Movimientos.</small>
    </>}
  </section>
}
