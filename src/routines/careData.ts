export const zones=['Rostro','Cabello','Cuerpo','Manos','Pies','Boca','Otro'] as const
export type Zone=typeof zones[number]
export type Product={
  id:string,name:string,zone:Zone,level:number,brand?:string,note?:string,
  expiry?:string,opened?:string,months?:number
}
export const moods=['Muy mal','Mal','Regular','Bien','Muy bien'] as const
export const sensations=['Suavidad','Hidratación','Brillo','Sequedad','Grasa','Tirantez','Sensibilidad','Frescura'] as const
export type Entry={mood?:typeof moods[number],tags:(typeof sensations[number])[],note?:string}
export type Care={products:Product[],journal:Record<string,Entry>}
export const careLimits={name:80,brand:60,note:500,entry:2000,min:'1000-01-01',max:'9998-12-31'}
export const emptyCare=():Care=>({products:[],journal:{}})
export const hasCare=(care?:Care)=>!!care&&(!!care.products.length||!!Object.keys(care.journal).length)

function validDate(date:unknown):date is string{
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<careLimits.min||date>careLimits.max)return false
  const d=new Date(date)
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date
}
const text=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):''

export function readCare(value:unknown):Care{
  const input=value as Partial<Care>|null
  const care=emptyCare()
  const ids=new Set<string>()
  if(Array.isArray(input?.products))for(const item of input.products){
    const name=text(item?.name,careLimits.name)
    if(!name||typeof item.id!=='string'||!item.id.trim()||item.id.length>128||ids.has(item.id))continue
    const brand=text(item.brand,careLimits.brand)
    const note=text(item.note,careLimits.note)
    const months=item.months
    care.products.push({
      id:item.id,name,zone:zones.includes(item.zone)?item.zone:'Otro',
      level:Number.isFinite(item.level)?Math.max(0,Math.min(100,Math.round(item.level))):100,
      ...(brand&&{brand}),...(note&&{note}),
      ...(validDate(item.expiry)&&{expiry:item.expiry}),...(validDate(item.opened)&&{opened:item.opened}),
      ...(months&&Number.isInteger(months)&&months>0&&months<=120&&{months}),
    })
    ids.add(item.id)
  }
  if(input?.journal&&typeof input.journal==='object')for(const [date,row] of Object.entries(input.journal)){
    if(!validDate(date)||!row)continue
    const mood=row.mood&&moods.includes(row.mood)?row.mood:undefined
    const tags=Array.isArray(row.tags)?[...new Set(row.tags.filter(t=>sensations.includes(t)))]:[]
    const note=text(row.note,careLimits.entry)
    if(mood||tags.length||note)care.journal[date]={tags,...(mood&&{mood}),...(note&&{note})}
  }
  return care
}

// El día de apertura puede no existir en el mes de destino (p. ej. 31 de enero).
export function expiryDate({opened,months,expiry}:Product){
  if(!validDate(opened)||!months||!Number.isInteger(months)||months<1||months>120)return expiry
  const date=new Date(opened)
  const original=date.getUTCDate()
  date.setUTCMonth(date.getUTCMonth()+months+1,0)
  date.setUTCDate(Math.min(date.getUTCDate(),original))
  if(date.getUTCFullYear()>9999)return expiry
  const afterOpening=date.toISOString().slice(0,10)
  return expiry&&expiry<afterOpening?expiry:afterOpening
}
export function productFlags(product:Product,today:string){
  const expiry=expiryDate(product)
  const expired=!!expiry&&expiry<today
  const soon=!!expiry&&!expired&&Date.parse(expiry)-Date.parse(today)<=30*86400000
  return {expiry,expired,soon,low:product.level<=20}
}
export function productStatus(product:Product,today:string):string{
  const {expired,soon,low,expiry}=productFlags(product,today)
  if(expired)return 'Vencido'
  if(!product.level)return 'Agotado'
  if(soon)return expiry===today?'Vence hoy':'Por vencer'
  return low?'Por reponer':''
}
