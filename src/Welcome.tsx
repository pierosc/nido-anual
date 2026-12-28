import {ChartColumn,Target,House,CarFront,Plane,Plus,ChevronRight} from 'lucide-react'
import type {Goal} from './model'

const shortcuts = [
  {title:'Vivienda',kind:'Casa',hint:'Casa, depa o terreno',icon:House,style:'blue'},
  {title:'Auto',kind:'Auto',hint:'Nuevo o usado',icon:CarFront,style:'green'},
  {title:'Viaje',kind:'Viaje',hint:'Pasajes y estadía',icon:Plane,style:'orange'},
  {title:'Otra meta',kind:'Otra meta',hint:'Elige tu objetivo',icon:Plus,style:'violet'}
] as const
type Props={
  hasBudget:boolean, hasGoals:boolean,
  budget:()=>void, goals:()=>void, create:(kind:Goal)=>void
}

export function Welcome({hasBudget,hasGoals,budget,goals,create}:Props){
  return <div className="welcome">
    <section className="cover">
      <div className="cover-copy">
        <h1>Tu dinero en orden.<br/><em>Tus metas más cerca.</em></h1>
        <p>Organiza tus ingresos y gastos del año. Calcula cuánto puedes ahorrar y cuándo llegarás a cada meta, por tu cuenta o en grupo.</p>
        <div className="cover-links">
          <button className="btn primary" onClick={budget}><ChartColumn size={19}/>{hasBudget?'Ver mi presupuesto':'Crear presupuesto'}</button>
          <button className="btn outline" onClick={hasGoals?goals:()=>create('Casa')}><Target size={19}/>{hasGoals?'Ver mis metas':'Nueva meta'}</button>
        </div>
      </div>
    </section>
    <section aria-labelledby="choose-title" className="shortcuts">
      <h2 id="choose-title">¿Para qué quieres ahorrar?</h2>
      <div>
        {shortcuts.map(({kind,title,hint,icon:Icon,style})=><button key={kind} className={'shortcut '+style} onClick={()=>create(kind)}>
          <span className="shortcut-badge"><Icon size={25}/></span>
          <span className="shortcut-text"><strong>{title}</strong><span>{hint}</span></span>
          <ChevronRight size={18}/>
        </button>)}
      </div>
    </section>
  </div>
}
