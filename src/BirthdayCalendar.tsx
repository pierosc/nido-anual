import { useState, type FormEvent, type ReactNode } from 'react'
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Plus, Repeat } from 'lucide-react'
import {
  daysInMonth, intervalOf, monthNames, occurrences, paymentCategories, paymentFrequency, paymentIntervals,
  scheduledDay, type Budget, type Entry, type Member,
} from './budget'
import { Amount, Choice, Dialog, focusInvalid } from './controls'
import { CalendarReminder } from './CalendarReminder'
import { monthOptions } from './MonthlyExpenses'
import { money, symbol } from './model'
import '../app/birthdays.css'

export type BirthdayDate = { month: number, birthdayDay: number }
type When = { month:number, day:number }
type Item = When & { person: Member, entry: Entry }

const shortDate = (event: When) => event.day + ' de ' + monthNames[event.month-1].toLowerCase()
const dayKey = (event: When) => event.month * 100 + event.day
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
  const today = { month: now.getMonth() + 1, day: now.getDate() }
  // El calendario muestra vencimientos, pero los controles editan un solo movimiento por serie.
  const events = people.flatMap(person => person.entries
    .filter(entry => entry.kind === 'expense' && scheduledDay(entry))
    .flatMap(entry => occurrences(entry, year).map(when => ({ person, entry, ...when }))))
    .sort((a, b) => dayKey(a) - dayKey(b))
  const upcoming = events.find(item => year > now.getFullYear() || (thisYear && dayKey(item) >= dayKey(today)))
  const display = month ?? upcoming?.month ?? events[0]?.month ?? (thisYear ? today.month : 1)
  const date = { month: display, birthdayDay: thisYear && display === today.month ? today.day : 1 }
  const current = events.filter(item => item.month === display)
  const other = events.filter(item => item.month !== display)
  const offset = (new Date(year, display-1, 1).getDay() + 6) % 7

  return <section className="panel birthday-panel" aria-label="Calendario de pagos">
    <div className="birthday-header">
      <span className="tile"><CalendarRange size={22}/></span>
      <div>
        <h2>Pagos programados</h2>
        {events.length ? <p>
          <strong>{money(total(events), currency)}</strong> en {year}
          {upcoming && <> · Próximo el {shortDate(upcoming)} · <b>{upcoming.entry.name}</b></>}
        </p> : <p>Agenda cumpleaños, mantenimientos, seguros y otros gastos con fecha.</p>}
      </div>
      <div className="birthday-actions">
        <button className="text-button" aria-expanded={!!month} aria-controls={month ? 'birthday-dates' : undefined}
          onClick={() => select(month ? null : display)}>
          <CalendarDays size={17}/>{month ? 'Ocultar calendario' : 'Ver calendario'}
        </button>
        <button className="btn subtle" onClick={() => add(date)}><Plus size={17}/>Agregar pago</button>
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
            const day = i + 1
            const when = {month, day}
            const items = current.filter(item => item.day === day)
            const label = 'Agregar pago el ' + shortDate(when) + ' de ' + year
            return <button key={day} style={i===0 ? {gridColumnStart:offset+1} : undefined}
              aria-current={thisYear && dayKey(when) === dayKey(today) ? 'date' : undefined}
              aria-label={label} aria-description={items.length ? items.map(item => item.entry.name).join(', ') : undefined}
              title={items.length ? items.map(item => item.entry.name).join(', ') + ' · ' + money(total(items), currency) : label}
              className={items.length ? 'birthday-mark' : undefined} onClick={() => add({month, birthdayDay:day})}>
              {day}
            </button>
          })}
        </div>
        <small>Selecciona un día para agregar un pago.</small>
      </div>
      <div className="birthday-agenda">
        <h3 aria-live="polite">{monthNames[month-1]}<strong>{money(total(current), currency)}</strong></h3>
        {current.length ? <ul>{current.map(({person,entry,day}) => <li key={person.id + '/' + entry.id}>
          <span className="birthday-badge">{day}<small>{monthNames[month-1].slice(0,3)}</small></span>
          <div><b>{entry.name}</b>
            <small>{entry.category} · {person.name === 'Tú' ? 'Pagas tú' : 'Paga ' + person.name}</small>
            <small className="birthday-interval">{intervalOf(entry)>0 && <Repeat size={13}/>}{paymentFrequency(intervalOf(entry))}</small>
          </div>
          <strong>{money(entry.amount, currency)}</strong>
          <div className="ledger-buttons">
            <CalendarReminder paymentId={entry.id} title={entry.name} year={year} month={month} day={day}/>
            {controls(person, entry)}
          </div>
        </li>)}</ul> : <div className="birthday-empty">
          <CalendarDays size={23}/>Aún no hay pagos en {monthNames[month-1].toLowerCase()}.
        </div>}
        {!!other.length && <>
          <h3>Otros meses de {year}</h3>
          <div className="birthday-other">
            {other.map(item => <button key={item.person.id + '/' + item.entry.id + '/' + item.month} onClick={() => select(item.month)}>
              <span>{shortDate(item)}</span><b>{item.entry.name}</b>{money(item.entry.amount, currency)}<ChevronRight size={15}/>
            </button>)}
          </div>
        </>}
        <small>Usa la campana para preparar un aviso en Google Calendar. Si editas o eliminas una serie en Nido, el cambio afecta a todas sus fechas en {year}.</small>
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
  const [category,choose] = useState(entry?.category ?? 'Otros')
  const [interval,repeat] = useState(entry ? intervalOf(entry) : 0)
  const [amount,setAmount] = useState(entry?.amount ?? 0)
  const [value,setValue] = useState(year + '-' + pad(date.month) + '-' + pad(date.birthdayDay))
  const [attempted,setAttempted] = useState(false)
  const [chosen,month,day] = value.split('-').map(Number)
  const valid = chosen === year && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
  const birthday = category === 'Cumpleaños'
  const categories = Array.from(new Set([...paymentCategories,category]))
  const desiredDay=entry?.desiredDay && month===entry.month && day===scheduledDay(entry) ? entry.desiredDay : day
  const draft:Entry = {
    id:entry?.id ?? '', name:name.trim(), category, kind:'expense', amount, month,
    intervalMonths:interval, ...(birthday ? {birthdayDay:day} : {paymentDay:day}),
    ...(desiredDay!==day ? {desiredDay} : {}),
  }
  const dates = valid ? occurrences(draft,year) : []
  const editingSeries = entry && intervalOf(entry)>0 && intervalOf(entry)<12
  function submit(event:FormEvent) {
    event.preventDefault()
    setAttempted(true)
    if (!draft.name) return focusInvalid('birthday-name')
    if (!valid) return focusInvalid('birthday-date')
    if (amount <= 0) return focusInvalid('birthday-amount')
    save(person,{...draft,id:entry?.id ?? crypto.randomUUID()})
  }
  return <Dialog title={editingSeries ? 'Editar serie de pagos' : entry ? 'Editar pago programado' : 'Agregar pago programado'} close={close}>
    <form className="birthday-form" onSubmit={submit} noValidate>
      <div className="ledger-form">
        {editingSeries && <small className="birthday-edit-note">Los cambios se aplican a todas las fechas de esta serie en {year}.</small>}
        <div className="ledger-form-pair">
          <div>
            <label>Categoría</label>
            <Choice className="control" label="Categoría del pago" value={category} options={categories.map(c=>[c,c])}
              onSelect={c=>{choose(c);if(c==='Cumpleaños')repeat(12)}}><span>{category}</span></Choice>
          </div>
          <div>
            <label>¿Quién paga?</label>
            <Choice className="control" label="¿Quién paga?" value={person} options={people.map(p=>[p.id,p.name])}
              onSelect={setPerson}><span>{people.find(p=>p.id===person)?.name}</span></Choice>
          </div>
        </div>
        <div>
          <label htmlFor="birthday-name">Concepto</label>
          <input id="birthday-name" className="control" value={name} placeholder={birthday ? 'Ej. Andrea' : 'Ej. Renovación del seguro'}
            required maxLength={70} autoFocus aria-invalid={attempted && !draft.name} onChange={e => setName(e.target.value)}/>
          {attempted && !draft.name && <small className="error" role="alert">Indica el concepto del pago.</small>}
        </div>
        <div className="ledger-form-pair">
          <div>
            <label htmlFor="birthday-date">Primera fecha</label>
            <input id="birthday-date" className="control" type="date" min={year+'-01-01'} max={year+'-12-31'}
              value={value} required aria-invalid={attempted && !valid} onChange={e => setValue(e.target.value)}/>
            {attempted && !valid && <small className="error" role="alert">Selecciona una fecha de {year}.</small>}
          </div>
          <div>
            <label>Frecuencia</label>
            <Choice className="control" label="Frecuencia del pago" value={String(interval)}
              options={paymentIntervals} onSelect={n=>repeat(+n)}><span>{paymentFrequency(interval)}</span></Choice>
          </div>
        </div>
        <div>
          <label htmlFor="birthday-amount">Gasto previsto</label>
          <Amount id="birthday-amount" label="Gasto previsto" prefix={symbol(currency)}
            required value={amount} onValue={setAmount} error={attempted && amount<=0 ? 'Indica un gasto mayor que cero.' : undefined}/>
        </div>
        {dates.length>0 && <div className="birthday-note" role="status">
          <div><span>{dates.length} {dates.length===1 ? 'pago' : 'pagos'} en {year}</span>
            <strong>{money(Math.round(amount*100)*dates.length/100,currency)}</strong></div>
          <small>{dates.map(d=>d.day+' '+monthNames[d.month-1].slice(0,3).toLowerCase()).join(' · ')}</small>
          {dates.some(d=>d.day!==desiredDay) && <small>Cuando falta el día {desiredDay}, el pago pasa al último día del mes.</small>}
        </div>}
      </div>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary">{entry ? 'Guardar cambios' : 'Guardar pago'}</button>
      </div>
    </form>
  </Dialog>
}
