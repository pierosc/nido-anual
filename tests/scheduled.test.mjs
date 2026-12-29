import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  appliesIn, convertBudget, copyScheduled, copyYear, exportCSV,
  intervalOf, occurrences, scheduledDay, summarize,
} from '../src/budget.ts'
import { applyGuide, beginGuide, dateIssue, guideEntries, newPayment, paymentField } from '../src/guide.ts'
import { budgetGoal } from '../src/useBook.ts'

const person = (...entries) => ({id:'ana', name:'Ana', saved:500, entries})
const budget = (...entries) => ({year:2028, currency:'PEN', people:[person(...entries)]})
const payment = (month, paymentDay, intervalMonths, amount=100) => ({
  id:'m', kind:'expense', category:'Mantenimiento', name:'Revisión', month, paymentDay, intervalMonths, amount,
})
const income = {id:'s', kind:'income', category:'Sueldo', name:'Sueldo', month:0, amount:1000}
const legacy = {id:'b', kind:'expense', category:'Cumpleaños', name:'Luis', month:2, birthdayDay:29, amount:100}
const single = {...payment(6,15,0,139), id:'v', category:'Viajes', name:'Excursión'}
const save = (owner, draft) => applyGuide(owner, draft, guideEntries(draft))

test('los pagos empiezan en el mes indicado, con la misma frecuencia en calendario, filtro y saldo', () => {
  for (let interval=0; interval<=12; interval++) {
    for (let start=1; start<=12; start++) {
      const entry = payment(start,10,interval,0.19)
      const expected = []
      for (let month=start; month<=12; month+=interval || 12) expected.push({month,day:10})
      assert.equal(intervalOf(entry),interval)
      assert.equal(scheduledDay(entry),10)
      assert.deepEqual(occurrences(entry,2028),expected)
      const result = summarize([person(entry)])
      assert.equal(result.expenses,19*expected.length/100)
      assert.equal(result.categories[0].value,result.expenses)
      result.months.forEach(({expenses},i)=>{
        const due = expected.some(d=>d.month===i+1)
        assert.equal(appliesIn(entry,i+1),due)
        assert.equal(expenses,due ? 0.19 : 0)
      })
    }
  }
})

test('el último día de febrero y los meses de 30 días no desplazan los siguientes cobros', () => {
  const entry = payment(1,31,1)
  assert.deepEqual(occurrences(entry,2028).map(d=>d.day),[31,29,31,30,31,30,31,31,30,31,30,31])
  assert.deepEqual(occurrences(entry,2029).map(d=>d.day),[31,28,31,30,31,30,31,31,30,31,30,31])
  assert.equal(entry.paymentDay,31)
})

test('un cumpleaños anterior y un pago trimestral coincidentes se reflejan una sola vez en CSV y metas', () => {
  const b = budget(income,legacy,payment(2,29,3,120.25),single)
  assert.equal(intervalOf(legacy),12)
  assert.equal(scheduledDay(legacy),29)
  assert.deepEqual(occurrences(legacy,b.year),[{month:2,day:29}])
  assert.equal(scheduledDay(income),undefined)
  const s = summarize(b.people)
  assert.equal(s.expenses,720)
  assert.deepEqual(s.months.map(m=>m.expenses),[0,220.25,0,0,120.25,139,0,120.25,0,0,120.25,0])
  assert.deepEqual(s.categories,[
    {name:'Mantenimiento',value:481},{name:'Viajes',value:139},{name:'Cumpleaños',value:100},
  ])
  assert.deepEqual(budgetGoal(b,'ana').people,[{name:'Ana',saved:500,monthly:940}])
  const csv = exportCSV(b)
  assert.ok(csv.includes('2028;"Total";Anual;"PEN";12000.00;720.00;11280.00;500.00;940.00'))
  assert.ok(csv.includes('2028;"Ana";Febrero;"PEN";1000.00;220.25;779.75;;'))
  assert.ok(csv.includes('2028;"Ana";Marzo;"PEN";1000.00;0.00;1000.00;;'))
})

test('copiar solo las fechas recurrentes mantiene a las personas y excluye saldos, puntuales e ingresos', () => {
  const monthly = {id:'f', kind:'expense', name:'Internet', category:'Servicios', month:0, amount:30}
  const b = budget(income,monthly,legacy,single,payment(12,31,12))
  b.people.push({id:'l',name:'Leo',saved:400,entries:[income]})
  const before = structuredClone(b)
  const copy = copyScheduled(b,2029)
  assert.equal(copy.currency,'PEN')
  assert.equal(copy.year,2029)
  assert.deepEqual(copy.people.map(p=>[p.id,p.name,p.saved]),[['ana','Ana',0],['l','Leo',0]])
  assert.deepEqual(copy.people[1].entries,[])
  assert.equal(copy.people[0].entries.length,2)
  assert.deepEqual(copy.people[0].entries.flatMap(e=>occurrences(e,2029)),[{month:2,day:28},{month:12,day:31}])
  assert.equal(summarize(copy.people).expenses,200)
  const all = copyYear(b,2029)
  assert.equal(all.people[0].entries.length,5)
  assert.equal(all.people[0].saved,500)
  assert.equal(summarize(all.people).expenses,699)
  assert.deepEqual(b,before)
})

