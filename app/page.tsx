import { fxFactor, loadRates, type FxRates } from '../src/exchange'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Check, CircleAlert, Globe2, LoaderCircle, X } from 'lucide-react'
import { Accounts, useAccount } from '../src/Account'
import { MailSession } from '../src/mail/Session'
import { BudgetGuide, type GuideCurrency } from '../src/BudgetGuide'
import { Dashboard } from '../src/Dashboard'
import { Goals } from '../src/Goals'
import { WishList } from '../src/wishes/WishList'
import type { TrashEntry } from '../src/wishes/trash'
import { readWishes } from '../src/wishes/list'
import { HomeSummary, type Period } from '../src/HomeSummary'
import { Sidebar, type Section } from '../src/Sidebar'
import { hasCare } from '../src/routines/careData'
import { hasFood } from '../src/food/model'
import { Notes } from '../src/notes/Notes'
import { Calendar } from '../src/calendar/Calendar'
import { CalendarContext, useCalendarAccess } from '../src/calendar/Access'
import { canSaveRoutines, canSaveSection } from '../src/storage'
import { Welcome } from '../src/Welcome'
import { useBook, budgetGoal } from '../src/useBook'
import { convertBudget } from '../src/budget'
import { savings } from '../src/planning'
import { membersFor, useNetwork } from '../src/Network'
import { InviteDialog } from '../src/Sharing'
import { asCurrency, currencyOptions, empty, goalFor, type Draft, type Goal, type Listing, type Saved } from '../src/model'
import { Choice, Dialog } from '../src/controls'
import { GoalWizard } from '../src/GoalWizard'
import './welcome.css'

const Planner=lazy(()=>import('../src/routines/Planner'))
const FoodPlanner=lazy(()=>import('../src/food/FoodPlanner'))
const storageKey='nido.savings.v1'
type Modal = 'help'|'remove'|'sync'|'leave'|'unshare'|null
type Page = Section|'editor'|'guide'
type Destination = {page:Exclude<Section,'movements'|'exercise'|'care'|'food'>,manual?:boolean}|{page:'exercise'|'care'|'food',date?:string}|{page:'movements',month?:number}|{page:'guide',person?:string,year?:number}|{page:'editor',item?:Saved,kind?:Goal,withBudget?:boolean}

function readGoals():Saved[] {
  try{
    const items=JSON.parse(localStorage.getItem(storageKey)||'[]')
    return Array.isArray(items)?items.filter(item=>item?.id&&item.plan?.people?.length):[]
  }catch{return []}
}

