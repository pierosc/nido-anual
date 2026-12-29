import type { AllocationPrefs } from './allocation.ts'
import type { Actual } from './mail/records'
import { fxFactor, type FxRates } from './exchange.ts'
import { paymentFor, payrollForEntries } from './multiPayroll.ts'
import { defaultPayroll, netPayments, type Payroll } from './payroll.ts'

export type Estimate = { value:number, frequency:'day'|'week'|'month', days:number }

export type Entry = {
  id: string
  name: string
  kind: 'income' | 'expense'
  category: string
  amount: number
  /** 0 para un movimiento mensual y 1 a 12 para un movimiento puntual. */
  month: number
  /** Origen del equivalente mensual usado en el presupuesto guiado. */
  estimate?: Estimate
  /** Trabajo al que corresponde un pago puntual. Los pagos antiguos son netos. */
  jobId?: string
  /** Si existe, amount es el importe antes de descuentos en la moneda del presupuesto. */
  grossExtra?: { pension: boolean }
  /** Gasto de cumpleaños en una fecha del año del presupuesto. */
  birthdayDay?: number
  /** El mes de la primera fecha está en month. Cero indica un único pago. */
  paymentDay?: number
  intervalMonths?: number
  /** Día elegido antes de ajustar la primera fecha a un mes más corto al copiar el año. */
  desiredDay?: number
  /** Gasto mensual creado en una categoría propia. */
  customFixed?: boolean
  /** Meses inclusivos de una recurrencia. Si se omiten, abarca todo el año. */
  firstMonth?: number
  lastMonth?: number
  /** Solo para sueldo bruto. El monto de referencia es el primer neto registrado. */
  payroll?: Payroll
  /** Neto ingresado en otra moneda. amount siempre está en la moneda del presupuesto. */
  netSalary?: {currency:string, amount:number}
}

export function withPayroll(entry: Entry, payroll: Payroll): Entry {
  const {netSalary, ...base}=entry
  return { ...base, payroll, amount: netPayments(payroll)[(entry.month || 1) - 1] }
}

export function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

export const paymentCategories=['Cumpleaños','Mantenimiento','Seguros','Impuestos','Salud','Educación','Viajes','Celebraciones','Mascotas','Otros']

export function scheduledDay(entry:Entry){
  return entry.kind==='expense' ? entry.birthdayDay??entry.paymentDay : undefined
}
export function intervalOf(entry:Entry):number {
  if(!scheduledDay(entry))return 0
  const n=entry.intervalMonths??(entry.birthdayDay?12:0)
  return Number.isInteger(n)&&n>=0&&n<=12?n:0
}
export function paymentFrequency(n:number){
  return n===0?'Una sola vez':n===1?'Cada mes':n===12?'Cada año':'Cada '+n+' meses'
}
export const paymentIntervals:[string,string][]=[0,12,2,3,4,6,1,5,7,8,9,10,11].map(n=>[String(n),paymentFrequency(n)])

export function occurrences(entry:Entry,year:number){
  const day=scheduledDay(entry)
  const dates:{month:number,day:number}[]=[]
  if(!day||!Number.isInteger(entry.month)||entry.month<1||entry.month>12)return dates
  const interval=intervalOf(entry)
  for(let month=entry.month;month<=12;month+=interval||12){
    dates.push({month,day:Math.min(entry.desiredDay??day,daysInMonth(year,month))})
  }
  return dates
}

function shiftPayment(entry:Entry,from:number,to:number):Entry {
  const interval=intervalOf(entry)
  const wanted=entry.desiredDay??scheduledDay(entry)!
  // Mantener la fase al cruzar diciembre incluso si el intervalo no divide 12.
  const offset=entry.month-1-12*(to-from)
  const month=interval&&to!==from?((offset%interval)+interval)%interval+1:entry.month
  const day=Math.min(wanted,daysInMonth(to,month))
  const shifted={...entry,month,...(entry.birthdayDay?{birthdayDay:day}:{paymentDay:day})}
  if(day!==wanted)shifted.desiredDay=wanted
  else delete shifted.desiredDay
  return shifted
}

/** Un año nuevo puede heredar solo los compromisos con fecha y repetición. */
export function copyScheduled(budget:Budget,year:number):Budget{
  const {actuals,ignoredMail,...template}=budget
  return {...template,year,people:budget.people.map(person=>({...person,saved:0,
    entries:person.entries.filter(entry=>intervalOf(entry)>0).map(entry=>shiftPayment(entry,budget.year,year))
  }))}
}

