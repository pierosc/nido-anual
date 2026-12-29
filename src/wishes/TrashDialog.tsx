import { useState } from 'react'
import { Folder, RotateCcw, Trash2 } from 'lucide-react'
import { Choice, Dialog } from '../controls'
import { priceLabel, type Wishes, type WishGroup } from './list'
import { discardGroup, fallbackGroup, type Removal, type TrashEntry } from './trash'
import '../../app/wish-trash.css'

const expires='La papelera se vacía al recargar o cerrar la pestaña.'
type Base={close:()=>void,error:string}

export function TrashDialog({entries,close,restore,empty,error}:Base&{
  entries:TrashEntry[],restore:(entry:TrashEntry)=>void,empty:()=>void
}){
  const [confirm,ask]=useState(false)
  if(confirm)return <Dialog title="Vaciar papelera" close={close}>
    <p>Perderás la opción de restaurar los productos y grupos de la papelera.</p>
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={empty}>Vaciar papelera</button>
    </div>
  </Dialog>
  return <Dialog title="Papelera" close={close}>
    <div className="wish-bin">
      <p>{expires}</p>
      <ul>
        {entries.map((entry,index)=>{
          const group=entry.group
          const item=entry.kind==='item'?entry.product.item:undefined
          const name=item?item.name||'Foto de '+group.name:group.name
          const detail=entry.kind==='group'?entry.products.length?
            'Grupo con '+entry.products.length+(entry.products.length===1?' producto':' productos'):
            entry.moved.length?'Grupo · productos trasladados':'Grupo':
            [group.name,priceLabel(entry.product.item)].filter(Boolean).join(' · ')
          return <li key={index}>
            <span className="wish-bin-photo">{item?.photo?<img src={item.photo} alt=""/>:item?group.icon:<Folder size={22}/>}</span>
            <div><b>{name}</b><small>{detail}</small></div>
            <button className="text-button" title={'Restaurar '+name} onClick={()=>restore(entry)}>
              <RotateCcw size={15}/>Restaurar
            </button>
          </li>
        })}
      </ul>
      {error&&<small className="wish-error" role="alert">{error}</small>}
      <button className="text-button wish-empty-bin" onClick={()=>ask(true)}><Trash2 size={16}/>Vaciar papelera</button>
    </div>
  </Dialog>
}

export function DeleteGroup({group,data,photos,commit,close,error,retry}:Base&{
  group:WishGroup,data:Wishes,photos:ReadonlyMap<string,string>,commit:(change:Removal)=>void,retry:()=>void
}){
  const [options]=useState(()=>{
    const others=data.groups.filter(g=>g.id!==group.id)
    return others.length?others:[fallbackGroup(data)]
  })
  const [target,move]=useState(options[0].id)
  const [discard,include]=useState(false)
  const items=data.items.filter(item=>item.groupId===group.id)
  const waiting=discard&&items.some(i=>i.photoKey&&!i.photo&&!photos.has(i.photoKey))
  function remove(){
    const destination=items.length&&!discard?options.find(o=>o.id===target):undefined
    const change=discardGroup(data,group,photos,destination)
    if(change)commit(change)
  }
  return <Dialog title="Eliminar grupo" close={close}>
    <div className="wish-remove-group">
      <p>«{group.name}» se moverá a la papelera. {expires}</p>
      {!!items.length&&<fieldset>
        <legend>{items.length===1?'¿Qué hacemos con el producto?':'¿Qué hacemos con los '+items.length+' productos?'}</legend>
        <label><input type="radio" name="group-action" checked={!discard} onChange={()=>include(false)}/>Conservar en otro grupo</label>
        {!discard&&<Choice label="Grupo de destino" className="control" value={target} onSelect={move}
          options={options.map(o=>[o.id,o.icon+' '+o.name])}/>}
        <label><input type="radio" name="group-action" checked={discard} onChange={()=>include(true)}/>Enviar también a la papelera</label>
      </fieldset>}
      {waiting&&<p role="status">Espera a que se carguen las fotos para poder restaurarlas. <button className="text-button" onClick={retry}>Reintentar fotos</button></p>}
      {error&&<small className="wish-error" role="alert">{error}</small>}
    </div>
    <div className="actions">
      <button className="btn ghost" onClick={close}>Cancelar</button>
      <button className="btn danger" disabled={waiting} onClick={remove}>Eliminar grupo</button>
    </div>
  </Dialog>
}
