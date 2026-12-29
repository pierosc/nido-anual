import { useEffect, useState } from 'react'
import { withPayroll, type Budget, type Entry } from './budget'
import { loadRates, type FxRates } from './exchange'
import { newWage } from './guide'
import { payrollForEntries } from './multiPayroll'
import { defaultPayroll, netPayments, payroll, type Payroll } from './payroll'
import { originalSalary, salaryMoney } from './salaryMoney'

const start=(budget:Budget,entry?:Entry)=>{
  const original=originalSalary(budget.currency,entry)
  return {
    original, entry:entry??newWage(), name:entry?.name??'',
    grossMode:entry?!!entry.payroll:budget.currency==='PEN',
    unit:original.unit, net:original.net,
    form:{...(entry?.payroll??defaultPayroll(budget.year)),gross:original.gross},
  }
}

type Row=ReturnType<typeof start>
type ManualJob={siblings:Entry[],month:number}
function wage(row:Row,currency:string,quotes?:FxRates){
  const {grossMode,entry,form,net,unit,original}=row
  const info=salaryMoney({original,unit,budget:currency,grossMode,form,net},quotes)
  const {payroll:oldPay,netSalary:oldNet,jobId,grossExtra,...base}=entry
  const updated={...base,name:row.name.trim()||'Sueldo'}
  const value=grossMode?withPayroll(updated,info.config):
    {...updated,amount:info.converted,...(info.netSalary?{netSalary:info.netSalary}:{})}
  return {row,info,value}
}

// La guía mantiene todos los borradores, incluso al cerrar una tarjeta o cambiar de paso.
export function useSalaries(budget:Budget,initial:(Entry|undefined)[],mark?:()=>void,extras:Entry[]=[],manual?:ManualJob){
  const {currency}=budget
  const [rows,setRows]=useState(()=>initial.map(entry=>start(budget,entry)))
  const [active,select]=useState(()=>rows[0]?.entry.id??'')
  const [quotes,setQuotes]=useState<FxRates>()
  const [failed,setFailed]=useState(false)
  const [attempt,retry]=useState(0)
  const items=rows.map(row=>wage(row,currency,quotes))
  const needed=[...new Set(items.filter(({info})=>info.missing).map(({row})=>row.unit))].sort().join(',')
  useEffect(()=>{
    if(!needed)return
    let current=true
    setFailed(false)
    loadRates(...needed.split(','),currency).then(table=>{
      if(current)setQuotes(prev=>({...prev,...table}))
    }).catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[needed,currency,attempt])

  function patch(id:string,change:(row:Row)=>Partial<Row>){
    mark?.()
    setRows(all=>all.map(r=>r.entry.id===id?{...r,...change(r)}:r))
  }
  function add(){
    const entry=newWage()
    const names=new Set(rows.map(row=>row.name||'Sueldo'))
    for(let n=2;names.has(entry.name);n++)entry.name='Sueldo '+n
    setRows(old=>[...old,start(budget,entry)])
    select(entry.id)
    mark?.()
    return entry.id
  }
  function remove(id:string){
    const rest=rows.filter(r=>r.entry.id!==id)
    setRows(rest)
    if(active===id)select(rest[0]?.entry.id??'')
    mark?.()
  }
  const entries=items.filter(({info,value})=>info.amount&&!info.missing&&(!value.payroll||value.payroll.uit)).map(item=>item.value)
  let payGroup=[...entries,...extras]
  if(manual&&entries[0]?.payroll){
    // En Movimientos, el cálculo debe coincidir con la boleta que se verá después de guardar.
    const candidate={...entries[0],kind:'income' as const,category:'Sueldo',month:manual.month}
    delete candidate.firstMonth
    delete candidate.lastMonth
    payGroup=manual.siblings.some(e=>e.id===candidate.id)?
      manual.siblings.map(e=>e.id===candidate.id?candidate:e):[candidate,...manual.siblings]
  }
  const slips=payrollForEntries(payGroup)
  const invalidPeer=!!manual&&Array.from(slips.values()).some(s=>s.combined&&s.primary&&s.payments.some(n=>n<=0))
  const jobs=items.map(({row,info,value})=>{
    const {id}=value
    const {form,unit,grossMode,net,name}=row
    const {config,converted,missing}=info
    const slip=slips.get(id)
    const result=slip?.result??payroll(config)
    const payments=missing?[]:slip?.payments??netPayments(config,result)
    const error=missing?'fx':!grossMode?net>0&&converted<=0?'small':'':
      !form.gross?'gross':!config.uit?'uit':
      result.months.some(m=>m.net<=0)||payments.some(n=>n<=0||!Number.isSafeInteger(Math.round(n*100)))?'net':''
    const update=(part:Partial<Payroll>)=>{
      // Una sola UIT por ejercicio al ajustar el año de proyección.
      if(part.uit!==undefined&&!manual){
        mark?.()
        setRows(all=>all.map(r=>({...r,form:{...r.form,uit:part.uit!}})))
      }else patch(id,r=>({form:{...r.form,...part}}))
    }
    function mode(gross:boolean){
      patch(id,r=>({grossMode:gross,form:{...r.form,gross:r.form.gross||r.net},net:r.net||r.form.gross}))
    }
    return {...info,id,name,form,unit,net,currency,failed,grossMode,mode,update,error,result,payments,slip,invalidPeer,
      setName:(name:string)=>patch(id,()=>({name})),setUnit:(unit:string)=>patch(id,()=>({unit})),
      setNet:(net:number)=>patch(id,()=>({net})),retry:()=>retry(n=>n+1),
      payment:(month:number)=>grossMode?payments[month-1]??0:converted,
    }
  })
  return {jobs,add,remove,active,select,entries,setQuotes,slips}
}

export function useSalary(budget:Budget,entry?:Entry,manual?:ManualJob){
  return useSalaries(budget,[entry],undefined,[],manual).jobs[0]
}
export type Salaries=ReturnType<typeof useSalaries>
