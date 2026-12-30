import { Gallery } from './Gallery'
import {useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,ChartColumn,ChartPie,Table2,TrendingUp,TrendingDown} from 'lucide-react'
import {monthNames as names, type Summary} from './budget'
import { money,num,symbol } from './model'

const colors=['#315ff0','#24b79b','#ffad5b','#9381ee','#70c6ef','#d56b83','#6484b6','#e5c85f']
const compact=(n:number)=>n>=1e9?num(n/1e9,1)+' mil M':n>=1e6?num(n/1e6,1)+' M':n>=1e3?num(n/1000,1)+'k':num(n,1)

type Props={summary:Summary,cur:string,month?:number}
function Metric({summary:s,cur,kind,month}:{kind:'income'|'expenses'}&Props){
  const income=kind==='income'
  const data=s.months.map(m=>m[kind])
  const delta=month&&month>1?Math.round((data[month-1]-data[month-2])*100)/100:0
  const min=Math.min(...data),max=Math.max(...data)
  const points=data.map((v,i)=>[i*24,44-(max>min?34*(v-min)/(max-min):18)])
  let d='M0 '+points[0][1]
  points.slice(1).forEach(([x,y],i)=>{d+=' C'+(x-12)+' '+points[i][1]+','+(x-12)+' '+y+','+x+' '+y})
  return <section className={'metric panel '+kind}>
    <div className="met-title"><span>{income?<ArrowDownLeft size={20}/>:<ArrowUpRight size={20}/>}</span>{income?'Ingresos':'Gastos'} {month?'del mes':'anuales'}</div>
    <strong>{money(month?data[month-1]:s[kind],cur)}</strong>
    {!month?<p>{money(s[kind]/12,cur)} <span>de promedio mensual</span></p>:
      <p>{month===1?money(s[kind],cur)+' en el año':
        (delta?(delta<0?'−':'+')+money(Math.abs(delta),cur)+' vs. ':'Igual que en ')+names[month-2].toLowerCase()}</p>}
    <svg aria-hidden="true" viewBox="0 0 264 60" preserveAspectRatio="none">
      <defs><linearGradient id={kind} x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".24"/><stop offset="100%" stopColor="currentColor" stopOpacity="0.015"/></linearGradient></defs>
      <path d={d+' L264 60 L0 60Z'} fill={'url(#'+kind+')'}/>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
      {month&&<circle cx={Math.min(259,Math.max(5,points[month-1][0]))} cy={points[month-1][1]} r="4.5" stroke="#fff" strokeWidth="2" fill="currentColor"/>}
    </svg>
  </section>
}
export function Highlights({summary:s,cur,month}:Props){
  const {balance,income}=month?s.months[month-1]:s
  const positive=balance>=0
  return <div className="highlights">
    <section className="vista">
      <Gallery start={1}/>
      <span>{month?(positive?'Saldo de ':'Déficit de ')+names[month-1].toLowerCase():positive?'Ahorro anual':'Déficit anual'}</span>
      <strong className={money(balance,cur).length>10?'big-money':''}>{money(Math.abs(balance),cur)}</strong>
      <div className={positive?'ratio':'ratio deficit'}>
        {positive?<TrendingUp size={17}/>:<TrendingDown size={17}/>}
        {income?num(100*Math.abs(balance)/income,1)+'% de tus ingresos':'Sin ingresos'}
      </div>
    </section>
    <Metric kind="income" summary={s} cur={cur} month={month}/>
    <Metric kind="expenses" summary={s} cur={cur} month={month}/>
  </div>
}

