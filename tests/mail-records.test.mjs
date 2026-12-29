import test from 'node:test'
import assert from 'node:assert/strict'
import {convertBudget, copyScheduled, copyYear, exportCSV, summarize} from '../src/budget.ts'
import {
  dateRange, dismiss, pendingFor, possibleDuplicate, recordActual, removeActual, sourceId, validDate,
} from '../src/mail/records.ts'

function plan(){
  return {
    year:2026, currency:'PEN', allocation:{goals:65,emergency:25},
    people:[
      {id:'a',name:'Ana',saved:100,entries:[
        {id:'wage',name:'Sueldo',kind:'income',category:'Sueldo',amount:3000,month:0},
        {id:'taxi',name:'Movilidad',kind:'expense',category:'Transporte',amount:200,month:0},
        {id:'renew',name:'Renovación',kind:'expense',category:'Seguros',amount:100,month:11,paymentDay:15,intervalMonths:12},
      ]},
      {id:'b',name:'Luis',saved:0,entries:[]},
    ],
  }
}

const notice=(overrides={})=>({
  id:'g1',source:'gmail',name:'Taxi',category:'Transporte',date:'2026-11-20',
  kind:'expense',amount:15.50,currency:'PEN',...overrides,
})

test('el identificador de correo es estable, opaco y separado por proveedor',async()=>{
  const id='id-del-correo+privado/123=='
  const hashed=await sourceId('gmail',id)
  assert.match(hashed,/^[0-9a-f]{64}$/)
  assert.equal(await sourceId('gmail',id),hashed)
  assert.notEqual(await sourceId('outlook',id),hashed)
  assert.notEqual(await sourceId('gmail',id+'a'),hashed)
})

test('editar el nombre de un movimiento convertido conserva el importe de origen',()=>{
  const original=notice({currency:'USD'})
  const saved=recordActual(plan(),original,'a',60)
  const edit=notice({amount:60,name:'Taxi del aeropuerto'})
  const next=recordActual(saved,edit,'a',60)
  assert.deepEqual(next.actuals[0].original,{amount:15.50,currency:'USD'})
  assert.equal(recordActual(next,{...edit,amount:62},'a',62).actuals[0].original,undefined)
})

test('los períodos incluyen los días extremos y solo se ofrecen avisos únicos del año seleccionado',()=>{
  assert.deepEqual(dateRange(2026,0),{from:'2026-01-01',to:'2026-12-31'})
  assert.deepEqual(dateRange(2028,2),{from:'2028-02-01',to:'2028-02-29'})
  assert.equal(validDate('2028-02-29',2028),true)
  assert.equal(validDate('2026-02-29',2026),false)
  const rows=[
    notice({id:'start',date:'2026-01-01'}),notice({id:'future',date:'2027-01-01'}),
    notice({id:'invalid',date:'2026-02-29'}),notice({id:'past',date:'2025-12-31'}),
    notice(),notice({id:'end',date:'2026-12-31'}),notice(),
  ]
  const before=structuredClone(rows)
  assert.deepEqual(pendingFor(plan(),rows).map(row=>row.id),['end','g1','start'])
  assert.deepEqual(pendingFor({...plan(),year:2027},rows).map(row=>row.id),['future'])
  assert.deepEqual(rows,before)
})

test('confirmar y editar actualiza un solo registro real, sin guardar el correo ni alterar la proyección',async()=>{
  const initial=plan(),before=structuredClone(initial)
  const row=notice({id:await sourceId('gmail','message-277'),name:'  Taxi  ',category:' Transporte ',
    subject:'asunto privado',text:'cuerpo del aviso',from:'privado@example.test'})
  const first=recordActual(initial,row,'a',15.50)
  assert.deepEqual(first.actuals,[{
    id:row.id,source:'gmail',name:'Taxi',category:'Transporte',kind:'expense',
    date:'2026-11-20',personId:'a',amount:15.50,
  }])
  const income=notice({id:'o1',source:'outlook',kind:'income',name:'Abono',category:'Sueldo',amount:2980})
  const both=recordActual(first,income,'a',2980)
  const edit={...row,date:'2026-12-01',name:'Bus',amount:11}
  const result=recordActual(recordActual(both,edit,'b',11),edit,'b',11)
  assert.equal(result.actuals.length,2)
  assert.equal(result.actuals.find(a=>a.id===income.id).amount,2980)
  assert.deepEqual(result.actuals.find(a=>a.id===row.id),{
    id:row.id,source:'gmail',name:'Bus',category:'Transporte',kind:'expense',
    date:'2026-12-01',personId:'b',amount:11,
  })
  assert.deepEqual(pendingFor(result,[row,edit,income]),[])
  assert.deepEqual(initial,before)
  assert.equal(first.actuals[0].amount,15.50)
  assert.deepEqual(result.people,before.people)
  assert.deepEqual(summarize(result.people),summarize(before.people))
  assert.equal(exportCSV(result),exportCSV(before))
})

