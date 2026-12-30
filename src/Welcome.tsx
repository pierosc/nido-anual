import { ThemeChoice } from './Theme'
import { Gallery } from './Gallery'
import {ChartColumn,Target,ArrowRight,CircleHelp,Heart,Dumbbell,Droplets,CalendarDays,ShieldCheck,StickyNote,Utensils} from 'lucide-react'
import { AccountMenu } from './Account'

type Props={help:()=>void, budget:()=>void, create:()=>void, wishes:()=>void, exercise:()=>void, care:()=>void, food:()=>void, notes:()=>void, calendar:()=>void}

export function Welcome({help,budget,create,wishes,exercise,care,food,notes,calendar}:Props){
  return <div className="welcome public-welcome">
    <section className="cover">
      <Gallery/>
      <div className="cover-copy">
        <div className="welcome-brand">
          <div className="brand"><img src="./favicon.svg" width="36" height="36" alt=""/>Nido</div>
          <ThemeChoice/>
        </div>
        <h1>Tu dinero en orden.<br/><em>Tus metas más cerca.</em></h1>
        <p>Organiza tus ingresos, gastos y metas de ahorro. Planifica tus entrenamientos, cuidados, comidas y citas de la semana.</p>
        <div className="cover-links">
          <AccountMenu/><button className="btn outline" onClick={help}><CircleHelp size={18}/>Cómo funciona</button>
        </div>
      </div>
    </section>
    <section className="local-start">
      <h2>Prueba Nido sin cuenta</h2>
      <p>Como invitado, tus datos de Nido se guardan en este navegador.</p>
      <div>
        <button aria-label="Crear presupuesto" onClick={budget}>
          <span className="shortcut-badge"><ChartColumn size={25}/></span>
          <span><strong>Crear presupuesto</strong>Calcula tus ingresos y gastos paso a paso.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Nueva meta" onClick={create}>
          <span className="shortcut-badge"><Target size={25}/></span>
          <span><strong>Nueva meta</strong>Calcula cuánto tardarás en llegar.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Deseos" onClick={wishes}>
          <span className="shortcut-badge"><Heart size={24}/></span>
          <span><strong>Lista de deseos</strong>Organiza tus próximas compras.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Ejercicios" onClick={exercise}>
          <span className="shortcut-badge"><Dumbbell size={24}/></span>
          <span><strong>Ejercicios</strong>Planifica tus entrenamientos y registra cada serie.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Cuidado corporal" onClick={care}>
          <span className="shortcut-badge"><Droplets size={24}/></span>
          <span><strong>Cuidado corporal</strong>Organiza tus cuidados, productos y diario.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Alimentación" onClick={food}>
          <span className="shortcut-badge"><Utensils size={24}/></span>
          <span><strong>Alimentación</strong>Planifica tu menú y arma la lista de compras.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Notas" onClick={notes}>
          <span className="shortcut-badge"><StickyNote size={24}/></span>
          <span><strong>Notas</strong>Guarda ideas y apuntes importantes.</span>
          <ArrowRight size={19}/>
        </button>
        <button aria-label="Calendario" onClick={calendar}>
          <span className="shortcut-badge"><CalendarDays size={24}/></span>
          <span><strong>Calendario</strong>Sincroniza tus citas con Google Calendar.</span>
          <ArrowRight size={19}/>
        </button>
      </div>
    </section>
    <footer className="welcome-footer">
      <a href="./privacidad.html"><ShieldCheck size={17} aria-hidden="true"/>Política de privacidad</a>
    </footer>
  </div>
}
