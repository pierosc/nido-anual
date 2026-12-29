import { useState } from 'react'
import { CircleAlert, Plus, X, type LucideIcon } from 'lucide-react'
import { focusInvalid } from './controls'
import '../app/guide-groups.css'

export const categoryKey=(str:string)=>str.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')

export function CategoryHeader({name,icon:Icon,tone,label,add}:{
  name:string,icon:LucideIcon,tone:string,label:string,add:()=>void
}){
  return <div className="bill-group-head">
    <span className={'bill-icon '+tone}><Icon size={18}/></span>
    <h3>{name}</h3>
    <button type="button" className="icon-button" title={label} aria-label={label} onClick={add}>
      <Plus size={19}/>
    </button>
  </div>
}

export function NewCategory({groups,add,choices}:{
  groups:{name:string}[],add:(category:string)=>void,choices:string[]
}) {
  const [value,setValue]=useState<string|null>(null)
  const [error,setError]=useState('')
  const has=(name:string)=>groups.some(g=>categoryKey(g.name)===categoryKey(name))
  const presets=choices.filter(name=>!has(name))
  function create(name:string){
    const category=name.trim().replace(/\s+/g,' ')
    if(!category||has(category)){
      setError(!category?'Escribe una categoría.':'Esta categoría ya existe. Usa el botón + de ese grupo.')
      focusInvalid('new-bill-category')
      return
    }
    add(category)
    setValue(null)
    setError('')
  }
  if(value===null)return <button type="button" className="btn subtle add-bill-category" onClick={()=>setValue('')}>
    <Plus size={17}/>Agregar categoría
  </button>
  return <div className="new-bill-category">
    <div>
      <label htmlFor="new-bill-category">Nombre de la categoría</label>
      <button type="button" className="icon-button" aria-label="Cancelar categoría"
        onClick={()=>{setError('');setValue(null)}}><X size={18}/></button>
    </div>
    <div className="bill-new-input">
      <input id="new-bill-category" className="control" placeholder="Ej. Familia" autoFocus autoComplete="off"
        maxLength={40} value={value} aria-invalid={!!error} aria-describedby={error?'bill-category-error':undefined}
        onChange={e=>{setError('');setValue(e.target.value)}}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();create(value)}}}/>
      <button className="btn primary" type="button" onClick={()=>create(value)}>Crear categoría</button>
    </div>
    {error&&<small className="bill-error" role="alert" id="bill-category-error"><CircleAlert size={15}/>{error}</small>}
    {presets.length>0&&<div className="bill-presets">
      {presets.map(name=><button type="button" key={name} onClick={()=>create(name)}>
        <Plus size={14}/>{name}
      </button>)}
    </div>}
    <small>La categoría se guarda junto con su primer gasto.</small>
  </div>
}
