import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  ChevronLeft, ChevronRight, ListFilter, Pencil, Plus, ReceiptText, Search, Target,
  Trash2, Users, X,
} from 'lucide-react'
import { MonthlyExpenses, monthOptions, periodLabel, type Template } from './MonthlyExpenses'
import { BirthdayCalendar, BirthdayForm, type BirthdayDate } from './BirthdayCalendar'
import { appliesIn, intervalOf, monthNames, occurrences, paymentFrequency, scheduledDay, summarize, withPayroll, type Budget, type Entry, type Member } from './budget'
import { SalaryAmount, SalaryInputs, SalaryMode, SalarySlip, useSalary } from './Salary'
import { netPayments } from './payroll'
import { focusInvalid, Amount, Choice, Dialog, Heading } from './controls'
import { money, symbol } from './model'
import '../app/ledger.css'

export type LedgerAction = 'addEntry' | 'addIncome' | 'addMember' | null
type Props = {
  ledgerMonth?: number
  children?: ReactNode
  budget: Budget
  selected: string
  select: (id: string) => void
  commit: (budget: Budget) => void
  startGoal: () => void
  action: LedgerAction
  setAction: (v: LedgerAction) => void
}
type Row = { person: Member, entry?: Entry }
type Editor = Row & { remove: boolean }
const months = ['Cada mes', ...monthNames]
const categories = {
  expense: ['Vivienda', 'Alimentación', 'Transporte', 'Salud', 'Educación', 'Ocio', 'Suscripciones', 'Servicios', 'Deudas', 'Otros'],
  income: ['Sueldo', 'Bonificaciones', 'Trabajo independiente', 'Inversiones', 'Otros'],
}
const pageSize = 6
const normalize = (text:string) => text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function MemberForm({ person, budget, close, save }: {
  person?: Member, budget: Budget, close: () => void, save: (person: Member) => void
}) {
  const [name, setName] = useState(person?.name ?? '')
  const [saved, setSaved] = useState(person?.saved ?? 0)
  const duplicate = budget.people.some(p => p.id !== person?.id && p.name.toLocaleLowerCase('es') === name.trim().toLocaleLowerCase('es'))
  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !duplicate) save({
      name: name.trim(), saved, id: person?.id ?? crypto.randomUUID(), entries: person?.entries ?? [],
    })
  }
  return <Dialog title={person ? 'Editar persona' : 'Agregar persona'} close={close}>
    <form onSubmit={submit}>
      <div className="ledger-form">
        <label>Nombre<input className="control" autoFocus required maxLength={32} placeholder="Nombre de la persona"
          value={name} onChange={e => setName(e.target.value)} /></label>
        {duplicate && <small role="alert" className="error">Ya existe una persona con este nombre.</small>}
        <div>
          <label htmlFor="ledger-saved">Ahorro previo</label>
          <Amount id="ledger-saved" prefix={symbol(budget.currency)} suffix={budget.currency}
            value={saved} onValue={setSaved} label="Ahorro previo"/>
          <small>Se suma al iniciar una meta. No cuenta como ingreso del año.</small>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={!name.trim() || duplicate}>{person ? 'Guardar cambios' : 'Agregar persona'}</button>
      </div>
    </form>
  </Dialog>
}

