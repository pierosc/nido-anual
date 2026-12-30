import { shiftDay, weekday, scheduled, type Routine } from '../routines/model'
import { slots, type Meal } from '../food/types'
import { onDay, type CalendarEvent, type GoogleEvent } from './model'

export function moveMonth(date:string,offset:number) {
  const month=new Date(date.slice(0,7)+'-01')
  month.setUTCMonth(month.getUTCMonth()+offset+1,0)
  month.setUTCDate(Math.min(month.getUTCDate(),Number(date.slice(8))))
  return month.toISOString().slice(0,10)
}

export function calendarGrid(date:string) {
  const first=date.slice(0,7)+'-01'
  const next=moveMonth(first,1)
  const from=shiftDay(first,-((weekday(first)+6)%7))
  const until=shiftDay(next,(8-weekday(next))%7)
  const days:string[]=[]
  for(let day=from;day<until;day=shiftDay(day,1))days.push(day)
  return {days,from,until}
}

type Slot={key:string,title:string,time:string}&(
  {source:'nido',event:CalendarEvent}|{source:'google',event:GoogleEvent}|{source:'routine',routine:Routine}|{source:'food',meal:Meal}
)

export function dayItems(date:string,events:CalendarEvent[],remote:GoogleEvent[],routines:Routine[],meals:Meal[]=[]):Slot[] {
  const items:Slot[]=[]
  const slot=(event:CalendarEvent)=>({
    title:event.title,time:event.allDay||event.start.slice(0,10)<date?'':event.start.slice(11)
  })
  for(const event of events)if(onDay(event,date))
    items.push({key:'n-'+event.id,...slot(event),source:'nido',event})
  for(const event of remote)if(onDay(event,date))
    items.push({key:'g-'+JSON.stringify([event.accountKey,event.id]),...slot(event),source:'google',event})
  for(const routine of routines)if(scheduled(routine,date))
    items.push({key:'r-'+routine.id,title:routine.name,time:routine.time,source:'routine',routine})
  items.sort((a,b)=>a.time.localeCompare(b.time)||a.title.localeCompare(b.title,'es'))
  for(const meal of meals.filter(m=>m.date===date).sort((a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot)))
    items.push({key:'f-'+meal.id,title:meal.dish.name,time:'',source:'food',meal})
  return items
}

export function timeLabel(item:Slot,date:string) {
  if(item.source==='food')return item.meal.slot
  if(item.source==='routine')return item.time||'Sin hora fija'
  const {allDay,start,end}=item.event
  if(allDay)return 'Todo el día'
  if(start.slice(0,10)<date)return end.slice(0,10)===date?'Hasta las '+end.slice(11):'Todo el día'
  if(end.slice(0,10)>date)return 'Desde las '+item.time
  return item.time+' – '+end.slice(11)
}
