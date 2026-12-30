import { readTraining, type TrainingLog } from './exerciseLog.ts'
import type { Care } from './careData.ts'

const kinds=['exercise','care','study','home','rest','custom'] as const
export type RoutineKind=typeof kinds[number]
export type PlanKind='exercise'|'care'
export const planKind=(r:Routine)=>r.kind==='exercise'||r.kind==='care'?r.kind:'legacy'
export const planLabels={exercise:'Ejercicios',care:'Cuidado corporal',legacy:'Otras actividades'} as const
export type PlanStep={
  id:string,name:string,note?:string,productId?:string,
  sets?:number,reps?:number,kg?:number,minutes?:number,rest?:number
}
export type Routine={
  id:string
  name:string
  kind:RoutineKind
  days:number[]
  time:string
  start:string
  focus?:string
  steps:PlanStep[]
  training?:TrainingLog
  done:Record<string,string[]>
}
export const routineLimits={name:80,step:160,steps:30,routines:100} as const

// Solo la fecha de hoy depende de la zona horaria. Para sumar días de calendario
// usamos UTC y así no influye la hora local ni el cambio de horario de verano.
export function dateKey(date:Date):string{
  return [date.getFullYear(),date.getMonth()+1,date.getDate()]
    .map((n,i)=>String(n).padStart(i?2:4,'0')).join('-')
}
function validDate(key:unknown):key is string{
  if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return false
  const date=new Date(key)
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===key
}
export function shiftDay(key:string,offset:number):string{
  const date=new Date(key)
  date.setUTCDate(date.getUTCDate()+offset)
  return date.toISOString().slice(0,10)
}
export function weekday(key:string):number{
  return new Date(key).getUTCDay()
}
export function scheduled(routine:Routine,key:string):boolean{
  return key>=routine.start&&validDate(key)&&routine.days.includes(weekday(key))
}

export function nextDate(routine:Routine,from:string) {
  const start=from<routine.start?routine.start:from
  const first=weekday(start)
  const offset=Math.min(...routine.days.map(day=>(day-first+7)%7))
  return shiftDay(start,offset)
}

export function dailyPlan(routines:Routine[],date:string) {
  const list=routines.filter(r=>scheduled(r,date)).sort((a,b)=>(a.time||'24:00').localeCompare(b.time||'24:00'))
  const count=list.reduce((sum,r)=>sum+r.steps.length,0)
  const done=list.reduce((sum,r)=>sum+(r.done[date]?.length??0),0)
  return {list,count,done}
}

function readDone(value:unknown,steps:Routine['steps']):Routine['done']{
  const done:Routine['done']={}
  if(!value||typeof value!=='object'||Array.isArray(value))return done
  const ids=new Set(steps.map(step=>step.id))
  for(const [key,row] of Object.entries(value)){
    if(!validDate(key)||!Array.isArray(row))continue
    const checked=[...new Set(row.filter(id=>ids.has(id)))]
    if(checked.length)done[key]=checked
  }
  return done
}

const validId=(id:unknown):id is string=>typeof id==='string'&&id.length<=128&&!!id.trim()
const readName=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):''

function readStep(value:PlanStep,kind:RoutineKind):PlanStep{
  const step:PlanStep={id:value.id,name:readName(value.name,routineLimits.step)}
  const note=readName(value.note,240)
  if(note)step.note=note
  if(kind==='care'&&validId(value.productId))step.productId=value.productId
  if(kind==='exercise'){
    for(const [key,min,max] of [['sets',1,30],['reps',1,9999],['minutes',1,1440],['rest',0,3600]] as const){
      const n=value[key]
      if(typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max)step[key]=n
    }
    const kg=value.kg
    if(typeof kg==='number'&&kg>=0&&kg<=2000)step.kg=Math.round(kg*100)/100
  }
  return step
}

// La eliminación de un producto solo retira el vínculo, sin borrar el paso o su avance.
export function unlinkProducts(routines:Routine[],care:Care):Routine[]{
  const ids=new Set(care.products.map(p=>p.id))
  return routines.map(r=>r.kind!=='care'?r:{...r,steps:r.steps.map(step=>{
    if(!step.productId||ids.has(step.productId))return step
    const {productId,...rest}=step
    return rest
  })})
}

export function readRoutines(value:unknown):Routine[]{
  if(!Array.isArray(value))return []
  const result:Routine[]=[]
  const ids=new Set<string>()
  for(const item of value){
    if(!validId(item?.id)||ids.has(item.id)||!validDate(item.start)||
      !Array.isArray(item.days)||!Array.isArray(item.steps))continue
    const name=readName(item.name,routineLimits.name)
    const days=[...new Set<number>(item.days.filter((d:unknown)=>typeof d==='number'&&Number.isInteger(d)&&d>=0&&d<=6))]
    if(!name||!days.length)continue
    const kind:RoutineKind=kinds.includes(item.kind)?item.kind:'custom'
    const steps:Routine['steps']=[]
    for(const step of item.steps){
      if(!validId(step?.id)||steps.some(s=>s.id===step.id))continue
      const row=readStep(step,kind)
      if(row.name)steps.push(row)
      if(steps.length===routineLimits.steps)break
    }
    if(!steps.length)continue
    const time=typeof item.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)?item.time:''
    const focus=readName(item.focus,60)
    const training=kind==='exercise'?readTraining(item.training,steps):undefined
    result.push({id:item.id,name,kind,days,time,start:item.start,steps,done:readDone(item.done,steps),
      ...(focus&&{focus}),...(training&&{training})})
    ids.add(item.id)
    if(result.length===routineLimits.routines)break
  }
  return result
}

export function toggleStep(routine:Routine,key:string,stepId:string):Routine{
  if(!scheduled(routine,key)||!routine.steps.some(step=>step.id===stepId))return routine
  const done={...routine.done}
  const checked=done[key]??[]
  done[key]=checked.includes(stepId)?checked.filter(id=>id!==stepId):[...checked,stepId]
  if(!done[key].length)delete done[key]
  return {...routine,done}
}

// Cambiar el orden o el nombre de un paso conserva sus marcas por fecha.
export function updateRoutine(previous:Routine,next:Routine):Routine{
  const {training:oldLog,...plan}=next
  const training=next.kind==='exercise'?readTraining(previous.training,next.steps):undefined
  return {...plan,id:previous.id,done:readDone(previous.done,next.steps),...(training&&{training})}
}
