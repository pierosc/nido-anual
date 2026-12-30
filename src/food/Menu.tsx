import { useState } from 'react'
import { Apple, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Copy, Moon, Pencil, Plus, ShoppingBasket, Sparkles, Sun, Sunrise } from 'lucide-react'
import { formatDay } from '../routines/Week'
import { shiftDay, weekday } from '../routines/model'
import { dayNames } from '../routines/plans'
import { DishArt } from './DishArt'
import { ideas } from './ideas'
import { slots, type Meal, type Recipe, type ShoppingLine, type Slot } from './types'
import { inRange, limits, servingsText, weekDays } from './model'
import { quantity } from './shopping'

const icons={Desayuno:Sunrise,Almuerzo:Sun,Cena:Moon,Merienda:Apple}
const monthNames=['ene','feb','mar','abr','may','jun','jul','ago','set','oct','nov','dic']
const short=(key:string)=>Number(key.slice(8))+' '+monthNames[Number(key.slice(5,7))-1]
type WeekProps={date:string,week:string,today:string,pick:(date:string)=>void}
type Props=WeekProps & {
  meals:Meal[],overview:boolean,expand:(value:boolean)=>void,add:(slot:Slot)=>void,edit:(meal:Meal)=>void,
  detail:(recipe:Recipe,meal?:Meal)=>void,plan:(recipe:Recipe)=>void,repeat?:()=>void,
  lines:ShoppingLine[],toggle:(line:ShoppingLine)=>void,goShopping:()=>void
}

export function WeekBar({date,week,today,pick}:WeekProps){
  const last=shiftDay(week,6)
  function move(delta:number){
    const next=shiftDay(date,delta)
    pick(next>limits.max?limits.max:next)
  }
  return <div className="food-weekbar">
    <h2 aria-live="polite"><CalendarDays size={19}/>{short(week)} – {short(last)} {last.slice(0,4)}</h2>
    <button className="btn subtle" onClick={()=>pick(today)}>Hoy</button>
    <button className="icon-button" aria-label="Semana anterior" disabled={week<=limits.min} onClick={()=>move(-7)}><ChevronLeft size={20}/></button>
    <button className="icon-button" aria-label="Semana siguiente" disabled={last>=limits.max} onClick={()=>move(7)}><ChevronRight size={20}/></button>
  </div>
}

function DayMeals({date,meals,add,edit,detail}:Pick<Props,'date'|'meals'|'add'|'edit'|'detail'>){
  return <div className="food-slots">
    {slots.map(slot=>{
      const Icon=icons[slot]
      const rows=meals.filter(m=>m.date===date&&m.slot===slot)
      return <section key={slot} className="food-slot" data-slot={slot}>
        <div className="food-slot-head">
          <span><Icon size={21}/></span><h3>{slot}</h3>
          <button aria-label={'Añadir '+slot.toLowerCase()} onClick={()=>add(slot)}>
            <Plus size={17}/>Añadir
          </button>
        </div>
        {rows.map(meal=><div className="food-meal" key={meal.id}>
          <button aria-label={'Ver '+meal.dish.name} onClick={()=>detail(meal.dish,meal)}>
            <span className="food-thumb"><DishArt dish={meal.dish}/></span>
            <span><strong>{meal.dish.name}</strong><small>{servingsText(meal.servings)}
              {meal.dish.minutes&&' · '+meal.dish.minutes+' min'}</small></span>
          </button>
          <button className="icon-button" aria-label={'Editar '+meal.dish.name} onClick={()=>edit(meal)}><Pencil size={16}/></button>
        </div>)}
      </section>
    })}
  </div>
}

function Inspiration({plan,detail}:Pick<Props,'plan'|'detail'>){
  const [index,setIndex]=useState(0)
  const dish=ideas[index]
  return <section className="food-feature">
    <div className="food-feature-head">
      <h2><Sparkles size={17}/>Ideas para tu menú</h2>
      <button className="icon-button" aria-label="Idea anterior" onClick={()=>setIndex((index+ideas.length-1)%ideas.length)}><ChevronLeft size={17}/></button>
      <button className="icon-button" aria-label="Idea siguiente" onClick={()=>setIndex((index+1)%ideas.length)}><ChevronRight size={17}/></button>
    </div>
    <button className="food-feature-link" onClick={()=>detail(dish)} aria-label={'Ver receta de '+dish.name}>
      <span className="food-feature-info" aria-live="polite">
        <strong>{dish.name}</strong>
        <small><Clock3 size={15}/>{dish.minutes} min · {servingsText(dish.servings)}</small>
      </span>
      <span className="food-feature-art"><DishArt dish={dish}/></span>
    </button>
    <div className="food-feature-buttons">
      <button className="btn" onClick={()=>plan(dish)}><Plus size={17}/>Al menú</button>
      <button className="text-button" onClick={()=>detail(dish)}>Ver receta</button>
    </div>
  </section>
}

