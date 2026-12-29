import { Star } from 'lucide-react'
import type { Wish } from './list'
import '../../app/wish-priority.css'

const levels=['Prioridad baja','Prioridad media','Prioridad alta']

export function Priority({item,onChange}:{item:Wish,onChange:(value:number)=>void}){
  const value=item.priority??0
  const label=item.name?'Prioridad de compra de '+item.name:'Prioridad de compra'
  return <div className="wish-priority" role="group" aria-label={label}>
    {levels.map((name,index)=>{
      const level=index+1
      const active=level===value
      return <button key={level} type="button" aria-label={name} aria-pressed={active}
        title={active?'Quitar prioridad':name} onClick={()=>onChange(active?0:level)}>
        <Star size={16} aria-hidden="true" fill={level<=value?'currentColor':'none'}/>
      </button>
    })}
  </div>
}
