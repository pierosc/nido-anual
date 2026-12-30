import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFood, readFood } from '../src/food/model.ts'
import { cleanChecks, quantity, shopping, toggleLine } from '../src/food/shopping.ts'

const week='2026-12-28',today='2026-12-30',next='2027-01-04'
const ingredient=(name,amount,unit='unidad')=>({name,amount,unit})
function meal(date,name,ingredients,servings=2){
  const dish={id:name,name,ingredients,servings:2,slot:'Cena'}
  return {id:date+name,date,dish,servings,slot:'Cena'}
}
const product=(id,amount,expiry)=>({id,...ingredient('Limón',amount),expiry})
const list=(food,start=week)=>shopping(food,start,today)

test('la semana cruza el año, escala por porciones y agrupa solo unidades compatibles',()=>{
  const food={...emptyFood(),meals:[
    meal('2027-01-03','Arroz con leche',[ingredient('Arroz',0.5,'kg'),ingredient('Leche',1,'l')],4),
    meal(week,'Arroz con pollo',[ingredient('  ARROZ  ',200,'g'),ingredient('Limón',1)],1),
    meal(today,'Limonada',[ingredient('LIMON',0.5),ingredient('arroz',1,'taza'),ingredient('Leche',150,'ml')]),
    meal(next,'Tortilla',[ingredient('Huevo',2)]),
  ]}
  const original=structuredClone(food)
  const rows=list(food)
  assert.deepEqual(rows.map(quantity),['1.1 kg','1 taza','2.15 l','1 unidad'])
  assert.deepEqual(rows[0].sources,['Arroz con pollo','Arroz con leche'])
  assert.deepEqual(list(food,next).map(quantity),['2 unidades'])
  assert.deepEqual(food,original)
})

test('reserva primero los lotes que vencen antes y respeta la fecha de cada plato y la de hoy',()=>{
  const food={...emptyFood(),meals:[
    meal('2027-01-02','Ceviche',[ingredient('Limón',4)]),
    meal(today,'Ensalada',[ingredient('Limón',2)]),
  ],pantry:[product('a',3),product('b',3,today),product('c',5,'2026-12-29')]}
  const [line]=list(food)
  assert.equal(line.amount,1)
  assert.equal(line.total,6)
  assert.deepEqual(list({...food,pantry:[...food.pantry,product('d',1,'2027-01-02')]}),[])
  assert.deepEqual(food.pantry.map(p=>p.amount),[3,3,5])
})

test('descuenta la despensa en unidades base y evita residuos decimales',()=>{
  const food={...emptyFood(),meals:[
    meal(today,'Torta',[ingredient('Leche',0.1,'l'),ingredient('Harina',0.1,'taza')]),
    meal(today,'Pan',[ingredient('Leche',400,'ml'),ingredient('Harina',0.2,'taza')]),
  ],pantry:[{id:'a',...ingredient('Leche',0.45,'l')},{id:'b',...ingredient('harina',0.3,'taza')}]}
  assert.deepEqual(list(food).map(quantity),['50 ml'])
  assert.equal(quantity(ingredient('Miel',1/3,'taza')),'0.333 tazas')
})

test('las marcas se conservan por semana y se retiran si aumenta lo necesario o se quita un plato',()=>{
  const food={...emptyFood(),meals:[
    meal(today,'Arroz con pollo',[ingredient('Arroz',1.5,'kg')]),
    meal(next,'Risotto',[ingredient('Arroz',1,'kg')]),
  ]}
  let marked=toggleLine(food,list(food)[0])
  marked=toggleLine(marked,list(marked,next)[0])
  assert.deepEqual(food.checks,{})
  const saved=readFood(JSON.parse(JSON.stringify(marked)))
  assert.equal(list(saved)[0].checked,true)
  assert.equal(list(saved,next)[0].checked,true)
  const less=cleanChecks({...saved,pantry:[{id:'p',...ingredient('arroz',650,'g')}]},today)
  assert.equal(quantity(list(less)[0]),'850 g')
  assert.equal(list(less)[0].checked,true)
  const more=cleanChecks({...saved,meals:[...saved.meals,meal(week,'Otro',[ingredient('Arroz',20,'g')])]},today)
  assert.equal(list(more)[0].checked,false)
  assert.equal(list(more,next)[0].checked,true)
  const removed=cleanChecks({...saved,meals:saved.meals.slice(1)},today)
  assert.deepEqual(removed.checks,more.checks)
  assert.deepEqual(toggleLine(removed,list(removed,next)[0]).checks,{})
})

test('el extra manual es independiente del menú y de lo que queda en la despensa',()=>{
  const food={...emptyFood(),meals:[meal(today,'Tamal',[ingredient('Limón',2)])],
    extras:[{id:'x',week,...ingredient('Limón',1)},{id:'y',week:next,...ingredient('Limón',3)}],
    pantry:[product('a',1)]}
  const rows=list(food)
  assert.deepEqual(rows.map(row=>row.extraId),[undefined,'x'])
  const marked=toggleLine(food,rows[1])
  assert.deepEqual(list(marked).map(row=>row.checked),[false,true])
  assert.equal(list(marked,next)[0].checked,false)
  assert.deepEqual(cleanChecks({...marked,extras:[]},today).checks,{})
})
