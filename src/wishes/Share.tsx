import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Heart, LoaderCircle, Share2 } from 'lucide-react'
import { Dialog } from '../controls'
import {selectedWishes,type Wishes} from './list'

type Page={file:File,src:string}
export function Share({data,close}:{data:Wishes,close:()=>void}){
  const [title,rename]=useState('Mi wishlist')
  const [prices,show]=useState(false)
  const [pages,display]=useState<Page[]>([])
  const [index,move]=useState(0)
  const [error,fail]=useState('')
  const [message,notify]=useState('')
  const list=useMemo(()=>selectedWishes(data),[data])
  useEffect(()=>{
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
  const current=pages[index]
  const files=pages.map(p=>p.file)
  async function share(){
    try{await navigator.share({files,title:title.trim()||'Mi wishlist'})}
    catch(e){if(!(e instanceof Error&&e.name==='AbortError'))notify('No se pudo compartir. Puedes descargar la imagen.')}
  }
  return <Dialog title="Imagen de mi wishlist" close={close}>
    <div className="wish-share">
      <div className="wish-settings">
        <p><Heart size={15} fill="currentColor"/>{list.length===1?'1 deseo seleccionado':list.length+' deseos seleccionados'}</p>
        <label>Título de la imagen<input className="control" maxLength={50} value={title} placeholder="Mi wishlist" onChange={e=>rename(e.target.value)}/></label>
        <label className="wish-check"><input type="checkbox" checked={prices} onChange={e=>show(e.target.checked)}/>Mostrar precios</label>
        <small>Las notas y los enlaces se quedan en Nido. Para cambiar la selección, vuelve a tu lista y marca los corazones.</small>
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
