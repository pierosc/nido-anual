import { useEffect, useState } from 'react'
import { BookOpen, CalendarDays, PackageOpen, Plus, ShoppingBasket } from 'lucide-react'
import { useToday } from '../routines/Week'
import { shiftDay } from '../routines/model'
import { Dialog } from '../controls'
import { MealEditor, RecipeEditor } from './Editors'
import { RecipeBook, RecipeDetail } from './Recipes'
import { Menu, WeekBar } from './Menu'
import { Shopping } from './ShoppingView'
import { cleanChecks, shopping, toggleLine } from './shopping'
import { emptyFood, limits, monday, repeatWeek } from './model'
import { ideas } from './ideas'
import { slots, type Food, type Meal, type Recipe, type SaveFood, type Slot } from './types'
import '../../app/food.css'

const sections=[
  ['plan','Menú',CalendarDays],['recipes','Recetas',BookOpen],['shopping','Compras',ShoppingBasket],['pantry','Despensa',PackageOpen]
] as const
type Tab=typeof sections[number][0]
type Modal=
  | {kind:'meal',slot:Slot,initial?:Meal,recipe?:Recipe,servings?:number}
  | {kind:'recipe',initial?:Recipe}
  | {kind:'detail',recipe:Recipe,meal?:Meal}
  | {kind:'delete',recipe:Recipe}
  | {kind:'repeat'}
type Props={food?:Food,save:SaveFood,initialDate?:string,warning:boolean}
const noSpace='No hay espacio para guardar este cambio. Quita algún elemento e inténtalo de nuevo.'

