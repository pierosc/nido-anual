import { Gallery } from './Gallery'
import {ChartColumn,Target,ArrowRight,CircleHelp} from 'lucide-react'
import { AccountMenu } from './Account'
import { GoalOptions } from './GoalOptions'
import type {Goal} from './model'

type Props={
  signedIn:boolean, hasBudget:boolean, hasGoals:boolean, help:()=>void,
  budget:()=>void, goals:()=>void, create:(kind?:Goal)=>void
}

export function Welcome({signedIn,hasBudget,hasGoals,help,budget,goals,create}:Props){
  return <div className={'welcome'+(signedIn?'':' public-welcome')}>
    <section className="cover">
      <Gallery/>
      <div className="cover-copy">
        {!signedIn&&<div className="brand"><img src="./favicon.svg" width="36" height="36" alt=""/>Nido</div>}
        <h1>Tu dinero en orden.<br/><em>Tus metas más cerca.</em></h1>
        <p>Organiza tus ingresos y gastos del año. Calcula cuánto puedes ahorrar y cuándo llegarás a cada meta, por tu cuenta o en grupo.</p>
        <div className="cover-links">
          {signedIn?<><button className="btn primary" onClick={budget}><ChartColumn size={19}/>{hasBudget?'Ver mi presupuesto':'Crear presupuesto'}</button>
            <button className="btn outline" onClick={hasGoals?goals:()=>create()}><Target size={19}/>{hasGoals?'Ver mis metas':'Nueva meta'}</button></>:
          <><AccountMenu/><button className="btn outline" onClick={help}><CircleHelp size={18}/>Cómo funciona</button></>}
        </div>
      </div>
    </section>
    {signedIn?<section className="shortcuts">
      <h2>¿Para qué quieres ahorrar?</h2>
      <GoalOptions onChoose={create}/>
    </section>:<section className="local-start">
      <h2>{hasBudget||hasGoals?'En este navegador':'Prueba Nido sin cuenta'}</h2>
      <p>Lo que guardes aquí solo estará disponible en este navegador.</p>
      <div>
        <button aria-label={hasBudget?'Ver mi presupuesto':'Crear presupuesto'} onClick={budget}>
          <span className="shortcut-badge"><ChartColumn size={25}/></span>
          <span><strong>{hasBudget?'Ver mi presupuesto':'Crear presupuesto'}</strong>{hasBudget?'Revisa cuánto te queda cada mes.':'Calcula tus ingresos y gastos paso a paso.'}</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label={hasGoals?'Ver mis metas':'Nueva meta'} onClick={hasGoals?goals:()=>create()}>
          <span className="shortcut-badge"><Target size={25}/></span>
          <span><strong>{hasGoals?'Ver mis metas':'Nueva meta'}</strong>Calcula cuánto tardarás en llegar.</span>
          <ArrowRight size={19}/>
        </button>
      </div>
    </section>}
  </div>
}
