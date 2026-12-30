import {
  Activity, ArrowRight, BicepsFlexed, Bike, ChevronRight, CircleDot, Clock3, Dumbbell, Footprints,
  Hand, HeartPulse, Moon, PersonStanding, ShowerHead, Smile, Sparkles, Sun, Wind
} from 'lucide-react'
import { type PlanKind, type Routine } from './model'
import { frequency, type Template } from './plans'
import { RoutineArt } from './RoutineArt'
import { treatments, workouts } from './templates'

const symbols:Record<string,typeof Dumbbell>={
  Fuerza:Dumbbell,Cardio:Footprints,Movilidad:PersonStanding,Core:Activity,
  'Tren superior':BicepsFlexed,'Tren inferior':Bike,
  Rostro:Sun,Cuerpo:ShowerHead,Cabello:Wind,Manos:Hand,Pies:Footprints,Boca:Smile,
}
export function PlanIcon({plan}:{plan:Pick<Routine,'kind'|'focus'|'time'>}){
  const Icon=plan.focus==='Rostro'&&plan.time>='18:00'?Moon:
    plan.focus&&Object.hasOwn(symbols,plan.focus)?symbols[plan.focus]:plan.kind==='exercise'?HeartPulse:Sparkles
  return <span className="routine-icon" data-routine={plan.kind}><Icon size={22}/></span>
}

type Props={kind:PlanKind,choose:(template:Template)=>void,limit:boolean}
function options(kind:PlanKind){return kind==='exercise'?workouts:treatments}
const count=(plan:Template)=>plan.steps.length+(plan.kind==='exercise'?' ejercicios':' pasos')

export function Starters({kind,choose,limit,showAll}:{showAll:()=>void}&Props){
  const [main,...others]=options(kind)
  return <section className="routine-starters">
    <div className="plan-heading">
      <h2>{kind==='exercise'?'Elige cómo empezar':'Ideas para cuidarte'}</h2>
      <button className="text-button" onClick={showAll}>Ver todas <ArrowRight size={16}/></button>
    </div>
    <div className="plan-suggestions">
      <article className="panel plan-feature">
        <RoutineArt kind={kind}/>
        <div>
          <span>
            <strong>{main.name}</strong>
            <small>{count(main)} · {frequency(main.days)}</small>
          </span>
          <button className="btn subtle" disabled={limit} onClick={()=>choose(main)} aria-label={'Usar plantilla de '+main.name}>Usar plantilla</button>
        </div>
      </article>
      <div className="panel plan-others">
        {others.slice(0,3).map(plan=><button key={plan.name} disabled={limit} onClick={()=>choose(plan)} aria-label={'Usar plantilla de '+plan.name}>
          <PlanIcon plan={plan}/>
          <span><strong>{plan.name}</strong><small>{count(plan)} · {frequency(plan.days)}</small></span>
          <ChevronRight size={18}/>
        </button>)}
      </div>
    </div>
  </section>
}

export function Library({kind,choose,limit}:Props){
  return <section className="plan-library">
    <p>{kind==='exercise'?'Personaliza los ejercicios, las series y los descansos según tus objetivos.':
      'Adapta los pasos a tus horarios y elige los productos que usas.'}</p>
    <div>
      {options(kind).map(plan=><article key={plan.name} className="panel">
        <div className="routine-info">
          <PlanIcon plan={plan}/>
          <div><h3>{plan.name}</h3><small><Clock3 size={14}/>{frequency(plan.days)} · {plan.time}</small></div>
        </div>
        <ul>{plan.steps.map(step=><li key={step.name}>
          <CircleDot size={13}/>{step.name}
          {step.minutes?<b>{step.minutes} min</b>:step.sets?<b>{step.sets} × {step.reps}</b>:null}
        </li>)}</ul>
        <button className="btn subtle" disabled={limit} onClick={()=>choose(plan)} aria-label={'Usar plantilla de '+plan.name}>
          Usar plantilla <ArrowRight size={16}/>
        </button>
      </article>)}
    </div>
  </section>
}
