import { useRef, useState, type FormEvent } from 'react'
import { Check, Clock, Minus, Plus, Trash2, X } from 'lucide-react'
import { Dialog } from '../controls'
import { limits, servingsText as portions } from './model'
import { quantity } from './shopping.ts'
import { slots, units, type Ingredient, type Meal, type Recipe, type Slot, type Unit } from './types'
import '../../app/food-editors.css'

type Row={id:string,name:string,amount:string,unit:Unit}
type RecipeProps={initial?:Recipe,close:()=>void,submit:(recipe:Recipe)=>boolean}
type MealProps={
  initial?:Meal,date:string,slot:Slot,recipe?:Recipe,recipes:Recipe[],initialServings?:number,
  close:()=>void,submit:(meal:Meal,saveRecipe:boolean)=>boolean,remove?:(meal:Meal)=>boolean
}
const limited='No se pudo guardar. Revisa el espacio disponible en tu cuenta.'
const newRow=(item?:Ingredient):Row=>({
  id:crypto.randomUUID(),name:item?.name??'',amount:String(item?.amount??1),unit:item?.unit??'unidad',
})
function numberOf(value:string){
  const input=value.trim().replace(',','.')
  return /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(input)?Number(input):0
}
function ingredients(rows:Row[]){
  return rows.map(row=>({name:row.name.trim(),amount:numberOf(row.amount),unit:row.unit}))
}
function validate(form:HTMLFormElement,servings:string,name?:string,items:Ingredient[]=[],minutes=''){
  const invalid=(field:string,text:string)=>{
    const control=form.elements.namedItem(field)
    if(control instanceof HTMLElement)control.focus()
    return text
  }
  const date=form.elements.namedItem('date')
  if(date instanceof HTMLInputElement&&!date.validity.valid)
    return invalid('date','Elige una fecha válida entre 1900 y 9998.')
  if(name!==undefined&&!name.trim())return invalid('name','Escribe el nombre del plato.')
  if(!/^\d{1,2}$/.test(servings)||!Number(servings))
    return invalid('servings','Indica entre 1 y 99 porciones.')
  if(minutes&&(!/^\d{1,4}$/.test(minutes)||Number(minutes)<1||Number(minutes)>1440))
    return invalid('minutes','Indica entre 1 y 1440 minutos o deja el campo vacío.')
  for(const [i,item] of items.entries()){
    if(!item.name)return invalid('ingredient'+i,'Escribe el ingrediente '+(i+1)+' o quítalo de la lista.')
    if(!item.amount||item.amount>999999)
      return invalid('amount'+i,'Usa una cantidad mayor que cero y de hasta 999999, con un máximo de tres decimales.')
  }
  return ''
}

function SlotField({value,change}:{value:Slot,change:(next:Slot)=>void}){
  return <label>Tipo de comida
    <select className="control" aria-label="Tipo de comida" value={value} onChange={e=>change(e.target.value as Slot)}>
      {slots.map(slot=><option key={slot}>{slot}</option>)}
    </select>
  </label>
}

function Servings({value,change}:{value:string,change:(next:string)=>void}){
  const n=Number(value)
  function adjust(delta:number){change(String(Math.min(99,Math.max(1,(Number.isInteger(n)?n:0)+delta))))}
  return <div className="food-edit-servings">
    <span>Porciones</span>
    <div className="control">
      <button type="button" aria-label="Quitar una porción" disabled={n<=1} onClick={()=>adjust(-1)}><Minus size={17}/></button>
      <input name="servings" aria-label="Porciones" inputMode="numeric" required maxLength={2} value={value}
        onChange={e=>change(e.target.value)}/>
      <button type="button" aria-label="Añadir una porción" disabled={n>=99} onClick={()=>adjust(1)}><Plus size={17}/></button>
    </div>
  </div>
}

