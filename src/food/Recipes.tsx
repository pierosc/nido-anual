import { useState } from 'react'
import { Clock3, Copy, Minus, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-react'
import { Dialog } from '../controls'
import { DishArt } from './DishArt'
import { ideas } from './ideas'
import { servingsText } from './model'
import { quantity } from './shopping'
import { slots, type Meal, type Recipe, type Slot } from './types'

type Actions={plan:(recipe:Recipe,servings?:number,slot?:Slot)=>void,detail:(recipe:Recipe)=>void}
const normal=(s:string)=>s.normalize('NFD').replace(/[\u0301\u0308]/g,'').toLowerCase().trim()

function Cards({items,plan,detail}:{items:Recipe[]}&Actions){
  return <div className="food-cards">
    {items.map(dish=><article className="panel food-card" key={dish.id} data-slot={dish.slot}>
      <button className="food-card-detail" aria-label={'Ver receta de '+dish.name} onClick={()=>detail(dish)}>
        <span className="food-card-art"><DishArt dish={dish}/></span>
        <span className="food-card-copy"><small>{dish.slot}</small><strong>{dish.name}</strong></span>
      </button>
      <div className="food-card-actions">
        <small>{dish.minutes&&<><Clock3 size={15}/>{dish.minutes} min</>}<UsersRound size={15}/>{servingsText(dish.servings)}</small>
        <button className="icon-button" title="Añadir al menú" aria-label={'Planificar '+dish.name} onClick={()=>plan(dish)}><Plus size={19}/></button>
      </div>
    </article>)}
  </div>
}

export function RecipeBook({recipes,...actions}:{recipes:Recipe[]}&Actions){
  const [query,search]=useState('')
  const [filter,set]=useState('')
  const q=normal(query)
  const matches=(dish:Recipe)=>(!filter||dish.slot===filter)&&(!q||[dish.name,...dish.ingredients.map(i=>i.name)].some(s=>normal(s).includes(q)))
  const mine=recipes.filter(matches)
  const suggestions=ideas.filter(matches)
  return <section className="food-book">
    <div className="food-find">
      <div className="control"><Search size={18}/><input aria-label="Buscar receta o ingrediente" type="search"
        value={query} onChange={e=>search(e.target.value)} placeholder="Buscar receta o ingrediente"/></div>
      <select className="control" aria-label="Filtrar por comida" value={filter} onChange={e=>set(e.target.value)}>
        <option value="">Todas las comidas</option>
        {slots.map(s=><option key={s}>{s}</option>)}
      </select>
    </div>
    {!!mine.length&&<><h2>Mis recetas</h2><Cards items={mine} {...actions}/></>}
    {!!suggestions.length&&<><h2>Ideas de Nido</h2><Cards items={suggestions} {...actions}/></>}
    {!mine.length&&!suggestions.length&&<div className="panel food-empty">
      <p>No hay recetas con esos filtros.</p>
      <button className="text-button" onClick={()=>{search('');set('')}}>Mostrar todas</button>
    </div>}
  </section>
}

type DetailProps={
  recipe:Recipe,meal?:Meal,close:()=>void,plan:Actions['plan'],edit:(recipe:Recipe)=>void,
  editMeal:(meal:Meal)=>void,remove:(recipe:Recipe)=>void
}
export function RecipeDetail({recipe,meal,close,plan,edit,editMeal,remove}:DetailProps){
  const [portions,change]=useState(meal?.servings??recipe.servings)
  const starter=ideas.some(dish=>dish.id===recipe.id)
  return <Dialog title={recipe.name} close={close}>
    <article className="food-recipe" data-slot={meal?.slot??recipe.slot}>
      <div className="food-recipe-top">
        <div className="food-recipe-art"><DishArt dish={recipe}/></div>
        <div>
          <b>{meal?.slot??recipe.slot}{recipe.minutes&&' · '+recipe.minutes+' min'}</b>
          <div className="food-portions">
            <button className="icon-button" aria-label="Quitar porción" disabled={portions===1} onClick={()=>change(portions-1)}><Minus size={16}/></button>
            <span aria-live="polite">{servingsText(portions)}</span>
            <button className="icon-button" aria-label="Añadir porción" disabled={portions===99} onClick={()=>change(portions+1)}><Plus size={16}/></button>
          </div>
        </div>
      </div>
      {recipe.ingredients.length>0?<><h3>Ingredientes</h3>
        <ul>{recipe.ingredients.map((ingredient,i)=><li key={i}>
          <span>{ingredient.name}</span><b>{quantity({...ingredient,amount:ingredient.amount*portions/recipe.servings})}</b>
        </li>)}</ul>
      </>:<p>Este plato todavía no tiene ingredientes.</p>}
      {recipe.steps&&<><h3>Preparación</h3><p>{recipe.steps}</p></>}
      <div className="actions">
        {meal?<button className="btn ghost" onClick={()=>editMeal({...meal,servings:portions})}><Pencil size={16}/>Editar comida</button>:starter?
          <button className="btn ghost" onClick={()=>edit({...recipe,id:crypto.randomUUID()})}><Copy size={16}/>Adaptar receta</button>:<>
            <button className="icon-button" aria-label="Eliminar receta" onClick={()=>remove(recipe)}><Trash2 size={17}/></button>
            <button className="btn ghost" onClick={()=>edit(recipe)}><Pencil size={16}/>Editar receta</button>
          </>}
        <button className="btn primary" onClick={()=>plan(recipe,portions,meal?.slot)}><Plus size={17}/>{meal?'Repetir plato':'Al menú'}</button>
      </div>
    </article>
  </Dialog>
}