test('rechaza una confirmación sin persona válida, de otro año, con fecha imposible o importe inválido',()=>{
  const b=plan()
  for(const part of [{amount:0},{amount:NaN},{name:' '},{category:' '},{date:'2026-04-31'},{date:'2027-01-01'}]){
    assert.throws(()=>recordActual(b,notice(part),'a',15.50))
  }
  assert.throws(()=>recordActual(b,notice(),'nobody',15.50))
  for(const value of [0,-1,NaN,Infinity])assert.throws(()=>recordActual(b,notice(),'a',value))
  assert.deepEqual(b,plan())
})

test('omitir un aviso o eliminar una confirmación impide su reaparición, sin ocultar otros pagos',()=>{
  const row=notice()
  const second=notice({id:'o1',source:'outlook'})
  const third=notice({id:'g2'})
  const ignored=dismiss(dismiss(plan(),row.id),row.id)
  assert.deepEqual(ignored.ignoredMail,[row.id])
  assert.deepEqual(pendingFor(ignored,[row,second]),[second])
  const confirmed=recordActual(ignored,second,'a',second.amount)
  const removed=removeActual(confirmed,confirmed.actuals[0])
  assert.deepEqual(removed.actuals,[])
  assert.deepEqual(pendingFor(removed,[row,second,third]),[third])
  const manual=recordActual(removed,notice({source:'manual',id:'m1'}),'a',15.50)
  assert.deepEqual(removeActual(manual,manual.actuals[0]),removed)
})

test('otra operación con igual fecha, tipo y monto se advierte pero puede confirmarse por separado',()=>{
  const row=notice(), b=recordActual(plan(),row,'a',row.amount)
  const other=notice({id:'o2',source:'outlook',name:'Otra compra',category:'Otros'})
  assert.deepEqual(possibleDuplicate(other,b),b.actuals[0])
  assert.equal(possibleDuplicate(row,b),undefined)
  for(const patch of [{amount:15.51},{kind:'income'},{currency:'USD'},{date:'2026-11-21'}]){
    assert.equal(possibleDuplicate({...other,...patch},b),undefined)
  }
  assert.deepEqual(pendingFor(b,[row,other]),[other])
  const both=recordActual(b,other,'a',other.amount)
  assert.equal(both.actuals.length,2)
  assert.deepEqual(pendingFor(both,[row,other]),[])
})

test('copiar el presupuesto o solo los compromisos deja los pagos reales y las omisiones en el año original',()=>{
  const b=dismiss(recordActual(plan(),notice(),'a',15.50),'o1')
  const before=structuredClone(b)
  const all=copyYear(b,2027), scheduled=copyScheduled(b,2027)
  for(const year of [all,scheduled]){
    assert.equal(year.year,2027)
    assert.equal(year.actuals?.length??0,0)
    assert.equal(year.ignoredMail?.length??0,0)
    assert.deepEqual(year.allocation,b.allocation)
    assert.deepEqual(pendingFor(year,[notice()]),[])
  }
  assert.deepEqual(all.people,b.people)
  assert.deepEqual(scheduled.people[0].entries.map(e=>e.id),['renew'])
  assert.equal(scheduled.people[0].saved,0)
  assert.deepEqual(b,before)
})

test('convertir el presupuesto mantiene la divisa original para la comparación de duplicados y el regreso',()=>{
  const usd=notice({id:'o1',source:'outlook',currency:'USD',amount:11.75})
  const local=notice({amount:44.51})
  const b=dismiss(recordActual(recordActual(plan(),usd,'a',43.48),local,'a',44.51),'ignored')
  const before=structuredClone(b)
  assert.deepEqual(b.actuals[1].original,{amount:11.75,currency:'USD'})
  assert.equal(possibleDuplicate({...usd,id:'o2'},b)?.id,'o1')
  const inDollars=convertBudget(b,'USD',0.25)
  assert.deepEqual(inDollars.actuals.map(a=>a.amount),[11.13,11.75])
  assert.deepEqual(inDollars.actuals[0].original,{currency:'PEN',amount:44.51})
  assert.deepEqual(inDollars.ignoredMail,['ignored'])
  assert.equal(possibleDuplicate({...local,id:'g3'},inDollars)?.id,'g1')
  assert.deepEqual(inDollars.people,convertBudget(plan(),'USD',0.25).people)
  const soles=convertBudget(inDollars,'PEN',4)
  assert.deepEqual(soles.actuals.map(a=>a.amount),[44.51,47])
  assert.deepEqual(pendingFor(soles,[usd,local]),[])
  assert.deepEqual(b,before)
})