function Ingredients({rows,change,base,servings}:{
  rows:Row[],change:(next:Row[])=>void,base:number,servings:number
}){
  const list=useRef<HTMLDivElement>(null)
  function add(){
    if(rows.length>=40)return
    change([...rows,newRow()])
    requestAnimationFrame(()=>list.current?.querySelector<HTMLInputElement>(':scope > div:last-child input')?.focus())
  }
  function edit(index:number,patch:Partial<Row>){
    change(rows.map((row,i)=>i===index?{...row,...patch}:row))
  }
  const scaled=base>0&&servings>0&&servings!==base
  return <div className="food-edit-ingredients">
    <strong>Ingredientes{rows.length>0&&base>0?' para '+portions(base):''}</strong>
    {!rows.length&&<small>Añádelos para incluirlos en la lista de compras.</small>}
    <div className="food-edit-rows" ref={list}>
      {rows.map((row,i)=><div key={row.id}>
        <label><span>Ingrediente</span>
          <input className="control" name={'ingredient'+i} aria-label={'Ingrediente '+(i+1)}
            required maxLength={80} value={row.name} placeholder="Ej. Avena"
            onChange={e=>edit(i,{name:e.target.value})}/>
        </label>
        <label><span>Cantidad</span>
          <input className="control" name={'amount'+i} aria-label={'Cantidad '+(i+1)} inputMode="decimal"
            required maxLength={10} value={row.amount} onFocus={e=>e.target.select()}
            onChange={e=>edit(i,{amount:e.target.value})}/>
        </label>
        <label><span>Unidad</span>
          <select className="control" aria-label={'Unidad '+(i+1)} value={row.unit}
            onChange={e=>edit(i,{unit:e.target.value as Unit})}>
            {units.map(unit=><option key={unit}>{unit}</option>)}
          </select>
        </label>
        <button className="icon-button" type="button" aria-label={'Quitar ingrediente '+(i+1)} title="Quitar ingrediente"
          onClick={()=>change(rows.filter(r=>r.id!==row.id))}><X size={18}/></button>
        {scaled&&numberOf(row.amount)>0&&<small>Para {portions(servings)} · {quantity({...row,amount:numberOf(row.amount)*servings/base})}</small>}
      </div>)}
    </div>
    {rows.length<40?<button type="button" className="text-button" onClick={add}><Plus size={16}/>Añadir ingrediente</button>
      :<small>Has añadido el máximo de 40 ingredientes.</small>}
  </div>
}

export function RecipeEditor({initial,close,submit}:RecipeProps){
  const [name,setName]=useState(initial?.name??'')
  const [slot,setSlot]=useState<Slot>(initial?.slot??'Almuerzo')
  const [servings,setServings]=useState(String(initial?.servings??2))
  const [minutes,setMinutes]=useState(String(initial?.minutes??''))
  const [rows,setRows]=useState(()=>initial?.ingredients.map(newRow)??[])
  const [steps,setSteps]=useState(initial?.steps??'')
  const [error,fail]=useState('')
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const items=ingredients(rows)
    const issue=validate(event.currentTarget,servings,name,items,minutes)
    if(issue)return fail(issue)
    const recipe:Recipe={
      id:initial?.id??crypto.randomUUID(),name:name.trim(),slot,servings:Number(servings),ingredients:items,
      ...(minutes&&{minutes:Number(minutes)}),...(steps.trim()&&{steps:steps.trim()}),
    }
    if(submit(recipe))close()
    else fail(limited)
  }
  return <Dialog title={initial?'Editar receta':'Nueva receta'} close={close}>
    <form className="food-edit" noValidate onSubmit={save} onChange={()=>fail('')}>
      <label>Nombre de la receta
        <input name="name" className="control" required maxLength={80} placeholder="Ej. Tallarines verdes"
          value={name} onChange={e=>setName(e.target.value)}/>
      </label>
      <div className="food-edit-meta">
        <SlotField value={slot} change={setSlot}/>
        <Servings value={servings} change={setServings}/>
        <label>Minutos
          <input className="control" name="minutes" inputMode="numeric" maxLength={4} placeholder="Opcional"
            value={minutes} onChange={e=>setMinutes(e.target.value)}/>
        </label>
      </div>
      <Ingredients rows={rows} change={setRows} base={Number(servings)} servings={Number(servings)}/>
      <label>Preparación
        <textarea aria-label="Preparación" rows={3} maxLength={4000} value={steps} placeholder="Escribe los pasos (opcional)"
          onChange={e=>setSteps(e.target.value)}/>
      </label>
      <div className="actions">
        {error&&<small className="error" role="alert">{error}</small>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary"><Check size={17}/>{initial?'Guardar cambios':'Guardar receta'}</button>
      </div>
    </form>
  </Dialog>
}

