import { useEffect, useState, type ReactNode } from 'react'
import { Bookmark, ChartColumn, Check, ChevronLeft, CircleHelp, Copy, Globe2, House, Plus, Target, X } from 'lucide-react'
import { Accounts, AccountMenu, useAccount } from '../src/Account'
import { Dashboard } from '../src/Dashboard'
import { Goals } from '../src/Goals'
import { Welcome } from '../src/Welcome'
import { useBook, budgetGoal } from '../src/useBook'
import { convertBudget } from '../src/budget'
import { calculate } from '../src/finance'
import { asCurrency, currencyList, empty, goalFor, money, type Draft, type Goal, type Listing, type Saved } from '../src/model'
import { Choice, Dialog } from '../src/controls'
import { GoalInputs, Horizon, People } from '../src/Inputs'
import { Projection, Summary } from '../src/Results'
import './welcome.css'

const storageKey='nido.savings.v1'
type Modal = 'help'|'remove'|'currency'|'sync'|'leave'|null
type Page = 'home'|'budget'|'goals'|'editor'
type Destination = {page:Exclude<Page,'editor'>}|{page:'editor',item?:Saved,kind?:Goal,withBudget?:boolean}

function readGoals():Saved[] {
  try{
    const items=JSON.parse(localStorage.getItem(storageKey)||'[]')
    return Array.isArray(items)?items.filter(item=>item?.id&&item.plan?.people?.length):[]
  }catch{return []}
}

