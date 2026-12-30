import { shiftDay } from '../routines/model.ts'
import { monday } from './model.ts'
import type { Food, Ingredient, Meal, ShoppingLine, Unit } from './types'

const number=new Intl.NumberFormat('es-PE',{maximumFractionDigits:3})
const plurals:Partial<Record<Unit,string>>={unidad:'unidades',taza:'tazas',paquete:'paquetes'}
export function quantity({amount,unit}:Ingredient){
  const value=amount>0?Math.max(0.001,Math.round(amount*1000)/1000):0
  return number.format(value)+' '+(value===1?unit:plurals[unit]??unit)
}

const normalize=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase()
  .normalize('NFD').replace(/[\u0301\u0308]/g,'').normalize('NFC')
const base=(unit:Unit):Unit=>unit==='kg'?'g':unit==='l'?'ml':unit
const factor=(unit:Unit)=>unit==='kg'||unit==='l'?1000:1
const amountOf=(item:Ingredient)=>item.amount*factor(item.unit)
export const ingredientKey=(item:Ingredient)=>base(item.unit)+'|'+normalize(item.name)
const byDate=(a:Meal,b:Meal)=>a.date.localeCompare(b.date)
const byName=(a:Ingredient,b:Ingredient)=>a.name.localeCompare(b.name,'es',{sensitivity:'base'})
const round=(value:number)=>Math.round(value*1000)/1000

type Demand={name:string,unit:Unit,total:number,missing:number,sources:Set<string>}

function calculate(food:Food,meals:Meal[],week:string,today:string):ShoppingLine[]{
  // Usar primero el lote que vence antes, sin gastar el inventario real al planificar.
  const inventory=new Map<string,{expiry?:string,remaining:number}[]>()
  for(const item of food.pantry){
    if(item.expiry&&item.expiry<today)continue
    const key=ingredientKey(item)
    const lots=inventory.get(key)??[]
    lots.push({expiry:item.expiry,remaining:amountOf(item)})
    inventory.set(key,lots)
  }
  for(const lots of inventory.values())lots.sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31'))
  const demand=new Map<string,Demand>()
  for(const meal of meals.sort(byDate)){
    for(const item of meal.dish.ingredients){
      const key=ingredientKey(item)
      let missing=amountOf(item)*meal.servings/meal.dish.servings
      const sum=demand.get(key)??{name:item.name,unit:base(item.unit),total:0,missing:0,sources:new Set<string>()}
      sum.total+=missing
      sum.sources.add(meal.dish.name)
      for(const lot of inventory.get(key)??[]){
        if(lot.expiry&&lot.expiry<meal.date)continue
        const used=Math.min(lot.remaining,missing)
        lot.remaining-=used
        missing-=used
        if(!missing)break
      }
      sum.missing+=missing
      demand.set(key,sum)
    }
  }
  const lines:ShoppingLine[]=[]
  for(const [id,{name,unit,total,missing,sources}] of demand){
    if(missing<1e-8)continue
    const key=week+'|m|'+id
    const required=Math.max(0.001,round(missing))
    const large=required>=1000&&Number.isInteger(required)
    const display=large&&unit==='g'?'kg':large&&unit==='ml'?'l':unit
    lines.push({key,name,unit:display,amount:required/factor(display),total:total/factor(display),
      checked:food.checks[key]>=required,sources:[...sources]})
  }
  lines.sort(byName)
  // Un extra manual es independiente del menú, por ejemplo para reponer la despensa.
  for(const extra of food.extras){
    if(extra.week!==week)continue
    const key=week+'|e|'+extra.id
    lines.push({key,name:extra.name,unit:extra.unit,amount:extra.amount,total:extra.amount,sources:[],
      extraId:extra.id,checked:food.checks[key]>=round(amountOf(extra))})
  }
  return lines
}

export function shopping(food:Food,week:string,today:string){
  const end=shiftDay(week,6)
  return calculate(food,food.meals.filter(m=>m.date>=week&&m.date<=end),week,today)
}

export function toggleLine(food:Food,line:ShoppingLine):Food{
  const checks={...food.checks}
  if(line.checked)delete checks[line.key]
  else checks[line.key]=round(amountOf(line))
  return {...food,checks}
}

// Al retirar un plato, volver a añadirlo después no debe recuperar una compra antigua.
export function cleanChecks(food:Food,today:string):Food{
  const keys=Object.keys(food.checks)
  if(!keys.length)return food
  const weeks=new Map<string,Meal[]>()
  for(const key of keys){
    const week=key.slice(0,10)
    if(!weeks.has(week))weeks.set(week,[])
  }
  for(const meal of food.meals)weeks.get(monday(meal.date))?.push(meal)
  const checks:Food['checks']={}
  for(const [week,meals] of weeks){
    for(const line of calculate(food,meals,week,today)){
      if(line.checked)checks[line.key]=food.checks[line.key]
    }
  }
  return {...food,checks}
}
