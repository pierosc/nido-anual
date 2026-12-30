import { dateKey, nextDate, shiftDay, type Routine } from '../routines/model'
import { localMinute, type GoogleReminder } from './model'

export const leadTimes=[0,5,10,15,30,60,120,1440]

export function leadLabel(minutes:number){
  if(!minutes)return 'Al comenzar'
  const [n,unit]=minutes%1440===0?[minutes/1440,'día']:minutes%60===0?[minutes/60,'hora']:[minutes,'minuto']
  return n+' '+unit+(n===1?'':'s')+' antes'
}

export function initialReminder(value:string|null):GoogleReminder{
  if(value==='none')return value
  return leadTimes.find(m=>String(m)===value)??'default'
}
export const reminderKey='nido.calendar.reminder'
export function preferredReminder(){
  try{return initialReminder(localStorage.getItem(reminderKey))}catch{return 'default' as const}
}

// Se programa la próxima ocurrencia cuyo aviso aún no haya pasado. Se compara
// la hora local tras convertirla para saltar horas inexistentes al cambiar de zona.
export function upcomingRoutine(routine:Routine,time:string,minutes:number,now=new Date()){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!leadTimes.includes(minutes)||!routine.days.length)return
  const threshold=new Date(now.getTime()+minutes*60000)
  let date=nextDate(routine,dateKey(threshold))
  for(let i=0;i<3;i++){
    const start=date+'T'+time
    const instant=new Date(start)
    if(instant>threshold&&localMinute(instant)===start)return start
    date=nextDate(routine,shiftDay(date,1))
  }
}

// Se usa el mismo identificador opaco al reintentar en el mismo calendario,
// también si se abre la campana desde otra sección o dispositivo.
export async function alertId(itemId:string,paymentDate?:string){
  const key=JSON.stringify(['nido.alert.v1',paymentDate?'payment':'routine',itemId,paymentDate])
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
