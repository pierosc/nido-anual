import {publicUrl} from './import.mjs'

const isObject=v=>v!==null && typeof v==='object' && !Array.isArray(v)
const text=(v,max=256)=>typeof v==='string' && v.length<=max && !v.includes('\x00')
const id=v=>text(v,128) && v.trim().length>0
const amount=v=>Number.isFinite(v) && v>=0 && v<=Number.MAX_SAFE_INTEGER
const currency=v=>typeof v==='string' && /^[A-Z]{3}$/.test(v)
const year=v=>Number.isInteger(v) && v>=1000 && v<=9999
const people=v=>Array.isArray(v) && v.length>0 && v.length<=500
const distinct=items=>new Set(items.map(item=>item.id)).size===items.length

function validBirthday(e,year){
  if(e.birthdayDay===undefined)return true
  return e.kind==='expense' && Number.isInteger(e.birthdayDay) && e.month>=1 &&
    e.birthdayDay>=1 && e.birthdayDay<=new Date(Date.UTC(year,e.month,0)).getUTCDate()
}

function member(p,year){
  return isObject(p) && id(p.id) && text(p.name) && amount(p.saved) &&
    Array.isArray(p.entries) && p.entries.length<=10000 && p.entries.every(e=>
      isObject(e) && id(e.id) && text(e.name) && text(e.category) && amount(e.amount) &&
      (e.kind==='income' || e.kind==='expense') && Number.isInteger(e.month) && e.month>=0 && e.month<=12 &&
      validBirthday(e,year)
    ) && distinct(p.entries)
}

function bookOk(b){
  if(!isObject(b)||!year(b.year)||!isObject(b.years))return false
  const keys=Object.keys(b.years)
  if(keys.length && !Object.hasOwn(b.years,String(b.year)))return false
  return keys.every(key=>{
    const budget=b.years[key]
    return isObject(budget)&&year(budget.year)&&String(budget.year)===key&&currency(budget.currency)&&
      people(budget.people)&&budget.people.every(p=>member(p,budget.year))&&distinct(budget.people)
  })
}

function listingOk(info){
  if(!isObject(info)||!text(info.title)||!currency(info.currency)||!amount(info.price))return false
  if(info.location!==undefined&&!text(info.location))return false
  if(info.url==='')return true
  try{publicUrl(info.url);return true}catch{return false}
}

function savedPlan(s){
  if(!isObject(s)||!id(s.id)||!text(s.title)||!amount(s.updated)||!isObject(s.plan))return false
  const p=s.plan
  return text(p.kind)&&currency(p.currency)&&amount(p.price)&&(p.mode==='cash'||p.mode==='down')&&
    Number.isFinite(p.years)&&p.years>0&&p.years<=100&&
    [p.costsPercent,p.downPercent,p.annualYield,p.annualGrowth].every(n=>amount(n)&&n<=100)&&
    people(p.people)&&p.people.every(m=>isObject(m)&&text(m.name)&&amount(m.monthly)&&amount(m.saved))&&
    (p.note===undefined||text(p.note)) && (p.listing===undefined||listingOk(p.listing))
}

export function validUpdate(payload){
  if(!isObject(payload)||!Number.isInteger(payload.revision)||payload.revision<0||payload.revision>=2147483647)return false
  if(Object.keys(payload).some(k=>!['revision','data'].includes(k)))return false
  const {data}=payload
  return isObject(data)&&Object.keys(data).every(k=>['book','plans'].includes(k))&&bookOk(data.book)&&
    Array.isArray(data.plans)&&data.plans.length<=1000&&data.plans.every(savedPlan)&&distinct(data.plans)
}