export default function Home(){
  return <Accounts><Workspace/></Accounts>
}
function Workspace(){
  const account=useAccount()
  const where=account.signedIn?'tu cuenta':'este navegador'
  const [screen,view]=useState<Page>('home')
  const [plans,setPlans]=useState<Saved[]>(()=>account.signedIn?account.data?.plans??[]:readGoals())
  const book=useBook(account.signedIn,account.data?.book,next=>account.save({book:next,plans}))
  const [p,replace]=useState<Draft>(()=>empty(book.budget.currency))
  const [id,choose]=useState('')
  const [title,rename]=useState('')
  const [dirty,markDirty]=useState(false)
  const [destination,setDestination]=useState<Destination>({page:'goals'})
  const [toDelete,setToDelete]=useState<Saved|null>(null)
  const [version,refresh]=useState(0)
  const [modal,show]=useState<Modal>(null)
  const [status,report]=useState('')
  const [error,fail]=useState('')
  const [pending,hold]=useState<{cur:string,listing?:Listing}>({cur:''})
  const [rate,setRate]=useState('')
  const active=plans.find(saved=>saved.id===id)
  const cur=screen==='budget'?book.budget.currency:p.currency
  const exchange=Number(rate.trim().replace(',','.'))
  const hasBudget=book.group.some(member=>member.entries.length>0||member.saved>0)
  const canSave=Number.isFinite(p.price)&&p.price>0
  const currencyOptions=Array.from(new Set([...currencyList,cur]))
  const r=calculate(p)
  const now=new Date()
  useEffect(()=>{
    if(!status)return
    const timer=setTimeout(()=>report(''),3700)
    return ()=>clearTimeout(timer)
  },[status])
  useEffect(()=>{
    if(!dirty)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])

  function patch(changes:Partial<Draft>){
    replace(old=>({...old,...changes}))
    markDirty(true)
  }
  function close(){show(null);fail('')}
  function go(to:Destination){
    close()
    markDirty(false)
    if(to.page==='editor'){
      const initial={...empty(book.budget.currency),kind:to.kind||'Casa' as Goal}
      const plan=to.item?.plan??(to.withBudget?budgetGoal(book.budget,book.selected,initial):initial)
      replace(plan);choose(to.item?.id??'');rename(to.item?.title??'')
      refresh(n=>n+1)
    }
    view(to.page)
    window.scrollTo({top:0})
  }
  function visit(to:Destination){
    if(dirty){setDestination(to);show('leave')}
    else go(to)
  }
  const create=(kind:Goal='Casa')=>visit({page:'editor',kind})
  const open=(item:Saved)=>visit({page:'editor',item})
  const goals=()=>visit({page:'goals'})
  const budget=()=>visit({page:'budget'})
  function store(next:Saved[]){
    try{
      if(account.signedIn)account.save({book:book.record,plans:next})
      else localStorage.setItem(storageKey,JSON.stringify(next))
      setPlans(next)
      close()
      return true
    }catch{
      fail('No se pudo guardar en este navegador. Comprueba que el almacenamiento local esté disponible.')
      return false
    }
  }
  function save(copy=false,to:Destination={page:'goals'}){
    if(!canSave)return
    const nextId=active&&!copy?id:crypto.randomUUID()
    const fallback=p.kind==='Otra meta'?'Mi meta':'Mi '+p.kind.toLowerCase()
    const name=title.trim()||p.listing?.title||p.note||fallback
    const record={id:nextId,title:(copy?'Copia de '+name:name).slice(0,65),updated:Date.now(),plan:p}
    if(store([record,...plans.filter(item=>item.id!==record.id)])){
      go(to)
      if(!account.signedIn)report('Meta guardada en este navegador.')
    }
  }
  function applyCurrency(next:string,factor:number,listing?:Listing){
    if(screen==='budget')book.commit(convertBudget(book.budget,next,factor))
    else {
      replace(prev=>{
        const result=asCurrency(prev,next,factor,listing)
        if(!listing)return result
        return {...result,listing,kind:goalFor(listing.title,result.kind)}
      })
      markDirty(true)
    }
    close()
    if(listing)report('Precio importado. Comprueba los datos del anuncio.')
    else report('Los importes están en '+next+'.')
  }
  function changeCurrency(next:string,listing?:Listing){
    const noAmounts=screen==='budget'
      ?book.budget.people.every(member=>!member.entries.length&&!member.saved)
      :!r.saved&&!r.monthly&&(!p.price||listing)
    if(next===cur||noAmounts)applyCurrency(next,1,listing)
    else {hold({cur:next,listing});setRate('');show('currency')}
  }
  function useNumbers(){
    const planned=budgetGoal(book.budget,book.selected,p)
    patch({people:planned.people})
    close()
    report('Aportes calculados con el saldo mensual medio de '+book.budget.year+'.')
  }
  const tab=(page:Exclude<Page,'editor'>,label:string,icon:ReactNode)=>{
    const selected=page===screen||page==='goals'&&screen==='editor'
    return <button className={selected?'active':''} aria-current={selected?'page':undefined} onClick={()=>visit({page})}>{icon}{label}</button>
  }

  return <>
    <header className={'topbar '+(screen==='home'?'home-bar':'')}>
      <div className="wrap top-inner">
        <button className="brand" onClick={()=>visit({page:'home'})} aria-label="Nido, volver al inicio"><img src="./favicon.svg" width="38" height="38" alt=""/>Nido</button>
        <nav aria-label="Principal">
          {tab('home','Inicio',<House/>)}
          {tab('budget','Presupuesto',<ChartColumn/>)}
          {tab('goals','Metas de ahorro',<Target/>)}
        </nav>
        <div className="tools">
          <button className="help" aria-label="Cómo funciona" onClick={()=>show('help')}><CircleHelp size={19}/><span>Cómo funciona</span></button>
          {(screen==='budget'||screen==='editor')&&<Choice label="Moneda" className="currency" options={currencyOptions.map(c=>[c,c+' · '+(c==='CLF'?'Unidad de fomento':new Intl.DisplayNames(['es'],{type:'currency'}).of(c))])}
            value={cur} onSelect={next=>changeCurrency(next)}><Globe2 size={18}/>{cur}</Choice>}
          <AccountMenu/>
        </div>
      </div>
    </header>
    <main className="wrap">
      {screen==='home'&&<Welcome hasBudget={book.budget.people.some(m=>m.entries.length>0)} hasGoals={!!plans.length} budget={budget} goals={goals} create={create}/>}
      {screen==='budget'&&<Dashboard book={book} startGoal={()=>visit({page:'editor',withBudget:true})} cloud={account.signedIn}/>}
      {screen==='goals'&&<Goals plans={plans} open={open} create={()=>create()} cloud={account.signedIn}
        remove={item=>{setToDelete(item);show('remove')}}/>}
      {screen==='editor'&&<>
        <div className="goal-path">
          <button className="text-button" onClick={goals}><ChevronLeft size={17}/>Todas las metas</button>
          {plans.length>0&&<Choice className="goal-switch" label="Cambiar de meta"
            options={[...(!active?[['','Nueva meta'] as [string,string]]:[]),...plans.map(item=>[item.id,item.title] as [string,string])]}
            value={active?.id||''} onSelect={key=>{const item=plans.find(v=>v.id===key);if(item)open(item)}}>Cambiar de meta</Choice>}
        </div>
        <div className="intro editor-intro">
          <div><h1>{active?.title??'Nueva meta'}</h1>
            <p>{active?'Actualiza los importes para revisar tu fecha estimada.':'Elige qué quieres conseguir y cuánto puedes aportar.'}</p>
          </div>
          <div className="actions">
            {active&&<button className="btn ghost" onClick={()=>create()}><Plus size={17}/>Nueva meta</button>}
            <button className="btn primary" disabled={!canSave} onClick={()=>save()}><Bookmark size={18}/>{active?'Guardar cambios':'Guardar meta'}</button>
          </div>
        </div>
        {error&&!modal&&<p className="error" role="alert">{error}</p>}
        <div className="layout">
          <div className="stack inputs" key={version}>
            <GoalInputs plan={p} patch={patch} onListing={listing=>changeCurrency(listing.currency,listing)}
              title={title} rename={v=>{rename(v);markDirty(true)}}/>
            <div className={hasBudget?'with-budget':'people-block'}><People plan={p} patch={patch}/>
              {hasBudget&&<button className="text-button" onClick={()=>show('sync')}><ChartColumn size={17}/>Usar presupuesto de {book.budget.year}</button>}
            </div>
            <Horizon plan={p} patch={patch} r={r}/>
          </div>
          <div className="stack results" id="resultados">
            <Summary plan={p} r={r} now={now}/>
            {canSave&&<Projection plan={p} r={r} now={now}/>}
          </div>
        </div>
        <div className="end-actions">
          {active&&<button className="btn ghost" disabled={!canSave} onClick={()=>save(true)}><Copy size={17}/>Guardar una copia</button>}
          <button className="btn primary" disabled={!canSave} onClick={()=>save()}><Bookmark size={18}/>{active?'Guardar cambios':'Guardar meta'}</button>
        </div>
        <footer>Las proyecciones son estimaciones en {cur}. <button className="text-button" onClick={()=>show('help')}>Ver cómo se calcula</button></footer>
      </>}
    </main>
    {modal==='sync'&&<Dialog title="Usar el presupuesto anual" close={close}>
      {p.currency!==book.budget.currency?<p>El presupuesto está en {book.budget.currency}. Cambia la moneda de la meta a {book.budget.currency} para aplicar estos aportes.</p>:<>
        <p>Se reemplazarán los participantes y aportes con los ahorros previos y el saldo mensual medio de {book.selected?book.group[0]?.name:'todas las personas'} en {book.budget.year}.</p>
        <p>Si alguien tiene déficit, se descontará del total antes de repartir los aportes.</p>
        <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button><button className="btn primary" onClick={useNumbers}>Usar presupuesto</button></div>
      </>}
    </Dialog>}
    {modal==='help'&&<Dialog title="Cómo funciona Nido" close={close}>
      <h3>Organiza tu año</h3>
      <p>En Presupuesto, registra los ingresos y gastos de cada persona. Los movimientos mensuales se repiten doce veces. Los puntuales cuentan solo en el mes elegido. La diferencia es lo que queda para ahorrar.</p>
      <h3>Crea tus metas</h3>
      <p>En Metas de ahorro, pulsa «Nueva meta». Dale un nombre e indica el monto o pega el enlace público de un anuncio. Comprueba el precio y la moneda. Al guardar, cada meta tendrá su propia tarjeta.</p>
      <p>Al contado se ahorra el precio completo. Con cuota inicial se ahorra el porcentaje elegido y los gastos sobre el precio total. La simulación no incluye pagos de un crédito.</p>
      <h3>Reparte los aportes</h3>
      <p>Puedes ahorrar con otras personas. Introduce sus ahorros actuales y sus aportes de fin de mes o usa el saldo mensual medio de tu presupuesto. Cada meta se calcula por separado. Si ahorras para varias, reparte tu dinero entre ellas.</p>
      <h3>Calcula el plazo</h3>
      <p>El tiempo estimado indica el primer mes en que se alcanza la meta. El plazo deseado calcula cuánto aportar para llegar en los años que elijas. Las tasas anuales se aplican con capitalización mensual. La proyección se limita a 100 años.</p>
      <h3>Accede desde otros dispositivos</h3>
      <p>Entra con Google para sincronizar tus presupuestos y metas. Los datos de invitado se guardan en este navegador y quedan separados de tu cuenta. El texto de los anuncios se procesa en tu dispositivo. Si importas un enlace, se envía al servidor la URL pública.</p>
      <div className="actions"><button className="btn primary" onClick={close}>Entendido</button></div>
    </Dialog>}
    {modal==='leave'&&<Dialog title="Tienes cambios sin guardar" close={close}>
      <p>Si sales sin guardar, perderás los cambios de esta meta.</p>
      <div className="actions">
        <button className="btn ghost" onClick={close}>Seguir editando</button>
        <button className="btn ghost" onClick={()=>go(destination)}>Descartar</button>
        {canSave&&<button className="btn primary" onClick={()=>save(false,destination)}>Guardar y salir</button>}
      </div>
      {error&&<p className="error" role="alert">{error}</p>}
    </Dialog>}
    {modal==='remove'&&toDelete&&<Dialog title="Eliminar meta" close={close}>
      <p>Se eliminará «{toDelete.title}» de {where}. No se puede deshacer.</p>
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={()=>store(plans.filter(item=>item.id!==toDelete.id))}>Eliminar</button></div>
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