function Preview({dish,count}:{dish:Recipe,count:number}){
  return <section className="food-edit-preview">
    <strong>{dish.name}{dish.minutes&&<span><Clock size={15}/>{dish.minutes} min</span>}</strong>
    {!!dish.ingredients.length&&count>0&&<>
      <small>Ingredientes para {portions(count)}</small>
      <ul>{dish.ingredients.map((item,i)=><li key={i}>
        <span>{item.name}</span><b>{quantity({...item,amount:item.amount*count/dish.servings})}</b>
      </li>)}</ul>
    </>}
    {dish.steps&&<details><summary>Preparación</summary><p>{dish.steps}</p></details>}
  </section>
}

export function MealEditor({initial,date,slot,recipe,recipes,initialServings,close,submit,remove}:MealProps){
  const [day,setDay]=useState(initial?.date??date)
  const [kind,setKind]=useState(initial?.slot??slot)
  const [servings,setServings]=useState(String(initial?.servings??initialServings??recipe?.servings??1))
  const [picked,pick]=useState(initial?undefined:recipe)
  const [name,setName]=useState(initial?.dish.name??'')
  const [rows,setRows]=useState(()=>initial?.dish.ingredients.map(newRow)??[])
  const [keep,setKeep]=useState(false)
  const [confirm,ask]=useState(false)
  const [error,fail]=useState('')
  const choices=recipe?[recipe,...recipes.filter(r=>r.id!==recipe.id)]:recipes
  const count=Number(servings)
  const base=initial?.dish.ingredients.length?initial.dish.servings:count
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const items=picked?[]:ingredients(rows)
    const issue=validate(event.currentTarget,servings,picked?undefined:name,items)
    if(issue)return fail(issue)
    const dish=picked??{
      ...initial?.dish,id:keep||!initial?crypto.randomUUID():initial.dish.id,name:name.trim(),slot:kind,
      servings:base,ingredients:items,
    }
    if(submit({id:initial?.id??crypto.randomUUID(),date:day,slot:kind,servings:count,dish},!picked&&keep))close()
    else fail(limited)
  }
  if(confirm&&initial&&remove){
    const cancel=()=>{ask(false);fail('')}
    return <Dialog key="remove" title="¿Eliminar esta comida?" close={cancel}>
      <p>Se quitará «{initial.dish.name}» del menú y se actualizará la lista de compras. Tus recetas se conservarán.</p>
      {error&&<small className="error" role="alert">{error}</small>}
      <div className="actions">
        <button className="btn ghost" onClick={cancel}>Cancelar</button>
        <button className="btn danger" onClick={()=>remove(initial)?close():fail(limited)}>Eliminar</button>
      </div>
    </Dialog>
  }
  return <Dialog title={initial?'Editar comida':'Planificar comida'} close={close}>
    <form className="food-edit" noValidate onSubmit={save} onChange={()=>fail('')}>
      <div className="food-edit-date">
        <label>Fecha
          <input className="control" name="date" type="date" required min={limits.min} max={limits.max}
            value={day} onChange={e=>setDay(e.target.value)}/>
        </label>
        <SlotField value={kind} change={setKind}/>
      </div>
      <div className="food-edit-dish">
        <label>Plato
          <select className="control" aria-label="Plato" value={picked?.id??''} onChange={e=>pick(choices.find(r=>r.id===e.target.value))}>
            <option value="">{initial?'Plato actual':'Plato libre'}</option>
            {choices.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <Servings value={servings} change={setServings}/>
      </div>
      {picked?<Preview dish={picked} count={count}/>:<>
        <label>Nombre del plato
          <input name="name" className="control" required maxLength={80} placeholder="Ej. Pan con palta"
            value={name} onChange={e=>setName(e.target.value)}/>
        </label>
        <Ingredients rows={rows} change={setRows} base={base} servings={count}/>
        <label className="food-edit-keep">
          <input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>
          {initial?'Guardar como nueva receta':'Guardar también en mis recetas'}
        </label>
      </>}
      <div className="actions">
        {error&&<small className="error" role="alert">{error}</small>}
        {initial&&remove&&<button className="icon-button" title="Eliminar comida" aria-label="Eliminar comida"
          type="button" onClick={()=>{ask(true);fail('')}}><Trash2 size={18}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary"><Check size={17}/>{initial?'Guardar cambios':'Guardar comida'}</button>
      </div>
    </form>
  </Dialog>
}
