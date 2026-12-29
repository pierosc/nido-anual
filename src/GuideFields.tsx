import { useState } from 'react'
import {
  BusFront, CalendarRange, CarFront, Coffee, Dumbbell, GraduationCap, HeartPulse, House, PawPrint,
  PlugZap, ReceiptText, ShoppingBasket, Smartphone, Tickets, Tv, Utensils, WalletCards, Wifi, type LucideIcon
} from 'lucide-react'
import { Amount, Choice } from './controls'
import { monthNames } from './budget'
import { monthlyAmount, type GuideRow } from './guide'
import { money, symbol } from './model'

const icons:Record<string,LucideIcon>={
  work:BusFront,food:Utensils,groceries:ShoppingBasket,fun:Coffee,transport:CarFront,
  rent:House,bills:PlugZap,internet:Wifi,phone:Smartphone,school:GraduationCap,
  loans:WalletCards,netflix:Tv,apps:Tickets,gym:Dumbbell,health:HeartPulse,pets:PawPrint
}
const hints:Record<string,string>={
  work:'Suma la ida y la vuelta.', food:'Por ejemplo, el menú o la cena.', groceries:'Lo que compras para cocinar.',
  fun:'Cafés, snacks y salidas.', transport:'Taxis, combustible o pasajes extra.'
}
const frequencyOptions:[string,string][]=[['day','Por día'],['week','Por semana'],['month','Por mes']]
const days:[string,string][]=Array.from({length:7},(_,i)=>[String(i+1),i===0?'1 día':i+1+' días'])
const months:[string,string][]=monthNames.map((m,i)=>[String(i+1),m])

export function GuideField({row,currency,onChange}:{
  row:GuideRow, currency:string, onChange:(changes:Partial<GuideRow>)=>void
}){
  const {key,frequency,value,from,to,days:count}=row
  const Icon=icons[key]??ReceiptText
  const name=row.entry.name
  const [period,toggle]=useState(from!==1||to!==12)
  const daily=row.section==='daily'
  const id='guide-'+row.entry.id
  const amount=<Amount id={id} label={row.label} value={value} prefix={symbol(currency)}
    suffix={row.section==='birthday'?'/ mes':undefined} limit={99999999999} onValue={n=>onChange({value:n})}/>
  if(daily)return <div className="guide-routine">
    <span className={'guide-symbol g-'+key}><Icon size={20}/></span>
    <div className="guide-prompt"><label htmlFor={id}>{row.label}</label>
      <small>{name===row.label?hints[key]:'Registrado como «'+name+'»'}</small></div>
    <div className="guide-amount-pair">
      {amount}
      <Choice label={'Frecuencia de '+row.label} className="control" value={frequency} options={frequencyOptions}
        onSelect={f=>onChange({frequency:f as GuideRow['frequency']})}/>
    </div>
    <div className="guide-rate">
      {frequency==='day'&&<div><Choice className="guide-inline" label={'Días por semana de '+row.label}
        value={String(count)} options={days} onSelect={v=>onChange({days:+v})}/> por semana</div>}
      {from!==1||to!==12?<small>{monthNames[from-1]} – {monthNames[to-1]}</small>:null}
      {value>0&&<strong>≈ {money(monthlyAmount(row),currency)} al mes</strong>}
    </div>
  </div>

  if(row.section!=='fixed')return <div><label htmlFor={id}>{row.label}</label>{amount}</div>
  return <div className="guide-fixed">
    <div className="guide-fixed-name"><Icon size={16}/><label htmlFor={id}>{name}</label></div>
    {amount}
    {(value>0||period)&&<button type="button" className="guide-period" aria-expanded={period}
      aria-label={'Meses de '+name} onClick={()=>toggle(!period)}>
      <CalendarRange size={14}/>{from===1&&to===12?'Todo el año':monthNames[from-1]+' – '+monthNames[to-1]}
    </button>}
    {period&&<div className="guide-range">
      <div>Desde<Choice className="control" label={'Desde para '+name} options={months} value={String(from)}
        onSelect={m=>onChange({from:+m,to:Math.max(+m,to)})}/></div>
      <div>Hasta<Choice className="control" label={'Hasta para '+name} options={months.slice(from-1)} value={String(to)}
        onSelect={m=>onChange({to:+m})}/></div>
    </div>}
  </div>
}
