import { useEffect, useId, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, Check, ClipboardList, Copy, PackageOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { Dialog } from '../controls'
import { shiftDay } from '../routines/model'
import { limits } from './model'
import { ingredientKey, quantity, shopping, toggleLine } from './shopping'
import { units, type Extra, type Food, type SaveFood, type ShoppingLine, type Stock, type Unit } from './types'
import '../../app/food-shopping.css'

type Props={
  food:Food,save:SaveFood,week:string,today:string,pantry:boolean,
  goPantry:()=>void,goShopping:()=>void,goPlan:()=>void
}
type Editor={item?:Stock|Extra,removing?:boolean}
type FormProps=Pick<Props,'food'|'week'|'pantry'|'save'>&Editor&{close:()=>void}
const dateFormat=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const shortDate=(date:string)=>dateFormat.format(new Date(date))
const failed='No se pudo guardar el cambio. Libera espacio en Nido y vuelve a intentarlo.'

function Groceries(){
  return <svg viewBox="0 0 180 126" aria-hidden="true" className="food-buy-art">
    <ellipse cx="90" cy="114" rx="77" ry="7" fill="#4169bb" opacity=".15"/>
    <path d="M41 53L54 44H117L137 53Z" fill="#bf6e35"/>
    <g transform="rotate(-20 57 49)">
      <rect x="42" y="6" width="24" height="74" rx="12" fill="#e49b47"/>
      <rect x="41" y="6" width="20" height="70" rx="10" fill="#ffc973"/>
      {[17,30,43].map(y=><path key={y} d={`M45 ${y}l11 5`} stroke="#fff1b8" strokeWidth="4" strokeLinecap="round"/>)}
    </g>
    <path d="M95 62Q62 39 79 7Q106 13 95 62" fill="#2e9779"/>
    <path d="M96 56Q89 10 120 8Q136 27 96 56" fill="#6ab668"/>
    <path d="M93 63Q107 20 143 29Q139 54 93 63" fill="#3ca489"/>
    <path d="M98 56L115 17M98 56L134 35M94 56L83 16" stroke="#c6ea9a" fill="none" strokeLinecap="round"/>
    <circle cx="78" cy="46" r="17" fill="#d74849"/><circle cx="75" cy="44" r="15" fill="#fa6d57"/>
    <path d="M69 26l9 5 8-6-4 7 6 3-10-1-7 5 3-6Z" fill="#288464"/>
    <path fill="#db8c41" d="M40 52H138L133 111H47Z"/>
    <path fill="#ffc877" d="M40 52H116L114 111H47Z"/>
    <path fill="#ffe2a6" d="M38 51H118V60H38Z"/>
    <path fill="#eba757" d="M117 51H140V60H117Z"/>
    <path d="M61 67V74a17 17 0 0 0 34 0V67" fill="none" stroke="#ae682d" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="137" cy="99" r="16" fill="#e99c2c"/><circle cx="134" cy="97" r="14" fill="#ffbd41"/>
    <path d="M137 86Q139 73 155 77Q151 87 137 86" fill="#46a47c"/>
    <path d="M19 66l3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM148 48l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#6190f6"/>
  </svg>
}

function ProductForm({item,removing,food,week,pantry,save,close}:FormProps){
  const [name,setName]=useState(item?.name??'')
  const [amount,setAmount]=useState(String(item?.amount??1))
  const [unit,setUnit]=useState<Unit>(item?.unit??'unidad')
  const [expiry,setExpiry]=useState(item&&'expiry' in item?item.expiry??'':'')
  const [error,fail]=useState('')
  const suggestions=useId()
  const title=removing?'Eliminar producto':item?'Editar producto':pantry?'Agregar a la despensa':'Agregar a la lista'
  function commit(next:Food){
    if(save(next))close()
    else fail(failed)
  }
  function submit(event:FormEvent){
    event.preventDefault()
    const product=name.trim().replace(/\s+/g,' ')
    if(!product)return fail('Escribe el nombre del producto.')
    const value=amount.trim().replace(',','.')
    if(!/^\d*\.?\d{1,3}$/.test(value)||Number(value)<=0||Number(value)>999999)
      return fail('Usa una cantidad mayor que cero y hasta 999999, con un máximo de tres decimales.')
    const row={id:item?.id??crypto.randomUUID(),name:product,amount:Number(value),unit}
    if(pantry){
      if(!item&&food.pantry.length>=limits.pantry)return fail('La despensa está llena. Retira un producto antes de agregar otro.')
      const stock={...row,...(expiry&&{expiry})}
      commit({...food,pantry:item?food.pantry.map(p=>p.id===item.id?stock:p):[...food.pantry,stock]})
    }else{
      if(!item&&food.extras.length>=limits.extras)return fail('Elimina un producto adicional de tus listas antes de agregar otro.')
      const extra={...row,week}
      const checks={...food.checks}
      if(item&&ingredientKey(item)!==ingredientKey(extra))delete checks[week+'|e|'+item.id]
      commit({...food,checks,extras:item?food.extras.map(p=>p.id===item.id?extra:p):[...food.extras,extra]})
    }
  }
  function remove(){
    if(item)commit(pantry?{...food,pantry:food.pantry.filter(p=>p.id!==item.id)}:
      {...food,extras:food.extras.filter(p=>p.id!==item.id)})
  }
  const last=shiftDay(week,6)
  const names=new Set([...food.pantry,...food.meals.filter(m=>m.date>=week&&m.date<=last)
    .flatMap(m=>m.dish.ingredients)].map(row=>row.name))
  const alert=error&&<p role="alert" className="food-buy-error">{error}</p>
  return <Dialog title={title} close={close}>
    {removing&&item?<><p>¿Quitar <strong>{item.name}</strong> ({quantity(item)}) de {pantry?'la despensa':'la lista de compras'}?</p>
      {alert}
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={remove}>Eliminar</button>
      </div>
    </>:<form className="food-buy-form" onSubmit={submit}>
      <label>Producto
        <input className="control" aria-label="Producto" value={name} required maxLength={80} list={suggestions}
          onChange={e=>setName(e.target.value)} placeholder="Ej. Arroz" autoComplete="off"/>
        <datalist id={suggestions}>{[...names].map(n=><option value={n} key={n}/>)}</datalist>
      </label>
      <div>
        <label>Cantidad
          <input className="control" aria-label="Cantidad" inputMode="decimal" required value={amount}
            onChange={e=>setAmount(e.target.value)} onFocus={e=>e.target.select()} placeholder="1"/>
        </label>
        <label>Unidad
          <select className="control" aria-label="Unidad" value={unit} onChange={e=>setUnit(e.target.value as Unit)}>
            {units.map(value=><option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {pantry?<label>Vencimiento <span>(opcional)</span>
        <input className="control" aria-label="Vencimiento" type="date" value={expiry} min={limits.min} max={limits.max}
          onChange={e=>setExpiry(e.target.value)}/>
      </label>:<p>Para la semana del {shortDate(week)}. Se agrega aparte de los ingredientes del menú.</p>}
      {alert}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" type="submit">{item?'Guardar cambios':'Agregar'}</button>
      </div>
    </form>}
  </Dialog>
}

function EditTools({item,open}:{item:Stock,open:(editor:Editor)=>void}){
  return <div className="food-buy-tools">
    <button className="icon-button" title="Editar" aria-label={'Editar '+item.name} onClick={()=>open({item})}><Pencil size={16}/></button>
    <button className="icon-button remove" title="Eliminar" aria-label={'Eliminar '+item.name}
      onClick={()=>open({item,removing:true})}><Trash2 size={16}/></button>
  </div>
}

function CopyList({lines,week}:{lines:ShoppingLine[],week:string}){
  const [copied,setCopied]=useState('')
  const [manual,show]=useState(false)
  const text=['Compras del '+shortDate(week)+' al '+shortDate(shiftDay(week,6)),
    ...lines.filter(item=>!item.checked).map(item=>'• '+item.name+' · '+quantity(item))].join('\n')
  useEffect(()=>{
    if(!copied)return
    const timer=window.setTimeout(()=>setCopied(''),2500)
    return ()=>clearTimeout(timer)
  },[copied])
  async function copy(){
    try{
      await navigator.clipboard.writeText(text)
      setCopied(text)
    }catch{show(true)}
  }
  return <>
    <button className="text-button" onClick={copy}>
      {copied===text?<><Check size={16}/>Lista copiada</>:<><Copy size={16}/>Copiar pendientes</>}
    </button>
    {manual&&<Dialog title="Copiar pendientes" close={()=>show(false)}>
      <p>Selecciona el texto y usa la opción de copiar de tu dispositivo.</p>
      <textarea rows={8} aria-label="Lista de pendientes" readOnly value={text} onFocus={e=>e.target.select()}/>
      <div className="actions"><button className="btn primary" onClick={()=>show(false)}>Listo</button></div>
    </Dialog>}
  </>
}

type ListProps=Pick<Props,'food'|'week'|'today'|'save'|'goPlan'>&{open:(editor:Editor)=>void}
function List({food,week,today,save,goPlan,open}:ListProps){
  const lines=shopping(food,week,today)
  const count=lines.filter(line=>line.checked).length
  const pending=lines.length-count
  const groups=[lines.filter(line=>!line.extraId),lines.filter(line=>line.extraId)]
  if(!lines.length){
    const last=shiftDay(week,6)
    const stocked=food.meals.some(m=>m.date>=week&&m.date<=last&&m.dish.ingredients.length)
    return <div className="food-buy-empty">
      <Groceries/>
      <h3>{stocked?'Ya tienes todos los ingredientes':'Tu lista está vacía'}</h3>
      <p>{stocked?'La despensa cubre el menú de esta semana. Puedes agregar otros productos.':
        'Planifica tus comidas para reunir los ingredientes aquí o agrega un producto a mano.'}</p>
      <button className="btn subtle" onClick={goPlan}>Ver menú <ArrowRight size={16}/></button>
    </div>
  }
  return <>
    <div className="food-buy-progress">
      <strong role="status">{pending?count+' de '+lines.length+' en el carrito':'¡Lista completa!'}</strong>
      {pending>0&&<CopyList lines={lines} week={week}/>}
      <progress value={count} max={lines.length} aria-label="Avance de las compras"/>
    </div>
    {groups.map((group,i)=>group.length>0&&<section key={i} className="food-buy-group">
      <h3>{i?'Adicionales':'Del menú'}</h3>
      {group.map(line=>{
        const extra=line.extraId?food.extras.find(p=>p.id===line.extraId):undefined
        const stock=line.total-line.amount
        return <div key={line.key} className="food-buy-row">
          <label className="food-buy-check">
            <input type="checkbox" checked={line.checked} aria-label={line.name+', '+quantity(line)}
              onChange={()=>save(toggleLine(food,line))}/>
            <span className="food-buy-content">
              <strong>{line.name}</strong>
              {!!line.sources.length&&<small>{line.sources.join(' · ')}</small>}
              {stock>0.0005&&<small className="food-buy-deduct">En despensa · {quantity({...line,amount:stock})}</small>}
            </span>
            <span className="food-buy-amount">{quantity(line)}</span>
          </label>
          {extra&&<EditTools item={extra} open={open}/>}
        </div>
      })}
    </section>)}
  </>
}

function Pantry({items,today,open}:{items:Stock[],today:string,open:(editor:Editor)=>void}){
  const soon=shiftDay(today,3)
  const tomorrow=shiftDay(today,1)
  if(!items.length)return <div className="food-buy-empty">
    <Groceries/>
    <h3>¿Qué tienes en casa?</h3>
    <p>Agrega tus productos y cuánto te queda de cada uno. Si tienen fechas de vencimiento distintas, guárdalos por separado.</p>
  </div>
  return <div className="food-buy-stock">
    {items.map(item=>{
      const {expiry}=item
      const due=expiry&&(expiry<today?'over':expiry<=soon?'soon':undefined)
      return <div key={item.id} className="food-buy-row">
        <div className="food-buy-content">
          <strong>{item.name}</strong>
          {expiry&&<small data-due={due}><CalendarDays size={13}/>{expiry===today?'Vence hoy':
            expiry===tomorrow?'Vence mañana':(expiry<today?'Venció el ':'Vence el ')+shortDate(expiry)}</small>}
        </div>
        <span className="food-buy-amount">{quantity(item)}</span>
        <EditTools item={item} open={open}/>
      </div>
    })}
  </div>
}

export function Shopping({food,save,week,today,pantry,goPantry,goShopping,goPlan}:Props){
  const [editor,open]=useState<Editor>()
  const items=[...food.pantry].sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31')||
    a.name.localeCompare(b.name,'es'))
  const soon=shiftDay(today,3)
  const expiring=items.filter(p=>p.expiry&&p.expiry>=today&&p.expiry<=soon)
  const expired=items.filter(p=>p.expiry&&p.expiry<today)
  return <div className="food-buy">
    <section className="panel food-buy-list">
      <div className="food-buy-header">
        <h2>{pantry?'Mi despensa':'Lista de compras'}</h2>
        <button className="btn primary" onClick={()=>open({})}><Plus size={17}/>Agregar producto</button>
      </div>
      {pantry?<Pantry items={items} today={today} open={open}/>:<List {...{food,week,today,save,goPlan,open}}/>}
    </section>
    <aside className="panel food-buy-info">
      <h2><span className="tile">{pantry?<ClipboardList size={21}/>:<PackageOpen size={21}/>}</span>
        {pantry?'Tu inventario':'En casa'}</h2>
      <div className="food-buy-totals">
        <div>Productos en despensa<strong>{items.length}</strong></div>
        {!!expiring.length&&<div data-due="soon">Vencen en 3 días o menos<strong>{expiring.length}</strong></div>}
        {!!expired.length&&<div data-due="over">Vencidos<strong>{expired.length}</strong></div>}
      </div>
      <p>{pantry?'Usa el mismo nombre que en tus recetas. La lista descuenta las cantidades disponibles que no hayan vencido para el día de la comida.':
        'La lista suma los ingredientes según las porciones y resta lo que tienes en casa. Marcar una compra no cambia tu despensa.'}</p>
      <button className="text-button" onClick={pantry?goShopping:goPantry}>
        {pantry?'Ver compras':'Ver despensa'}<ArrowRight size={16}/>
      </button>
    </aside>
    {editor&&<ProductForm {...editor} {...{food,week,pantry,save}} close={()=>open(undefined)}/>}
  </div>
}