export function Bars({summary:s,cur}:Props){
  const [table,display]=useState(false)
  const [visible,inspect]=useState<number|null>(null)
  const high=Math.max(...s.months.flatMap(m=>[m.income,m.expenses]),1)
  const unit=10**Math.floor(Math.log10(high/4))
  const limit=Math.ceil(high/4/unit)*unit*4
  const cash=(n:number)=>(n<0?'−':'')+money(Math.abs(n),cur)
  return <section className="panel monthly">
    <div className="graphhead">
      <h2>Balance mensual</h2>
      <button className="smallctl" onClick={()=>display(!table)}>{table?<ChartColumn size={16}/>:<Table2 size={16}/>}{table?'Gráfico':'Ver tabla'}</button>
    </div>
    {table?<div className="month-table"><table><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Saldo</th></tr></thead>
      <tbody>{s.months.map((m,i)=><tr key={i}><td>{names[i]}</td><td>{cash(m.income)}</td><td>{cash(m.expenses)}</td><td>{cash(m.balance)}</td></tr>)}</tbody>
    </table></div>:<>
    <div className="key"><span>Ingresos</span><span>Gastos</span></div>
    <div className="bars">
      <div className="ticks">{[4,3,2,1,0].map(v=><span key={v}>{symbol(cur)}{compact(limit*v/4)}</span>)}</div>
      <div className="columns" onPointerLeave={()=>inspect(null)}>
        <div className="guides">{[0,1,2,3,4].map(v=><i key={v}/>)}</div>
        {s.months.map((m,i)=><button className="month" key={i}
          aria-label={names[i]+', ingresos '+cash(m.income)+', gastos '+cash(m.expenses)+', saldo '+cash(m.balance)}
          onPointerEnter={()=>inspect(i)} onFocus={()=>inspect(i)} onBlur={()=>inspect(null)} onClick={()=>inspect(i)}>
          <i style={{height:100*m.income/limit+'%'}}/><i style={{height:100*m.expenses/limit+'%'}}/>
          <span>{names[i].slice(0,3)}</span>
        </button>)}
        {visible!==null&&<div className="float-month" style={{left:'clamp(0px, calc('+((visible+.5)*100/12)+'% - 91px), 100% - 182px)'}}>
          <b>{names[visible]}</b>
          <p>Ingresos <strong>{cash(s.months[visible].income)}</strong></p>
          <p>Gastos <strong>{cash(s.months[visible].expenses)}</strong></p>
          <p>Saldo <strong>{cash(s.months[visible].balance)}</strong></p>
        </div>}
      </div>
    </div></>}
  </section>
}
export function Distribution({summary:s,cur}:Props){
  const [active,highlight]=useState(-1)
  const item=s.categories[active]
  let start=0
  const detail=item?.value??s.expenses
  return <section className="panel distribution">
    <div className="graphhead"><h2>Gastos por categoría</h2><ChartPie size={20} color="#8492aa"/></div>
    <div className="allocation" onMouseLeave={()=>highlight(-1)}>
      <div className="ring">
        <svg viewBox="0 0 100 100" role="img" aria-label="Distribución de gastos anuales">
          {!s.expenses&&<circle cx="50" cy="50" r="43" stroke="var(--line)" strokeWidth="12" fill="none"/>}
          {s.categories.map((c,i)=>{
            const angle=c.value/s.expenses*100
            const offset=start
            start+=angle
            return <circle key={c.name} cx="50" cy="50" r="43" stroke={colors[i%colors.length]} strokeWidth={active===i?13.8:11.2}
              pathLength="100" transform="rotate(-90 50 50)" fill="none" strokeDasharray={Math.max(angle*.5,angle-(s.categories.length===1?0:.55))+' 100'}
              strokeDashoffset={-offset} onMouseEnter={()=>highlight(i)}/>
          })}
        </svg>
        <div className="ring-center"><span>{item?.name||'Total anual'}</span>
          <b className={money(detail,cur).length>9?'smaller':''}>{money(detail,cur)}</b>
        </div>
      </div>
      {s.expenses>0?<div className="cat-list">
        {s.categories.map((c,i)=><button key={c.name} className={i===active?'chosen':''} onPointerEnter={()=>highlight(i)} onFocus={()=>highlight(i)} onBlur={()=>highlight(-1)} onClick={()=>highlight(i)}>
          <i style={{background:colors[i%colors.length]}}/><span>{c.name}</span>
          <b>{num(100*c.value/s.expenses,1)}%</b>
        </button>)}
        {item&&<button className="cat-total" onClick={()=>highlight(-1)}>Ver total</button>}
      </div>:<p>Agrega un gasto para ver su peso en el presupuesto.</p>}
    </div>
  </section>
}
