import {useState} from 'react'
import {copyYear,summarize,type Budget} from './budget'
import {example,type Draft} from './model'
import {readFood} from './food/model'
import type {Food} from './food/types'
import {readNotes,type Note} from './notes/model'
import {readEvents,type CalendarEvent} from './calendar/model'
import {readCare,type Care} from './routines/careData'
import {readRoutines,type Routine} from './routines/model'
import type {Wishes} from './wishes/list'

const storage='nido.annual.v1'
const currentYear=new Date().getFullYear()
export type Book={year:number;years:Record<string,Budget>;wishes?:Wishes;routines?:Routine[];care?:Care;notes?:Note[];events?:CalendarEvent[];food?:Food}
const blank=(year:number,currency:string):Budget=>({year,currency,people:[{id:'tu',name:'Tú',entries:[],saved:0}]})
function initial():Book{
  try {
    const saved=JSON.parse(localStorage.getItem(storage)||'null')
    if(saved?.years?.[saved.year]?.people?.length ||
      (Number.isInteger(saved?.year)&&saved.years&&Object.keys(saved.years).length===0&&
        (saved.wishes||saved.food||saved.care||Array.isArray(saved.routines)||Array.isArray(saved.notes)||Array.isArray(saved.events)))) return saved
  }catch{ /* el navegador puede bloquear datos locales */ }
  return {year:currentYear,years:{}}
}

export function budgetGoal(b:Budget, selected:string, plan:Draft=example):Draft {
  const group=b.people.filter(p=>!selected||p.id===selected)
  const monthly=group.map(p=>summarize([p]).monthly)
  const available=Math.max(0,summarize(group).monthly)
  const positive=monthly.reduce((sum,n)=>sum+Math.max(n,0),0)
  // Un déficit individual reduce el aporte común antes de repartirlo.
  let cents=Math.round(available*100)
  const last=monthly.map(v=>v>0).lastIndexOf(true)
  const people=group.map((p,i)=>{
    const share=i===last?cents:Math.min(cents,positive?Math.round(available*100*Math.max(0,monthly[i])/positive):0)
    cents-=share
    return {name:p.name,saved:p.saved,monthly:share/100}
  })
  return {...plan,currency:b.currency,people,strategy:'monthly'}
}

export function useBook(cloud: boolean, source:Book|undefined, send:(updated:Book)=>void){
  const [book,setBook]=useState<Book>(()=>{
    const saved:Book=cloud?source??{year:currentYear,years:{}}:initial()
    return {
      ...saved,
      ...(saved.food!==undefined&&{food:readFood(saved.food)}),
      ...(saved.care!==undefined&&{care:readCare(saved.care)}),
      ...(saved.routines!==undefined&&{routines:readRoutines(saved.routines)}),
      ...(saved.notes!==undefined&&{notes:readNotes(saved.notes)}),
      ...(saved.events!==undefined&&{events:readEvents(saved.events)})
    }
  })
  const [selected,select]=useState('')
  const [warning,warn]=useState(false)
  const budget=book.years[book.year]??blank(book.year,'PEN')
  const group=budget.people.filter(p=>!selected||p.id===selected)
  function persist(next:Book){
    setBook(next)
    if(cloud){send(next);return}
    try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  function commit(updated:Budget){
    if(!updated.people.some(p=>p.id===selected))select('')
    persist({...book,year:updated.year,years:{...book.years,[updated.year]:updated}})
  }
  function yearStart(year:number,copy=false){
    const result=book.years[year] || (copy?copyYear(budget,year):blank(year,budget.currency))
    select('')
    commit(result)
  }
  function clear(){
    select('')
    commit(blank(budget.year,budget.currency))
  }
  const saveWishes=(wishes:Wishes)=>persist({...book,wishes})
  const saveRoutines=(routines:Routine[])=>persist({...book,routines})
  const saveCare=(care:Care,routines:Routine[])=>persist({...book,care,routines})
  const saveNotes=(notes:Note[])=>persist({...book,notes})
  const saveFood=(food:Food)=>persist({...book,food})
  const saveEvents=(events:CalendarEvent[])=>persist({...book,events})
  return {budget,record:book,saveCare,saveFood,saveNotes,saveEvents,years:book.years,group,selected,select,commit,yearStart,clear,warning,saveWishes,saveRoutines}
}
export type BudgetState=ReturnType<typeof useBook>

