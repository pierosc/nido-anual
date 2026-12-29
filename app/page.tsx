import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChartColumn, Check, ChevronLeft, CircleHelp, Globe2, House, Target, X } from 'lucide-react'
import { Accounts, AccountMenu, useAccount } from '../src/Account'
import { BudgetGuide, type GuideCurrency } from '../src/BudgetGuide'
import { Dashboard } from '../src/Dashboard'
import { Goals } from '../src/Goals'
import { Welcome } from '../src/Welcome'
import { useBook, budgetGoal } from '../src/useBook'
import { convertBudget } from '../src/budget'
import { savings } from '../src/planning'
import { membersFor, useNetwork } from '../src/Network'
import { InviteDialog } from '../src/Sharing'
import { asCurrency, currencyList, empty, goalFor, money, type Draft, type Goal, type Listing, type Saved } from '../src/model'
import { Choice, Dialog } from '../src/controls'
import { GoalWizard } from '../src/GoalWizard'
import './welcome.css'

const storageKey='nido.savings.v1'
type Modal = 'help'|'remove'|'currency'|'sync'|'leave'|'unshare'|null
type Page = 'home'|'budget'|'goals'|'editor'|'guide'
type Destination = {page:'home'|'goals'|'budget',manual?:boolean}|{page:'guide',person?:string,year?:number}|{page:'editor',item?:Saved,kind?:Goal,withBudget?:boolean}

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
  const network=useNetwork()
  const [sharing,share]=useState<Saved|null>(null)
  const [afterUnshare,continueSave]=useState<{to:Destination,invite:boolean}>()
  const where=account.signedIn?'tu cuenta':'este navegador'
  const [screen,view]=useState<Page>('home')
  const [guide,setGuide]=useState({person:'',year:0,currency:'PEN'})
  const guideForm=useRef<GuideCurrency>(null)
  const [plans,setPlans]=useState<Saved[]>(()=>account.signedIn?account.data?.plans??[]:readGoals())
  const book=useBook(account.signedIn,account.data?.book,next=>account.save({book:next,plans}))
  const [p,replace]=useState<Draft>(()=>empty(book.budget.currency))
  const [id,choose]=useState('')
  const [title,rename]=useState('')
  const [dirty,markDirty]=useState(false)
  const [destination,setDestination]=useState<Destination>({page:'goals'})
  const [toDelete,setToDelete]=useState<Saved|null>(null)
  const [version,refresh]=useState(0)
  const [preselected,chooseKind]=useState(false)
  const [modal,show]=useState<Modal>(null)
  const [status,report]=useState('')
  const [error,fail]=useState('')
  const [pending,hold]=useState<{cur:string,listing?:Listing}>({cur:''})
  const [rate,setRate]=useState('')
  const active=plans.find(saved=>saved.id===id)
  const cur=screen==='guide'?guide.currency:screen==='editor'?p.currency:book.budget.currency
  const exchange=Number(rate.trim().replace(',','.'))
  const hasBudget=book.group.some(member=>member.entries.length>0||member.saved>0)
  const existing=book.budget.people.some(member=>member.entries.length>0||member.saved>0||member.name!=='Tú')||book.budget.people.length>1
  const canSave=Number.isFinite(p.price)&&p.price>0&&p.years>0
  const currencyOptions=Array.from(new Set([...currencyList,cur]))
  // La cuenta solo guarda las personas locales. Los aportes compartidos se leen por separado.
  const team=membersFor(network.outgoing,id,p)
  const r=savings(team.length?{...p,people:[...p.people,...team]}:p)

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
    replace(old=>{
      const next={...old,...changes}
      // Un plazo incompleto solo bloquea la ruta que realmente lo utiliza.
      if(next.years<=0&&(next.initialReady||next.strategy!=='deadline'))next.years=5
      return next
    })
    markDirty(true)
  }
  function close(){show(null);fail('')}
  function go(to:Destination){
    close()
    report('')
    markDirty(false)
    if(to.page==='editor'){
      const initial={...empty(book.budget.currency),kind:to.kind||'Casa' as Goal}
      const plan=to.item?.plan??(to.withBudget?budgetGoal(book.budget,book.selected,initial):initial)
      chooseKind(!!to.kind)
      replace(plan);choose(to.item?.id??'');rename(to.item?.title??'')
      refresh(n=>n+1)
    }
    if(to.page==='guide'||(to.page==='budget'&&!existing&&!to.manual&&screen!=='guide'&&screen!=='budget')){
      setGuide({currency:book.budget.currency,person:(to.page==='guide'&&to.person)||book.selected||book.budget.people[0].id,
        year:(to.page==='guide'&&to.year)||book.budget.year})
      view('guide')
    }else view(to.page)
    window.scrollTo({top:0})
  }
  function visit(to:Destination){
    if(dirty){setDestination(to);show('leave')}
    else go(to)
  }
  const create=(kind?:Goal)=>visit({page:'editor',kind})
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
  function save(copy=false,to:Destination={page:'goals'},invite=false,confirmed=false){
    if(!canSave)return
    const shared=network.enabled&&(network.loading||network.error||network.outgoing.some(row=>row.goalId===id))
    if(!confirmed&&!copy&&active&&shared&&(active.plan.currency!==p.currency||p.initialReady&&!active.plan.initialReady)){
      continueSave({to,invite})
      show('unshare')
      return
    }
    const nextId=active&&!copy?id:crypto.randomUUID()
    const fallback=p.kind==='Otra meta'?'Mi meta':'Mi '+p.kind.toLowerCase()
    const name=title.trim()||p.listing?.title||p.note||fallback
    const record={id:nextId,title:(copy?'Copia de '+name:name).slice(0,65),updated:Date.now(),plan:p}
    if(store([record,...plans.filter(item=>item.id!==record.id)])){
      go(to)
      if(invite)share(record)
      if(!account.signedIn)report('Meta guardada en este navegador.')
    }
  }
  function applyCurrency(next:string,factor:number,listing?:Listing){
    if(screen==='guide'){
      guideForm.current?.convert(next,factor)
      setGuide(previous=>({...previous,currency:next}))
    }else if(screen!=='editor')book.commit(convertBudget(book.budget,next,factor))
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
    if(next===cur&&!listing)return
    const noAmounts=screen==='guide'?!guideForm.current?.hasAmounts:screen!=='editor'
      ?book.budget.people.every(member=>!member.entries.length&&!member.saved)
      :!p.people.some(person=>person.saved||person.monthly)&&!p.loan?.insurance&&!p.loan?.fees&&(!p.price||listing)
    if(next===cur||noAmounts)applyCurrency(next,1,listing)
    else {hold({cur:next,listing});setRate('');show('currency')}
  }
  function useNumbers(){
    const planned=budgetGoal(book.budget,book.selected,p)
    patch({people:planned.people,strategy:'monthly'})
    close()
    report('Aportes calculados con el saldo mensual medio de '+book.budget.year+'.')
  }
  const tab=(page:Exclude<Page,'editor'|'guide'>,label:string,icon:ReactNode)=>{
    const selected=page===screen||page==='goals'&&screen==='editor'||page==='budget'&&screen==='guide'
    return <button className={selected?'active':''} aria-current={selected?'page':undefined} onClick={()=>visit({page})}>{icon}{label}
      {page==='goals'&&network.incoming.some(i=>i.status==='pending')&&<span className="pending-dot" title="Invitaciones pendientes" aria-hidden="true"/>}
    </button>
  }

  const currencyControl=<Choice label="Moneda" className="currency" options={currencyOptions.map(c=>[c,c+' · '+(c==='CLF'?'Unidad de fomento':new Intl.DisplayNames(['es'],{type:'currency'}).of(c))])}
    value={cur} onSelect={next=>changeCurrency(next)}><Globe2 size={18}/>{cur}</Choice>
  return <>
    {account.signedIn&&<header className={'topbar '+(screen==='home'?'home-bar':'')}>
      <div className="wrap top-inner">
        <button className="brand" onClick={()=>visit({page:'home'})} aria-label="Nido, volver al inicio"><img src="./favicon.svg" width="38" height="38" alt=""/>Nido</button>
        <nav aria-label="Principal">
          {tab('home','Inicio',<House/>)}
          {tab('budget','Presupuesto',<ChartColumn/>)}
          {tab('goals','Metas de ahorro',<Target/>)}
        </nav>
        <div className="tools">
          <button className="help" aria-label="Cómo funciona" onClick={()=>show('help')}><CircleHelp size={19}/><span>Cómo funciona</span></button>
          {currencyControl}
          <AccountMenu/>
        </div>
      </div>
    </header>}
    <main className="wrap">
      {!account.signedIn&&screen!=='home'&&<header className="guest-back" aria-label="Barra de la aplicación">
        {screen==='guide'&&existing?
          <button className="text-button" onClick={()=>visit({page:'budget',manual:true})}><ChevronLeft size={17}/>Volver al presupuesto</button>:
          <button className="text-button" onClick={()=>visit({page:'home'})}><ChevronLeft size={17}/>Volver al inicio</button>}
        {currencyControl}
      </header>}
      {screen==='home'&&<Welcome signedIn={account.signedIn} help={()=>show('help')} hasBudget={existing} hasGoals={!!plans.length||!!network.incoming.length} budget={budget} goals={goals} create={create}/>}
      {screen==='guide'&&<BudgetGuide ref={guideForm} signedIn={account.signedIn} key={guide.person+':'+guide.year}
        budget={{...book.budget,year:guide.year}} person={book.budget.people.find(m=>m.id===guide.person)??book.budget.people[0]}
        home={()=>visit({page:'home'})} close={()=>visit({page:'budget',manual:true})} mark={()=>markDirty(true)}
        years={Array.from({length:21},(_,i)=>book.budget.year-10+i).filter(y=>y===book.budget.year||!book.years[y])}
        onYear={year=>visit({page:'guide',year,person:guide.person})}
        onPerson={person=>visit({page:'guide',person,year:guide.year})}
        save={next=>{
          book.commit(next)
          if(book.selected)book.select(guide.person)
          go({page:'budget',manual:true})
          report(account.signedIn?'Presupuesto actualizado.':'Presupuesto guardado en este navegador.')
        }}/>}
      {screen==='budget'&&<Dashboard book={book} guide={()=>visit({page:'guide'})} startGoal={()=>visit({page:'editor',withBudget:true})} cloud={account.signedIn}/>}
      {screen==='goals'&&<Goals plans={plans} share={share} open={open} create={()=>create()} cloud={account.signedIn}
        remove={item=>{setToDelete(item);show('remove')}}/>}
      {screen==='editor'&&active&&network.error&&<div className="sharing-error" role="alert">
        No se pudieron actualizar los aportes compartidos. <button className="text-button" onClick={network.refresh}>Reintentar</button>
      </div>}
      {screen==='editor'&&<GoalWizard key={version} plan={p} active={active} preselected={preselected}
        team={team} invite={network.enabled?()=>active&&!dirty?share(active):save(false,{page:'goals'},true):undefined}
        inviteNeedsSave={!active||dirty} title={title} rename={v=>{rename(v);markDirty(true)}} patch={patch} result={r} canSave={canSave}
        plans={plans} open={open} goals={goals} create={()=>create()} save={save} error={error}
        onListing={listing=>changeCurrency(listing.currency,listing)}
        help={()=>show('help')} budgetYear={hasBudget?book.budget.year:undefined} sync={()=>show('sync')}/>}
    </main>
    {sharing&&<InviteDialog item={sharing} close={()=>share(null)}/>}
    {modal==='unshare'&&afterUnshare&&<Dialog title="¿Dejar de compartir la meta?" close={close}>
      <p>Al guardar {p.initialReady?'la inicial como cubierta':'la nueva moneda'} se retirarán las invitaciones y los aportes de las cuentas vinculadas. Para mantener la meta original, puedes guardar una copia en el resumen.</p>
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={()=>save(false,afterUnshare.to,afterUnshare.invite,true)}>Guardar sin participantes</button>
      </div>
    </Dialog>}
    {modal==='sync'&&<Dialog title="Usar el presupuesto anual" close={close}>
      {p.currency!==book.budget.currency?<p>El presupuesto está en {book.budget.currency}. Cambia la moneda de la meta a {book.budget.currency} para aplicar estos aportes.</p>:<>
        <p>Se reemplazarán los participantes locales y sus aportes con los ahorros previos y el saldo mensual medio de {book.selected?book.group[0]?.name:'todas las personas'} en {book.budget.year}.</p>
        <p>Si alguien tiene déficit, se descontará del total antes de repartir los aportes.</p>
        <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button><button className="btn primary" onClick={useNumbers}>Usar presupuesto</button></div>
      </>}
    </Dialog>}
    {modal==='help'&&<Dialog title="Cómo funciona Nido" close={close}>
      <h3>Organiza tu año</h3>
      <p>Usa «Presupuesto guiado» para completar tus ingresos, gastos diarios, pagos fijos y programados de una sola vez. Cambia la moneda desde la barra superior. Ajusta los días por semana de cada gasto. El equivalente mensual usa 52 semanas repartidas en 12 meses. Revisa el resumen y pulsa «Guardar presupuesto».</p>
      <p>En Presupuesto puedes registrar ingresos y gastos por persona. En Pagos fijos, usa el botón + de cualquier categoría para añadir gastos como una suscripción o el pago de la universidad. Puedes definir en qué meses se cobran. El saldo de cada mes ya descuenta esos pagos y los gastos puntuales.</p>
      <h3>Planifica pagos con fecha</h3>
      <p>En «Con fecha» o en el calendario de Pagos programados, indica el concepto, la primera fecha, el monto de cada pago y la frecuencia. Puedes registrar un cumpleaños, un mantenimiento o una renovación. Al crear otro año, elige «Solo pagos programados» para llevar únicamente los que se repiten.</p>
      <h3>Calcula tu sueldo neto en Perú</h3>
      <p>Elige Ingreso, Sueldo y luego «Sueldo bruto». Ajusta la pensión y las gratificaciones. Cambia el mes de la boleta para revisar el neto de cada pago. Si tu boleta ya muestra lo que recibiste, elige «Ya es neto» para registrarlo directamente.</p>
      <h3>Crea tus metas</h3>
      <p>Pulsa «Nueva meta» y selecciona una tarjeta. Dale un nombre e indica el monto o pega el enlace público de un anuncio. Comprueba el precio y la moneda. Añade los aportes, elige un plazo y revisa el resumen antes de guardar. Puedes volver a cualquier paso completado.</p>
      <p>Elige «Al contado» para ahorrar el precio completo o «Cuota inicial» para reunir solo el porcentaje que pagarás al comprar. Los gastos de compra se calculan sobre el precio total y se pagan al inicio.</p>
      <h3>Simula la compra con crédito</h3>
      <p>En «Inicial + crédito», marca «Ya tengo la inicial» si puedes cubrir ese pago y los gastos hoy. Si vas a ahorrar antes, el préstamo se calcula con el precio proyectado para el mes de compra. Se financia el saldo después de descontar la inicial.</p>
      <p>La simulación convierte la TEA en una tasa mensual equivalente y calcula cuotas fijas en meses iguales. Suma los seguros y cargos que indiques. Usa los datos de tu banco para comparar escenarios. Puedes consultar las <a href="https://www.pichincha.pe/sites/default/files/2026-03/Formulas-y-ejemplos-hipotecario-mi-vivienda%20v18.03.26.pdf#page=2" target="_blank" rel="noopener noreferrer">fórmulas hipotecarias de Banco Pichincha</a> y la <a href="https://www.sbs.gob.pe/usuarios/aprende-con-la-sbs/aprende-sobre-creditos" target="_blank" rel="noopener noreferrer">guía de la SBS sobre el costo del crédito</a>.</p>
      <h3>Reparte los aportes</h3>
      <p>Puedes ahorrar con otras personas. Introduce sus ahorros actuales y sus aportes de fin de mes o usa el saldo mensual medio de tu presupuesto. Cada meta se calcula por separado. Si ahorras para varias, reparte tu dinero entre ellas.</p>
      <h3>Comparte una meta</h3>
      <p>Con la sesión iniciada, entra en Metas de ahorro y elige «Crear usuario». Pulsa «Buscar usuarios» para encontrar a otra persona por su @usuario y elegir una meta. También puedes pulsar «Compartir» desde una meta guardada. Podrá aceptar o rechazar desde sus metas.</p>
      <p>Quienes acepten verán el objetivo y los aportes de la meta. Cada uno puede actualizar su parte. Si ya registraste a alguien manualmente, quita esa fila cuando acepte para evitar contar su ahorro dos veces. Las copias de la meta se crean sin invitados.</p>
      <h3>Calcula el plazo</h3>
      <p>«Calcular mi plazo» encuentra el primer mes en que alcanzas la meta con tus aportes. «Calcular mi aporte» usa la fecha elegida y reparte el aporte necesario en partes iguales, ajustando los centavos. Las tasas anuales se aplican con capitalización mensual. La proyección se limita a 100 años.</p>
      <h3>Accede desde otros dispositivos</h3>
      <p>Entra con Google para sincronizar tus presupuestos y metas. Los datos de invitado se guardan en este navegador y quedan separados de tu cuenta. El texto de los anuncios se procesa en tu dispositivo. Si importas un enlace, se envía al servidor la URL pública.</p>
      <div className="actions"><button className="btn primary" onClick={close}>Entendido</button></div>
    </Dialog>}
    {modal==='leave'&&<Dialog title="Tienes cambios sin guardar" close={close}>
      <p>Si sales sin guardar, perderás los cambios de {screen==='guide'?'este presupuesto':'esta meta'}.</p>
      <div className="actions">
        <button className="btn ghost" onClick={close}>Seguir editando</button>
        <button className="btn ghost" onClick={()=>go(destination)}>Descartar</button>
        {screen==='editor'&&canSave&&<button className="btn primary" onClick={()=>save(false,destination)}>Guardar y salir</button>}
      </div>
      {error&&<p className="error" role="alert">{error}</p>}
    </Dialog>}
    {modal==='remove'&&toDelete&&<Dialog title="Eliminar meta" close={close}>
      <p>Se eliminará «{toDelete.title}» de {where}. No se puede deshacer.</p>
      {network.outgoing.some(row=>row.goalId===toDelete.id)&&<p>También se retirará el acceso de las personas invitadas a esta meta.</p>}
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn danger" onClick={()=>store(plans.filter(item=>item.id!==toDelete.id))}>Eliminar</button></div>
    </Dialog>}
    {modal==='currency'&&<Dialog title={'Cambiar de '+cur+' a '+pending.cur} close={close}>
      {pending.listing&&<p>El precio del anuncio es {money(pending.listing.price,pending.cur)} {pending.cur}.</p>}
      <p>Si {pending.listing?'tus ahorros y aportes':'las cifras'} ya están en {pending.cur}, conserva los importes. Para convertirlos desde {cur}, indica el tipo de cambio.</p>
      {screen!=='editor'&&<p>El cambio se aplica a todas las personas del presupuesto de {screen==='guide'?guide.year:book.budget.year}. Las metas guardadas conservan su moneda.{screen==='guide'?' Se aplicará al guardar el formulario.':''}</p>}
      {screen!=='editor' && pending.cur==='PEN' && book.budget.people.some(person=>person.entries.some(e=>e.payroll)) &&
        <p>Los sueldos calculados recuperan siempre sus netos originales en soles. El cambio elegido se aplica a los demás importes.</p>}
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
