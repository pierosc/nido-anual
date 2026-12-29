import { useState, type FormEvent, type ReactNode } from 'react'
import { Cake, CalendarDays, ChevronLeft, ChevronRight, Gift, Plus } from 'lucide-react'
import { daysInMonth, monthNames, type Budget, type Entry, type Member } from './budget'
import { Amount, Choice, Dialog, focusInvalid } from './controls'
import { monthOptions } from './MonthlyExpenses'
import { money, symbol } from './model'
import '../app/birthdays.css'

export type BirthdayDate = { month: number, birthdayDay: number }
type Birthday = Entry & BirthdayDate
type Item = { person: Member, entry: Birthday }

const shortDate = (event: BirthdayDate) => event.birthdayDay + ' de ' + monthNames[event.month-1].toLowerCase()
const dayKey = (event: BirthdayDate) => event.month * 100 + event.birthdayDay
const total = (items: Item[]) => items.reduce((n, { entry }) => n + Math.round(entry.amount * 100), 0) / 100
const pad = (n: number) => String(n).padStart(2, '0')

type Props = {
  people: Member[], year: number, currency: string,
  month: number | null, select: (value: number | null) => void,
  add: (date: BirthdayDate) => void,
  controls: (person: Member, entry: Entry) => ReactNode
}

export function BirthdayCalendar({ people, year, currency, month, select, add, controls }: Props) {
  const now = new Date()
  const thisYear = now.getFullYear() === year
  const today = { month: now.getMonth() + 1, birthdayDay: now.getDate() }
  const events = people.flatMap(person => person.entries
    .filter((entry): entry is Birthday => entry.kind === 'expense' && !!entry.birthdayDay && entry.month > 0 && entry.month <= 12)
    .map(entry => ({person, entry})))
    .sort((a, b) => dayKey(a.entry) - dayKey(b.entry))
  const upcoming = events.find(({entry}) => year > now.getFullYear() || (thisYear && dayKey(entry) >= dayKey(today)))
  const display = month ?? upcoming?.entry.month ?? events[0]?.entry.month ?? (thisYear ? today.month : 1)
  const date = { month: display, birthdayDay: thisYear && display === today.month ? today.birthdayDay : 1 }
  const current = events.filter(item => item.entry.month === display)
  const other = events.filter(item => item.entry.month !== display)
  const offset = (new Date(year, display-1, 1).getDay() + 6) % 7

  return <section className="panel birthday-panel" aria-label="Calendario de cumpleaños">
    <div className="birthday-header">
      <span className="tile"><Cake size={22}/></span>
      <div>
        <h2>Cumpleaños</h2>
        {events.length ? <p>
          <strong>{money(total(events), currency)}</strong> en {year}
          {upcoming && <> · <b>{upcoming.entry.name}</b> cumple el {shortDate(upcoming.entry)}</>}
        </p> : <p>Elige una fecha y reserva dinero para un regalo o una celebración.</p>}
      </div>
      <div className="birthday-actions">
        <button className="text-button" aria-expanded={!!month} aria-controls={month ? 'birthday-dates' : undefined}
          onClick={() => select(month ? null : display)}>
          <CalendarDays size={17}/>{month ? 'Ocultar calendario' : 'Ver calendario'}
        </button>
        <button className="btn subtle" onClick={() => add(date)}><Plus size={17}/>Agregar cumpleaños</button>
      </div>
    </div>
    {month && <div className="birthday-content" id="birthday-dates">
      <div className="birthday-month">
        <div className="birthday-switch">
          <button className="icon-button" aria-label="Mes anterior" disabled={month === 1}
            onClick={() => select(month-1)}><ChevronLeft size={18}/></button>
          <Choice label="Mes del calendario" value={String(month)} options={monthOptions} onSelect={m => select(+m)}>
            {monthNames[month-1]} {year}
          </Choice>
          <button className="icon-button" aria-label="Mes siguiente" disabled={month === 12}
            onClick={() => select(month+1)}><ChevronRight size={18}/></button>
        </div>
        <div className="birthday-grid">
          {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map(name => <span key={name}>{name}</span>)}
          {Array.from({length:daysInMonth(year, month)}, (_, i) => {
            const birthdayDay = i + 1
            const when = {month, birthdayDay}
            const items = current.filter(({entry}) => entry.birthdayDay === birthdayDay)
            const label = 'Agregar cumpleaños el ' + shortDate(when) + ' de ' + year
            return <button key={birthdayDay} style={i===0 ? {gridColumnStart:offset+1} : undefined}
              aria-current={thisYear && dayKey(when) === dayKey(today) ? 'date' : undefined}
              aria-label={label} aria-description={items.length ? items.map(item => item.entry.name).join(', ') : undefined}
              title={items.length ? items.map(item => item.entry.name).join(', ') + ' · ' + money(total(items), currency) : label}
              className={items.length ? 'birthday-mark' : undefined} onClick={() => add(when)}>
              {birthdayDay}
            </button>
          })}
        </div>
        <small>Selecciona un día para agregar un cumpleaños.</small>
      </div>
      <div className="birthday-agenda">
        <h3 aria-live="polite">{monthNames[month-1]}<strong>{money(total(current), currency)}</strong></h3>
        {current.length ? <ul>{current.map(({person,entry}) => <li key={person.id + '/' + entry.id}>
          <span className="birthday-badge">{entry.birthdayDay}<small>{monthNames[month-1].slice(0,3)}</small></span>
          <div><b>{entry.name}</b><small>{person.name === 'Tú' ? 'Pagas tú' : 'Paga ' + person.name}</small></div>
          <strong>{money(entry.amount, currency)}</strong>
          {controls(person, entry)}
        </li>)}</ul> : <div className="birthday-empty">
          <Gift size={23}/>Aún no hay cumpleaños en {monthNames[month-1].toLowerCase()}.
        </div>}
        {!!other.length && <>
          <h3>Otros meses de {year}</h3>
          <div className="birthday-other">
            {other.map(({person,entry}) => <button key={person.id + '/' + entry.id} onClick={() => select(entry.month)}>
              <span>{shortDate(entry)}</span><b>{entry.name}</b>{money(entry.amount, currency)}<ChevronRight size={15}/>
            </button>)}
          </div>
        </>}
        <small>El gasto se descuenta una vez en el mes elegido. Para llevar estas fechas a otro año, copia el presupuesto de {year}.</small>
      </div>
    </div>}
  </section>
}