export default function Home(){
  return <Accounts><MailSession><Workspace/></MailSession></Accounts>
}
function Workspace(){
  const account=useAccount()
  const network=useNetwork()
  const [sharing,share]=useState<Saved|null>(null)
  const [afterUnshare,continueSave]=useState<{to:Destination,invite:boolean}>()
  const where=account.signedIn?'tu cuenta':'este navegador'
  const [screen,view]=useState<Page>('home')
  const calendarAccess=useCalendarAccess()
  const [sectionDate,setSectionDate]=useState<string>()
  // Esta copia solo vive en la pestaña y pertenece a la sesión actual.
  const [trash,setTrash]=useState<TrashEntry[]>([])
  const [wishGroup,setWishGroup]=useState('')
  const [ledgerMonth,focusLedger]=useState<number>()
  const [guide,setGuide]=useState({person:'',year:0,currency:'PEN'})
  const guideForm=useRef<GuideCurrency>(null)
  const [plans,setPlans]=useState<Saved[]>(()=>account.signedIn?account.data?.plans??[]:readGoals())
  const book=useBook(account.signedIn,account.data?.book,next=>account.save({book:next,plans}))
  const [period,setPeriod]=useState<Period>(()=>({
    month:book.budget.year===new Date().getFullYear()?new Date().getMonth()+1:1,annual:false
  }))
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
  const [converting,busy]=useState(false)
  const [rateError,rateFail]=useState(false)
  const active=plans.find(saved=>saved.id===id)
  const cur=screen==='guide'?guide.currency:screen==='editor'?p.currency:screen==='wishes'?book.record.wishes?.currency||book.budget.currency:book.budget.currency
  const hasBudget=book.group.some(member=>member.entries.length>0||member.saved>0)
  const existing=!!book.budget.actuals?.length||book.budget.people.some(member=>member.entries.length>0||member.saved>0||member.name!=='Tú')||book.budget.people.length>1
  const canSave=Number.isFinite(p.price)&&p.price>0&&p.years>0
  // La cuenta solo guarda las personas locales. Los aportes compartidos se leen por separado.
  const team=membersFor(network.outgoing,id,p)
  const r=savings(team.length?{...p,people:[...p.people,...team]}:p)

  useEffect(()=>{
    if(!status)return
    const timer=setTimeout(()=>{report('');rateFail(false)},3700)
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
    rateFail(false)
    markDirty(false)
    setSectionDate(to.page==='exercise'||to.page==='care'||to.page==='food'?to.date:undefined)
    focusLedger(to.page==='movements'?to.month:undefined)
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
    if(screen==='care'&&to.page==='care')return
    if(dirty){setDestination(to);show('leave')}
    else go(to)
  }
  const create=(kind?:Goal)=>visit({page:'editor',kind})
  const open=(item:Saved)=>visit({page:'editor',item})
  const goals=()=>visit({page:'goals'})
  const exercise=()=>visit({page:'exercise'})
  const care=()=>visit({page:'care'})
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
  function applyCurrency(next:string,factor:number,listing?:Listing,quotes?:FxRates){
    if(screen==='guide'){
      guideForm.current?.convert(next,factor,quotes)
      setGuide(previous=>({...previous,currency:next}))
    }else if(screen!=='editor')book.commit(convertBudget(book.budget,next,factor,quotes))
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
  async function changeCurrency(next:string,listing?:Listing){
    if(converting||next===cur&&!listing)return
    if(screen==='wishes'){
      book.saveWishes({...readWishes(book.record.wishes),currency:next})
      report('Los nuevos deseos usarán '+next+'. Los productos guardados conservan su moneda.')
      return
    }
    rateFail(false)
    const noAmounts=screen==='guide'?!guideForm.current?.hasAmounts:screen!=='editor'
      ?!book.budget.actuals?.length&&book.budget.people.every(member=>!member.entries.length&&!member.saved)
      :!p.people.some(person=>person.saved||person.monthly)&&!p.loan?.insurance&&!p.loan?.fees&&(!p.price||listing)
    if(next===cur||noAmounts)return applyCurrency(next,1,listing)
    busy(true)
    try{
      const quotes=await loadRates(cur,next)
      applyCurrency(next,fxFactor(quotes,cur,next),listing,quotes)
    }catch{
      rateFail(true)
      report('No se pudo convertir a '+next+'. Conservamos los importes en '+cur+'. Vuelve a intentarlo.')
    }finally{busy(false)}
  }
  function useNumbers(){
    const planned=budgetGoal(book.budget,book.selected,p)
    patch({people:planned.people,strategy:'monthly'})
    close()
    report('Aportes calculados con el saldo mensual medio de '+book.budget.year+'.')
  }
  const welcome=screen==='home'&&!account.signedIn&&!existing&&!plans.length&&Object.keys(book.years).length<=1
    &&!hasCare(book.record.care)&&!hasFood(book.record.food)&&!book.record.routines?.length&&!book.record.notes?.length&&!book.record.events?.length&&!calendarAccess.accounts.length
  const section=screen==='editor'?'goals':screen==='guide'?'budget':screen
  const currencyControl=<Choice label="Moneda" className="currency" options={currencyOptions}
    value={cur} onSelect={next=>changeCurrency(next)}><Globe2 size={20}/><span>Moneda</span><strong>{cur}</strong></Choice>
  return <CalendarContext.Provider value={calendarAccess}>
    <div className={welcome?undefined:'workspace'}>
      {!welcome&&<Sidebar active={section} visit={page=>visit({page})} busy={converting}
        currency={currencyControl} help={()=>show('help')}
        pending={network.incoming.some(i=>i.status==='pending')}/>}
      <main className="wrap" inert={converting}>
        {welcome?<Welcome help={()=>show('help')} budget={budget} create={()=>create()} wishes={()=>visit({page:'wishes'})} exercise={exercise} care={care}
          food={()=>visit({page:'food'})} notes={()=>visit({page:'notes'})} calendar={()=>visit({page:'calendar'})}/>:
          screen==='home'&&<HomeSummary book={book} plans={plans} exercise={exercise} care={care} signedIn={account.signedIn} period={period} change={setPeriod}
            open={open} create={create} goals={goals} budget={budget} guide={()=>visit({page:'guide'})}
            edit={month=>{book.select('');visit({page:'movements',month})}}/>}
        {(screen==='exercise'||screen==='care')&&<Suspense fallback={<p className="notice" role="status">Cargando planes…</p>}>
          <Planner key={screen} kind={screen} dirty={dirty} markDirty={markDirty} book={book} plans={plans} signedIn={account.signedIn} initialDate={sectionDate}/>
        </Suspense>}
        {screen==='food'&&<Suspense fallback={<p className="notice" role="status">Cargando alimentación…</p>}>
          <FoodPlanner food={book.record.food} warning={book.warning} initialDate={sectionDate} save={food=>{
            if(account.signedIn&&!canSaveSection(book.record,plans,'food',food))return false
            book.saveFood(food)
            return true
          }}/>
        </Suspense>}
        {screen==='notes'&&<Notes notes={book.record.notes??[]} warning={book.warning} save={notes=>{
          if(account.signedIn&&!canSaveSection(book.record,plans,'notes',notes))return false
          book.saveNotes(notes)
          return true
        }}/>}
        {screen==='calendar'&&<Calendar key={calendarAccess.owner} events={book.record.events??[]} routines={book.record.routines??[]}
          meals={book.record.food?.meals??[]} openFood={date=>visit({page:'food',date})}
          access={calendarAccess} openPlan={(page,date)=>visit({page,date})} warning={book.warning}
          products={book.record.care?.products??[]} saveRoutines={next=>{
            if(account.signedIn&&!canSaveRoutines(book.record,plans,next))return false
            book.saveRoutines(next)
            return true
          }}
          save={events=>{
            if(account.signedIn&&!canSaveSection(book.record,plans,'events',events))return false
            book.saveEvents(events)
            return true
          }}/>}
        {screen==='wishes'&&<WishList book={book} plans={plans} currency={cur} trash={trash} setTrash={setTrash}
          groupId={wishGroup} choose={setWishGroup}/>}
        {screen==='guide'&&<BudgetGuide plans={plans} ref={guideForm} key={guide.person+':'+guide.year}
          budget={{...book.budget,year:guide.year,...(book.budget.year!==guide.year?{actuals:undefined,ignoredMail:undefined}:{})}} person={book.budget.people.find(m=>m.id===guide.person)??book.budget.people[0]}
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
        {(screen==='budget'||screen==='movements')&&<Dashboard key={screen} book={book} movements={screen==='movements'}
          ledgerMonth={ledgerMonth} guide={()=>visit({page:'guide'})} startGoal={()=>visit({page:'editor',withBudget:true})} cloud={account.signedIn}/>}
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
    </div>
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
      <h3>Consulta tu resumen</h3>
      <p>En Inicio usa las flechas para cambiar de mes o elige «Anual». El saldo incluye a todas las personas del presupuesto. La barra azul refleja tus ahorros registrados hasta hoy. El tramo verde muestra cuánto alcanzarías al añadir el reparto previsto desde enero hasta el mes elegido.</p>
      <h3>Organiza tu año</h3>
      <p>Usa «Presupuesto guiado» para completar tus ingresos, gastos diarios, pagos fijos y programados de una sola vez. En «Moneda», en la barra superior, elige PEN, USD, EUR o MXN para tu presupuesto. Los importes del año se convierten automáticamente. Ajusta los días por semana de cada gasto. El equivalente mensual usa 52 semanas repartidas en 12 meses. Revisa el resumen y pulsa «Guardar presupuesto».</p>
      <p>En Presupuesto puedes registrar ingresos y gastos por persona. En Pagos fijos, usa el botón + de cualquier categoría para añadir gastos como una suscripción o el pago de la universidad. Puedes definir en qué meses se cobran. El saldo de cada mes ya descuenta esos pagos y los gastos puntuales.</p>
      <h3>Revisa tus movimientos</h3>
      <p>En «Movimientos» puedes buscar, editar y eliminar registros. Filtra por año, persona, tipo y mes. Si haces trabajos freelance, pulsa «Ingreso freelance» cuando sepas el monto neto. Elige el mes en que lo cobraste y solo se sumará a ese mes.</p>
      <h3>Planifica pagos con fecha</h3>
      <p>En «Con fecha», pulsa + junto a Cumpleaños, Mantenimiento u otra categoría. Indica la fecha, el monto y la frecuencia. Pulsa «Listo» para cerrar la fila. Puedes añadir varios pagos por categoría y revisarlos en el calendario. Al crear otro año, elige «Solo pagos programados» para llevar únicamente los que se repiten.</p>
      <p>Pulsa la campana junto a un pago en Inicio o en el calendario del presupuesto. Elige la cuenta, la hora y el aviso. Cada fecha se agrega por separado a Google Calendar y el monto queda en Nido.</p>
      <h3>Apariencia y notificaciones</h3>
      <p>Abre «Apariencia» en la barra superior para elegir Claro, Oscuro o Sistema. En «Notificaciones» configura el aviso que prefieres para las citas nuevas. La campana junto a cada plan de «Ejercicios» o «Cuidado corporal» crea una serie semanal privada. Puedes cambiar o eliminar los avisos en Google Calendar. Para recibirlos en tu celular, permite las notificaciones de Google Calendar con esa cuenta.</p>
      <h3>Planifica tus comidas</h3>
      <p>En «Alimentación», elige un día del menú y añade un plato libre o una receta. Ajusta las porciones para calcular cuánto necesitas. Puedes ver las comidas en el calendario de Nido sin enviarlas a Google.</p>
      <p>«Compras» reúne los ingredientes de la semana y descuenta lo que tienes en «Despensa». Usa los mismos nombres y unidades compatibles. También puedes agregar otros productos. Marcar una compra sirve para seguir tu avance en la tienda. Registra por separado lo que guardas en la despensa.</p>
      <h3>Guarda tus notas</h3>
      <p>En Notas puedes guardar un título, un texto o ambos. Elige un color, fija los apuntes importantes y encuentra cualquier nota con el buscador.</p>
      <h3>Consulta tu calendario</h3>
      <p>Elige un día y pulsa «Nuevo evento». Puedes definir horarios o marcar «Todo el día». Abre un evento para cambiarlo o eliminarlo. Puedes mostrar u ocultar entrenamientos, cuidados y comidas por separado. Si tenías otras actividades, ábrelas en «Actividades anteriores» para editarlas o pasarlas a una de las dos secciones.</p>
      <p>En Calendario, pulsa «Conectar Google Calendar» para tu cuenta principal o «Agregar correo» para conectar más cuentas de Google. Autoriza cada una y usa el ojo para mostrar u ocultar sus citas.</p>
      <p>Si iniciaste sesión, deja marcada «Mantener la conexión en mi cuenta de Nido» al autorizar cada calendario. Al abrir Nido en otro dispositivo con la misma cuenta, verás tus calendarios. Si Google retira el permiso, pulsa «Reconectar». Como invitado o con la casilla desmarcada, el acceso dura hasta que recargues, cierres la pestaña o venza el permiso.</p>
      <p>En «Nuevo evento», elige el correo donde guardar tu cita privada sin invitados. Para mover una cita de Nido, ábrela, elige «Google Calendar» y el correo, y pulsa «Mover a Google Calendar».</p>
      <h3>Ejercicios</h3>
      <p>Elige un entrenamiento en «Plantillas» o crea uno con tus ejercicios, series, repeticiones, peso y descansos. En «Agenda», marca lo que terminaste o anota los resultados de cada serie. «Progreso» reúne tus registros anteriores.</p>
      <h3>Cuidado corporal</h3>
      <p>Registra tus productos y vincúlalos a cada paso de tu plan. Elige los días y la hora, marca tus cuidados al terminarlos y anota tus sensaciones en «Diario». Actualiza el nivel de cada producto a mano y revisa cuáles están por vencer.</p>
      <h3>Guarda lo que te gustaría comprar</h3>
      <p>En Deseos, abre un grupo y pega una foto o agrega un producto por nombre. El formulario selecciona ese grupo. Puedes marcar de una a tres estrellas al crear o editar un deseo y también desde su tarjeta. Toca la misma estrella para quitar la prioridad.</p>
      <p>Usa el lápiz para editar un grupo o producto y el cesto para eliminarlo. Podrás restaurarlo en «Papelera» hasta que recargues o cierres la pestaña.</p>
      <p>Pulsa «Generar wishlist», marca los productos que quieras compartir y revisa la vista previa. Al marcar «Ya lo compré», el artículo pasa a Comprados y deja de aparecer en el generador. Si quieres contar la compra como gasto, confírmala en Movimientos.</p>
      <h3>Compara tu presupuesto con tus movimientos reales</h3>
      <p>En Movimientos, conecta Gmail u Outlook para revisar avisos en este navegador. Cada ingreso o gasto detectado queda pendiente hasta que lo confirmes. Si pagaste en efectivo, pulsa «Registrar movimiento real». Cambia el período para comparar el presupuesto con lo confirmado. Los movimientos planificados se editan por separado al final de la página.</p>
      <h3>Organiza tus sueldos</h3>
      <p>En el primer paso del presupuesto, usa «Agregar sueldo» por cada trabajo fijo. En «Pagos de este trabajo», elige el concepto y el mes de cobro. Si conoces el depósito final, elige «Neto». Para simular un sueldo adicional, selecciona «Pago extra», «Bruto» y «Usar sueldo bruto».</p>
      <p>Los extras brutos requieren un sueldo bruto fijo. Nido calcula la <a href="https://www.sunat.gob.pe/legislacion/renta/regla/cap10.pdf#page=18" target="_blank" rel="noreferrer">quinta adicional</a> comparando el impuesto anual con y sin los extras de ese mes. Verifica en tu boleta si corresponde descontar AFP u ONP. La proyección cuenta el pago una sola vez y ajusta los meses siguientes.</p>
      <p>El ahorro previo se indica en el resumen del último paso. Puedes revisar los demás ingresos en Movimientos y asociar un cobro puntual a un trabajo.</p>
      <h3>Calcula tu sueldo neto en Perú</h3>
      <p>Elige Ingreso, Sueldo y luego «Sueldo bruto». Junto al monto elige la moneda en que te pagan. Nido calcula la planilla en soles y convierte el neto a la moneda del presupuesto con una cotización de referencia. Ajusta la pensión y las gratificaciones. Cambia el mes de la boleta para revisar el neto de cada pago. Si tu boleta ya muestra lo que recibiste, elige «Ya es neto» para registrarlo directamente.</p>
      <p>Si tienes varios sueldos brutos fijos de enero a diciembre, la simulación calcula la quinta categoría sobre el total por persona y la descuenta en el empleo de mayor remuneración. Supone que has informado a tus empleadores como indica <a href="https://orientacion.sunat.gob.pe/obligaciones-si-cuentas-con-mas-de-un-empleador" target="_blank" rel="noreferrer">SUNAT</a>. Los importes netos se suman directamente. Una boleta aislada mantiene su cálculo individual.</p>
      <h3>Crea tus metas</h3>
      <p>Pulsa «Nueva meta» y selecciona una tarjeta. Dale un nombre e indica el monto o pega el enlace público de un anuncio. Comprueba el precio y la moneda. Añade los aportes, elige un plazo y revisa el resumen antes de guardar. Puedes volver a cualquier paso completado.</p>
      <p>Elige «Al contado» para ahorrar el precio completo o «Cuota inicial» para reunir solo el porcentaje que pagarás al comprar. Los gastos de compra se calculan sobre el precio total y se pagan al inicio.</p>
      <h3>Simula la compra con crédito</h3>
      <p>En «Inicial + crédito», marca «Ya tengo la inicial» si puedes cubrir ese pago y los gastos hoy. Si vas a ahorrar antes, el préstamo se calcula con el precio proyectado para el mes de compra. Se financia el saldo después de descontar la inicial.</p>
      <p>La simulación convierte la TEA en una tasa mensual equivalente y calcula cuotas fijas en meses iguales. Suma los seguros y cargos que indiques. Usa los datos de tu banco para comparar escenarios. Puedes consultar las <a href="https://www.pichincha.pe/sites/default/files/2026-03/Formulas-y-ejemplos-hipotecario-mi-vivienda%20v18.03.26.pdf#page=2" target="_blank" rel="noopener noreferrer">fórmulas hipotecarias de Banco Pichincha</a> y la <a href="https://www.sbs.gob.pe/usuarios/aprende-con-la-sbs/aprende-sobre-creditos" target="_blank" rel="noopener noreferrer">guía de la SBS sobre el costo del crédito</a>.</p>
      <h3>Reparte los aportes</h3>
      <p>Puedes ahorrar con otras personas. Introduce sus ahorros actuales y sus aportes de fin de mes o usa el saldo mensual medio de tu presupuesto. Las simulaciones de cada meta son independientes.</p>
      <p>Tras descontar los gastos y reservar lo necesario para los meses con déficit, Nido reparte el saldo automáticamente. Por defecto destina el 70 % a tus metas, el 20 % a emergencias y el 10 % a ahorro libre. Las metas pendientes comparten su parte por igual. Si ya están cubiertas, el sobrante pasa al ahorro libre. Pulsa «Ajustar» en Inicio o en el presupuesto guiado para cambiar los porcentajes. Es una proyección sin transferencias de dinero.</p>
      <h3>Comparte una meta</h3>
      <p>Con la sesión iniciada, entra en Metas de ahorro y elige «Crear usuario». Pulsa «Buscar usuarios» para encontrar a otra persona por su @usuario y elegir una meta. También puedes pulsar «Compartir» desde una meta guardada. Podrá aceptar o rechazar desde sus metas.</p>
      <p>Quienes acepten verán el objetivo y los aportes de la meta. Cada uno puede actualizar su parte. Si ya registraste a alguien manualmente, quita esa fila cuando acepte para evitar contar su ahorro dos veces. Las copias de la meta se crean sin invitados.</p>
      <h3>Calcula el plazo</h3>
      <p>«Calcular mi plazo» encuentra el primer mes en que alcanzas la meta con tus aportes. «Calcular mi aporte» usa la fecha elegida y reparte el aporte necesario en partes iguales, ajustando los centavos. Las tasas anuales se aplican con capitalización mensual. La proyección se limita a 100 años.</p>
      <h3>Accede desde otros dispositivos</h3>
      <p>Entra con Google para sincronizar tus presupuestos, metas, deseos, ejercicios, cuidados, comidas, notas y eventos de Nido. Los datos de invitado se guardan en este navegador y quedan separados de tu cuenta. El texto de los anuncios se procesa en tu dispositivo. Si importas un enlace, se envía al servidor la URL pública.</p>
      <div className="actions"><button className="btn primary" onClick={close}>Entendido</button></div>
    </Dialog>}
    {modal==='leave'&&<Dialog title="Tienes cambios sin guardar" close={close}>
      <p>Si sales sin guardar, perderás los cambios de {screen==='guide'?'este presupuesto':screen==='care'?'tu entrada del diario':'esta meta'}.</p>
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
    {converting&&<div role="status" className="toast"><LoaderCircle size={18} className="spin"/>Convirtiendo importes…</div>}
    {status&&!converting&&<div role="status" className="toast">{rateError?<CircleAlert size={18}/>:<Check size={18}/>}{status}<button className="clear" aria-label="Cerrar aviso" onClick={()=>report('')}><X size={16}/></button></div>}
  </CalendarContext.Provider>
}
