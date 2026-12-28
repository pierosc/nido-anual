import { Building2, CarFront, CircleCheck, Clock3, House, MapPinned, Plane, Plus, Sparkles, Target, Trash2 } from 'lucide-react'
import { GoalArt } from './GoalArt'
import { savings,withLoan,purchase } from './planning'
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
  Departamento: {icon: Building2, picture: ''},
  Terreno: {icon: MapPinned, picture: ''},
  Auto: {icon: CarFront, picture: './ruta.webp'},
  Viaje: {icon: Plane, picture: './portada-ilustrada.webp'},
  'Otra meta': {icon: Target, picture: ''},
}

function GoalCard({item, open, remove}: Pick<Props, 'open' | 'remove'> & {item: Saved}) {
  const {title, plan} = item
  const {icon: Icon, picture} = categories[plan.kind] ?? categories['Otra meta']
  const {target, remaining, saved, months, progress} = savings(plan)
  const amount = (n: number) => money(n, plan.currency)
  const credit=withLoan(plan)?purchase(plan,months):null
  const reached = target > 0 && remaining === 0
  const percent = target > 0 ? progress : 0
  const label = percent > 99.9 && !reached ? '99.9' : num(percent, 1)
  return <article className={'goal-card'+(reached?' goal-reached':'')}>
    <div className="goal-panorama" data-kind={plan.kind}>
      {picture ? <img src={picture} alt="" loading="lazy"/> :
        <GoalArt kind={plan.kind}/>}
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
        {!target ? 'Falta definir el monto' : credit ? (reached?'Inicial cubierta':'Para la inicial faltan '+amount(remaining))+' · Crédito de '+amount(credit.loan.monthly)+'/mes' : reached ? 'Meta alcanzada' : 'Falta ahorrar '+amount(remaining)}
      </div>
      <div className="goal-card-actions">
        <span>{reached ? <CircleCheck size={17}/> : <Clock3 size={17}/>}
          {!target ? 'Sin plazo' : reached&&(!credit||months===0) ? 'Disponible hoy' : span(months)}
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
