import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFood, hasFood, monday, readFood, repeatWeek, weekDays } from '../src/food/model.ts'
import { ideas } from '../src/food/ideas.ts'
import { dayItems, timeLabel } from '../src/calendar/month.ts'
import { canSaveSection } from '../src/storage.ts'

const date='2027-01-01'
const week='2026-12-28'
const next='2027-01-04'
const dish={...ideas[0],id:'mi-tostada'}
const meal={id:'uno',date,slot:'Desayuno',servings:3,dish}
const item={id:'compra',name:'Manzana',unit:'unidad',amount:2}
const roundTrip=food=>readFood(JSON.parse(JSON.stringify(food)))

test('un libro sin presupuesto guarda menús, recetas, existencias, extras y compras marcadas',()=>{
  assert.deepEqual(readFood(undefined),emptyFood())
  assert.equal(hasFood(emptyFood()),false)
  const saved={
    meals:[meal],recipes:ideas,pantry:[{...item,expiry:date}],
    extras:[{...item,week}],checks:{[week+'|e|compra']:2},
  }
  assert.deepEqual(roundTrip(saved),saved)
  for(const key of ['meals','recipes','extras','pantry']){
    assert.equal(hasFood(readFood({[key]:saved[key]})),true)
  }
  assert.equal(canSaveSection({year:2026,years:{}},[],'food',saved),true)
})

test('la carga ignora fechas inválidas, copias repetidas y cantidades corruptas sin perder otros datos',()=>{
  const food=readFood({
    meals:[null,{...meal,date:'2026-02-29'},{...meal,dish:null},{...meal,servings:0},meal,{...meal,servings:5}],
    recipes:[{},null,{...dish,ingredients:[null,{...item,amount:Infinity},{...item,unit:'?'},...dish.ingredients]}],
    pantry:[{...item,expiry:'2026-04-31'},item],extras:[{...item,week:date}],
    checks:{bad:3,[week+'|e|compra']:-1}
  })
  assert.deepEqual(food,{...emptyFood(),meals:[meal],recipes:[dish],pantry:[item]})
})

test('el plato planificado conserva la preparación y las porciones al editar o quitar su receta',()=>{
  const food=roundTrip({...emptyFood(),meals:[meal],recipes:[dish]})
  food.recipes[0].steps='Nueva preparación'
  food.recipes[0].ingredients[0].amount=100
  assert.deepEqual(food.meals[0],meal)
  assert.deepEqual(roundTrip({...food,recipes:[]}).meals,[meal])
})

test('al repetir una semana se conservan los horarios ocupados y se copian juntos los platos de un horario libre',()=>{
  assert.equal(monday(date),week)
  assert.equal(monday('2027-01-03'),week)
  assert.deepEqual(weekDays(week),['2026-12-28','2026-12-29','2026-12-30','2026-12-31',date,'2027-01-02','2027-01-03'])
  const saved=[meal,{...meal,id:'dos',dish:ideas[1]},{...meal,id:'tres',slot:'Cena'},
    {...meal,id:'cuatro',date:'2027-01-08',slot:'Cena',dish:ideas[4]}]
  const copied=repeatWeek(saved,week,next)
  assert.deepEqual(copied.slice(0,saved.length),saved)
  assert.deepEqual(copied.slice(saved.length).map(m=>[m.date,m.slot,m.dish,m.servings]),
    [['2027-01-08','Desayuno',dish,3],['2027-01-08','Desayuno',ideas[1],3]])
  assert.equal(new Set(copied.map(m=>m.id)).size,copied.length)
  assert.deepEqual(repeatWeek(copied,week,next),copied)
})

test('la agenda muestra solo comidas del día, ordenadas por horario y separadas de eventos sincronizables',()=>{
  const meals=[{...meal,id:'segundo',slot:'Almuerzo',dish:ideas[2]},meal,{...meal,id:'otro',date:week}]
  const agenda=dayItems(date,[],[],[],meals)
  assert.deepEqual(agenda.map(row=>[row.source,row.title,timeLabel(row,date)]),
    [['food',dish.name,'Desayuno'],['food',ideas[2].name,'Almuerzo']])
  assert.equal(agenda.some(row=>'event' in row),false)
  assert.deepEqual(dayItems(date,[],[],[]),[])
})

test('el límite de la cuenta protege el resto del libro y permite liberar espacio',()=>{
  const book={year:2027,years:{},notes:[{text:'á'.repeat(465000)}],food:{...emptyFood(),meals:[meal]}}
  assert.equal(canSaveSection(book,[],'food',{...book.food,recipes:[dish]}),false)
  assert.equal(canSaveSection(book,[],'food',emptyFood()),true)
})
