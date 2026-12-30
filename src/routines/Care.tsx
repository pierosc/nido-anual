import { useEffect, useState, type FormEvent } from 'react'
import { Annoyed, Bubbles, CalendarDays, Check, ChevronLeft, ChevronRight, Droplets, Footprints, Frown, Hand, Laugh, Meh, NotebookPen, Pencil, Plus, Search, Smile, Sparkles, Trash2, Waves } from 'lucide-react'
import { Dialog } from '../controls'
import { shiftDay, type Routine } from './model'
import { careLimits, expiryDate, moods, productFlags, sensations, zones, type Care, type Entry, type Product, type Zone } from './careData'
import '../../app/care.css'

type Props={care:Care,save:(value:Care)=>boolean,today:string}
type ProductProps=Props&{routines:Routine[]}
type JournalProps=Props&{date:string,pick:(date:string)=>void,markDirty?:(dirty:boolean)=>void}
const zoneIcons={Rostro:Sparkles,Cabello:Waves,Cuerpo:Droplets,Manos:Hand,Pies:Footprints,Boca:Smile,Otro:Bubbles}
const moodIcons=[Frown,Annoyed,Meh,Smile,Laugh]
const dateFormat=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const shortDate=(date:string)=>dateFormat.format(new Date(date))
const normalize=(text:string)=>text.trim().toLowerCase().normalize('NFD').replace(/[\u0301\u0308]/g,'')
const spaceError='No se pudo guardar el cambio. Libera espacio en Nido y vuelve a intentarlo.'
const linked=(plans:Routine[],id:string)=>plans.filter(plan=>plan.steps.some(step=>step.productId===id)).map(plan=>plan.name)

function Shelf(){
  return <svg viewBox="0 0 220 140" width="178" aria-hidden="true">
    <circle cx="110" cy="69" r="65" fill="var(--pink-surface,#fff0f5)"/>
    <path d="M26 87L38 72H187L201 89V110Q198 128 112 128Q26 128 26 110Z" fill="#e8a186"/>
    <ellipse cx="113" cy="98" rx="89" ry="21" fill="#ffdbbc"/>
    <path d="M41 100C35 82 15 74 18 48Q43 51 44 74Q36 48 53 28Q70 56 45 84Q52 64 78 60Q72 89 41 100" fill="#52bba3"/>
    <path d="M42 99Q49 74 52 44M43 89L25 58" fill="none" stroke="#309682" strokeLinecap="round"/>
    <rect x="70" y="18" width="14" height="21" rx="4" fill="#8861bc"/>
    <path d="M61 21H92V25H57Q58 21 61 21" fill="#61458e"/>
    <rect x="64" y="31" width="26" height="15" rx="4" fill="#a48ce1"/>
    <rect x="51" y="39" width="52" height="67" rx="12" fill="#9583d7"/>
    <rect x="51" y="39" width="44" height="67" rx="12" fill="#c8b9fa"/>
    <path d="M59 58V50Q59 46 64 46" stroke="white" fill="none" strokeWidth="4" strokeLinecap="round" opacity=".75"/>
    <rect x="51" y="64" width="45" height="26" rx="4" fill="#fff3df"/>
    <path d="M72 69Q85 85 72 85Q59 85 72 69" fill="#ad8bea"/>
    <g transform="rotate(7 163 100)">
      <path fill="#d27859" d="M137 26H185L178 95H145Z"/>
      <path fill="#ffa879" d="M137 26H179L171 95H145Z"/>
      <rect x="136" y="22" width="50" height="8" rx="2" fill="#ffbc91"/>
      <rect x="144" y="88" width="35" height="15" rx="4" fill="#ca6552"/>
      <path d="M148 55H171M151 63H168" stroke="#fff8eb" strokeWidth="4" strokeLinecap="round"/>
    </g>
    <ellipse cx="119" cy="107" rx="41" ry="7" fill="#dc8979" opacity=".6"/>
    <rect x="80" y="74" width="78" height="35" rx="11" fill="#d86590"/>
    <rect x="80" y="74" width="68" height="35" rx="11" fill="#f5a0bc"/>
    <rect x="79" y="67" width="80" height="14" rx="5" fill="#fffaf1"/>
    <ellipse cx="119" cy="68" rx="40" ry="4" fill="#fbdfe8"/>
    <path d="M115 103Q99 88 109 87Q113 87 115 91Q118 87 122 87Q132 90 115 103" fill="white"/>
    <path fill="#e6a32d" d="M107 14Q109 28 119 29Q109 30 107 44Q105 30 95 29Q105 28 107 14M200 40L203 48L211 51L203 54L200 62L197 54L189 51L197 48Z"/>
  </svg>
}