export function BirthdayForm({ budget, owner, entry, date, close, save }: {
  budget: Budget, owner: string, entry?: Entry, date: BirthdayDate,
  close: () => void, save: (owner: string, entry: Entry) => void
}) {
  const { year, people, currency } = budget
  const [person,setPerson] = useState(owner || people[0].id)
  const [name,setName] = useState(entry?.name ?? '')
  const [amount,setAmount] = useState(entry?.amount ?? 0)
  const [value,setValue] = useState(year + '-' + pad(date.month) + '-' + pad(date.birthdayDay))
  const [attempted,setAttempted] = useState(false)
  const [chosen,month,birthdayDay] = value.split('-').map(Number)
  const valid = chosen === year && month >= 1 && month <= 12 && birthdayDay >= 1 && birthdayDay <= daysInMonth(year, month)
  function submit(event: FormEvent) {
    event.preventDefault()
    setAttempted(true)
    if (!name.trim()) return focusInvalid('birthday-name')
    if (!valid) return focusInvalid('birthday-date')
    if (amount <= 0) return focusInvalid('birthday-amount')
    save(person, {id:entry?.id ?? crypto.randomUUID(), name:name.trim(), category:'Cumpleaños',
      kind:'expense', month, birthdayDay, amount})
  }
  return <Dialog title={entry ? 'Editar cumpleaños' : 'Agregar cumpleaños'} close={close}>
    <form onSubmit={submit} noValidate>
      <div className="ledger-form birthday-form">
        <div>
          <label htmlFor="birthday-name">¿Quién cumple años?</label>
          <input id="birthday-name" className="control" value={name} placeholder="Ej. Andrea" required maxLength={70}
            autoFocus aria-invalid={attempted && !name.trim()} onChange={e => setName(e.target.value)}/>
          {attempted && !name.trim() && <small className="error" role="alert">Escribe el nombre de la persona.</small>}
        </div>
        <div>
          <label htmlFor="birthday-date">Fecha del cumpleaños</label>
          <input id="birthday-date" className="control" type="date" min={year+'-01-01'} max={year+'-12-31'}
            value={value} required aria-invalid={attempted && !valid} onChange={e => setValue(e.target.value)}/>
          {attempted && !valid && <small className="error" role="alert">Selecciona una fecha de {year}.</small>}
        </div>
        <div>
          <label>¿Quién paga?</label>
          <Choice className="control" label="¿Quién paga?" value={person} options={people.map(p=>[p.id,p.name])}
            onSelect={setPerson}><span>{people.find(p=>p.id===person)?.name}</span></Choice>
        </div>
        <div>
          <label htmlFor="birthday-amount">Gasto previsto</label>
          <Amount id="birthday-amount" label="Gasto previsto" prefix={symbol(currency)} suffix={currency}
            required value={amount} onValue={setAmount} error={attempted && amount<=0 ? 'Indica un gasto mayor que cero.' : undefined}/>
        </div>
        {valid && <small className="birthday-note">Se descontará de tu presupuesto el {shortDate({month,birthdayDay})} de {year}.</small>}
      </div>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary">{entry ? 'Guardar cambios' : 'Guardar cumpleaños'}</button>
      </div>
    </form>
  </Dialog>
}