export function copyYear(budget: Budget, year: number): Budget {
  const {actuals,ignoredMail,...template}=budget
  return {
    ...template, year,
    people: budget.people.map(person => ({ ...person, entries: person.entries.map(entry => {
      if (entry.payroll) return withPayroll(entry, { ...entry.payroll, year, uit: defaultPayroll(year).uit })
      if (scheduledDay(entry)) return shiftPayment(entry,budget.year,year)
      return entry
    }) })),
  }
}

export const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** El intervalo vacío [1, 0] evita contabilizar fechas inválidas. */
export function entryRange(entry: Entry): [number, number] {
  const {month, firstMonth = 1, lastMonth = 12} = entry
  if (month !== 0) {
    if(!Number.isInteger(month)||month<1||month>12)return [1,0]
    const interval=intervalOf(entry)
    return [month,interval?month+Math.floor((12-month)/interval)*interval:month]
  }
  if (!Number.isInteger(firstMonth) || !Number.isInteger(lastMonth) ||
      firstMonth < 1 || lastMonth > 12 || firstMonth > lastMonth) return [1, 0]
  return [firstMonth, lastMonth]
}

export function appliesIn(entry: Entry, month: number): boolean {
  const [first, last] = entryRange(entry)
  return Number.isInteger(month) && month >= first && month <= last && (month-first)%(intervalOf(entry)||1)===0
}

export type Member = {
  id: string
  name: string
  saved: number
  entries: Entry[]
}

export type Budget = {
  year:number, currency:string, people:Member[], allocation?:AllocationPrefs,
  actuals?:Actual[], ignoredMail?:string[]
}
type Flow = { income: number, expenses: number, balance: number }
export type Summary = Flow & {
  monthly: number
  rate: number
  months: Flow[]
  categories: { name: string, value: number }[]
}

// Acumular en centavos evita diferencias de redondeo entre personas y meses.
function cents(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0
  const scaled = value * 100
  // Corregir el error binario en valores de medio centavo al convertir divisas.
  return Math.round(scaled + Math.min(1e-7, scaled * Number.EPSILON))
}

function flow(income: number, expenses: number): Flow {
  return { income: income / 100, expenses: expenses / 100, balance: (income - expenses) / 100 }
}

