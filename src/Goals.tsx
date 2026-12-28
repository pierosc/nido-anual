import { Building2, CarFront, CircleCheck, Clock3, House, MapPinned, Plane, Plus, Sparkles, Target, Trash2 } from 'lucide-react'
import { calculate } from './finance'
import { money, num, span, type Saved } from './model'
import '../app/goals.css'

type Props = {
  plans: Saved[]
  open: (item: Saved) => void
  create: () => void
  remove: (item: Saved) => void
  cloud: boolean
}

const categories = {
  Casa: {icon: House, picture: './casa.webp'},
  Departamento: {icon: Building2, picture: './casa.webp'},
  Terreno: {icon: MapPinned, picture: './casa.webp'},
  Auto: {icon: CarFront, picture: './ruta.webp'},
  Viaje: {icon: Plane, picture: './portada.webp'},
  'Otra meta': {icon: Target, picture: ''},
}

function GoalCard({item, open, remove}: Pick<Props, 'open' | 'remove'> & {item: Saved}) {
  const {title, plan} = item
  const {icon: Icon, picture} = categories[plan.kind] ?? categories['Otra meta']
  const {target, remaining, saved, months, progress} = calculate(plan)
  const amount = (n: number) => money(n, plan.currency)
  const reached = target > 0 && remaining === 0
  const percent = target > 0 ? progress : 0
  const label = percent > 99.9 && !reached ? '99.9' : num(percent, 1)
  return <article className={'goal-card'+(reached?' goal-reached':'')}>
    <div className="goal-panorama" data-kind={plan.kind}>
      {picture ? <img src={picture} alt="" loading="lazy"/> :
        <span className="goal-watermark" aria-hidden="true"><Target size={114}/></span>}
      <span className="goal-kind"><Icon size={16}/>{plan.kind}</span>
    </div>
    <div className="goal-details">
      <div className="goal-name">
        <h2>{title}</h2>
        <button type="button" aria-label={'Eliminar '+title} title="Eliminar meta"
          className="icon-button remove" onClick={()=>remove(item)}><Trash2 size={17}/></button>
      </div>
      <div className="goal-numbers">
        <span><strong>{amount(saved)}</strong> de {amount(target)} {plan.currency}</span>
        <b>{label}%</b>
      </div>
      <div role="progressbar" aria-label={'Progreso de '+title} aria-valuenow={percent} className="bar">
        <span style={{width:percent+'%'}}/>
      </div>
      <div className="goal-gap">
        {!target ? 'Falta definir el monto' : reached ? 'Meta alcanzada' : 'Falta ahorrar '+amount(remaining)}
      </div>
      <div className="goal-card-actions">
        <span>{reached ? <CircleCheck size={17}/> : <Clock3 size={17}/>}
          {!target ? 'Sin plazo' : reached ? 'Disponible hoy' : span(months)}
        </span>
        <button type="button" className="btn subtle goal-access" aria-label={'Abrir meta '+title}
          onClick={()=>open(item)}>Ver meta</button>
      </div>
    </div>
  </article>
}

export function Goals({plans,open,create,remove,cloud}: Props) {
  const add = <button type="button" className="btn primary" onClick={create}><Plus size={18}/>Nueva meta</button>
  return <section className="goals-gallery">
    <div className="intro">
      <div>
        <h1>Metas de ahorro</h1>
        {plans.length > 0 && <p>Consulta el progreso de tus metas guardadas en {cloud?'tu cuenta':'este navegador'}.</p>}
      </div>
      {plans.length > 0 && add}
    </div>
    {plans.length === 0 ?
      <div className="goals-welcome">
        <div aria-hidden="true" className="goals-mark"><Target size={49}/><Sparkles size={23}/></div>
        <h2>¿Para qué quieres ahorrar?</h2>
        <p>Elige una casa, un auto, un viaje o cualquier otro objetivo y descubre cuánto necesitas ahorrar cada mes.</p>
        {add}
      </div>
      : <div className="goals-grid">
        {plans.map(item=><GoalCard key={item.id} item={item} open={open} remove={remove}/>)}
      </div>}
  </section>
}
