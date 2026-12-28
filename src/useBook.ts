import {useState} from 'react'
import {exampleBudget,summarize,type Budget} from './budget'
import {example,type Draft} from './model'

const storage='nido.annual.v1'
const currentYear=new Date().getFullYear()
type Book={year:number;years:Record<string,Budget>}
const blank=(year:number,currency:string):Budget=>({year,currency,people:[{id:'tu',name:'Tú',entries:[],saved:0}]})
function initial():Book{
  try {
    const saved=JSON.parse(localStorage.getItem(storage)||'null')
    if(saved?.years?.[saved.year]?.people?.length) return saved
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
  return {...plan,currency:b.currency,people}
}

export function useBook(cloud: boolean, source:Book|undefined, send:(updated:Book)=>void){
  const [book,setBook]=useState<Book>(()=>cloud?source??{year:currentYear,years:{[currentYear]:blank(currentYear,'USD')}}:initial())
  const [selected,select]=useState('')
  const [warning,warn]=useState(false)
  const demo=!Object.keys(book.years).length
  const budget=book.years[book.year]??exampleBudget(book.year)
  const group=budget.people.filter(p=>!selected||p.id===selected)
  function persist(next:Book){
    setBook(next)
    if(cloud){send(next);return}
    try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  function commit(updated:Budget){
    if(!updated.people.some(p=>p.id===selected))select('')
    persist({year:updated.year,years:{...book.years,[updated.year]:updated}})
  }
  function yearStart(year:number,copy=false){
    const result=book.years[year] || (copy?{...budget,year}:blank(year,budget.currency))
    select('')
    commit(result)
  }
  function clear(){
    select('')
    commit(blank(budget.year,budget.currency))
  }
  return {budget,record:book,years:book.years,demo,group,selected,select,commit,yearStart,clear,warning}
}
export type BudgetState=ReturnType<typeof useBook>

