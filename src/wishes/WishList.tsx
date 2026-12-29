import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CheckCircle2, Circle, ClipboardPaste, ExternalLink, FolderPlus, Heart, ImageDown, ImageOff, LayoutGrid, LoaderCircle, Pencil, Plus, Search, X } from 'lucide-react'
import type { BudgetState } from '../useBook'
import { useAccount } from '../Account'
import type { Saved } from '../model'
import { GroupEditor, ProductEditor } from './Editors'
import { Share } from './Share'
import { canSaveWishes, normalize, pendingTotal, priceLabel, readWishes, selectedWishes, upsertWish, type Wish, type Wishes, type WishGroup } from './list'
import { clipboardPhoto, pastedPhoto } from './PhotoInput'
import { usePhotos } from './usePhotos'
import '../../app/wishes.css'

type Modal={type:'group',group?:WishGroup}|{type:'item',item?:Wish,initial?:Blob}|{type:'image',list:ReturnType<typeof selectedWishes>}
const statuses=['Todos','Por comprar','Wishlist','Comprados'] as const
type Filter=typeof statuses[number]
const colors=['#fff0d9','#e2ebff','#d9f5f0','#ffe7ee','#f0e7ff','#e5f4d9']
const tone=(n:number)=>({'--wish-color':colors[n%colors.length]} as CSSProperties)

function Bags(){
  return <svg viewBox="0 0 220 145" className="wish-bags" aria-hidden="true">
    <ellipse cx="110" cy="129" rx="89" ry="8" fill="#e0eafa"/>
    <g transform="rotate(-9 79 91)">
      <path d="M49 63V44a20 20 0 0 1 40 0v19" fill="none" stroke="#2645bf" strokeWidth="6"/>
      <path fill="#345be4" d="M28 47h86l5 79H22Z"/>
      <path fill="#618cff" d="M28 47h69l3 79H22Z"/>
      <path d="M45 59v6a17 17 0 1 0 34 0v-6" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round"/>
      <path fill="#fff" d="M62 115c-26-15-12-31 0-19 12-12 26 4 0 19Z"/>
    </g>
    <g transform="rotate(7 140 90)">
      <rect x="101" y="75" width="79" height="51" rx="5" fill="#ffb655"/>
      <path d="M143 68c-8-33-44-24-29-7 5 5 19 8 29 7 7-34 44-24 28-7-7 6-17 7-28 7Z" fill="none" stroke="#fb7882" strokeWidth="7"/>
      <rect x="95" y="67" width="91" height="17" rx="4" fill="#ffd574"/>
      <path d="M132 67h17v59h-17z" fill="#f67180"/>
    </g>
    <path d="m149 9 4 12 12 4-12 4-4 12-4-12-12-4 12-4zm44 34 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#ffac41"/>
    <path d="M28 31C0 21 20 4 25 17c4-16 21-4 3 14Z" fill="#f77b99"/>
  </svg>
}

type CardProps={item:Wish,group:WishGroup,index:number,edit:()=>void,change:(updates:Partial<Wish>)=>void,preview?:string,failed:boolean}
function Product({item,group,index,edit,change,preview,failed}:CardProps){
  const {name,price,included,purchased,url,note}=item
  return <article className={'wish-card'+(purchased?' bought':'')} style={tone(index)}>
    <div className="wish-picture">
      <button className="wish-open" aria-label={'Ver '+name} onClick={edit}>
        {preview?<img src={preview} alt={name} loading="lazy"/>:
          failed?<ImageOff size={27} aria-label="Foto no disponible"/>:
          item.photoKey?<LoaderCircle className="spin" size={24} aria-label="Cargando foto"/>:
          <span aria-hidden="true">{group.icon}</span>}
      </button>
      <span className="wish-tag">{purchased?<><CheckCircle2 size={15}/>Comprado</>:group.name}</span>
      <button className="wish-pencil" aria-label={'Editar '+name} onClick={edit}><Pencil size={16}/></button>
    </div>
    <div className="wish-description">
      <div><h3>{name}</h3>{url&&<a className="icon-button" href={url} target="_blank" rel="noopener noreferrer"
        aria-label={'Ver tienda de '+name} title="Ver tienda"><ExternalLink size={17}/></a>}</div>
      {note&&<p>{note}</p>}
      {price>0?<b>{priceLabel(item)}</b>:<small>Sin precio</small>}
    </div>
    <div className="wish-card-actions">
      {!purchased&&<button aria-pressed={included} aria-label={'Incluir en mi wishlist '+name} onClick={()=>change({included:!included})}>
        <Heart size={17} fill={included?'currentColor':'none'}/>{included?'En wishlist':'Wishlist'}</button>}
      <button aria-pressed={purchased} aria-label={'Ya compré '+name} onClick={()=>change({purchased:!purchased})}>
        {purchased?<CheckCircle2 size={17}/>:<Circle size={17}/>}{purchased?'Volver a pendientes':'Ya lo compré'}</button>
    </div>
  </article>
}

