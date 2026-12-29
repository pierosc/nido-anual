import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CheckCircle2, Circle, ClipboardPaste, ExternalLink, FolderPlus, ImageDown, ImageOff, LayoutGrid, LoaderCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { BudgetState } from '../useBook'
import { useAccount } from '../Account'
import type { Saved } from '../model'
import { GroupEditor, ProductEditor } from './Editors'
import { Share } from './Share'
import { canSaveWishes, compareWishes, normalize, pendingTotal, priceLabel, readWishes, upsertWish, type Wish, type Wishes, type WishGroup } from './list'
import { Priority } from './Priority'
import { DeleteGroup, TrashDialog } from './TrashDialog'
import { discardItem, fallbackGroup, restore, type Removal, type TrashEntry } from './trash'
import { clipboardPhoto, pastedPhoto } from './PhotoInput'
import { usePhotos } from './usePhotos'
import '../../app/wishes.css'

type Modal={type:'group',group?:WishGroup}|{type:'item',item?:Wish,initial?:Blob}|{type:'image'}|{type:'trash'}|{type:'deleteGroup',group:WishGroup}
const statuses=['Todos','Por comprar','Comprados'] as const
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

type CardProps={item:Wish,group:WishGroup,index:number,edit:()=>void,remove:()=>void,change:(updates:Partial<Wish>)=>void,preview?:string,failed:boolean}
function Product({item,group,index,edit,change,remove,preview,failed}:CardProps){
  const {name,price,purchased,url,note}=item
  const label=name||'foto de '+group.name
  const description=!!(name||note||url||price)
  return <article className={'wish-card'+(purchased?' bought':'')} style={tone(index)}>
    <div className={description?'wish-picture':'wish-picture photo-only'}>
      <button className="wish-open" aria-label={'Ver '+label} onClick={edit}>
        {preview?<img src={preview} alt={label} loading="lazy"/>:
          failed?<ImageOff size={27} aria-label="Foto no disponible"/>:
          item.photoKey?<LoaderCircle className="spin" size={24} aria-label="Cargando foto"/>:
          <span aria-hidden="true">{group.icon}</span>}
      </button>
      <span className="wish-tag" title={purchased?'Comprado':group.name}>{purchased&&<CheckCircle2 size={15}/>}<span>{purchased?'Comprado':group.name}</span></span>
      <div className="wish-card-tools">
        <button className="wish-pencil" aria-label={'Editar '+label} title="Editar deseo" onClick={edit}><Pencil size={15}/></button>
        <button className="wish-delete" aria-label={'Eliminar '+label} title="Mover a la papelera" onClick={remove}><Trash2 size={15}/></button>
      </div>
    </div>
    {description&&<div className="wish-description">
      {(name||url)&&<div>{name&&<h3>{name}</h3>}{url&&<a className="icon-button" href={url} target="_blank" rel="noopener noreferrer"
        aria-label={'Ver tienda de '+label} title="Ver tienda"><ExternalLink size={17}/></a>}</div>}
      {note&&<p>{note}</p>}
      {price>0?<b>{priceLabel(item)}</b>:name&&<small>Sin precio</small>}
    </div>}
    <div className="wish-card-actions">
      {!purchased&&<Priority item={item} onChange={priority=>change({priority})}/>}
      <button aria-pressed={purchased} aria-label={(purchased?'Volver a pendientes ':'Ya compré ')+label} onClick={()=>change({purchased:!purchased})}>
        {purchased?<CheckCircle2 size={17}/>:<Circle size={17}/>}{purchased?'Volver a pendientes':'Ya lo compré'}</button>
    </div>
  </article>
}

