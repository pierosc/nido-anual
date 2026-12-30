import { useState, type CSSProperties } from 'react'
import { CalendarDays, ChartNoAxesCombined, Clock3, Download, PiggyBank, Wallet } from 'lucide-react'
import type { Result } from './finance'
import { Heading } from './controls'
import { GoalArt } from './GoalArt'
import { dateAt, money, num, span, symbol, type Draft } from './model'

type Props = {plan:Draft,r:Result, now:Date}
export function Summary({plan,r,now}:Props) {
  const {months,saved,target,monthly,remaining,progress}=r
  const ready=plan.price>0
  const label=!ready?'Indica el monto':months===0&&plan.mode==='down'?'Inicial lista':span(months)
  const cash=(n:number)=>money(n,plan.currency)
  const graphic=['Departamento','Terreno','Otra meta'].includes(plan.kind)
  return <section className="panel summary" aria-label="Resumen de ahorro">
    <div className={'picture'+(graphic?' illustrated':plan.kind==='Auto'?' on-road':plan.kind==='Viaje'?' coast':'')}>
      {graphic&&<GoalArt kind={plan.kind}/>}
      <div className="summary-copy" aria-live="polite" aria-atomic="true">
        <span className="kicker"><Clock3 size={18}/> {plan.strategy==='deadline'&&months?'Plazo elegido':plan.mode==='down'?'Tiempo hasta la inicial':'Tiempo estimado'}</span>
        <div className={'duration'+(label.length>15?' long':'')}>{label}</div>
        {ready&&months!==null?<span className="date"><CalendarDays size={17}/>{months?dateAt(months,now):'Disponible hoy'}</span>:
          <p className="no-date">{ready?(monthly?'La meta supera los 100 años con estos datos.':'Revisa tu aporte mensual.'):'Escribe un monto o pega un enlace.'}</p>}
      </div>
    </div>
    {ready&&<div className="summary-body">
      <div className="progress-title">Progreso de ahorro <strong>{ready?num(progress,1):'0'}%</strong></div>
      <div role="progressbar" aria-label="Progreso de ahorro" aria-valuenow={ready?progress:0} className="bar">
        <span style={{width:(ready?progress:0)+'%'}}/>
      </div>
      <div className="bar-labels"><span><b>{cash(saved)}</b> ahorrados</span><span>{plan.annualGrowth&&months?'Meta proyectada':'Meta'} <b>{ready?cash(target):'—'}</b></span></div>
      <div className="totals">
        <div><div className="total-icon aqua"><PiggyBank size={22}/></div>
          <div><span>Ahorro mensual</span><strong>{cash(monthly)}</strong></div></div>
        <div><div className="total-icon peach"><Wallet size={21}/></div>
          <div><span>Falta ahorrar</span><strong>{ready?cash(remaining):'—'}</strong></div></div>
      </div>
    </div>}
  </section>
}

const abbreviate = (n:number)=>n>=1e12?num(n/1e12,1)+' B':n>=1e6?num(n/1e6,1)+' M':n>=1e3?num(n/1e3,1)+'k':num(n,1)
function csv({plan,r,now}:Props) {
  const rows=[['Mes','Fecha','Ahorro ('+plan.currency+')','Meta ('+plan.currency+')','Pendiente ('+plan.currency+')'],
    ...r.series.map(p=>[p.month,dateAt(p.month,now),p.savings.toFixed(2),p.target.toFixed(2),Math.max(0,p.target-p.savings).toFixed(2)])]
  const blob = new Blob(['\uFEFF'+rows.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download='nido-proyeccion-'+plan.currency+'.csv'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
export function Projection(props:Props){
  const {plan,r,now}=props
  const [hover,show]=useState<number|null>(null)
  const points=r.series, end=points.length-1
  const high=Math.max(1,r.projectedSavings,r.projectedTarget)
  const base=10**Math.floor(Math.log10(high/4))
  const tick=[1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,10].find(d=>d*4*base>=high) || 10
  const max=tick*base*4
  const x=(m:number)=>m/end*400
  const y=(value:number)=>172-168*value/max
  const path=(key:'savings'|'target')=>points.map(p=>x(p.month)+','+y(p[key])).join(' ')
  const active = hover!==null ? points[Math.max(0,Math.min(end,hover))] : null
  const cur = plan.currency
  const interval=end<12?Math.min(end,4):Math.min(6,Math.ceil(end/12))
  return <section className="panel projection">
    <Heading icon={ChartNoAxesCombined} tool={<button className="icon-button" disabled={!plan.price} aria-label="Descargar proyección CSV" title="Descargar proyección CSV" onClick={()=>csv(props)}><Download size={19}/></button>}>
      Proyección de ahorro
    </Heading>
    {plan.price>0?<><div className="legend"><span>Ahorro acumulado</span><span>Meta</span></div>
    <div className="plot" role="group" aria-label="Proyección mensual">
      <div className="y-labels">{[4,3,2,1,0].map(i=><span key={i}>{symbol(cur)}{abbreviate(i*max/4)}</span>)}</div>
      <div className="plot-area">
        <svg className="graph" viewBox="0 0 400 176" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#366afb" stopOpacity=".26"/><stop offset="100%" stopColor="#366afb" stopOpacity=".015"/></linearGradient></defs>
          {[0,1,2,3,4].map(i=><line key={i} x1="0" x2="400" y1={4+i*42} y2={4+i*42} stroke="var(--line)" strokeDasharray={i===4?'':'4 4'}/>)}
          <polygon points={'0,172 '+path('savings')+' 400,172'} fill="url(#area)"/>
          <polyline points={path('target')} fill="none" stroke="#f69c45" strokeWidth="2.3" strokeDasharray="6 5" vectorEffect="non-scaling-stroke"/>
          <polyline points={path('savings')} strokeLinejoin="round" fill="none" stroke="var(--blue)" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
          {active && <line x1={x(active.month)} x2={x(active.month)} y1={4} y2={172} stroke="#91a5d6" strokeDasharray="3 4"/>}
        </svg>
        {[0,...Array.from({length:interval},(_,i)=>Math.round((i+1)*end/interval))].map(m=>
          <span key={m} className="node" style={{left:m/end*100+'%', top:y(points[m].savings)/1.76+'%'}}/>)}
        <div className="years">{Array.from({length:interval+1},(_,i)=>Math.round(end*i/interval)).map(m=>
          <span key={m}>{m===0?'Hoy':m%12===0?'Año '+m/12:m<120?m+' m':num(m/12,1)+' a'}</span>)}</div>
        <input className="chart-slider" type="range" aria-label="Ver detalle por mes" aria-valuetext={active?dateAt(active.month,now)+' · '+money(active.savings,cur):'Sin selección'}
          min={0} max={end} value={active?.month??0}
          onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect(); show(Math.round((e.clientX-b.left)/b.width*end))}}
          onChange={e=>show(Number(e.target.value))} onBlur={()=>show(null)} onFocus={()=>show(v=>v??0)}
          onPointerLeave={()=>show(null)}/>
        {active && <div className="tooltip" style={{'--x':active.month/end*100+'%'} as CSSProperties}>
          <b>{dateAt(active.month,now)}</b>
          <span>Ahorro {money(active.savings,cur)}</span>
          <span>Meta {money(active.target,cur)}</span>
        </div>}
      </div>
    </div>
    <div className="projected">Ahorro en {span(end)} <b>{money(r.projectedSavings,cur)}</b></div></>:
    <p className="empty-chart">Ingresa el precio para ver tu proyección mes a mes.</p>}
  </section>
}
