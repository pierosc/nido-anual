import { Gallery } from './Gallery'
import { useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, Download, ListChecks, Minus, Plus, ReceiptText, RotateCcw, Users } from 'lucide-react'
import { Choice, Dialog } from './controls'
import { type BudgetState } from './useBook'
import { Bars, Distribution, Highlights } from './Overview'
import { copyScheduled, intervalOf, daysInMonth, exportCSV, monthNames, summarize } from './budget'
import { Ledger, type LedgerAction } from './Ledger'
import { Activity } from './mail/Activity'
import { todayInLima } from './mail/records'
import '../app/budget.css'

type Props={
  book:BudgetState, ledgerMonth?:number, startGoal:()=>void, cloud:boolean, guide:()=>void,
  movements:boolean, switchPage:()=>void
}

export function Dashboard({book,startGoal,cloud,guide,ledgerMonth,movements,switchPage}:Props){
  const [nextYear,setYear]=useState<number|null>(null)
  const [reset,ask]=useState(false)
  const [action,setAction]=useState<LedgerAction>(null)
  const {budget,group,selected,select,commit,yearStart}=book
  const {year,currency,people}=budget
  const activity=useRef<{manual:()=>void}>(null)
  const [filter,setFilter]=useState({year,month:ledgerMonth??(year===Number(todayInLima().slice(0,4))?Number(todayInLima().slice(5,7)):0)})
  const period=year===filter.year?filter.month:0
  const changePeriod=(month:number)=>setFilter({year,month})
  const hasMovements=group.some(p=>p.entries.length>0)
  const hasData=!!budget.actuals?.length||people.length>1 || people.some(p=>p.entries.length || p.saved || p.name!=='Tú')
  const years=Array.from(new Set([...Object.keys(book.years).map(Number),...Array.from({length:21},(_,n)=>year-10+n)])).sort((a,b)=>a-b)
  const summary=summarize(group)
  function download(){
    const file = new Blob([exportCSV({...budget,people:group})],{type:'text/csv;charset=utf-8'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(file)
    a.download='presupuesto-'+year+'-'+currency+'.csv'
    a.click()
    window.setTimeout(()=>URL.revokeObjectURL(a.href),1200)
  }
  return <>
    <div className={'annual-header'+(movements?' movements-header':'')}>
      <div><h1>{movements?'Movimientos':'Presupuesto anual'}</h1>
        {movements?<div className="movements-note">
          <span>Ingresos y gastos de {year} · {currency}</span>
          {!cloud&&<button className="text-button" onClick={switchPage}><ChevronLeft size={16}/>Volver al presupuesto</button>}
        </div>:<div className="year-actions">
          <span>{cloud?'Presupuesto de tu cuenta':'Solo en este navegador'}</span>
          {hasData && <button onClick={()=>ask(true)}><RotateCcw size={14}/>Reiniciar año</button>}
        </div>}
      </div>
      <div className="annual-actions">
        <Choice label="Año del presupuesto" value={String(year)} options={years.map(y=>[String(y),y+(book.years[y]?' · Guardado':'')])} onSelect={v=>{if(book.years[+v] || !hasData)yearStart(+v);else setYear(+v)}}>
          <CalendarDays size={18}/>{year}
        </Choice>
        {movements&&<Choice label="Período de movimientos reales" value={String(period)} onSelect={m=>changePeriod(+m)}
          options={['Todo el año',...monthNames].map((name,i)=>[String(i),name])}/>}
        {people.length>1 && <Choice label="Filtrar por persona" value={selected} options={[[ '', 'Todas las personas' ], ...people.map(p=>[p.id,p.name] as [string,string])]} onSelect={select}>
          <Users size={18}/><span>{selected?group[0]?.name:'Todas las personas'}</span>
        </Choice>}
        {movements?<div className="movements-add">
          <button className="btn primary" onClick={()=>activity.current?.manual()}><Plus size={18}/>Registrar movimiento real</button>
        </div>:<>
          <button className="btn primary" onClick={guide}><ListChecks size={19}/>Presupuesto guiado</button>
          {!cloud&&<button className="btn subtle" onClick={switchPage}><ReceiptText size={18}/>Movimientos</button>}
        </>}
      </div>
    </div>
    {book.warning&&<p className="notice">El navegador bloqueó el guardado. Descarga tu presupuesto antes de salir.</p>}
    <div className={movements?'dashboard movements-page':'dashboard'}>
      {movements&&<Activity ref={activity} key={'activity-'+year} budget={budget} selected={selected} commit={commit} select={select}
        month={period} change={changePeriod}/>}
      {!movements&&(hasMovements ? <Highlights summary={summary} cur={currency}/> : <section className="ledger-welcome">
        <Gallery start={2}/>
        <h2>Registra tu primer movimiento</h2>
        <p>Elige un ingreso o un gasto de {year}. Puede ser de un solo mes o repetirse cada mes.</p>
        <div className="register-actions">
          <button className="btn primary" onClick={()=>setAction('addIncome')}><Plus size={18}/>Registrar ingreso</button>
          <button className="btn ledger-first-cost" onClick={()=>setAction('addEntry')}><Minus size={18}/>Registrar gasto</button>
        </div>
      </section>)}
      <Ledger key={year} movements={movements} ledgerMonth={movements?period:0} changePeriod={changePeriod} budget={budget} selected={selected} select={select} commit={commit}
        startGoal={startGoal} action={action} setAction={setAction}>
        {!movements&&hasMovements && <div className="analytics">
          <Bars summary={summary} cur={currency}/>
          {summary.expenses>0 ? <Distribution summary={summary} cur={currency}/> :
            <section className="panel ledger-no-costs">
              <h2>Gastos por categoría</h2>
              <p>Agrega un gasto para ver cómo se distribuye tu dinero.</p>
              <button className="btn subtle" onClick={()=>setAction('addEntry')}><Plus size={17}/>Registrar gasto</button>
            </section>}
        </div>}
      </Ledger>
      {!movements&&(hasMovements || group.some(p=>p.saved)) && <div className="annual-foot">
        <span>Presupuesto de {year} en {currency}{people.length>1?' · '+(selected?group[0]?.name:'Todas las personas'):''}</span>
        <button className="text-button" onClick={download}><Download size={17}/>Descargar CSV</button>
      </div>}
    </div>
    {reset && <Dialog title={'Reiniciar '+year} close={()=>ask(false)}>
      <p>Se eliminarán las personas y los movimientos reales y presupuestados de {year}. Se conservarán los demás años y tus planes de ahorro.</p>
      <div className="actions"><button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
        <button className="btn danger" onClick={()=>{book.clear();ask(false)}}>Reiniciar año</button></div>
    </Dialog>}
    {nextYear!==null&&<Dialog title={'Presupuesto de '+nextYear} close={()=>setYear(null)}>
      <p>Puedes empezar en blanco o copiar el plan de {year}, incluidos tus ahorros previos y los gastos puntuales. Los movimientos reales quedan en su año original.</p>
      {people.some(p=>p.entries.some(e=>intervalOf(e)>0))&&<>
        <p>También puedes traer solo los pagos con fecha que se repiten. Se mantendrán los intervalos y se ajustarán las fechas de los meses cortos.</p>
        <button className="btn subtle copy-payments" onClick={()=>{book.commit(copyScheduled(budget,nextYear));book.select('');setYear(null)}}>
          <CalendarDays size={17}/>Solo pagos programados
        </button>
      </>}
      {daysInMonth(nextYear,2)===28 && people.some(person=>person.entries.some(e=>e.month===2 && e.birthdayDay===29)) &&
        <p>Los cumpleaños del 29 de febrero pasarán al 28 de febrero de {nextYear}.</p>}
      {people.some(person=>person.entries.some(e=>e.payroll)) &&
        <p>Al copiar un sueldo bruto se recalcularán sus descuentos para {nextYear}. Revisa la UIT y las tasas en cada sueldo. Si faltan valores del año, se usan referencias de 2026.</p>}
      <div className="actions"><button className="btn ghost" onClick={()=>{yearStart(nextYear);setYear(null)}}>En blanco</button>
        <button className="btn primary" onClick={()=>{yearStart(nextYear,true);setYear(null)}}>Copiar {year}</button></div>
    </Dialog>}
  </>
}