export function WishList({book,plans,currency}:{book:BudgetState,plans:Saved[],currency:string}){
  const data=useMemo(()=>readWishes(book.record.wishes),[book.record.wishes])
  const {groups,items}=data
  const {signedIn}=useAccount()
  const {photos,errors,retry}=usePhotos(items)
  const preview=(item:Wish)=>item.photo??(item.photoKey?photos.get(item.photoKey):undefined)
  const failed=(item:Wish)=>!!item.photoKey&&!item.photo&&errors.has(item.photoKey)
  const missing=items.filter(i=>i.included&&!i.purchased&&i.photoKey&&!preview(i))
  const [groupId,choose]=useState('')
  const strip=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const row=strip.current
    const picked=row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if(!picked||!row||row.scrollWidth<=row.clientWidth)return
    const delta=picked.getBoundingClientRect().left-row.getBoundingClientRect().left
    if(delta<0||delta+picked.offsetWidth>row.clientWidth)
      row.scrollBy({left:delta-3,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  },[groupId])
  const [filter,show]=useState<Filter>('Todos')
  const [query,search]=useState('')
  const [dialog,open]=useState<Modal>()
  const [pasting,reading]=useState(false)
  const [pasteError,pasteFailed]=useState('')
  const [error,fail]=useState('')
  const [hint,notice]=useState('')
  const [undo,remember]=useState<Wish>()
  useEffect(()=>{
    if(dialog)return
    function paste(event:ClipboardEvent){
      if(event.defaultPrevented||document.querySelector('dialog[open]'))return
      const initial=pastedPhoto(event,pasteFailed)
      if(initial){
        pasteFailed('')
        open({type:'item',initial})
      }
    }
    document.addEventListener('paste',paste)
    return ()=>document.removeEventListener('paste',paste)
  },[dialog])
  async function paste(){
    reading(true)
    pasteFailed('')
    try{
      const initial=await clipboardPhoto()
      if(!document.querySelector('dialog[open]'))open({type:'item',initial})
    }catch(e){
      pasteFailed(e instanceof Error?e.message:'No se pudo pegar la foto.')
    }finally{reading(false)}
  }
  const count=items.filter(i=>i.included&&!i.purchased).length
  const group=groups.find(g=>g.id===groupId)
  const scoped=items.filter(i=>!group||i.groupId===group.id)
  const matches=(i:Wish,f:Filter)=>f==='Todos'||(f==='Comprados'?i.purchased:f==='Por comprar'?!i.purchased:i.included)
  const results=scoped.filter(i=>matches(i,filter)&&normalize(i.name+' '+(i.note??'')).includes(normalize(query)))
    .sort((a,b)=>Number(a.purchased)-Number(b.purchased))
  const total=pendingTotal(results)
  function reset(){search('');show('Todos')}
  function select(id:string){choose(id);reset();notice('');remember(undefined)}
  function close(){open(undefined);fail('');pasteFailed('')}
  function save(next:Wishes,goTo?:string){
    if(!canSaveWishes(next,data,book.record,plans,signedIn)){
      fail(signedIn?'Tu cuenta está cerca del límite. Acorta las notas o elimina deseos que ya no necesites.':
        'No hay espacio suficiente. Prueba a guardar el producto sin foto o quita una foto anterior.')
      return false
    }
    book.saveWishes(next)
    if(goTo!==undefined)select(goTo)
    if(dialog?.type==='item'&&next.items.length>=data.items.length)reset()
    close();notice('');remember(undefined)
    return true
  }
  function change(item:Wish,updates:Partial<Wish>){
    if(!save(upsertWish(data,{...item,...updates})))return
    if(updates.purchased!==undefined){
      remember(item)
      notice(updates.purchased?'«'+item.name+'» está en Comprados. Tu presupuesto sigue igual.':'«'+item.name+'» vuelve a estar pendiente.')
    }
  }
  function image(){
    if(missing.length)return
    if(count)return open({type:'image',list:selectedWishes(data,photos)})
    select('')
    notice('Marca el corazón de los productos que quieras incluir y pulsa «Crear imagen».')
  }
  const add=()=>open({type:'item'})
  return <div className="wishes">
    <div className="intro">
      <div>
        <h1>Lista de deseos</h1>
        <p>Marca con un corazón lo que va en tu wishlist.</p>
        <small className="wish-paste-tip">Para agregar un deseo, pega una foto con Ctrl + V o ⌘ + V.</small>
      </div>
      <div className="wish-tools">
        {items.length>0&&<button className="btn outline" aria-label="Crear imagen" disabled={missing.length>0} onClick={image}>
          <ImageDown size={18}/>Crear imagen{count>0&&<span>{count}</span>}</button>}
        <button className="btn subtle" onClick={paste} disabled={pasting} aria-label="Pegar foto">
          {pasting?<LoaderCircle className="spin" size={17}/>:<ClipboardPaste size={17}/>}Pegar foto</button>
        <button className="btn primary" onClick={add}><Plus size={19}/>Agregar deseo</button>
      </div>
    </div>
    {pasteError&&<div className="wish-notice" role="alert">{pasteError}
      <button className="icon-button" aria-label="Cerrar aviso" onClick={()=>pasteFailed('')}><X size={17}/></button></div>}
    {items.some(failed)?<div className="wish-notice" role="alert">
      {missing.some(failed)?'No se cargaron todas las fotos de tu wishlist. Reintenta antes de crear la imagen.':'Algunas fotos no se pudieron cargar.'}
      <button className="text-button" onClick={retry}>Reintentar fotos</button>
    </div>:missing.length>0&&<div className="wish-notice" role="status">
      <LoaderCircle className="spin" size={17}/>Cargando las fotos de tu wishlist…
    </div>}
    {book.warning&&<p className="wish-error" role="alert">No se pudo guardar en este navegador. Revisa el espacio disponible.</p>}
    <div className="wish-group-title">
      <h2>Grupos</h2>
      <button className="text-button" onClick={()=>open({type:'group'})}><FolderPlus size={18}/>Nuevo grupo</button>
    </div>
    <div className="wish-groups" ref={strip} role="group" aria-label="Grupos de deseos">
      <button className="wish-group first" aria-pressed={!group} onClick={()=>select('')}>
        <span className="wish-icon"><LayoutGrid size={23}/></span>
        <span>Todos los grupos<small>{items.length===1?'1 producto':items.length+' productos'}</small></span>
      </button>
      {groups.map((g,n)=>{
        const quantity=items.filter(i=>g.id===i.groupId).length
        return <div className="wish-group" key={g.id} style={tone(n)}>
          <button className="wish-pick" aria-pressed={groupId===g.id} aria-label={'Ver grupo '+g.name} onClick={()=>select(g.id)}>
            <span className="wish-icon" aria-hidden="true">{g.icon}</span>
            <span>{g.name}<small>{quantity===1?'1 producto':quantity+' productos'}</small></span>
          </button>
          <button className="icon-button" title="Editar grupo" aria-label={'Editar grupo '+g.name} onClick={()=>open({type:'group',group:g})}><Pencil size={15}/></button>
        </div>
      })}
    </div>
    <div className="wish-toolbar">
      <h2>{group?.name||'Mis deseos'}{items.length>0&&<span>{results.length}</span>}</h2>
      {items.length>0&&<div className="wish-search control"><Search size={17}/><input type="search" aria-label="Buscar deseos"
        placeholder="Buscar deseos" value={query} onChange={e=>search(e.target.value)}/></div>}
    </div>
    {!!items.length&&<div className="wish-filters">
      <div className="wish-states" role="group" aria-label="Estado de los deseos">
        {statuses.map(key=><button key={key} aria-pressed={filter===key} onClick={()=>{show(key);notice('')}}>
          {key==='Wishlist'&&<Heart size={14}/>}{key}</button>)}
      </div>
      {total&&<span className="wish-total">Total estimado por comprar <b>{total}</b></span>}
    </div>}
    {(hint||error&&!dialog)&&<div className="wish-notice" role="status">{error||hint}
      {undo&&hint&&<button className="text-button" onClick={()=>save(upsertWish(data,undo))}>Deshacer</button>}
      <button className="icon-button" aria-label="Cerrar aviso" onClick={()=>{notice('');fail('')}}><X size={17}/></button>
    </div>}
    {results.length>0?<div className="wish-list">
      {results.map(item=>{
        const index=groups.findIndex(g=>g.id===item.groupId)
        return <Product key={item.id} {...{item,index}} preview={preview(item)} failed={failed(item)} group={groups[index]} edit={()=>open({type:'item',item})}
          change={next=>change(item,next)}/>
      })}
    </div>:<section className="wish-empty panel">
      <Bags/>
      <h3>{query?'No encontramos ese producto':filter==='Comprados'?'Aún no hay compras en esta vista':filter==='Wishlist'?'Elige qué va en tu wishlist':group?'Empieza tu grupo «'+group.name+'»':'¿Qué te gustaría comprarte?'}</h3>
      <p>{query?'Prueba con otro nombre o borra la búsqueda.':filter==='Comprados'?'Cuando marques «Ya lo compré», verás el producto aquí.':filter==='Wishlist'?'Marca el corazón de un deseo para incluirlo en la imagen.':'Un celular, una cafetera o la próxima pieza de tu colección. Puedes guardar la foto y decidir más adelante.'}</p>
      {filter!=='Todos'||query?<button className="btn subtle" onClick={reset}>Ver todos los productos</button>:
        <button className="btn subtle" onClick={add}><Plus size={17}/>{group?'Agregar a este grupo':'Agregar mi primer deseo'}</button>}
    </section>}
    {dialog?.type==='group'&&<GroupEditor {...{data,close,save,error}} group={dialog.group}/>}
    {dialog?.type==='item'&&<ProductEditor {...{data,close,save,error,groupId,currency,signedIn,photos,errors}}
      item={dialog.item} initial={dialog.initial}/>}
    {dialog?.type==='image'&&<Share list={dialog.list} close={close}/>}
  </div>
}
