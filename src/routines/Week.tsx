import { useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKey, scheduled, shiftDay, weekday, type Routine } from './model'
import { dayNames } from './plans'

export function useToday() {
  const [today,setToday]=useState(()=>dateKey(new Date()))
  useEffect(()=>{
    let timer:number
    function refresh() {
      clearTimeout(timer)
      const now=new Date()
      setToday(dateKey(now))
      const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)
      timer=window.setTimeout(refresh,midnight.getTime()-now.getTime())
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[])
  return today
}

const dateFormat = new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',timeZone:'UTC'})
const monthFormat = new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'UTC'})
export const formatDay=(date:string)=>dateFormat.format(new Date(date))
const capitalize=(text:string)=>text[0].toUpperCase()+text.slice(1)
function heading(monday:string) {
  const sunday=shiftDay(monday,6)
  if(monday.slice(0,7)===sunday.slice(0,7))return capitalize(monthFormat.format(new Date(monday)))
  const short=(day:string)=>capitalize(monthFormat.format(new Date(day)).slice(0,3))
  const firstYear=monday.slice(0,4)
  const lastYear=sunday.slice(0,4)
  return short(monday)+(firstYear===lastYear?'':' '+firstYear)+' – '+short(sunday)+' '+lastYear
}

type Props={label:string,routines:Routine[],date:string,today:string,pick:(date:string)=>void}

export function Week({label,routines,date,today,pick}:Props) {
  const monday=shiftDay(date,-((weekday(date)+6)%7))
  return <section className="panel routine-week" aria-label={'Semana de '+label.toLowerCase()}>
    <div className="routine-week-heading">
      <h2 aria-live="polite"><CalendarDays size={20}/>{heading(monday)}</h2>
      <button className="btn subtle" onClick={()=>pick(today)}>Hoy</button>
      <button className="icon-button" aria-label="Semana anterior" disabled={shiftDay(date,-7)<'1000-01-01'} onClick={()=>pick(shiftDay(date,-7))}><ChevronLeft size={20}/></button>
      <button className="icon-button" aria-label="Semana siguiente" disabled={shiftDay(date,7)>'9998-12-31'} onClick={()=>pick(shiftDay(date,7))}><ChevronRight size={20}/></button>
    </div>
    <div className="routine-days">
      {Array.from({length:7},(_,i)=>{
        const key=shiftDay(monday,i)
        const list=routines.filter(r=>scheduled(r,key))
        const complete=list.length>0&&list.every(r=>r.done[key]?.length===r.steps.length)
        const name=dayNames[weekday(key)]
        const summary=complete?'Todo completado':list.length===1?'1 plan':list.length+' planes'
        return <button key={key} disabled={key<'1000-01-01'||key>'9998-12-31'} aria-pressed={key===date} aria-current={key===today?'date':undefined}
          aria-label={name+' '+formatDay(key)+', '+summary} onClick={()=>pick(key)}>
          <span>{name.slice(0,3)}</span>
          <b>{Number(key.slice(8))}</b>
          {routines.length>0&&<span className="routine-dots">
            {complete?<Check size={15} strokeWidth={3}/>:list.slice(0,3).map(r=><i key={r.id} data-routine={r.kind}/>)}
          </span>}
        </button>
      })}
    </div>
  </section>
}
