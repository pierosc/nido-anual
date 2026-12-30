import type { Routine } from './model'

export type Result={reps?:number,kg?:number,minutes?:number}
type Entry={stepId:string,sets:Result[]}
export type TrainingLog=Record<string,Entry[]>
type Exercise=Routine['steps'][number]
export type ExerciseDay={date:string,exercise:Exercise,routine:Routine,complete:boolean,sets:Result[]}

export const maxSets=30
const valid=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&n>=min&&n<=max&&Math.round(n*100)/100===n
export function readResult(set:Result):Result|undefined{
  if(!set||!(set.reps||set.minutes))return
  const {reps,kg,minutes}=set
  if(reps!==undefined&&(!Number.isInteger(reps)||!valid(reps,1,9999)))return
  if(minutes!==undefined&&!valid(minutes,0.01,1440))return
  if(kg!==undefined&&!valid(kg,0,2000))return
  return {...(reps&&{reps}),...(kg!==undefined&&{kg}),...(minutes&&{minutes})}
}

export function readTraining(value:unknown,steps:Routine['steps']):TrainingLog|undefined{
  if(!value||typeof value!=='object'||Array.isArray(value))return
  const result:TrainingLog={}
  const ids=new Set(steps.map(step=>step.id))
  for(const [date,rows] of Object.entries(value)){
    if(!Array.isArray(rows)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
       new Date(date).toISOString().slice(0,10)!==date)continue
    const day:Entry[]=[]
    for(const row of rows){
      if(!ids.has(row?.stepId)||!Array.isArray(row.sets)||day.some(item=>item.stepId===row.stepId))continue
      const sets=row.sets.slice(0,maxSets).map(readResult).filter(Boolean)
      if(sets.length)day.push({stepId:row.stepId,sets})
    }
    if(day.length)result[date]=day
  }
  return Object.keys(result).length?result:undefined
}

export function recorded(routine:Routine,date:string,stepId:string):Result[]{
  return routine.training?.[date]?.find(row=>row.stepId===stepId)?.sets??[]
}

// Una marca rápida y un registro de series son independientes. Se puede guardar una sesión parcial.
export function saveSets(routine:Routine,date:string,stepId:string,sets:Result[],complete:boolean):Routine{
  if(!routine.steps.some(step=>step.id===stepId))return routine
  const training={...routine.training}
  const entries=(training[date]??[]).filter(row=>row.stepId!==stepId)
  if(sets.length)entries.push({stepId,sets})
  if(entries.length)training[date]=entries
  else delete training[date]
  const done={...routine.done}
  const checked=new Set(done[date])
  if(complete)checked.add(stepId)
  else checked.delete(stepId)
  if(checked.size)done[date]=[...checked]
  else delete done[date]
  const next:Routine={...routine,training,done}
  if(!Object.keys(training).length)delete next.training
  return next
}

export function exerciseHistory(routines:Routine[],today:string):ExerciseDay[]{
  const rows:ExerciseDay[]=[]
  for(const routine of routines){
    const dates=new Set([...Object.keys(routine.done),...Object.keys(routine.training??{})])
    for(const date of dates){
      if(date>today)continue
      for(const exercise of routine.steps){
        const sets=recorded(routine,date,exercise.id)
        const complete=!!routine.done[date]?.includes(exercise.id)
        if(complete||sets.length)rows.push({date,exercise,routine,complete,sets})
      }
    }
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date))
}

export function totals(rows:ExerciseDay[]){
  let complete=0,series=0,reps=0,minutes=0,kg=0
  for(const row of rows){
    if(row.complete)complete++
    for(const set of row.sets){
      series++
      reps+=set.reps??0
      minutes+=set.minutes??0
      kg=Math.max(kg,set.kg??0)
    }
  }
  return {complete,series,reps,minutes:Math.round(minutes*100)/100,kg}
}

export function target(step:Exercise){
  const {sets,reps,kg,minutes,rest}=step
  return [
    sets&&(sets===1?'1 serie':sets+' series'),
    reps&&reps+' rep.',
    kg!==undefined&&kg+' kg',
    minutes&&minutes+' min',
    rest&&rest+' s de descanso'
  ].filter(Boolean).join(' · ')
}

export function results(sets:Result[]){
  const labels=sets.map(set=>[set.reps&&set.reps+' rep.',set.kg!==undefined&&set.kg+' kg',
    set.minutes&&set.minutes+' min'].filter(Boolean).join(' · '))
  return labels.length>1&&labels.every(label=>label===labels[0])?labels.length+' × '+labels[0]:labels.join(' / ')
}
