'use client'

import { useEffect, useState } from 'react'
import { Bookmark, BookmarkCheck, ChartColumn, Target, Check, CircleHelp, Globe2, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { Accounts, AccountMenu, useAccount } from '../src/Account'
import { Dashboard } from '../src/Dashboard'
import { useBook, budgetGoal } from '../src/useBook'
import { convertBudget } from '../src/budget'
import { calculate } from '../src/finance'
import { asCurrency, currencyList, dateAt, empty, example, goalFor, money, span, type Draft, type Listing, type Saved } from '../src/model'
import { Choice, Dialog } from '../src/controls'
import { GoalInputs, Horizon, People } from '../src/Inputs'
import { Projection, Summary } from '../src/Results'

const key='nido.savings.v1'
type Modal = 'help'|'save'|'reset'|'remove'|'currency'|'sync'|null
export default function Home() {
  return <Accounts><Workspace/></Accounts>
}
function Workspace(){
  const account=useAccount()
  const where=account.signedIn?'tu cuenta':'este navegador'
  const [p,replace]=useState<Draft>(example)
  const [screen,view]=useState<'budget'|'calc'|'plans'>('budget')
  const [plans,setPlans]=useState<Saved[]>(account.data?.plans??[])
  const book=useBook(account.signedIn,account.data?.book,next=>account.save({book:next,plans}))
  const [id,choose]=useState('')
  const [title,setTitle]=useState('')
  const [removeId,setRemoveId]=useState('')
  const [version,refresh]=useState(0)
  const [now,setNow]=useState(()=>new Date())
  const [modal,show]=useState<Modal>(null)
  const [status,report]=useState('')
  const [error,fail]=useState('')
  const [pending,hold]=useState<{cur:string,listing?:Listing}>({cur:''})
  const [rate,setRate]=useState('')
  const r=calculate(p)
  const active=plans.find(saved=>saved.id===id)
  const cur=screen==='budget'?book.budget.currency:p.currency
  const hasExample=p===example
  useEffect(()=>{
    if(account.signedIn)return
    setNow(new Date())
    try {
      const items=JSON.parse(localStorage.getItem(key) || '[]')
      if(Array.isArray(items)) setPlans(items.filter(item=>item?.id && item.plan && Array.isArray(item.plan.people) && item.plan.people.length))
    } catch {report('No se pudieron leer los planes de este navegador.')}
  },[])
  useEffect(()=>{
    if(!status)return
    const timer=setTimeout(()=>report(''),4200)
    return ()=>clearTimeout(timer)
  },[status])
  function patch(changes:Partial<Draft>){replace(previous=>({...previous,...changes}))}
  function close(){show(null);fail('')}
  function switchPlan(plan:Draft,key=''){
    replace(plan);choose(key);refresh(v=>v+1);view('calc');close()
    window.scrollTo({top:0})
  }
  function store(next:Saved[]){
    try{
      if(account.signedIn)account.save({book:book.record,plans:next})
      else localStorage.setItem(key,JSON.stringify(next))
      setPlans(next)
      close()
      return true
    }catch{
      fail('No hay espacio disponible o el navegador bloquea el almacenamiento local.')
      return false
    }
  }
  function save(copy:boolean){
    if(!title.trim())return
    const nextId=active&&!copy?id:crypto.randomUUID()
    const record={id:nextId,title:title.trim(),updated:Date.now(),plan:p}
    if(store([record,...plans.filter(item=>item.id!==record.id)])){
      choose(nextId);if(!account.signedIn)report('Plan guardado en '+where+'.')
    }
  }
  function applyCurrency(next:string,factor:number,listing?:Listing){
    if(screen==='budget'){
      book.commit(convertBudget(book.budget,next,factor))
      close()
      return
    }
    replace(prev=>{
      const result=asCurrency(prev,next,factor,listing)
      if(!listing)return result
      return {...result,listing,kind:goalFor(listing.title,result.kind)}
    })
    close()
    if(listing)report(hasExample?'Precio importado. Los ahorros y aportes aún son de ejemplo.':'Precio importado. Comprueba los datos del anuncio.')
    else report('Todos los importes están en '+next+'.')
  }
  function changeCurrency(next:string,listing?:Listing) {
    if(screen==='budget'){
      if(book.budget.people.every(member=>!member.entries.length&&!member.saved))applyCurrency(next,1)
      else {hold({cur:next});setRate('');show('currency')}
      return
    }
    if(next===cur||(!r.saved&&!r.monthly&&(!p.price||listing))||hasExample){
      applyCurrency(next,1,listing)
      return
    }
    hold({cur:next,listing});setRate('');show('currency')
  }
  const currencyOptions=Array.from(new Set([...currencyList,cur]))
  const exchange=Number(rate.trim().replace(',','.'))
  const startGoal=()=>{if(!hasExample)show('sync');else useNumbers()}
  function useNumbers(){
    const plan=budgetGoal(book.budget,book.selected,p.currency===book.budget.currency?p:empty(book.budget.currency))
    switchPlan(plan)
    report('Se usó el saldo mensual medio de '+book.budget.year+'. Revisa el precio y los aportes.')
  }
  return <>
    <header className="topbar">
      <div className="wrap top-inner">
        <button className="brand" onClick={()=>view('budget')} aria-label="Nido, ir al presupuesto"><img src="./favicon.svg" width="38" height="38" alt=""/>Nido</button>
        <nav>
          <button className={screen==='budget'?'active':''} aria-current={screen==='budget'?'page':undefined} onClick={()=>view('budget')}><ChartColumn/>Presupuesto</button>
          <button className={screen==='calc'?'active':''} aria-current={screen==='calc'?'page':undefined} onClick={()=>{if(hasExample&&(!book.demo||book.selected))useNumbers();else view('calc')}}><Target/>Metas de ahorro</button>
          <button className={screen==='plans'?'active':''} aria-current={screen==='plans'?'page':undefined} onClick={()=>view('plans')}><Bookmark/>Mis planes</button>
        </nav>
        <div className="tools">
          <button className="help" aria-label="Cómo funciona" onClick={()=>show('help')}><CircleHelp size={19}/><span>Cómo funciona</span></button>
          <div className="separator"/>
          <Choice label="Moneda del plan" className="currency" options={currencyOptions.map(c=>[c,c+' · '+(c==='CLF'?'Unidad de fomento':new Intl.DisplayNames(['es'],{type:'currency'}).of(c))])}
            value={cur} onSelect={next=>{if(screen==='plans')view('calc');changeCurrency(next)}}><Globe2 size={18}/>{cur}</Choice>
          <AccountMenu/>
        </div>
      </div>
    </header>
    <main className="wrap">
      {screen==='budget'?<Dashboard book={book} startGoal={startGoal} cloud={account.signedIn}/>:screen==='calc'?<>
        <div className="intro">
          <div><h1>Metas de ahorro</h1>
            <p>{active?'Plan · '+active.title:'Calcula cuándo podrás comprar tu vivienda o alcanzar otra meta.'}</p>
          </div>
          <div className="actions">
            <button className="btn ghost" onClick={()=>show('reset')}><RotateCcw size={17}/>Reiniciar</button>
            <button className="btn primary" disabled={!p.price} onClick={()=>{
              setTitle(active?.title || p.listing?.title?.slice(0,65) || (p.kind==='Otra meta'?p.note||'Mi meta':'Mi '+p.kind.toLowerCase()))
              show('save')
            }}>{active?<BookmarkCheck size={18}/>:<Bookmark size={18}/>}Guardar plan</button>
          </div>
        </div>
        <div className="layout">
          <div className="stack inputs" key={version}>
            <GoalInputs plan={p} patch={patch} onListing={listing=>changeCurrency(listing.currency,listing)}/>
            <div className="with-budget"><People plan={p} patch={patch}/>
              <button className="text-button" onClick={startGoal}><ChartColumn size={17}/>Usar presupuesto de {book.budget.year}</button>
            </div>
            <Horizon plan={p} patch={patch} r={r}/>
          </div>
          <div className="stack results" id="resultados">
            <Summary plan={p} r={r} now={now}/>
            <Projection plan={p} r={r} now={now}/>
          </div>
        </div>
        <footer>Las proyecciones son estimaciones en {cur}. {hasExample?'Los datos iniciales son de ejemplo. ':''}
          <button className="text-button" onClick={()=>show('help')}>Ver cómo se calcula</button>
        </footer>
      </>:<>
        <div className="intro"><div><h1>Mis planes</h1><p>Compara los planes guardados en {where}.</p></div>
          <button className="btn primary" onClick={()=>switchPlan(empty(cur))}><Plus size={18}/>Nuevo plan</button>
        </div>
        {plans.length===0?<section className="panel empty">
          <Bookmark size={32}/><h2>Aún no hay planes guardados</h2>
          <p>Elige un objetivo y selecciona «Guardar plan» para volver a él más tarde.</p>
          <button className="btn primary" onClick={()=>view('calc')}>Ir a la calculadora</button>
        </section>:<div className="plan-grid">{plans.map(item=>{
          const {plan}=item
          const calc=calculate(plan)
          return <section key={item.id} className="panel saved">
            <div className="saved-title"><h2>{item.title}</h2><button className="icon-button remove" aria-label={'Eliminar '+item.title} onClick={()=>{setRemoveId(item.id);show('remove')}}><Trash2 size={18}/></button></div>
            <p>{plan.kind} · {plan.mode==='down'?'Cuota inicial':plan.kind==='Otra meta'?'Ahorro':'Al contado'}</p>
            <strong>{span(calc.months)}</strong>
            <div className="progress-title">Meta <b>{money(calc.target,plan.currency)} {plan.currency}</b></div>
            <div className="bar"><span style={{width:calc.progress+'%'}}/></div>
            <p>{money(calc.saved,plan.currency)} ahorrados · {money(calc.monthly,plan.currency)} al mes</p>
            <div className="saved-foot"><span>{calc.months!==null?dateAt(calc.months,now):'Revisa los aportes'}</span><button className="btn subtle" onClick={()=>switchPlan(plan,item.id)}>Abrir plan</button></div>
          </section>
        })}</div>}
      </>}
    </main>
    {modal==='sync'&&<Dialog title="Usar el presupuesto anual" close={close}>
      <p>Esta simulación usará los ahorros previos y el saldo mensual medio de {book.selected?book.group[0]?.name:'todas las personas'} en {book.budget.year}. Los cambios no afectan a tus planes guardados.</p>
      <p>Si alguien tiene déficit, se descontará del total disponible antes de distribuir los aportes.</p>
      {p.currency!==book.budget.currency&&<p>El presupuesto usa {book.budget.currency}. Tendrás que ingresar el precio en esa moneda.</p>}
      <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button><button className="btn primary" onClick={useNumbers}>Usar presupuesto</button></div>
    </Dialog>}
    {modal==='help'&&<Dialog title="Cómo funciona Nido" close={close}>
      <h3>Organiza el año</h3>
      <p>Agrega personas y registra sus ingresos y gastos. Los movimientos mensuales se repiten doce veces y los puntuales cuentan solo en el mes elegido. El ahorro anual es la diferencia entre ingresos y gastos.</p>
      <p>Elige un año y filtra por persona para ver los balances. Puedes llevar el ahorro previo y el saldo mensual medio a una meta. Los cambios futuros del presupuesto se aplican al pulsar «Usar presupuesto».</p>
      <h3>Define tu objetivo</h3>
      <p>Empieza con los datos de ejemplo o elige Reiniciar para empezar desde cero. Pega el enlace público de un anuncio de venta o escribe el precio. Revisa la cifra y la moneda, especialmente si el anuncio tiene varios precios.</p>
      <h3>Configura la compra</h3>
      <p>Al contado se ahorra el precio completo. Con cuota inicial se ahorra solo el porcentaje elegido. Los gastos adicionales se calculan sobre el precio total. La proyección no incluye pagos de una hipoteca.</p>
      <h3>Suma los aportes</h3>
      <p>Agrega o quita personas y edita sus nombres. Indica el dinero que ya tienen y cuánto pueden ahorrar al final de cada mes, todo en la moneda elegida.</p>
      <h3>Revisa los dos plazos</h3>
      <p>El tiempo estimado indica el primer mes en que se alcanza la meta. El plazo deseado muestra cuánto aportar para llegar en los años que elijas. El gráfico cubre ese plazo y se puede descargar en CSV.</p>
      <p>Las tasas anuales de las opciones avanzadas se aplican mes a mes, con capitalización compuesta. Si no se indican, se mantienen fijos el precio y el valor del ahorro. La búsqueda se limita a 100 años.</p>
      <h3>Guarda tus planes</h3>
      <p>Los invitados guardan sus datos en el navegador. Al iniciar sesión se abre un espacio independiente para esa cuenta, con presupuestos y planes sincronizados. El texto de los anuncios se procesa en el dispositivo. Solo se envía el enlace si importas una URL pública.</p>
      <div className="actions"><button className="btn primary" onClick={close}>Entendido</button></div>
    </Dialog>}
    {modal==='save'&&<Dialog title="Guardar plan" close={close}>
      <form onSubmit={e=>{e.preventDefault();save(false)}}>
        <label>Nombre del plan<input className="control" autoFocus required maxLength={65} value={title} onFocus={e=>e.target.select()} onChange={e=>setTitle(e.target.value)}/></label>
        <p>Se guardará en {where}, en Mis planes.</p>
        {error&&<p className="error" role="alert">{error}</p>}
        <div className="actions">
          {active?<button type="button" className="btn ghost" onClick={()=>save(true)} disabled={!title.trim()}>Guardar copia</button>:<button type="button" className="btn ghost" onClick={close}>Cancelar</button>}
          <button className="btn primary" disabled={!title.trim()}>{active?'Actualizar plan':'Guardar'}</button>
        </div>
      </form>
    </Dialog>}
    {modal==='reset'&&<Dialog title="Reiniciar calculadora" close={close}>
      <p>Se descartarán los cambios sin guardar. Tus planes guardados se conservarán.</p>
      <div className="actions"><button className="btn ghost" onClick={()=>switchPlan({...example,currency:cur})}>Usar ejemplo</button><button className="btn primary" onClick={()=>switchPlan(empty(cur))}>Empezar de cero</button></div>
    </Dialog>}
    {modal==='remove'&&<Dialog title="Eliminar plan" close={close}>
      <p>Se eliminará «{plans.find(item=>item.id===removeId)?.title}» de {where}. No se puede deshacer.</p>
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button><button className="btn danger" onClick={()=>{if(store(plans.filter(item=>item.id!==removeId))&&id===removeId)choose('')}}>Eliminar</button></div>
    </Dialog>}
    {modal==='currency'&&<Dialog title={'Cambiar de '+cur+' a '+pending.cur} close={()=>{close();refresh(v=>v+1)}}>
      {pending.listing&&<p>El precio del anuncio es {money(pending.listing.price,pending.cur)} {pending.cur}.</p>}
      <p>Si {pending.listing?'tus ahorros y aportes':'las cifras'} ya están en {pending.cur}, conserva los importes. Para convertirlos desde {cur}, indica el tipo de cambio.</p>
      <label>Valor de 1 {cur} en {pending.cur}
        <input className="control" inputMode="decimal" placeholder="Tipo de cambio" value={rate} onChange={e=>setRate(e.target.value)}/>
      </label>
      <div className="actions">
        <button className="btn ghost" onClick={()=>applyCurrency(pending.cur,1,pending.listing)}>Conservar cifras</button>
        <button className="btn primary" disabled={!(exchange>0&&exchange<=100000000)} onClick={()=>applyCurrency(pending.cur,exchange,pending.listing)}>Convertir</button>
      </div>
    </Dialog>}
    {status&&<div role="status" className="toast"><Check size={18}/>{status}<button className="clear" aria-label="Cerrar aviso" onClick={()=>report('')}><X size={16}/></button></div>}
  </>
}

