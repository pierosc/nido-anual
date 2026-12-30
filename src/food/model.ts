import { shiftDay, weekday } from '../routines/model'
import { slots, units, type Extra, type Food, type Ingredient, type Meal, type Recipe, type Stock } from './types'

export const limits={meals:3000,recipes:300,extras:500,pantry:300,min:'1900-01-01',max:'9998-12-31'}
export function emptyFood():Food{
  return {meals:[],recipes:[],extras:[],pantry:[],checks:{}}
}
export const monday=(date:string)=>shiftDay(date,-((weekday(date)+6)%7))
export const weekDays=(start:string)=>Array.from({length:7},(_,i)=>shiftDay(start,i))
export const inRange=(date:string)=>date>=limits.min&&date<=limits.max
export const hasFood=(food?:Food)=>!!food&&(!!food.recipes.length||!!food.meals.length||!!food.extras.length||!!food.pantry.length)
export const servingsText=(n:number)=>n===1?'1 porción':n+' porciones'

const dateOk=(date:unknown):date is string=>{
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1900-01-01')return false
  const d=new Date(date)
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date
}
const text=(value:unknown,max=80)=>typeof value==='string'?value.trim().slice(0,max):''
const idOk=(value:unknown):value is string=>typeof value==='string'&&value.length<=128&&!!value.trim()
const count=(value:unknown,max=99):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>0&&value<=max
function ingredient(row:Ingredient):Ingredient|undefined{
  const name=text(row?.name)
  if(name&&units.includes(row.unit)&&Number.isFinite(row.amount)&&row.amount>0&&row.amount<=999999)
    return {name,unit:row.unit,amount:row.amount}
}
function recipe(row:Recipe):Recipe|undefined{
  const name=text(row?.name)
  if(!name||!idOk(row.id)||!slots.includes(row.slot)||!count(row.servings)||!Array.isArray(row.ingredients))return
  const ingredients=row.ingredients.map(ingredient).filter((i):i is Ingredient=>!!i).slice(0,40)
  const steps=text(row.steps,4000)
  return {id:row.id,name,slot:row.slot,servings:row.servings,ingredients,
    ...(count(row.minutes,1440)&&{minutes:row.minutes}),...(steps&&{steps})}
}
function readRows<T extends {id:string}>(rows:unknown,limit:number,read:(row:T)=>T|undefined):T[]{
  const result:T[]=[]
  if(!Array.isArray(rows))return result
  const ids=new Set<string>()
  for(const row of rows){
    if(!idOk(row?.id)||ids.has(row.id))continue
    const valid=read(row)
    if(!valid)continue
    ids.add(valid.id)
    result.push(valid)
    if(result.length===limit)break
  }
  return result
}

export function readFood(value:unknown):Food{
  const input=value as Partial<Food>|null
  const recipes=readRows(input?.recipes,limits.recipes,recipe)
  const meals=readRows<Meal>(input?.meals,limits.meals,row=>{
    const dish=recipe(row.dish)
    if(dish&&dateOk(row.date)&&inRange(row.date)&&slots.includes(row.slot)&&count(row.servings))
      return {id:row.id,date:row.date,slot:row.slot,servings:row.servings,dish}
  })
  const extras=readRows<Extra>(input?.extras,limits.extras,row=>{
    const item=ingredient(row)
    if(item&&dateOk(row.week)&&inRange(row.week)&&weekday(row.week)===1)return {...item,id:row.id,week:row.week}
  })
  const pantry=readRows<Stock>(input?.pantry,limits.pantry,row=>{
    const item=ingredient(row)
    if(item&&(!row.expiry||dateOk(row.expiry)))return {...item,id:row.id,...(row.expiry&&{expiry:row.expiry})}
  })
  const checks:Food['checks']={}
  for(const [key,n] of Object.entries(input?.checks??{})){
    if(key.length<=180&&dateOk(key.slice(0,10))&&/^.{10}\|[me]\|/.test(key)&&Number.isFinite(n)&&n>0)checks[key]=n
  }
  return {meals,recipes,extras,pantry,checks}
}

// Completa solo los horarios libres. Volver a copiar una semana no duplica los platos.
export function repeatWeek(meals:Meal[],from:string,to:string):Meal[]{
  const occupied=new Set(meals.map(m=>m.date+'|'+m.slot))
  const next=weekDays(to)
  const before=weekDays(from)
  const copies:Meal[]=[]
  for(const meal of meals){
    const date=next[before.indexOf(meal.date)]
    if(!date||!inRange(date)||occupied.has(date+'|'+meal.slot))continue
    copies.push({...meal,date,id:crypto.randomUUID()})
  }
  return [...meals,...copies]
}
