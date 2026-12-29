import { useMemo } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChartColumnBig, ChevronDown } from 'lucide-react'
import { monthNames, type Budget } from '../budget'
import { money } from '../model'
import { compareBudget, type ComparisonLine } from './compare'
import '../../app/comparison.css'

type Props = { budget: Budget, month: number, selected: string, compact?: boolean }

function ComparisonRow({line, name, currency, type}:{
  line: ComparisonLine, name: string, currency: string, type: 'income'|'expenses'|'category'
}) {
  const {planned,actual,difference} = line
  const income = type === 'income'
  const Icon = income ? ArrowDownLeft : ArrowUpRight
  const limit = Math.max(planned, actual ?? 0)
  const width = (n:number) => limit ? 100*n/limit+'%' : '0%'
  const tone = difference && difference > 0 && planned>0 ? (income ? 'above' : 'excess') : ''
  return <div className={'compare-row '+type+' '+tone}>
    <div className="compare-concept">
      {type!=='category'&&<span><Icon size={17} aria-hidden="true"/></span>}
      <b>{name}</b>
      {actual!==null&&planned>0&&<div className="compare-track" aria-hidden="true">
        <i style={{width:width(Math.min(planned,actual))}}/>
        {actual>planned&&<i style={{width:width(actual-planned)}}/>}
      </div>}
    </div>
    <dl>
      <div><dt>Presupuesto</dt><dd>{!planned&&actual!==null?'Sin plan':money(planned,currency)}</dd></div>
      <div><dt>Real</dt><dd>{actual===null?'Sin datos':money(actual,currency)}</dd></div>
      <div><dt>Diferencia</dt><dd>{difference===null?'—':difference===0?'Igual':
        money(Math.abs(difference),currency)+(difference>0?' más':' menos')}</dd></div>
    </dl>
  </div>
}

export function Comparison({budget,month,selected,compact}: Props) {
  const {count,expenses,income,categories} = useMemo(
    ()=>compareBudget(budget,month,selected), [budget,month,selected])
  const {currency,year} = budget
  if (compact && !count) return null
  return <section className="panel money-comparison" aria-label="Presupuesto vs. real">
    <div className="compare-heading">
      <h2><span className="tile"><ChartColumnBig size={20} aria-hidden="true"/></span>Presupuesto vs. real</h2>
      <span>{month ? monthNames[month-1]+' de '+year : 'Todo '+year}
        {count>0&&' · '+count+(count===1?' movimiento confirmado':' movimientos confirmados')}</span>
    </div>
    <div className="compare-columns" aria-hidden="true"><span>Presupuesto</span><span>Real</span><span>Diferencia</span></div>
    <ComparisonRow name="Gastos" line={expenses} currency={currency} type="expenses"/>
    <ComparisonRow name="Ingresos" line={income} currency={currency} type="income"/>
    {!count&&<p className="compare-note">Aún no hay movimientos confirmados en este período. Cuando registres un ingreso o gasto real, verás la diferencia con tu presupuesto.</p>}
    {!compact&&expenses.actual!==null&&<details className="compare-details">
      <summary>Gastos por categoría ({categories.length}) <ChevronDown size={16} aria-hidden="true"/></summary>
      {categories.map(row=><ComparisonRow key={row.name} name={row.name} line={row} currency={currency} type="category"/>)}
    </details>}
  </section>
}