type Props={
  book:BudgetState,plans:Saved[],currency:string,trash:TrashEntry[],setTrash:(entries:TrashEntry[])=>void,
  groupId:string,choose:(id:string)=>void
}
export function WishList({book,plans,currency,trash,setTrash,groupId,choose}:Props){
  const data=useMemo(()=>readWishes(book.record.wishes),[book.record.wishes])
  const productData=useMemo(()=>data.groups.length?data:{...data,groups:[fallbackGroup(data)]},[data])
  const {groups,items}=data
  const {signedIn}=useAccount()
  const {photos,errors,retry}=usePhotos(items)
  const preview=(item:Wish)=>item.photo??(item.photoKey?photos.get(item.photoKey):undefined)
  const failed=(item:Wish)=>!!item.photoKey&&!item.photo&&errors.has(item.photoKey)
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
  const [undo,remember]=useState<Wish|TrashEntry>()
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
  const group=groups.find(g=>g.id===groupId)
  const scoped=items.filter(i=>!group||i.groupId===group.id)
  const matches=(i:Wish,f:Filter)=>f==='Todos'||(f==='Comprados'?i.purchased:!i.purchased)
  const results=scoped.filter(i=>matches(i,filter)&&normalize(i.name+' '+(i.note??'')).includes(normalize(query)))
    .sort(compareWishes)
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
      const subject=item.name?'«'+item.name+'»':'El producto'
      notice(subject+(updates.purchased?' está en Comprados. Tu presupuesto sigue igual.':' vuelve a estar pendiente.'))
    }
  }
  function discard({data:next,entry}:Removal){
    const deletedGroup=entry.kind==='group'
    if(!save(next,deletedGroup&&groupId===entry.group.id?entry.destination??'':undefined))return
    setTrash([entry,...trash])
    remember(entry)
    const label=deletedGroup?'Grupo':entry.product.item.name?'«'+entry.product.item.name+'»':'Producto'
    notice(label+' en la papelera hasta que recargues o cierres la pestaña.')
  }
  function removeItem(item:Wish){
    const change=discardItem(data,item,photos)
    if(!change){
      fail('Espera a que se cargue la foto para poder restaurarla. Si falló, reintenta la carga.')
      return
    }
    discard(change)
  }
  function recover(entry:TrashEntry){
    const next=restore(data,entry)
    if(!save(next,entry.group.id))return
    const rest=trash.filter(row=>row!==entry)
    setTrash(rest)
    if(rest.length&&dialog?.type==='trash')open({type:'trash'})
    notice(entry.kind==='group'?'Grupo restaurado.':'Producto restaurado.')
  }
  function emptyTrash(){
    setTrash([]);remember(undefined);notice('');close()
  }
  const add=()=>open({type:'item'})
  return <div className="wishes">
    <div className="intro">
      <div>
        <h1>Lista de deseos</h1>
        <p>Guarda lo que te gusta con una foto o un nombre.</p>
        <small className="wish-paste-tip">Para agregar un deseo, pega una foto con Ctrl + V o ⌘ + V.</small>
      </div>
      <div className="wish-tools">
        <button className="btn outline" onClick={()=>open({type:'image'})}>
          <ImageDown size={18}/>Generar wishlist</button>
        <button className="btn subtle" onClick={paste} disabled={pasting} aria-label="Pegar foto">
          {pasting?<LoaderCircle className="spin" size={17}/>:<ClipboardPaste size={17}/>}Pegar foto</button>
        <button className="btn primary" onClick={add}><Plus size={19}/>Agregar deseo</button>
      </div>
    </div>
    {pasteError&&<div className="wish-notice" role="alert">{pasteError}
      <button className="icon-button" aria-label="Cerrar aviso" onClick={()=>pasteFailed('')}><X size={17}/></button></div>}
    {items.some(failed)&&<div className="wish-notice" role="alert">
      Algunas fotos no se pudieron cargar.
      <button className="text-button" onClick={retry}>Reintentar fotos</button>
    </div>}
    {book.warning&&<p className="wish-error" role="alert">No se pudo guardar en este navegador. Revisa el espacio disponible.</p>}
    <div className="wish-group-title">
      <h2>Grupos</h2>
      {trash.length>0&&<button className="wish-bin-trigger" aria-label="Papelera" onClick={()=>{fail('');open({type:'trash'})}}>
        <Trash2 size={16}/>Papelera <b>{trash.length}</b>
      </button>}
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
          <div className="wish-group-tools">
            <button className="icon-button" title="Editar grupo" aria-label={'Editar grupo '+g.name} onClick={()=>open({type:'group',group:g})}><Pencil size={15}/></button>
            <button className="icon-button wish-delete" title="Eliminar grupo" aria-label={'Eliminar grupo '+g.name} onClick={()=>open({type:'deleteGroup',group:g})}><Trash2 size={15}/></button>
          </div>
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
          {key}</button>)}
      </div>
      {total&&<span className="wish-total">Total estimado por comprar <b>{total}</b></span>}
    </div>}
    {(hint||error&&!dialog)&&<div className="wish-notice" role="status">{error||hint}
      {undo&&hint&&<button className="text-button" onClick={()=>'kind' in undo?recover(undo):save(upsertWish(data,undo))}>Deshacer</button>}
      <button className="icon-button" aria-label="Cerrar aviso" onClick={()=>{notice('');fail('')}}><X size={17}/></button>
    </div>}
    {results.length>0?<div className="wish-list">
      {results.map(item=>{
        const index=groups.findIndex(g=>g.id===item.groupId)
        return <Product key={item.id} {...{item,index}} preview={preview(item)} failed={failed(item)} group={groups[index]} edit={()=>open({type:'item',item})}
          remove={()=>removeItem(item)} change={next=>change(item,next)}/>
      })}
    </div>:<section className="wish-empty panel">
      <Bags/>
      <h3>{query?'No encontramos ese producto':filter==='Comprados'?'Aún no hay compras en esta vista':group?'Empieza tu grupo «'+group.name+'»':'¿Qué te gustaría comprarte?'}</h3>
      <p>{query?'Prueba con otro nombre o borra la búsqueda.':filter==='Comprados'?'Cuando marques «Ya lo compré», verás el producto aquí.':'Un celular, una cafetera o la próxima pieza de tu colección. Puedes guardar la foto y decidir más adelante.'}</p>
      {filter!=='Todos'||query?<button className="btn subtle" onClick={reset}>Ver todos los productos</button>:
        <button className="btn subtle" onClick={add}><Plus size={17}/>{group?'Agregar a este grupo':'Agregar mi primer deseo'}</button>}
    </section>}
    {dialog?.type==='group'&&<GroupEditor {...{data,close,save,error}} group={dialog.group}
      remove={()=>dialog.group&&open({type:'deleteGroup',group:dialog.group})}/>}
    {dialog?.type==='item'&&<ProductEditor {...{close,save,error,groupId,currency,signedIn,photos,errors}} data={productData}
      remove={()=>dialog.item&&removeItem(dialog.item)} item={dialog.item} initial={dialog.initial}/>}
    {dialog?.type==='deleteGroup'&&<DeleteGroup {...{data,close,error,photos,retry}} group={dialog.group} commit={discard}/>}
    {dialog?.type==='trash'&&<TrashDialog entries={trash} close={close} error={error} restore={recover} empty={emptyTrash}/>}
    {dialog?.type==='image'&&<Share {...{data,photos,errors,retry,close,add}} remember={book.saveWishes}/>}
  </div>
}
