import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Download, Heart, ImageOff, LoaderCircle, Plus, Search, Share2 } from 'lucide-react'
import { Dialog } from '../controls'
import { compareWishes, normalize, selectedWishes, withSelection, type Wishes } from './list'
import '../../app/wish-picker.css'

type Page={file:File,src:string}
type Props={
  data:Wishes,photos:ReadonlyMap<string,string>,errors:ReadonlySet<string>,
  retry:()=>void,close:()=>void,add:()=>void,remember:(data:Wishes)=>void
}

export function Share({data,photos,errors,retry,close,add,remember}:Props){
  const [chosen,select]=useState(()=>new Set(data.items.filter(i=>i.included&&!i.purchased).map(i=>i.id)))
  const [query,search]=useState('')
  const [list,preview]=useState<ReturnType<typeof selectedWishes>>()
  const [title,rename]=useState('Mi wishlist')
  const [prices,show]=useState(false)
  const [pages,display]=useState<Page[]>([])
  const [index,move]=useState(0)
  const [error,fail]=useState('')
  const [message,notify]=useState('')
  useEffect(()=>{
    if(!list)return
    let stop=false
    let result:Page[]=[]
    display([]);move(0);fail('');notify('')
    const id=window.setTimeout(async()=>{
      try{
        const {renderWishlist}=await import('./render')
        if(stop)return
        const blobs=await renderWishlist(prices?list:list.map(i=>({...i,price:''})),title)
        if(stop)return
        result=blobs.map((blob,i)=>({
          file:new File([blob],'mi-wishlist'+(blobs.length>1?'-'+(i+1):'')+'.png',{type:'image/png'}),
          src:URL.createObjectURL(blob)
        }))
        display(result)
      }catch{
        if(!stop)fail('No se pudo crear la imagen. Prueba con menos deseos o revisa las fotos.')
      }
    },240)
    return ()=>{stop=true;clearTimeout(id);result.forEach(page=>URL.revokeObjectURL(page.src))}
  },[list,prices,title])
  if(!list){
    const pending=data.items.filter(item=>!item.purchased).sort(compareWishes)
    const groups=new Map(data.groups.map(group=>[group.id,group]))
    const term=normalize(query)
    const visible=pending.filter(item=>!term||normalize(item.name+' '+groups.get(item.groupId)?.name).includes(term))
    const all=visible.length>0&&visible.every(i=>chosen.has(i.id))
    const missing=pending.filter(i=>chosen.has(i.id)&&i.photoKey&&!i.photo&&!photos.has(i.photoKey))
    const failed=missing.some(i=>errors.has(i.photoKey!))
    function toggle(ids:string[],include:boolean){
      select(prev=>{
        const next=new Set(prev)
        for(const id of ids)if(include)next.add(id);else next.delete(id)
        return next
      })
    }
    function generate(){
      const next=withSelection(data,chosen)
      const rows=selectedWishes(next,photos)
      if(!rows.length||missing.length)return
      if(next!==data)remember(next)
      preview(rows)
    }
    return <Dialog key="pick" title="Generar wishlist" close={close}>
      {pending.length===0?<div className="wish-picker-empty">
        <Heart size={32}/>
        <p>{data.items.length?'Ya compraste todos tus deseos. Agrega otro para crear tu wishlist.':'Agrega tu primer deseo con una foto o un nombre para crear tu wishlist.'}</p>
        <button className="btn primary" onClick={add}><Plus size={17}/>Agregar deseo</button>
      </div>:<div className="wish-picker" data-count={pending.length}>
        <p>Marca los productos que quieres incluir en la imagen.</p>
        <div className="wish-picker-tools">
          {pending.length>6?<div className="control"><Search size={16}/><input type="search" aria-label="Buscar en la selección"
            value={query} placeholder="Producto o grupo" onChange={e=>search(e.target.value)}/></div>:
            <strong>{pending.length===1?'1 pendiente':pending.length+' pendientes'}</strong>}
          <button className="text-button" disabled={!visible.length} onClick={()=>toggle(visible.map(i=>i.id),!all)}>
            {all?'Desmarcar':'Marcar'} {term?'resultados':'todos'}
          </button>
        </div>
        <div className="wish-options" role="group" aria-label="Productos pendientes">
          {!visible.length&&<p>Prueba con otro nombre de producto o grupo.</p>}
          {visible.map((item,index)=>{
            const group=groups.get(item.groupId)!
            const label=item.name||'Foto '+(index+1)+' de '+group.name
            const image=item.photo??(item.photoKey?photos.get(item.photoKey):undefined)
            return <label className="wish-option" key={item.id}>
              <input type="checkbox" aria-label={label} checked={chosen.has(item.id)}
                onChange={e=>toggle([item.id],e.target.checked)}/>
              <span className="wish-tick" aria-hidden="true"><Check size={16} strokeWidth={3}/></span>
              <span className="wish-option-img" aria-hidden="true">
                {image?<img src={image} alt=""/>:!item.photoKey?group.icon:errors.has(item.photoKey)?
                  <ImageOff size={24}/>:<LoaderCircle size={19} className="spin"/>}
              </span>
              <span className="wish-caption">
                <b>{item.name||group.name}</b>{item.name&&<small>{group.name}</small>}
              </span>
            </label>
          })}
        </div>
        {!!missing.length&&<div className="wish-notice" role="status">
          {failed?<>No se cargaron algunas fotos seleccionadas.<button className="text-button" onClick={retry}>Reintentar fotos</button></>:
            <><LoaderCircle className="spin" size={16}/>Cargando fotos seleccionadas…</>}
        </div>}
        <div className="wish-picker-actions">
          <strong role="status">{chosen.size===1?'1 seleccionado':chosen.size+' seleccionados'}</strong>
          <button className="btn primary" disabled={!chosen.size||!!missing.length} onClick={generate}>Vista previa<ArrowRight size={17}/></button>
        </div>
      </div>}
    </Dialog>
  }
  const current=pages[index]
  const files=pages.map(p=>p.file)
  async function share(){
    try{await navigator.share({files,title:title.trim()||'Mi wishlist'})}
    catch(e){if(!(e instanceof Error&&e.name==='AbortError'))notify('No se pudo compartir. Puedes descargar la imagen.')}
  }
  return <Dialog key="preview" title="Vista previa" close={close}>
    <div className="wish-share">
      <div className="wish-settings">
        <p><Heart size={15} fill="currentColor"/>{list.length===1?'1 deseo seleccionado':list.length+' deseos seleccionados'}</p>
        <label>Título de la imagen<input className="control" maxLength={50} value={title} placeholder="Mi wishlist" onChange={e=>rename(e.target.value)}/></label>
        <label className="wish-check"><input type="checkbox" checked={prices} onChange={e=>show(e.target.checked)}/>Mostrar precios</label>
        <small>Las notas y los enlaces se quedan en Nido.</small>
        <button className="text-button" onClick={()=>{preview(undefined);display([]);move(0);search('')}}>
          <ArrowLeft size={16}/>Cambiar selección
        </button>
      </div>
      <div className="wish-preview">
        {current?<img src={current.src} alt={'Vista previa de tu wishlist, página '+(index+1)}/>:
          error?<span role="alert" className="wish-error">{error}</span>:<span role="status"><LoaderCircle size={20} className="spin"/> Preparando imagen…</span>}
        {pages.length>1&&<div>
          <button className="icon-button" aria-label="Página anterior" disabled={!index} onClick={()=>move(index-1)}><ChevronLeft size={19}/></button>
          <span>Imagen {index+1} de {pages.length}</span>
          <button className="icon-button" aria-label="Página siguiente" disabled={index===pages.length-1} onClick={()=>move(index+1)}><ChevronRight size={19}/></button>
        </div>}
      </div>
      <div className="wish-delivery">
        {message&&<small role="status">{message}</small>}
        {current&&<a className="btn primary" href={current.src} download={current.file.name}>
          <Download size={17}/>Descargar PNG{pages.length>1?' '+(index+1):''}</a>}
        {current&&navigator.canShare?.({files})&&<button className="btn subtle" onClick={share}>
          <Share2 size={16}/>{pages.length>1?'Compartir todas':'Compartir'}</button>}
      </div>
    </div>
  </Dialog>
}