test('cada cinco meses conserva la cadencia y recupera el día 31 al copiar años sucesivos', () => {
  const b = budget(payment(1,31,5))
  const dates = b => occurrences(b.people[0].entries[0],b.year)
  assert.deepEqual(dates(b),[{month:1,day:31},{month:6,day:30},{month:11,day:30}])
  for (const copy of [copyYear,copyScheduled]) {
    const next = copy(b,2029)
    assert.deepEqual(dates(next),[{month:4,day:30},{month:9,day:30}])
    const owner = next.people[0]
    const reopened = beginGuide(owner,2029)
    assert.deepEqual(save(owner,reopened),owner)
    const expected = [{month:2,day:28},{month:7,day:31},{month:12,day:31}]
    assert.deepEqual(dates(copy(b,2030)),expected)
    assert.deepEqual(dates(copy(next,2030)),expected)
  }
})

test('un cumpleaños marcado como puntual no se repite al copiar los pagos del año siguiente', () => {
  const b = budget({...legacy,intervalMonths:0},payment(12,10,2))
  const [owner] = b.people
  assert.equal(intervalOf(owner.entries[0]),0)
  assert.deepEqual(save(owner,beginGuide(owner,2028)),owner)
  assert.equal(summarize([owner]).expenses,200)
  const next = copyScheduled(b,2029)
  assert.equal(next.people[0].entries.length,1)
  assert.deepEqual(occurrences(next.people[0].entries[0],2029).map(d=>d.month),[2,4,6,8,10,12])
  assert.equal(summarize(next.people).expenses,600)
})

test('la guía guarda una sola fila por serie y permite editar y quitar la serie sin tocar otros movimientos', () => {
  const owner = person(income,legacy,single)
  const draft = beginGuide(owner,2028)
  draft.dates.push({id:'plan',name:'Seguro',date:'2028-04-30',amount:72,category:'Seguros',intervalMonths:4})
  const first = save(owner,draft)
  assert.equal(first.entries.length,4)
  assert.equal(summarize([first]).expenses,455)
  const edit = beginGuide(first,2028)
  assert.equal(edit.dates.length,3)
  assert.equal(edit.dates.find(d=>d.id==='v').intervalMonths,0)
  assert.equal(edit.dates.find(d=>d.id==='plan').intervalMonths,4)
  assert.equal(edit.dates.find(d=>d.id==='plan').category,'Seguros')
  assert.deepEqual(save(first,edit),first)
  const item = edit.dates.find(d=>d.id==='plan')
  Object.assign(item,{date:'2028-07-31',intervalMonths:2,amount:50})
  const changed = save(first,edit)
  assert.equal(changed.entries.length,4)
  assert.deepEqual(occurrences(changed.entries.find(e=>e.id==='plan'),2028),
    [{month:7,day:31},{month:9,day:30},{month:11,day:30}])
  assert.equal(summarize([changed]).expenses,389)
  edit.dates = edit.dates.filter(d=>d.id!=='plan')
  assert.deepEqual(save(changed,edit),owner)
})

test('convertir moneda redondea cada cuota y deja intactas sus fechas', () => {
  const entry = payment(4,28,2,40.03)
  const converted = convertBudget(budget(entry),'USD',0.25)
  const [cost] = converted.people[0].entries
  assert.equal(cost.amount,10.01)
  assert.equal(summarize(converted.people).expenses,50.05)
  assert.deepEqual(occurrences(cost,2028),occurrences(entry,2028))
  assert.equal(entry.amount,40.03)
})

test('el paso de pagos es opcional y las filas incompletas se validan por identificador',()=>{
  const draft=beginGuide(person(),2028)
  assert.deepEqual(draft.dates,[])
  const row=newPayment('Cumpleaños')
  assert.equal(row.intervalMonths,12)
  assert.equal(newPayment('Seguros').intervalMonths,6)
  assert.equal(newPayment('Otros').intervalMonths,0)
  draft.dates.push(row)
  assert.equal(dateIssue(draft.dates,2028),undefined)
  assert.deepEqual(guideEntries(draft),[])
  row.amount=45
  assert.equal(dateIssue(draft.dates,2028).id,paymentField(row,'name'))
  row.name='Ana'
  row.date='2027-01-01'
  assert.equal(dateIssue(draft.dates,2028).id,paymentField(row,'date'))
  row.date='2028-02-29'
  row.amount=0
  assert.equal(dateIssue(draft.dates,2028).id,paymentField(row,'amount'))
  row.amount=10
  assert.equal(dateIssue(draft.dates,2028),undefined)
})

test('cada cumpleaños conserva su propio gasto al añadir, mover o quitar otro del mismo grupo',()=>{
  const owner=person(legacy)
  const draft=beginGuide(owner,2028)
  const other={...newPayment('Cumpleaños'),name:'Luis',date:'2028-02-29',amount:75}
  draft.dates.push(other)
  const first=save(owner,draft)
  assert.equal(first.entries.length,2)
  assert.equal(summarize([first]).months[1].expenses,175)
  assert.deepEqual(save(first,beginGuide(first,2028)),first)
  const edit=beginGuide(first,2028)
  const row=edit.dates.find(d=>d.id===other.id)
  Object.assign(row,{category:'Familia',date:'2028-06-15',intervalMonths:0})
  const changed=save(first,edit)
  assert.deepEqual(changed.entries[0],legacy)
  assert.equal(changed.entries[1].paymentDay,15)
  assert.equal(changed.entries[1].birthdayDay,undefined)
  assert.equal(summarize([changed]).months[5].expenses,75)
  assert.deepEqual(copyScheduled(budget(...changed.entries),2029).people[0].entries.map(e=>e.id),[legacy.id])
  edit.dates=edit.dates.filter(d=>d.id!==other.id)
  assert.deepEqual(save(changed,edit),owner)
})
