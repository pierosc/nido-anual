import { useEffect, useMemo, useState } from 'react'
import { allocate, normalizePrefs } from './allocation'
import type { Budget, Summary } from './budget'
import { fxFactor, loadRates, type FxRates } from './exchange'
import type { Draft, Saved } from './model'
import { membersFor, useNetwork } from './Network'
import { savings } from './planning'

function progress(plan:Draft) {
  const {target,saved,remaining,progress}=savings(plan)
  return {target,saved,remaining,progress:target>0?progress:0, kind:plan.kind, currency:plan.currency}
}

// El presupuesto propone importes. Nunca modifica los aportes de una meta ni los de sus invitados.
export function useDistribution(budget:Budget, summary:Summary, plans:Saved[]){
  const {currency}=budget
  const {incoming,outgoing,error}=useNetwork()
  const goals=useMemo(()=>{
    const own=plans.map(item=>{
      const {id,title,plan}=item
      const invited=membersFor(outgoing,id,plan)
      return {id:'own-'+id,title,item,shared:undefined,
        ...progress({...plan,people:[...plan.people,...invited]})}
    })
    const shared=incoming.filter(i=>i.status==='accepted'&&i.plan).map(row=>({
      id:'shared-'+row.id,title:row.title,item:undefined,shared:row,...progress(row.plan!)
    }))
    return [...own,...shared]
  },[plans,incoming,outgoing])
  const foreign=[...new Set(goals.filter(g=>g.remaining>0&&g.currency!==currency).map(g=>g.currency))].sort().join(',')
  const key=foreign?currency+','+foreign:''
  const [result,setResult]=useState<{key:string,rates?:FxRates}>()
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(!key)return
    let active=true
    loadRates(...key.split(',')).then(rates=>{if(active)setResult({key,rates})},
      ()=>{if(active)setResult({key})})
    return ()=>{active=false}
  },[key,attempt])
  const rates=key&&result?.key===key?result.rates:undefined
  const targets=goals.flatMap(g=>{
    if(g.remaining<=0||(!rates&&currency!==g.currency))return []
    return [{id:g.id,remaining:g.remaining*fxFactor(rates??{},g.currency,currency)}]
  })
  const prefs=normalizePrefs(budget.allocation)
  const balances=summary.months.map(m=>m.balance)
  const split=allocate(balances,targets,prefs)
  const note=error?'Falta actualizar los aportes compartidos.':key&&!rates?
    (result?.key===key?'Sin cotización. El reparto solo incluye metas en '+currency+'.':'Actualizando las cotizaciones…'):''
  return {goals,targets,prefs,balances,split,note,currency,year:budget.year,group:budget.people.length>1,
    reload:key&&!rates&&result?.key===key?()=>{setResult(undefined);retry(n=>n+1)}:undefined}
}
export type DistributionPlan=ReturnType<typeof useDistribution>