export default function FoodPlanner({food=emptyFood(),save,initialDate,warning}:Props){
  const today=useToday()
  const [selected,setDate]=useState(initialDate)
  const date=selected||today
  const week=monday(date)
  const [tab,select]=useState<Tab>('plan')
  const [modal,open]=useState<Modal>()
  const [error,fail]=useState('')
  const [notice,report]=useState('')
  const [overview,expand]=useState(false)
  const recipes=[...food.recipes,...ideas]
  const lines=shopping(food,week,today)
  const remaining=lines.filter(line=>!line.checked).length
  const previous=shiftDay(week,-7)
  const canRepeat=food.meals.some(m=>m.date>=previous&&m.date<week)
  const slot=slots.find(s=>!food.meals.some(m=>m.date===date&&m.slot===s))??'Desayuno'
  useEffect(()=>{
    if(!notice)return
    const timer=window.setTimeout(()=>report(''),3300)
    return ()=>clearTimeout(timer)
  },[notice])

  function show(next:Tab){
    select(next)
    report('')
    fail('')
    window.scrollTo({top:0})
  }
  function pick(key:string){
    report('')
    setDate(key===today?undefined:key)
  }
  function commit(next:Food){
    if(next.meals.length>limits.meals||next.recipes.length>limits.recipes||next.extras.length>limits.extras||
      next.pantry.length>limits.pantry||!save(cleanChecks(next,today))){
      fail(noSpace)
      return false
    }
    fail('')
    return true
  }
  function close(){open(undefined)}
  function plan(recipe:Recipe,servings=recipe.servings,slot=recipe.slot){open({kind:'meal',slot,recipe,servings})}
  function detail(recipe:Recipe,meal?:Meal){open({kind:'detail',recipe,meal})}
  function edit(initial:Meal){open({kind:'meal',slot:initial.slot,initial})}
  function saveMeal(meal:Meal,keep:boolean){
    const meals=[...food.meals.filter(m=>m.id!==meal.id),meal]
    if(!commit({...food,meals,recipes:keep?[meal.dish,...food.recipes]:food.recipes}))return false
    pick(meal.date)
    show('plan')
    report(keep?'Plato añadido al menú y al recetario.':'Menú actualizado.')
    return true
  }
  function saveRecipe(recipe:Recipe){
    if(!commit({...food,recipes:[recipe,...food.recipes.filter(r=>r.id!==recipe.id)]}))return false
    report('Receta guardada.')
    return true
  }
  function repeat(){
    const meals=repeatWeek(food.meals,previous,week)
    const added=meals.length-food.meals.length
    if(!added||commit({...food,meals})){
      close()
      report(added===0?'Los horarios de esa semana ya están ocupados.':added===1?'Se copió una comida.':'Se copiaron '+added+' comidas.')
      if(added)expand(true)
    }
  }
  return <div className="food-page">
    <div className="intro">
      <div><h1>Alimentación</h1><p>Organiza tu menú y compra solo lo que te falta.</p></div>
      {tab==='plan'&&<button className="btn primary" onClick={()=>open({kind:'meal',slot})}><Plus size={18}/>Planificar comida</button>}
      {tab==='recipes'&&<button className="btn primary" onClick={()=>open({kind:'recipe'})}><Plus size={18}/>Nueva receta</button>}
    </div>
    <nav className="food-nav" aria-label="Secciones de alimentación">
      {sections.map(([key,label,Icon])=><button key={key} aria-current={tab===key?'page':undefined}
        aria-label={label} onClick={()=>show(key)}>
        <Icon size={19}/><span>{label}</span>{key==='shopping'&&remaining>0&&<b>{remaining}</b>}
      </button>)}
    </nav>
    {warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña se perderán.</p>}
    {error&&!modal&&<p className="notice" role="alert">{error}</p>}
    {tab==='plan'&&<Menu meals={food.meals} date={date} today={today} week={week} pick={pick} overview={overview}
      expand={expand} add={s=>open({kind:'meal',slot:s})} edit={edit} detail={detail} plan={plan}
      repeat={canRepeat?()=>open({kind:'repeat'}):undefined}
      lines={lines} toggle={line=>commit(toggleLine(food,line))} goShopping={()=>show('shopping')}/>}
    {tab==='recipes'&&<RecipeBook key={food.recipes[0]?.id} recipes={food.recipes} detail={detail} plan={plan}/>}
    {tab==='shopping'&&<WeekBar week={week} today={today} date={date} pick={pick}/>}
    {(tab==='shopping'||tab==='pantry')&&<Shopping food={food} save={commit} week={week} today={today}
      pantry={tab==='pantry'} goPantry={()=>show('pantry')} goShopping={()=>show('shopping')} goPlan={()=>show('plan')}/>}
    {modal?.kind==='meal'&&<MealEditor date={date} slot={modal.slot} initial={modal.initial} recipe={modal.recipe}
      initialServings={modal.servings} recipes={recipes} close={close} submit={saveMeal}
      remove={meal=>commit({...food,meals:food.meals.filter(m=>m.id!==meal.id)})}/>}
    {modal?.kind==='recipe'&&<RecipeEditor initial={modal.initial} close={close} submit={saveRecipe}/>}
    {modal?.kind==='detail'&&<RecipeDetail recipe={modal.recipe} meal={modal.meal} close={close} plan={plan}
      edit={initial=>open({kind:'recipe',initial})} editMeal={edit} remove={recipe=>open({kind:'delete',recipe})}/>}
    {modal?.kind==='delete'&&<Dialog title="Eliminar receta" close={close}>
      <p>¿Quieres quitar «{modal.recipe.name}» de tu recetario? Las comidas ya planificadas conservarán sus ingredientes y preparación.</p>
      {error&&<p role="alert">{error}</p>}
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={()=>{
          if(commit({...food,recipes:food.recipes.filter(r=>r.id!==modal.recipe.id)}))close()
        }}>Eliminar</button>
      </div>
    </Dialog>}
    {modal?.kind==='repeat'&&<Dialog title="Repetir semana anterior" close={close}>
      <p>Se copiarán los platos de la semana anterior en los horarios libres de esta semana. Conservarás tus comidas actuales y se actualizará la lista de compras.</p>
      {error&&<p role="alert">{error}</p>}
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" onClick={repeat}>Copiar comidas</button>
      </div>
    </Dialog>}
    {notice&&!modal&&<div className="toast" role="status">{notice}</div>}
  </div>
}
