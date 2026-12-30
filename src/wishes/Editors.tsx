import { useState, type FormEvent } from 'react'
import { Check, Link2, Plus, Trash2 } from 'lucide-react'
import { Amount, Choice, Dialog } from '../controls'
import { currencyOptions, symbol } from '../model'
import { icons, newWish, normalize, productLink, upsertWish, type Wish, type WishGroup, type Wishes } from './list'
import { PhotoInput } from './PhotoInput'
import { Priority } from './Priority'

type Props={data:Wishes,close:()=>void,save:(data:Wishes,groupId?:string)=>boolean,error:string,remove:()=>void}
const blank=():WishGroup=>({name:'',icon:'🎁',id:crypto.randomUUID()})
function groupError(groups:WishGroup[],group:WishGroup){
  const key=normalize(group.name)
  return !key?'Escribe un nombre para el grupo.':groups.some(g=>g.id!==group.id&&normalize(g.name)===key)?'Ya tienes un grupo con ese nombre.':''
}

function GroupFields({value,change}:{value:WishGroup,change:(g:WishGroup)=>void}){
  return <>
    <label>Nombre del grupo<input autoFocus className="control" required maxLength={32} placeholder="Ej. Videojuegos" value={value.name}
      onChange={e=>change({...value,name:e.target.value})}/></label>
    <div className="wish-icons" role="group" aria-label="Ícono del grupo">
      {icons.map(icon=><button type="button" key={icon} aria-pressed={icon===value.icon}
        onClick={()=>change({...value,icon})}>{icon}</button>)}
    </div>
  </>
}

export function GroupEditor({data,group,close,save,error,remove}:Props&{group?:WishGroup}){
  const [draft,update]=useState(group??blank)
  const [message,fail]=useState('')
  function submit(e:FormEvent){
    e.preventDefault()
    const reason=groupError(data.groups,draft)
    if(reason)return fail(reason)
    const next={...draft,name:draft.name.trim()}
    const groups=group?data.groups.map(g=>g.id===group.id?next:g):[...data.groups,next]
    save({...data,groups},group?undefined:next.id)
  }
  return <Dialog title={group?'Editar grupo':'Nuevo grupo'} close={close}>
    <form className="wish-form" onSubmit={submit}>
      <GroupFields value={draft} change={v=>{update(v);fail('')}}/>
      {(message||error)&&<small className="wish-error" role="alert">{message||error}</small>}
      <div className="actions">
        {group&&<button type="button" className="icon-button wish-trash" aria-label="Eliminar grupo" title="Eliminar grupo" onClick={remove}><Trash2 size={18}/></button>}
        <button type="button" className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary">{group?'Guardar cambios':'Crear grupo'}</button>
      </div>
    </form>
  </Dialog>
}

type ProductProps=Props&{
  item?:Wish,groupId:string,currency:string,signedIn:boolean,initial?:Blob,
  photos:ReadonlyMap<string,string>,errors:ReadonlySet<string>
}
export function ProductEditor({data,item,groupId,currency,close,save,error,signedIn,initial,photos,errors,remove}:ProductProps){
  const [draft,update]=useState<Wish>(()=>item??newWish(data,groupId,currency))
  const [group,newGroup]=useState<WishGroup>()
  const [message,fail]=useState('')
  const [busy,wait]=useState(!!initial)
  const preview=draft.photo??(draft.photoKey?photos.get(draft.photoKey):undefined)
  const remote=!preview&&draft.photoKey?(errors.has(draft.photoKey)?'error':'loading'):undefined
  function patch(changes:Partial<Wish>){update(prev=>({...prev,...changes}));fail('')}
  function submit(e:FormEvent){
    e.preventDefault()
    if(busy)return
    if(!draft.name.trim()&&!draft.photo&&!draft.photoKey)return fail('Agrega una foto o escribe el nombre del producto.')
    if(group){
      const reason=groupError(data.groups,group)
      if(reason)return fail(reason)
    }
    const url=productLink(draft.url)
    if(draft.url?.trim()&&!url)return fail('Revisa el enlace de la tienda. Puedes dejarlo vacío.')
    const row={...draft,groupId:group?.id||draft.groupId,note:draft.note?.trim()||undefined,url:url||undefined}
    const next=group?{...data,groups:[...data.groups,{...group,name:group.name.trim()}]}:data
    save(upsertWish(next,row),groupId||group?row.groupId:undefined)
  }
  return <Dialog title={item?'Editar deseo':'Agregar deseo'} close={close}>
    <form className="wish-form wish-product" onSubmit={submit}>
      <PhotoInput value={preview} remote={remote} initial={initial} signedIn={signedIn}
        onChange={photo=>patch({photo,photoKey:undefined})} onBusy={wait}/>
      <label>Nombre del producto <span id="wish-name-hint">Opcional con foto</span>
        <input autoFocus={!initial} aria-label="Nombre del producto" aria-describedby="wish-name-hint"
        className="control" maxLength={72} placeholder="Ej. Zapatillas para correr"
        value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div className="wish-group-priority">
        <div>
          <div className="wish-label"><label>Grupo</label>
            <button type="button" className="text-button" onClick={()=>{newGroup(group?undefined:blank());fail('')}}>
              {!group&&<Plus size={15}/>}{group?'Usar grupo existente':'Nuevo grupo'}</button>
          </div>
          {group?<div className="wish-inline"><GroupFields value={group} change={v=>{newGroup(v);fail('')}}/></div>:
            <Choice label="Grupo del producto" className="control" value={draft.groupId}
              options={data.groups.map(g=>[g.id,g.icon+' '+g.name])} onSelect={groupId=>patch({groupId})}/>}
        </div>
        <div className="wish-priority-field">
          <div>Prioridad <small>{['','Baja','Media','Alta'][draft.priority??0]}</small></div>
          <Priority item={draft} onChange={priority=>patch({priority})}/>
        </div>
      </div>
      <div className="wish-cost">
        <div><label htmlFor="wish-price">Precio estimado <span>Opcional</span></label>
          <Amount id="wish-price" label="Precio estimado" prefix={symbol(draft.currency)} value={draft.price} limit={999999999}
            onValue={price=>patch({price})}/></div>
        <div><label>Moneda</label><Choice label="Moneda del producto" className="control" value={draft.currency}
          options={currencyOptions} onSelect={currency=>patch({currency})}>{draft.currency}</Choice></div>
      </div>
      <label>Enlace de la tienda <span>Opcional</span>
        <div className="control"><Link2 size={18}/><input inputMode="url" maxLength={2048} placeholder="https://…" value={draft.url??''} onChange={e=>patch({url:e.target.value})}/></div>
      </label>
      <label>Notas <span>Opcional</span>
        <input className="control" placeholder="Talla, color, modelo…" maxLength={180} value={draft.note??''} onChange={e=>patch({note:e.target.value})}/>
      </label>
      {(message||error)&&<small className="wish-error" role="alert">{message||error}</small>}
      <div className="actions">
        {item&&<button type="button" className="icon-button wish-trash" onClick={remove} title="Eliminar deseo" aria-label="Eliminar deseo"><Trash2 size={18}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={busy}><Check size={17}/>{item?'Guardar cambios':'Guardar deseo'}</button>
      </div>
    </form>
  </Dialog>
}
