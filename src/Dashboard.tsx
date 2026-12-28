import { useState } from 'react'
import { CalendarDays, Download, Plus, RotateCcw, Users } from 'lucide-react'
import { Choice, Dialog } from './controls'
import { type BudgetState } from './useBook'
import { Bars, Distribution, Highlights } from './Overview'
import { exportCSV, summarize } from './budget'
import { Ledger } from './Ledger'
import '../app/budget.css'

export function Dashboard({book,startGoal,cloud}:{book:BudgetState,startGoal:()=>void,cloud:boolean}){
  const [nextYear,setYear]=useState<number|null>(null)
  const [reset,ask]=useState(false)
  const [action,setAction]=useState<'addEntry'|'addMember'|null>(null)
  const {budget,group,selected,select,commit,yearStart}=book
  const {year,currency,people}=budget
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
    <div className="annual-header">
      <div><h1>Presupuesto anual</h1>
        <div className="year-actions">{book.demo?<><span>Datos de ejemplo</span><button onClick={()=>ask(true)}>Empezar de cero</button></>:
          <><span>{cloud?'Presupuesto de tu cuenta':'Guardado en este navegador'}</span>
          <button onClick={()=>ask(true)}><RotateCcw size={14}/>Reiniciar año</button></>}</div>
      </div>
      <div className="annual-actions">
        <Choice label="Año del presupuesto" value={String(year)} options={years.map(y=>[String(y),y+(book.years[y]?' · Guardado':'')])} onSelect={v=>{if(book.years[+v])yearStart(+v);else setYear(+v)}}>
          <CalendarDays size={18}/>{year}
        </Choice>
        <Choice label="Filtrar por persona" value={selected} options={[[ '', 'Todas las personas' ], ...people.map(p=>[p.id,p.name] as [string,string])]} onSelect={select}>
          <Users size={18}/><span>{selected?group[0]?.name:'Todas las personas'}</span>
        </Choice>
        <button className="btn primary" onClick={()=>setAction('addEntry')}><Plus size={19}/>Agregar movimiento</button>
      </div>
    </div>
    {book.warning&&<p className="notice">El navegador bloqueó el guardado. Descarga tu presupuesto antes de salir.</p>}
    <div className="dashboard">
      <Highlights summary={summary} cur={currency}/>
      <div className="analytics">
        <Bars summary={summary} cur={currency}/>
        <Distribution summary={summary} cur={currency}/>
      </div>
      <Ledger key={year} budget={budget} selected={selected} select={select} commit={commit}
        startGoal={startGoal} action={action} setAction={setAction}/>
      <div className="annual-foot">
        <span>Presupuesto de {year} en {currency} · {selected?group[0]?.name:'Todas las personas'}</span>
        <button className="text-button" onClick={download}><Download size={17}/>Descargar CSV</button>
      </div>
    </div>
    {reset && <Dialog title={book.demo?'Empezar tu presupuesto':'Reiniciar '+year} close={()=>ask(false)}>
      <p>{book.demo?'Quita los datos de ejemplo para registrar tus propios ingresos y gastos.':'Se eliminarán las personas y los movimientos de '+year+'. Se conservarán los demás años y tus planes de ahorro.'}</p>
      <div className="actions"><button className="btn ghost" onClick={()=>ask(false)}>Cancelar</button>
        <button className={'btn '+(book.demo?'primary':'danger')} onClick={()=>{book.clear();ask(false)}}>{book.demo?'Empezar':'Reiniciar año'}</button></div>
    </Dialog>}
    {nextYear!==null&&<Dialog title={'Presupuesto de '+nextYear} close={()=>setYear(null)}>
      <p>Puedes empezar en blanco o copiar los datos de {year}, incluidos los ahorros previos y los movimientos de un solo mes.</p>
      <div className="actions"><button className="btn ghost" onClick={()=>{yearStart(nextYear);setYear(null)}}>En blanco</button>
        <button className="btn primary" onClick={()=>{yearStart(nextYear,true);setYear(null)}}>Copiar {year}</button></div>
    </Dialog>}
  </>
}
