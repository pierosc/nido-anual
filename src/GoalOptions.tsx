import { Check, ChevronRight } from 'lucide-react'
import { types, type Goal } from './model'
import { GoalArt } from './GoalArt'

export function GoalOptions({onChoose,selected}:{onChoose:(kind:Goal)=>void,selected?:Goal}) {
  return <div className="goal-options" role="group" aria-label="Tipo de meta">
    {types.map(kind=><button type="button" key={kind} className="option-card"
      aria-pressed={selected===kind} onClick={()=>onChoose(kind)}>
      <GoalArt kind={kind}/>
      <span>{kind}{selected===kind ? <Check size={18}/> : <ChevronRight size={17}/>}</span>
    </button>)}
  </div>
}