/** El ahorro previo es patrimonio inicial y no forma parte de los ingresos del año. */
export function summarize(people: Member[]): Summary {
  const monthly = Array.from({ length: 12 }, () => ({ income: 0, expenses: 0 }))
  const costs = new Map<string, number>()
  for (const person of people) {
    const salaries = payrollForEntries(person.entries)
    for (const entry of person.entries) {
      const { kind } = entry
      const amount = cents(entry.amount)
      const [first, last] = entryRange(entry)
      if ((!amount && !entry.payroll) || first > last) continue
      const stride=intervalOf(entry)||1
      if (kind === 'expense') {
        const category = entry.category.trim() || 'Otros'
        costs.set(category, (costs.get(category) ?? 0) + amount * ((last - first)/stride + 1))
      } else if (kind !== 'income') continue
      for (let month = first; month <= last; month+=stride) {
        if (kind === 'income') monthly[month - 1]!.income += entry.payroll || entry.grossExtra ?
          Math.round(paymentFor(salaries, entry, month)*100) : amount
        else monthly[month - 1]!.expenses += amount
      }
    }
  }
  const income = monthly.reduce((sum, item) => sum + item.income, 0)
  const expenses = monthly.reduce((sum, item) => sum + item.expenses, 0)
  const annual = flow(income, expenses)
  return {
    ...annual,
    monthly: annual.balance / 12,
    rate: income ? 100 * (income - expenses) / income : 0,
    months: monthly.map(item => flow(item.income, item.expenses)),
    categories: Array.from(costs, ([name, value]) => ({ name, value: value / 100 }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es')),
  }
}

export function budgetConverter(currency:string,rate:number,from?:string,quotes?:FxRates){
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('El tipo de cambio debe ser positivo.')
  const convert = (amount: number) => cents(amount * rate) / 100
  function convertEntry(entry:Entry):Entry {
    if(entry.payroll){
      const payroll={...entry.payroll}
      if(payroll.foreignGross && !payroll.grossCurrency && from)payroll.grossCurrency=from
      payroll.exchange=currency==='PEN'?1:quotes?fxFactor(quotes,currency,'PEN'):payroll.exchange/rate
      return withPayroll(entry,payroll)
    }
    const result={...entry,amount:convert(entry.amount)}
    if(entry.kind==='income' && entry.category==='Sueldo' && from){
      const net=entry.netSalary??{currency:from,amount:entry.amount}
      if(currency===net.currency){
        result.amount=net.amount
        delete result.netSalary
      }else{
        result.netSalary=net
        if(quotes?.[net.currency])result.amount=cents(net.amount*fxFactor(quotes,net.currency,currency))/100
      }
    }
    if(entry.estimate){
      const value=convert(entry.estimate.value)
      if(value>0)result.estimate={...entry.estimate,value}
      else delete result.estimate
    }
    return result
  }
  return {convert,convertEntry}
}

export function convertBudget(budget:Budget,currency:string,rate:number,quotes?:FxRates):Budget{
  const {convert,convertEntry}=budgetConverter(currency,rate,budget.currency,quotes)
  return {
    ...budget, currency,
    ...(budget.actuals&&{actuals:budget.actuals.map(row=>{
      const original=row.original??{currency:budget.currency,amount:row.amount}
      const amount=currency===original.currency?original.amount:convert(row.amount)
      return {...row,amount,original}
    })}),
    people: budget.people.map(person => ({
      ...person,
      saved: convert(person.saved),
      entries: person.entries.map(convertEntry),
    })),
  }
}

function textCell(text: string) {
  // Evitar fórmulas al abrir texto de usuario en una hoja de cálculo.
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()
  const prefix = /^[=+@-]/.test(clean.normalize('NFKC')) ? "'" : ''
  return '"' + prefix + clean.replace(/"/g, '""') + '"'
}

/** Una fila anual y doce filas mensuales por persona y para el conjunto. */
export function exportCSV(budget: Budget): string {
  const rows = ['Año;Persona;Periodo;Moneda;Ingresos;Gastos;Saldo;Ahorro previo;Saldo mensual medio']
  function append(name: string, people: Member[]) {
    const summary = summarize(people)
    const saved = people.reduce((sum, person) => sum + cents(person.saved), 0) / 100
    function row(period: string, item: Flow, annual: boolean) {
      rows.push([budget.year, textCell(name), period, textCell(budget.currency),
        item.income.toFixed(2), item.expenses.toFixed(2), item.balance.toFixed(2),
        annual ? saved.toFixed(2) : '', annual ? summary.monthly.toFixed(2) : ''].join(';'))
    }
    row('Anual', summary, true)
    summary.months.forEach((item, i) => row(monthNames[i]!, item, false))
  }
  append('Total', budget.people)
  budget.people.forEach(person => append(person.name, [person]))
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

export function exampleBudget(year: number): Budget {
  function member(id: string, name: string, saved: number, salary: number,
    monthly: number[], extras: [number, string, number, string?][]): Member {
    const entries: Entry[] = []
    function add(label: string, amount: number, month: number, category?: string) {
      entries.push({
        id: id + '-' + entries.length, name: label, month, amount,
        kind: category ? 'expense' : 'income',
        category: category || (month ? 'Bonificaciones' : 'Sueldo'),
      })
    }
    add('Sueldo neto', salary, 0)
    const categories = ['Vivienda', 'Alimentación', 'Transporte', 'Ocio', 'Otros']
    const labels = ['Alquiler y servicios', 'Compras de alimentos', 'Transporte diario', 'Salidas', 'Gastos personales']
    monthly.forEach((amount, index) => add(labels[index]!, amount, 0, categories[index]!))
    extras.forEach(([month, label, amount, category]) => add(label, amount, month, category))
    return { id, name, saved, entries }
  }
  return { year, currency: 'USD', people: [
    member('tu', 'Tú', 14000, 3000, [850, 380, 230, 210, 330], [
      [2, 'Seguro anual', 420, 'Otros'],
      [4, 'Mantenimiento', 280, 'Vivienda'],
      [7, 'Bono de julio', 600],
      [8, 'Vacaciones', 500, 'Ocio'],
      [12, 'Bono de diciembre', 600],
    ]),
    member('alex', 'Alex', 10000, 2700, [800, 370, 230, 220, 280], [
      [1, 'Matrícula de curso', 280, 'Otros'],
      [3, 'Bono de desempeño', 480],
      [6, 'Vacaciones', 540, 'Ocio'],
      [10, 'Reparaciones', 380, 'Vivienda'],
      [12, 'Bono de diciembre', 720],
    ]),
  ] }
}
