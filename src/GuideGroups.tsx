import { useState } from 'react'
import {
  CarFront, CircleAlert, Gift, GraduationCap, HeartPulse, House, Layers, PawPrint, PlugZap,
  ReceiptText, ShoppingBasket, Tickets, Trash2, WalletCards, type LucideIcon,
} from 'lucide-react'
import { Amount } from './controls'
import { GuidePeriod } from './GuideFields'
import { createFixedRow, type GuideRow } from './guide'
import { symbol } from './model'
import { CategoryHeader, categoryKey, NewCategory } from './GuideCategory'

type Props={
  rows:GuideRow[], update:(all:GuideRow[])=>void, currency:string, error?:string
}
type Group={name:string, icon:LucideIcon, tone:string, items:GuideRow[]}
type Issue={id:string,message:string}

const categories=new Map<string,[LucideIcon,string]>([
  ['Suscripciones',[Tickets,'violet']], ['Servicios',[PlugZap,'blue']],
  ['Salud',[HeartPulse,'rose']], ['Vivienda',[House,'green']],
  ['Educación',[GraduationCap,'blue']], ['Deudas',[WalletCards,'orange']],
  ['Mascotas',[PawPrint,'orange']], ['Otros',[ReceiptText,'violet']],
  ['Transporte',[CarFront,'blue']], ['Alimentación',[ShoppingBasket,'green']], ['Regalos',[Gift,'rose']],
])
const custom=(row:GuideRow)=>row.key.startsWith('custom-')
const nameField=(row:GuideRow)=>'bill-name-'+row.entry.id
const amountField=(row:GuideRow)=>'bill-amount-'+row.entry.id

function makeGroups(rows:GuideRow[]) {
  const groups=new Map<string,Group>()
  for(const [name,[icon,tone]] of categories)groups.set(categoryKey(name),{name,icon,tone,items:[]})
  for(const row of rows)if(row.section==='fixed'){
    const name=row.entry.category.trim()||'Otros'
    const key=categoryKey(name)
    if(!groups.has(key))groups.set(key,{name,icon:Layers,tone:'green',items:[]})
    groups.get(key)!.items.push(row)
  }
  return Array.from(groups.values()).filter(group=>group.items.length)
}

export function groupIssue(rows:GuideRow[]):Issue|undefined {
  for(const row of rows)if(row.section==='fixed'&&custom(row)){
    // Se puede dejar vacía una fila recién añadida.
    if(!row.entry.name.trim()&&!row.value&&!row.entry.amount)continue
    if(!row.entry.name.trim())return {id:nameField(row),message:'Escribe el nombre del gasto.'}
    if(!(row.value>0))return {id:amountField(row),message:'Indica un monto o quita este gasto.'}
  }
}

function Bill({row,index,category,currency,issue,change,remove}:{
  row:GuideRow, index:number, category:string, currency:string, issue?:Issue,
  change:(patch:Partial<GuideRow>)=>void, remove:()=>void
}){
  const [confirm,ask]=useState(false)
  const name=row.entry.name
  const isCustom=custom(row)
  const position='gasto '+index+' en '+category
  const deleteText='Quitar '+(name.trim()||position)
  const label=nameField(row)
  const amount=amountField(row)
  const missing=issue?.id===label
  return <div className={'guide-fixed guide-bill'+(isCustom?' editable':'')}>
    {isCustom?<input id={label} className="control bill-name" aria-label={'Nombre del '+position}
      aria-invalid={missing} aria-describedby={missing?label+'-error':undefined}
      placeholder="Nombre del gasto" value={name} maxLength={70} autoComplete="off"
      onChange={e=>{const value=e.target.value; change({label:value,entry:{...row.entry,name:value,customFixed:true}})}}/>:
      <label htmlFor={amount}>{name}</label>}
    <Amount id={amount} label={isCustom?'Monto del '+position:row.label} prefix={symbol(currency)}
      value={row.value} limit={99999999999} onValue={value=>change({value})}
      error={issue?.id===amount?issue.message:undefined}/>
    {isCustom&&<button type="button" className="icon-button remove" title={deleteText}
      aria-label={deleteText} aria-expanded={confirm}
      onClick={()=>row.value||row.entry.amount?ask(!confirm):remove()}><Trash2 size={16}/></button>}
    {missing&&<small className="bill-error" id={label+'-error'} role="alert">
      <CircleAlert size={15}/>{issue.message}
    </small>}
    {confirm&&<div className="bill-confirm">
      <span>¿Quitar {name.trim()||'este gasto'}?</span>
      <button type="button" className="text-button" onClick={()=>ask(false)}>Cancelar</button>
      <button type="button" className="btn danger" onClick={remove}>Quitar</button>
    </div>}
    <GuidePeriod row={row} onChange={change}/>
  </div>
}

export function GuideGroups({rows,update,currency,error}:Props){
  const groups=makeGroups(rows)
  const issue=error?groupIssue(rows):undefined
  function add(category:string){
    const row=createFixedRow(category)
    update([...rows,row])
    requestAnimationFrame(()=>document.getElementById(nameField(row))?.focus())
  }
  return <div className="guide-groups">
    <div className="bill-groups">
      {groups.map(({name,icon:Icon,tone,items})=>{
        const label='Agregar gasto en '+name
        let count=0
        return <section className="bill-group" aria-label={name} key={name}>
          <CategoryHeader name={name} icon={Icon} tone={tone} label={label} add={()=>add(name)}/>
          {items.map(row=><Bill key={row.entry.id} row={row} category={name} index={custom(row)?++count:0}
            issue={issue} currency={currency} change={patch=>update(rows.map(item=>item===row?{...item,...patch}:item))}
            remove={()=>update(rows.filter(item=>item!==row))}/>)}
        </section>
      })}
    </div>
    <NewCategory groups={groups} add={add} choices={Array.from(categories.keys())}/>
  </div>
}