function ShoppingPreview({lines,toggle,goShopping,stocked}:Pick<Props,'lines'|'toggle'|'goShopping'>&{stocked:boolean}){
  const checked=lines.filter(line=>line.checked).length
  const visible=lines.slice().sort((a,b)=>Number(a.checked)-Number(b.checked)).slice(0,3)
  return <section className="panel food-preview">
    <h2><span className="tile"><ShoppingBasket size={20}/></span>Lista de compras</h2>
    {lines.length?<><div className="food-progress">
      <span>{checked} de {lines.length} productos</span>
      <progress value={checked} max={lines.length} aria-label="Progreso de compras"/>
    </div>
    {visible.map(line=><label key={line.key}>
      <input type="checkbox" checked={line.checked} onChange={()=>toggle(line)}/>
      <span>{line.name}</span><small>{quantity(line)}</small>
    </label>)}</>:<p>{stocked?'Tu despensa cubre todos los ingredientes de esta semana.':
      'Añade platos con ingredientes al menú y aquí verás lo que necesitas para la semana.'}</p>}
    <button className="text-button" onClick={goShopping}>Ir a compras <ArrowRight size={16}/></button>
  </section>
}

export function Menu(props:Props){
  const {date,today,week,pick,meals,overview,expand,repeat}=props
  const days=weekDays(week)
  const name=dayNames[weekday(date)]
  const summaries=days.map(key=>({
    key,label:dayNames[weekday(key)],entries:meals.filter(m=>m.date===key).sort((a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot))
  }))
  return <div className="food-layout">
    <section className="panel food-plan" aria-label="Menú semanal">
      <WeekBar {...props}/>
      {!overview&&<div className="food-days">
        {summaries.map(({key,label,entries})=><button key={key} aria-current={key===today?'date':undefined} aria-pressed={key===date}
          aria-label={label+' '+formatDay(key)+', '+entries.length+(entries.length===1?' comida':' comidas')}
          disabled={!inRange(key)} onClick={()=>pick(key)}>
          <span>{label.slice(0,3)}</span>
          <strong>{Number(key.slice(8))}</strong>
          <i>{slots.filter(s=>entries.some(m=>m.slot===s)).map(s=><b key={s} data-slot={s}/>)}</i>
        </button>)}
      </div>}
      <div className="food-view">
        <h2>{overview?'Menú semanal':date===today?'Menú de hoy':name+' '+Number(date.slice(8))}</h2>
        <div className="food-switch">
          <button aria-pressed={!overview} onClick={()=>expand(false)}>Día</button>
          <button aria-pressed={overview} onClick={()=>expand(true)}>Semana</button>
        </div>
      </div>
      {overview?<div className="food-summary">
        {summaries.filter(({key})=>inRange(key)).map(({key,label,entries})=><button key={key} onClick={()=>{pick(key);expand(false)}}>
          <strong>{label.slice(0,3)} {Number(key.slice(8))}</strong>
          <span>{entries.length?entries.map(m=><span key={m.id}><b data-slot={m.slot}>{m.slot}</b> {m.dish.name}</span>):'Sin comidas'}</span>
          <ChevronRight size={17}/>
        </button>)}
      </div>:<DayMeals {...props}/>}
      {repeat&&<button className="text-button food-repeat" onClick={repeat}><Copy size={16}/>Repetir semana anterior</button>}
    </section>
    <div className="food-rail">
      <Inspiration plan={props.plan} detail={props.detail}/>
      <ShoppingPreview lines={props.lines} toggle={props.toggle} goShopping={props.goShopping}
        stocked={summaries.some(day=>day.entries.some(m=>m.dish.ingredients.length))}/>
    </div>
  </div>
}