function ProductEditor({care,routines,save,today,product,close}:ProductProps&{product?:Product,close:()=>void}){
  const [draft,set]=useState<Product>(()=>product??{id:crypto.randomUUID(),name:'',level:100,zone:'Rostro'})
  const [remove,ask]=useState(false)
  const [error,fail]=useState('')
  const plans=linked(routines,draft.id)
  const expiry=expiryDate(draft)
  function patch(changes:Partial<Product>){
    set({...draft,...changes})
    fail('')
  }
  function commit(products:Product[]){
    if(save({...care,products}))close()
    else fail(spaceError)
  }
  function submit(event:FormEvent){
    event.preventDefault()
    const name=draft.name.trim()
    if(!name)return fail('Escribe el nombre del producto.')
    const item={...draft,name,brand:draft.brand?.trim()||undefined,note:draft.note?.trim()||undefined}
    commit(product?care.products.map(p=>p.id===item.id?item:p):[item,...care.products])
  }
  if(remove)return <Dialog key="remove" title="Eliminar producto" close={()=>ask(false)}>
    <p>¿Quieres eliminar «{draft.name}» de tus productos?</p>
    {!!plans.length&&<p>Se quitará el vínculo con <strong>{plans.join(', ')}</strong>. Tus planes, pasos y marcas se conservarán.</p>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={()=>commit(care.products.filter(p=>p.id!==draft.id))}>Eliminar</button>
    </div>
  </Dialog>
  return <Dialog title={product?'Editar producto':'Agregar producto'} close={close}>
    <form className="care-form" onSubmit={submit}>
      <label>Nombre del producto
        <input className="control" required value={draft.name} maxLength={careLimits.name} placeholder="Ej. Crema hidratante"
          onChange={e=>patch({name:e.target.value})}/>
      </label>
      <div className="care-pair">
        <label>Zona
          <select className="control" aria-label="Zona" value={draft.zone} onChange={e=>patch({zone:e.target.value as Zone})}>
            {zones.map(z=><option key={z}>{z}</option>)}
          </select>
        </label>
        <label>Marca <small>(opcional)</small>
          <input className="control" maxLength={careLimits.brand} value={draft.brand??''} onChange={e=>patch({brand:e.target.value})}/>
        </label>
      </div>
      <label className="care-level">Cantidad restante <b>{draft.level} %</b>
        <input type="range" min={0} max={100} aria-label="Cantidad restante" aria-valuetext={draft.level+' %'}
          value={draft.level} onChange={e=>patch({level:Number(e.target.value)})}/>
        <small>Al llegar al 20 % aparecerá en «Por reponer».</small>
      </label>
      <div className="care-pair">
        <label>Vencimiento
          <input type="date" className="control" min={careLimits.min} max={careLimits.max} value={draft.expiry??''}
            onChange={e=>patch({expiry:e.target.value||undefined})}/>
        </label>
        <label>Fecha de apertura
          <input type="date" className="control" min={careLimits.min} max={today} value={draft.opened??''}
            onChange={e=>patch({opened:e.target.value||undefined})}/>
        </label>
      </div>
      <div>
        <label>Meses después de abrir
          <input className="control" type="number" min={1} max={120} step={1} inputMode="numeric" placeholder="Ej. 6 si el envase indica 6M"
            value={draft.months??''} onChange={e=>patch({months:e.target.value?Number(e.target.value):undefined})}/>
        </label>
        <small>{draft.months&&!draft.opened?'Para calcular el plazo, indica cuándo lo abriste.':expiry?
          'Nido usará el '+shortDate(expiry)+(draft.expiry&&draft.opened&&draft.months?', la fecha más próxima.':'.'):
          'Las fechas y el plazo son opcionales.'}</small>
      </div>
      <label>Notas <small>(opcional)</small>
        <textarea aria-label="Notas (opcional)" rows={2} value={draft.note??''} maxLength={careLimits.note}
          placeholder="Ej. Prefiero la versión sin perfume" onChange={e=>patch({note:e.target.value})}/>
      </label>
      {!!plans.length&&<p>Lo usas en {plans.join(', ')}.</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="actions">
        {product&&<button type="button" className="icon-button" aria-label="Eliminar producto" onClick={()=>ask(true)}><Trash2 size={18}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary"><Check size={17}/>{product?'Guardar cambios':'Guardar producto'}</button>
      </div>
    </form>
  </Dialog>
}

function ProductCard({product,today,plans,edit}:{product:Product,today:string,plans:string[],edit:()=>void}){
  const {zone,level,name,brand,note}=product
  const {expiry,expired,soon,low}=productFlags(product,today)
  const Icon=zoneIcons[zone]
  return <article className="panel care-card">
    <div className="care-row">
      <span className="tile" data-zone={zone}><Icon size={22}/></span>
      <div><h3>{name}</h3><small>{zone}{brand&&' · '+brand}</small></div>
      <button className="icon-button" aria-label={'Editar '+name} onClick={edit}><Pencil size={17}/></button>
    </div>
    <div className="care-meter" data-status={low?'low':''}>
      <div className="care-row"><span>{!level?'Agotado':low?'Por reponer':'Cantidad restante'}</span><b>{level} %</b></div>
      <div><span style={{width:level+'%'}}/></div>
    </div>
    {expiry&&<small data-status={expired?'expired':soon?'low':''}><CalendarDays size={15}/>
      {today===expiry?'Vence hoy':(expired?'Venció el ':'Vence el ')+shortDate(expiry)}</small>}
    {!!plans.length&&<small>En {plans.join(', ')}</small>}
    {note&&<p>{note}</p>}
  </article>
}

export function Products(props:ProductProps){
  const {care,routines,today}=props
  const [editor,open]=useState<Product|'new'>()
  const [query,search]=useState('')
  const [zone,select]=useState('')
  const [filter,show]=useState(0)
  function reset(){search('');select('');show(0)}
  const q=normalize(query)
  const products=care.products.filter(p=>(!zone||p.zone===zone)&&normalize([p.name,p.brand,p.zone].join(' ')).includes(q))
  const refill=products.filter(p=>productFlags(p,today).low)
  const due=products.filter(p=>{
    const {expired,soon}=productFlags(p,today)
    return expired||soon
  }).sort((a,b)=>expiryDate(a)!.localeCompare(expiryDate(b)!))
  const groups=[products,refill,due]
  const visible=groups[filter]
  const add=<button className="btn primary" onClick={()=>open('new')}><Plus size={18}/>Agregar producto</button>
  return <section className="care-products">
    {care.products.length?<><div className="care-row care-heading"><h2>Mis productos</h2>{add}</div>
      <div className="care-find">
        <div className="control"><Search size={18}/><input type="search" aria-label="Buscar producto o marca" placeholder="Buscar producto o marca"
          value={query} onChange={e=>search(e.target.value)}/></div>
        <select className="control" aria-label="Filtrar por zona" value={zone} onChange={e=>select(e.target.value)}>
          <option value="">Todas las zonas</option>
          {zones.map(z=><option key={z}>{z}</option>)}
        </select>
      </div>
      <div className="care-tags" role="group" aria-label="Estado de productos">
        {['Todos','Por reponer','Vencimientos'].map((name,i)=><button key={name} aria-pressed={filter===i}
          onClick={()=>show(i)}>{name} <b>{groups[i].length}</b></button>)}
      </div>
      {filter===2&&<p>Productos vencidos o que vencen en los próximos 30 días.</p>}
      {visible.length?<div className="care-grid">
        {visible.map(p=><ProductCard key={p.id} product={p} today={today} edit={()=>open(p)} plans={linked(routines,p.id)}/>)}
      </div>:<div className="panel care-empty">
        <p>{q||zone?'No hay productos con esos filtros.':filter===1?'Todos tus productos tienen más del 20 %.':'Sin vencimientos cercanos.'}</p>
        <button className="text-button" onClick={reset}>Mostrar todos</button>
      </div>}
    </>:<div className="panel care-empty">
      <Shelf/>
      <h2>Mis productos</h2>
      <p>Registra tus cremas, champús y otros productos. Podrás vincularlos a tus planes y ver cuáles están por vencer o necesitan reposición.</p>
      {add}
    </div>}
    {editor&&<ProductEditor {...props} product={editor==='new'?undefined:editor} close={()=>open(undefined)}
      save={next=>{if(!props.save(next))return false;reset();return true}}/>}
  </section>
}

function Mood({value}:{value:Entry['mood']}){
  const Icon=value?moodIcons[moods.indexOf(value)]:NotebookPen
  return <span className="tile" data-mood={value}><Icon size={22}/></span>
}

function DailyEntry({date,today,care,save,pick,mark}:JournalProps&{mark:(dirty:boolean)=>void}){
  const current=care.journal[date]
  const [draft,set]=useState<Entry>(current??{tags:[]})
  const [error,fail]=useState('')
  const [remove,ask]=useState(false)
  const {mood,tags,note}=draft
  const filled=!!(mood||tags.length||note?.trim())
  const changed=mood!==current?.mood||tags.join()!==(current?.tags.join()??'')||(note??'')!==(current?.note??'')
  useEffect(()=>mark(changed),[mark,changed])
  function commit(deleting=false){
    const journal={...care.journal}
    if(deleting)delete journal[date]
    else journal[date]={tags,mood,note:note?.trim()||undefined}
    if(!save({...care,journal}))return fail(spaceError)
    set(journal[date]??{tags:[]})
    fail('')
    ask(false)
  }
  return <section className="panel care-daily">
    <div className="care-row care-heading">
      <h2>{date===today?'Hoy':shortDate(date)}</h2>
      {date!==today&&<button className="btn subtle" onClick={()=>pick(today)}>Hoy</button>}
    </div>
    <div className="care-row care-date">
      <button className="icon-button" aria-label="Día anterior" disabled={date<=careLimits.min} onClick={()=>pick(shiftDay(date,-1))}><ChevronLeft size={19}/></button>
      <input className="control" type="date" aria-label="Fecha del diario" value={date} min={careLimits.min} max={today}
        onChange={e=>{if(e.target.validity.valid&&e.target.value)pick(e.target.value)}}/>
      <button className="icon-button" aria-label="Día siguiente" disabled={date>=today} onClick={()=>pick(shiftDay(date,1))}><ChevronRight size={19}/></button>
    </div>
    {date>today?<p>Elige hoy o un día anterior para escribir en tu diario.</p>:<>
      <h3>¿Cómo te sientes?</h3>
      <div className="care-moods" role="group" aria-label="Estado de ánimo">
        {moods.map(value=><button key={value} aria-pressed={value===mood} onClick={()=>set({...draft,mood:mood===value?undefined:value})}>
          <Mood value={value}/>{value}
        </button>)}
      </div>
      <h3>¿Qué notaste?</h3>
      <div className="care-tags" role="group" aria-label="Sensaciones">
        {sensations.map(tag=><button key={tag} aria-pressed={tags.includes(tag)}
          onClick={()=>set({...draft,tags:tags.includes(tag)?tags.filter(t=>t!==tag):[...tags,tag]})}>{tag}</button>)}
      </div>
      <label>Notas del día
        <textarea aria-label="Notas del día" rows={4} maxLength={careLimits.entry} value={note??''} onChange={e=>set({...draft,note:e.target.value})}
          placeholder="¿Qué probaste? ¿Cómo te fue?"/>
      </label>
      {error&&!remove&&<p className="error" role="alert">{error}</p>}
      <div className="actions">
        {current&&<button className="icon-button" aria-label="Eliminar entrada" onClick={()=>ask(true)}><Trash2 size={18}/></button>}
        <button className="btn primary" disabled={!filled||!changed} onClick={()=>commit()}>
          <Check size={17}/>{current?changed?'Guardar cambios':'Entrada guardada':'Guardar entrada'}
        </button>
      </div>
      {remove&&<Dialog title="¿Eliminar entrada?" close={()=>ask(false)}>
        <p>Se eliminará tu registro del {shortDate(date)}.</p>
        {error&&<p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
          <button className="btn danger" onClick={()=>commit(true)}>Eliminar</button>
        </div>
      </Dialog>}
    </>}
  </section>
}

export function CareJournal(props:JournalProps){
  const {care,date}=props
  const [dirty,mark]=useState(false)
  useEffect(()=>props.markDirty?.(dirty),[dirty,props.markDirty])
  const [pending,ask]=useState('')
  const [query,search]=useState('')
  const [count,more]=useState(7)
  function pick(next:string){
    if(next===date)return
    if(dirty)return ask(next)
    props.pick(next)
  }
  const q=normalize(query)
  const days=Object.keys(care.journal).sort().reverse()
  const visible=days.filter(day=>{
    const {mood,note,tags}=care.journal[day]
    return !q||normalize([day,shortDate(day),mood,note,...tags].join(' ')).includes(q)
  })
  return <div className="care-journal">
    <DailyEntry key={date} {...props} mark={mark} pick={pick}/>
    <section className="panel care-history">
      <h2><NotebookPen size={21}/>Historial</h2>
      {days.length?<><div className="control">
        <Search size={17}/>
        <input type="search" aria-label="Buscar en el diario" placeholder="Buscar en el diario" value={query}
          onChange={e=>{search(e.target.value);more(7)}}/>
      </div>
      {!visible.length&&<p>No hay entradas con esa búsqueda.</p>}
      {visible.slice(0,count).map(day=>{
        const {mood,note,tags}=care.journal[day]
        return <button key={day} className="care-row" aria-current={date===day?'date':undefined}
          onClick={()=>{pick(day);window.scrollTo({top:0})}}>
          <Mood value={mood}/>
          <span><strong>{shortDate(day)}</strong>
            <small>{[mood,...tags,note].filter(Boolean).join(' · ')}</small>
          </span>
          <ChevronRight size={17}/>
        </button>
      })}
      {count<visible.length&&<button className="text-button" onClick={()=>more(count+7)}>Ver más entradas</button>}</>:
        <p>Cuando guardes tu primera entrada, podrás volver a ella desde aquí y buscar por fecha, sensaciones o notas.</p>}
    </section>
    {pending&&<Dialog title="Cambios sin guardar" close={()=>ask('')}>
      <p>Si cambias de día se perderán los cambios de esta entrada.</p>
      <div className="actions">
        <button className="btn ghost" onClick={()=>ask('')}>Seguir editando</button>
        <button className="btn danger" onClick={()=>{props.pick(pending);ask('')}}>Descartar cambios</button>
      </div>
    </Dialog>}
  </div>
}