function EntryForm({ budget, owner, entry, income, monthly, close, save }: {
  monthly: Template | null,
  budget: Budget, owner: string, entry?: Entry, income: boolean, close: () => void, save: (id: string, entry: Entry) => void
}) {
  const [person, setPerson] = useState(owner || budget.people[0]?.id || '')
  const [draft, setDraft] = useState<Entry>(entry || { id: '', name: monthly?.name ?? '', amount: 0, month: 0,
    kind: income ? 'income' : 'expense', category: income ? 'Sueldo' : monthly?.category ?? 'Otros' })
  const patch = (part: Partial<Entry>) => setDraft(previous => ({ ...previous, ...part }))
  const [attempted, setAttempted] = useState(false)
  const salary = useSalary(budget, entry)
  const isSalary = draft.kind === 'income' && draft.category === 'Sueldo'
  const gross = isSalary && salary.grossMode
  const otherSalary = gross && budget.people.find(p => p.id === person)?.entries.some(e =>
    e.id !== entry?.id && e.kind === 'income' && e.category === 'Sueldo' &&
    (!draft.month || !e.month || e.month === draft.month))
  const recurring = draft.month === 0 && draft.kind === 'expense'
  const { firstMonth = 1, lastMonth = 12 } = draft
  const count = lastMonth - firstMonth + 1
  const title = monthly ? (entry ? 'Editar gasto mensual' : 'Agregar gasto mensual') :
    (entry ? 'Editar movimiento' : 'Agregar movimiento')
  const names = Array.from(new Set([...categories[draft.kind], ...budget.people.flatMap(p =>
    p.entries.filter(item => item.kind === draft.kind && !scheduledDay(item)).map(item => item.category))]))
  function submit(e: FormEvent) {
    e.preventDefault()
    setAttempted(true)
    if (!draft.name.trim() && !isSalary) return focusInvalid('ledger-name')
    if (isSalary && salary.error) {
      return focusInvalid(!gross?'ledger-amount':salary.error==='net'?'pay-other':salary.error==='uit'?'pay-uit':'pay-gross')
    }
    if (!gross && (isSalary?salary.net:draft.amount) <= 0) return focusInvalid('ledger-amount')
    if (recurring && count < 1) return
    const next = { ...draft, id: entry?.id ?? crypto.randomUUID(), name: draft.name.trim() || 'Sueldo' }
    if (!recurring || entry?.amount !== next.amount || entry?.name !== next.name) delete next.estimate
    if (!recurring) {
      delete next.firstMonth
      delete next.lastMonth
    }
    if (gross) return save(person, withPayroll(next, salary.config))
    delete next.payroll
    delete next.netSalary
    if(isSalary){
      next.amount=salary.converted
      if(salary.netSalary)next.netSalary=salary.netSalary
    }
    save(person, next)
  }
  return <Dialog title={title} close={close}>
    <form className={gross ? 'salary-layout' : undefined} onSubmit={submit}>
      <div className="ledger-form">
        {!monthly && <div className="ledger-switch" role="group" aria-label="Tipo de movimiento">
          {(['income','expense'] as const).map(kind => <button key={kind} type="button"
            aria-pressed={draft.kind === kind} onClick={() => {if (draft.kind !== kind) patch({kind, category: kind === 'income' ? 'Sueldo' : 'Otros'})}}>
            {kind === 'income' ? 'Ingreso' : 'Gasto'}
          </button>)}
        </div>}
        <label>Concepto<input id="ledger-name" className="control" autoFocus required={!isSalary} maxLength={70}
          aria-invalid={attempted && !isSalary && !draft.name.trim()}
          value={draft.name} placeholder={isSalary ? 'Sueldo' : draft.kind === 'income' ? 'Ej. Bono' : 'Ej. Alquiler'}
          onChange={e => patch({ name: e.target.value })}/></label>
        {attempted && !isSalary && !draft.name.trim() && <small role="alert" className="error">Escribe el concepto del pago.</small>}
        <div className="ledger-form-pair">
          <div><label>Persona</label>
            <Choice className="control" label="Persona del movimiento" value={person} onSelect={setPerson}
              options={budget.people.map(p => [p.id, p.name])}>
              <span>{budget.people.find(p => p.id === person)?.name}</span>
            </Choice>
          </div>
          <div><label>Categoría</label>
            <Choice className="control" label="Categoría" value={draft.category} options={names.map(name => [name,name])}
              onSelect={category => patch({category})}><span>{draft.category}</span></Choice>
          </div>
          {isSalary && <SalaryMode s={salary}/>}
          {isSalary&&!gross&&<SalaryAmount s={salary} id="ledger-amount" label="Monto neto" required attempted={attempted}/>}
          {!isSalary && <div className={monthly ? 'cost-amount' : undefined}>
            <label htmlFor="ledger-amount">{monthly ? 'Monto mensual' : 'Monto'}</label>
            <Amount id="ledger-amount" label="Monto" value={draft.amount} prefix={symbol(budget.currency)}
              required error={attempted && draft.amount <= 0 ? 'Indica un monto mayor que cero.' : undefined}
              suffix={monthly ? budget.currency : undefined} onValue={amount => patch({amount})}/>
          </div>}
          {gross && <SalaryInputs s={salary} attempted={attempted}/>}
          {!monthly && <div className="entry-frequency"><label>Frecuencia</label>
            <Choice className="control" label="Frecuencia" value={String(draft.month)}
              options={months.map((name,index) => [String(index), name])} onSelect={m => patch({month:Number(m)})}/>
          </div>}
          {recurring && <>
            <div><label>Desde</label>
              <Choice label="Desde" className="control" value={String(firstMonth)} options={monthOptions}
                onSelect={m => patch({ firstMonth: +m })}/>
            </div>
            <div><label>Hasta</label>
              <Choice label="Hasta" className="control" value={String(lastMonth)} options={monthOptions}
                onSelect={m => patch({ lastMonth: +m })}/>
            </div>
          </>}
        </div>
        {otherSalary && <small role="alert" className="pay-warning">Ya hay un sueldo para esta persona en el mismo periodo. Si lo registras otra vez, se sumarán ambos. La estimación de quinta considera un solo empleador.</small>}
        {gross ? null : recurring ? count < 1 ?
          <small role="alert" className="error">El mes final debe ser igual o posterior al mes de inicio.</small> :
          <div className="cost-preview" aria-live="polite">
            <span>{count} {count === 1 ? 'pago' : 'pagos'} en {budget.year}</span>
            <strong>{money(count * draft.amount, budget.currency)} en total</strong>
          </div> :
          <small>{draft.month ? 'Una vez en ' + months[draft.month]?.toLowerCase() : 'Cada mes de enero a diciembre'} de {budget.year}.</small>}
      </div>
      {gross && <SalarySlip s={salary} month={draft.month}/>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={isSalary&&salary.missing&&!salary.failed}>{entry ? 'Guardar cambios' : monthly ? 'Guardar gasto mensual' : 'Guardar movimiento'}</button>
      </div>
    </form>
  </Dialog>
}

export function Ledger({ children, budget, ledgerMonth, selected, select, commit, startGoal, action, setAction }: Props) {
  const [monthly, setMonthly] = useState<Template | null>(null)
  const [birthday, setBirthday] = useState<BirthdayDate | null>(null)
  const [calendarMonth, setCalendarMonth] = useState<number | null>(null)
  const [editor, edit] = useState<Editor | null>(null)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('')
  const [period, setPeriod] = useState('')
  const [page, setPage] = useState(0)
  const { people, currency } = budget
  const amount = (value:number) => (value < 0 ? '−' : '') + money(Math.abs(value), currency)
  const included = people.filter(person => !selected || person.id === selected)
  const hasEntries = included.some(person => person.entries.length > 0)
  const summary = summarize(included)
  const query = normalize(search)
  const entries = included.flatMap(person => person.entries.map(entry => ({person, entry}))).filter(({entry, person}) =>
    (!kind || kind === entry.kind) &&
    (!period || appliesIn(entry, +period)) &&
    (!query || normalize([entry.name, entry.category, person.name].join(' ')).includes(query)))
  const pages = Math.ceil(entries.length / pageSize)
  const current = Math.max(0, Math.min(page, pages - 1))
  const start = current * pageSize
  useEffect(() => resetFilters(), [selected, budget.year])
  useEffect(()=>{
    if(!ledgerMonth)return
    setCalendarMonth(ledgerMonth)
    setPeriod(String(ledgerMonth))
    const frame=requestAnimationFrame(()=>document.getElementById('ledger-entries')?.focus())
    return ()=>cancelAnimationFrame(frame)
  },[ledgerMonth])

  function close() { setBirthday(null); setMonthly(null); edit(null); setAction(null) }
  function resetFilters() { setPeriod(''); setKind(''); setSearch(''); setPage(0) }
  function saveMember(person: Member) {
    const next = editor ? people.map(p => p.id === person.id ? person : p) : [...people, person]
    commit({ ...budget, people: next })
    if (selected && !editor) select(person.id)
    close()
  }
  function saveEntry(owner: string, entry: Entry) {
    const next = people.map(person => {
      const source = editor?.person.id === person.id
      if (source && person.id === owner) {
        return { ...person, entries: person.entries.map(item => item.id === entry.id ? entry : item) }
      }
      if (source) return { ...person, entries: person.entries.filter(item => item.id !== entry.id) }
      if (person.id === owner) return { ...person, entries: [entry, ...person.entries] }
      return person
    })
    commit({ ...budget, people: next })
    if (scheduledDay(entry)) setCalendarMonth(entry.month)
    if (selected && owner !== selected) select(owner)
    if (!editor || editor.person.id !== owner) {
      resetFilters()
      // En la vista conjunta, mostrar la página en la que quedó el movimiento.
      if (!selected) {
        const first = next.slice(0, next.findIndex(person => person.id === owner))
          .reduce((count, person) => count + person.entries.length, 0)
        setPage(Math.floor(first / pageSize))
      }
    }
    close()
  }
  function remove() {
    if (!editor) return
    const { person, entry } = editor
    if (entry) {
      commit({ ...budget, people: people.map(p => p.id !== person.id ? p :
        { ...p, entries: p.entries.filter(item => item.id !== entry.id) }) })
    } else if (people.length > 1) {
      commit({ ...budget, people: people.filter(p => p.id !== person.id) })
      if (selected === person.id) select('')
    }
    close()
  }
  function frequency(entry:Entry){
    if(!scheduledDay(entry))return periodLabel(entry,'Cada mes')
    const dates=occurrences(entry,budget.year)
    const when=dates.find(date=>date.month===+period)??dates[0]
    if(!when)return 'Revisar fecha'
    return <>{when.day} de {monthNames[when.month-1].toLowerCase()}
      <small className="pay-label">{paymentFrequency(intervalOf(entry))}{dates.length>1?' · '+dates.length+' pagos':''}</small></>
  }
  function buttons({person, entry}:Row, asMonthly = false) {
    const name = entry?.birthdayDay ? 'cumpleaños de ' + entry.name : entry ? entry.name + ' de ' + person.name : person.name
    return <div className="ledger-buttons">
      <button className="icon-button" aria-label={'Editar ' + name} title="Editar"
        onClick={() => {
          if (asMonthly && entry) setMonthly(entry)
          if (entry && scheduledDay(entry)) setBirthday({month:entry.month, birthdayDay:scheduledDay(entry)!})
          edit({person, entry, remove: false})
        }}><Pencil size={16}/></button>
      {(entry || people.length > 1) && <button className="icon-button remove" aria-label={'Eliminar ' + name} title="Eliminar"
        onClick={() => edit({person, entry, remove: true})}><Trash2 size={16}/></button>}
    </div>
  }
  return <>
    <BirthdayCalendar people={included} currency={currency} year={budget.year} month={calendarMonth}
      select={setCalendarMonth} add={setBirthday} controls={(person,entry) => buttons({person,entry})}/>
    <MonthlyExpenses people={included} cur={currency} year={budget.year} summary={summary}
      add={setMonthly} controls={(person, entry) => buttons({person, entry}, true)}/>
    {children}
    <section className={'panel ledger-panel' + (!hasEntries ? ' ledger-starter' : '')} aria-label="Presupuesto por persona">
      <Heading icon={Users} tool={<button className="text-button ledger-add" onClick={() => setAction('addMember')}>
        <Plus size={17}/>Agregar persona</button>}>{hasEntries ? 'Presupuesto por persona' : 'Personas'}</Heading>
      {!hasEntries ? <div className="ledger-members">
        {included.map(person => <div key={person.id}>
          <span className={'avatar av' + people.indexOf(person) % 4} aria-hidden="true">{Array.from(person.name)[0]?.toUpperCase()}</span>
          <div><strong>{person.name}</strong>
            {person.saved > 0 && <span>Ahorro previo de {amount(person.saved)}</span>}
          </div>
          <button className="text-button" aria-label={'Editar '+person.name} onClick={() => edit({ person, remove: false })}>
            <Pencil size={15}/>Editar
          </button>
          {people.length > 1 && <button className="icon-button remove" aria-label={'Eliminar ' + person.name}
            onClick={() => edit({ person, remove: true })}><Trash2 size={16}/></button>}
        </div>)}
        {selected && <button className="text-button" onClick={() => select('')}>Ver a todos</button>}
      </div> : <>
      <table className="ledger-table ledger-people">
        <thead><tr><th>Persona</th><th>Ingresos</th><th>Gastos</th><th>Disponible anual</th><th>Promedio mensual</th><th aria-label="Acciones"/></tr></thead>
        <tbody>{included.map(person => {
          const s = summarize([person])
          return <tr key={person.id}>
              <th scope="row"><button className="ledger-person" onClick={() => people.length===1 ? edit({ person, remove: false }) : select(selected === person.id ? '' : person.id)}
              aria-pressed={person.id === selected} title={people.length===1 ? 'Editar persona' : selected ? 'Ver a todos' : 'Ver solo a ' + person.name}>
              <span className={'avatar av' + people.indexOf(person) % 4} aria-hidden="true">{Array.from(person.name)[0]?.toUpperCase()}</span>
              <span>{person.name}</span></button></th>
            <td data-field="Ingresos">{amount(s.income)}</td>
            <td data-field="Gastos">{amount(s.expenses)}</td>
            <td data-field="Disponible anual" className={s.balance < 0 ? 'ledger-negative' : 'ledger-positive'}>{amount(s.balance)}</td>
            <td data-field="Promedio mensual">{amount(s.monthly)}</td>
            <td>{buttons({person})}</td>
          </tr>
        })}</tbody>
      </table>
      <div className="ledger-foot">
        {selected ? <button className="text-button" onClick={() => select('')}>Ver a todos</button> :
          <span>Promedio mensual disponible <b>{amount(summary.monthly)}</b></span>}
        <button className="btn subtle" onClick={startGoal}><Target size={17}/>Usar en meta de ahorro</button>
      </div>
      </>}
    </section>
    {hasEntries && <section className="panel ledger-panel" id="ledger-entries" tabIndex={-1} aria-label="Movimientos">
      <Heading icon={ReceiptText} tool={<button className="text-button ledger-add" onClick={() => setAction('addEntry')}>
        <Plus size={17}/>Agregar movimiento</button>}>Movimientos</Heading>
      <div className="ledger-filters">
        <div className="control"><Search size={17}/><input aria-label="Buscar movimientos" placeholder="Buscar concepto, categoría o persona"
          value={search} onChange={e => { setSearch(e.target.value); setPage(0) }}/>
          {search && <button className="clear" aria-label="Borrar búsqueda" onClick={() => { setSearch(''); setPage(0) }}><X size={16}/></button>}
        </div>
        <Choice label="Filtrar por tipo" className="control" value={kind}
          options={[['','Todos los tipos'],['income','Ingresos'],['expense','Gastos']]} onSelect={v => { setKind(v); setPage(0) }}/>
        <Choice label="Filtrar por mes" className="control" value={period}
          options={months.map((name, i) => i ? [String(i),name] : ['','Todo el año'])} onSelect={v => { setPeriod(v); setPage(0) }}/>
      </div>
      {entries.length ? <>
        <table className="ledger-table ledger-entries">
          <thead><tr><th>Concepto</th><th>Persona</th><th>Categoría</th><th>Frecuencia</th><th>Monto</th><th aria-label="Acciones"/></tr></thead>
          <tbody>{entries.slice(start, start + pageSize).map(({ person, entry }) =>
            <tr key={person.id + '/' + entry.id}>
              <th scope="row">{entry.name}</th>
              <td>{person.name}</td>
              <td>{entry.category}</td>
              <td>{frequency(entry)}</td>
              <td className={entry.kind === 'income' ? 'ledger-positive' : 'ledger-expense'}>
                {entry.kind === 'income' ? '+' : '−'}{money(entry.payroll && period ? netPayments(entry.payroll)[+period - 1] : entry.amount,currency)}
                {entry.payroll && <small className="pay-label">Neto de {monthNames[(+period || entry.month || 1)-1]?.toLowerCase()}</small>}</td>
              <td>{buttons({person, entry})}</td>
            </tr>)}</tbody>
        </table>
        <div className="ledger-foot">
          <span aria-live="polite">{start + 1}–{Math.min(entries.length, start + pageSize)} de {entries.length} {entries.length === 1 ? 'movimiento' : 'movimientos'}</span>
          {pages > 1 && <div className="ledger-buttons">
            <button className="icon-button" aria-label="Página anterior" disabled={!current} onClick={() => setPage(current - 1)}><ChevronLeft size={19}/></button>
            {current + 1} / {pages}
            <button className="icon-button" aria-label="Página siguiente" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><ChevronRight size={19}/></button>
          </div>}
        </div>
      </> : <div className="ledger-empty">
        {kind || search || period ? <>Sin resultados <button className="text-button" onClick={resetFilters}><ListFilter size={16}/>Quitar filtros</button></> :
          'Agrega tus ingresos y gastos para completar el presupuesto.'}
      </div>}
    </section>}
    {editor?.remove ? <Dialog title={editor.entry&&intervalOf(editor.entry)>0 ? 'Eliminar pago programado' : editor.entry ? 'Eliminar movimiento' : 'Eliminar persona'} close={close}>
      <p>{editor.entry&&scheduledDay(editor.entry) ? 'Se eliminará «' + editor.entry.name + '» con todas sus fechas de ' + budget.year + ' por un total de ' + amount(editor.entry.amount*occurrences(editor.entry,budget.year).length) + '.' :
        editor.entry ? 'Se eliminará «' + editor.entry.name + '» de ' + editor.person.name + (editor.entry.month ? '.' : ' de todos los meses del periodo.') :
        'Se eliminará a ' + editor.person.name + ' y todos sus movimientos de ' + budget.year + '.'} No se puede deshacer.</p>
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={remove}>Eliminar</button>
      </div>
    </Dialog> : birthday ?
      <BirthdayForm budget={budget} owner={editor?.person.id || selected} entry={editor?.entry} date={birthday} close={close} save={saveEntry}/> :
      action === 'addEntry' || action === 'addIncome' || monthly || editor?.entry ?
      <EntryForm monthly={monthly} budget={budget} owner={editor?.person.id || selected} entry={editor?.entry} income={action === 'addIncome'} save={saveEntry} close={close}/> :
      action === 'addMember' || editor ? <MemberForm budget={budget} person={editor?.person} save={saveMember} close={close}/> : null}
  </>
}
