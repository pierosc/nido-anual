import { useState, type FormEvent } from 'react'
import { Check, Heart, Link2, Plus, Trash2 } from 'lucide-react'
import { Amount, Choice, Dialog } from '../controls'
import { currencyList, symbol } from '../model'
import { icons, normalize, productLink, removeGroup, upsertWish, type Wish, type WishGroup, type Wishes } from './list'
import { PhotoInput } from './PhotoInput'

type Props={data:Wishes,close:()=>void,save:(data:Wishes,groupId?:string)=>boolean,error:string}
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

export function GroupEditor({data,group,close,save,error}:Props&{group?:WishGroup}){
  const [draft,update]=useState(group??blank)
  const [removing,ask]=useState(false)
  const [message,fail]=useState('')
  const options=data.groups.filter(g=>g.id!==draft.id)
  const [move,to]=useState(options[0]?.id??'')
  const count=data.items.filter(i=>i.groupId===draft.id).length
  function submit(e:FormEvent){
    e.preventDefault()
    const reason=groupError(data.groups,draft)
    if(reason)return fail(reason)
    const next={...draft,name:draft.name.trim()}
    const groups=group?data.groups.map(g=>g.id===group.id?next:g):[...data.groups,next]
    save({...data,groups},group?undefined:next.id)
  }
  if(removing&&group)return <Dialog title="Eliminar grupo" close={close}>
    <p>Se eliminará el grupo «{group.name}».</p>
    {count>0&&<div className="wish-move"><label>Trasladar {count===1?'el producto':'los '+count+' productos'} a</label>
      <Choice label="Grupo de destino" className="control" value={move} onSelect={to} options={options.map(g=>[g.id,g.icon+' '+g.name])}/></div>}
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={()=>save(removeGroup(data,group.id,move),count?move:'')}>Eliminar grupo</button>
    </div>
  </Dialog>
  return <Dialog title={group?'Editar grupo':'Nuevo grupo'} close={close}>
    <form className="wish-form" onSubmit={submit}>
      <GroupFields value={draft} change={v=>{update(v);fail('')}}/>
      {(message||error)&&<small className="wish-error" role="alert">{message||error}</small>}
      <div className="actions">
        {group&&options.length>0&&<button type="button" className="icon-button wish-trash" aria-label="Eliminar grupo" title="Eliminar grupo" onClick={()=>ask(true)}><Trash2 size={18}/></button>}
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
export function ProductEditor({data,item,groupId,currency,close,save,error,signedIn,initial,photos,errors}:ProductProps){
  const [draft,update]=useState<Wish>(()=>item??{
    id:crypto.randomUUID(),groupId:groupId||data.groups[0].id,name:'',price:0,currency,included:false,purchased:false
  })
  const [group,newGroup]=useState<WishGroup>()
  const [message,fail]=useState('')
  const [removing,ask]=useState(false)
  const [busy,wait]=useState(!!initial)
  const preview=draft.photo??(draft.photoKey?photos.get(draft.photoKey):undefined)
  const remote=!preview&&draft.photoKey?(errors.has(draft.photoKey)?'error':'loading'):undefined
  function patch(changes:Partial<Wish>){update(prev=>({...prev,...changes}));fail('')}
  function submit(e:FormEvent){
    e.preventDefault()
    if(busy)return
    if(!draft.name.trim())return fail('Escribe el nombre del producto.')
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
  if(removing&&item)return <Dialog title="Eliminar deseo" close={close}>
    <p>Se quitará «{item.name}» de tu lista de deseos. No se puede deshacer.</p>
    <div className="actions"><button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
      <button className="btn danger" onClick={()=>save({...data,items:data.items.filter(i=>i.id!==item.id)})}>Eliminar deseo</button>
    </div>
  </Dialog>
  return <Dialog title={item?'Editar deseo':'Agregar deseo'} close={close}>
    <form className="wish-form wish-product" onSubmit={submit}>
      <label>Nombre del producto<input autoFocus className="control" required maxLength={72} placeholder="Ej. Zapatillas para correr"
        value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div>
        <div className="wish-label"><label>Grupo</label>
          <button type="button" className="text-button" onClick={()=>{newGroup(group?undefined:blank());fail('')}}>
            {!group&&<Plus size={15}/>}{group?'Usar grupo existente':'Nuevo grupo'}</button>
        </div>
        {group?<div className="wish-inline"><GroupFields value={group} change={v=>{newGroup(v);fail('')}}/></div>:
          <Choice label="Grupo del producto" className="control" value={draft.groupId}
            options={data.groups.map(g=>[g.id,g.icon+' '+g.name])} onSelect={groupId=>patch({groupId})}/>}
      </div>
      <div className="wish-cost">
        <div><label htmlFor="wish-price">Precio estimado <span>Opcional</span></label>
          <Amount id="wish-price" label="Precio estimado" prefix={symbol(draft.currency)} value={draft.price} limit={999999999}
            onValue={price=>patch({price})}/></div>
        <div><label>Moneda</label><Choice label="Moneda del producto" className="control" value={draft.currency}
          options={currencyList.map(c=>[c,c])} onSelect={currency=>patch({currency})}/></div>
      </div>
      <PhotoInput value={preview} remote={remote} initial={initial} signedIn={signedIn}
        onChange={photo=>patch({photo,photoKey:undefined})} onBusy={wait}/>
      <label>Enlace de la tienda <span>Opcional</span>
        <div className="control"><Link2 size={18}/><input inputMode="url" maxLength={2048} placeholder="https://…" value={draft.url??''} onChange={e=>patch({url:e.target.value})}/></div>
      </label>
      <label>Notas <span>Opcional</span>
        <input className="control" placeholder="Talla, color, modelo…" maxLength={180} value={draft.note??''} onChange={e=>patch({note:e.target.value})}/>
      </label>
      {!draft.purchased&&<label className="wish-check">
        <input type="checkbox" checked={draft.included} onChange={e=>patch({included:e.target.checked})}/>
        <Heart size={17} fill={draft.included?'currentColor':'none'}/>Incluir en mi wishlist
      </label>}
      {(message||error)&&<small className="wish-error" role="alert">{message||error}</small>}
      <div className="actions">
        {item&&<button type="button" className="icon-button wish-trash" onClick={()=>ask(true)} title="Eliminar deseo" aria-label="Eliminar deseo"><Trash2 size={18}/></button>}
        <button className="btn ghost" type="button" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={busy}><Check size={17}/>{item?'Guardar cambios':'Guardar deseo'}</button>
      </div>
    </form>
  </Dialog>
}
