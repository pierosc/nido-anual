import { currencyList, money } from '../model.ts'

export type WishGroup={id:string,name:string,icon:string}
export type Wish={
  id:string,groupId:string,name:string,price:number,currency:string,photo?:string,photoKey?:string,url?:string,note?:string,
  included:boolean,purchased:boolean,priority?:number
}
export type Wishes={groups:WishGroup[],items:Wish[],currency?:string}
export const icons=['🧸','📱','☕','👕','🎁','🎮','🎧','💻','📚','🎨','👟','👜','💄','⌚','📷','🪴','🛋️','🛠️','🚲','⚽','🐾','🎸','✈️','⭐']
export const defaults:Wishes={groups:[
  {id:'collection',name:'Colección',icon:'🧸'},
  {id:'tech',name:'Tecnología',icon:'📱'},
  {id:'home',name:'Electrodomésticos',icon:'☕'},
  {id:'clothes',name:'Ropa',icon:'👕'},
],items:[]}

export const normalize=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase()

function readPriority(value:unknown){
  return value===1||value===2||value===3?value:undefined
}

// Los empates conservan el orden de la colección, también entre los comprados.
export function compareWishes(a:Wish,b:Wish){
  if(a.purchased!==b.purchased)return a.purchased?1:-1
  return a.purchased?0:(readPriority(b.priority)??0)-(readPriority(a.priority)??0)
}

export function productLink(raw?:string){
  const text=raw?.trim()
  if(!text||text.length>2048||/[\u0000-\u0020]/.test(text))return ''
  try{
    const url=new URL(/^[\w+.-]+:/.test(text)?text:'https://'+text)
    if(!['https:','http:'].includes(url.protocol)||!url.hostname.includes('.')||url.username||url.password)return ''
    return url.href.length<=2048?url.href:''
  }catch{return ''}
}

function readPhoto({photo,photoKey}:Wish){
  if(typeof photo==='string'&&/^data:image\/(?:webp|jpeg|png);base64,[a-z0-9+/=]+$/i.test(photo)){
    return {photo,photoKey:undefined}
  }
  const valid=typeof photoKey==='string'&&/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(photoKey)
  return {photo:undefined,photoKey:valid?photoKey.toLowerCase():undefined}
}

export function readWishes(data?:Wishes):Wishes{
  if(!Array.isArray(data?.groups)||!Array.isArray(data.items))return defaults
  const ids=new Set<string>()
  const groups=data.groups.filter(g=>{
    if(!g||typeof g.id!=='string'||!g.id||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim())return false
    ids.add(g.id)
    return true
  }).map(g=>({...g,icon:icons.includes(g.icon)?g.icon:'🎁'}))
  if(!groups.length&&(data.groups.length||data.items.length))return defaults
  const products=new Set<string>()
  const items:Wish[]=[]
  for(const i of data.items){
    if(!i||typeof i.id!=='string'||!i.id||products.has(i.id))continue
    const name=typeof i.name==='string'?i.name.trim():''
    const image=readPhoto(i)
    if(!name&&!image.photo&&!image.photoKey)continue
    products.add(i.id)
    items.push({
      ...i,name,...image,groupId:ids.has(i.groupId)?i.groupId:groups[0].id,
      price:Number.isFinite(i.price)&&i.price>0?i.price:0,
      currency:currencyList.includes(i.currency)?i.currency:'PEN',
      note:typeof i.note==='string'?i.note:undefined,url:typeof i.url==='string'?productLink(i.url)||undefined:undefined,
      included:!!i.included&&!i.purchased,purchased:!!i.purchased,priority:readPriority(i.priority)
    })
  }
  return {groups,items,currency:data.currency&&currencyList.includes(data.currency)?data.currency:undefined}
}

export function newWish(data:Wishes,activeGroupId:string,currency:string):Wish{
  // En «Todos», el primer producto guardado es el más reciente, antes de ordenar por estrellas.
  const groupId=data.groups.find(group=>group.id===activeGroupId)?.id??data.items[0]?.groupId??data.groups[0].id
  return {id:crypto.randomUUID(),groupId,name:'',price:0,currency,included:false,purchased:false}
}

export function upsertWish(data:Wishes,item:Wish):Wishes{
  const name=item.name?.trim()??''
  if(!name&&!item.photo&&!item.photoKey)return data
  const row={...item,name,included:item.included&&!item.purchased,priority:readPriority(item.priority)}
  const exists=data.items.some(i=>i.id===row.id)
  return {...data,items:exists?data.items.map(i=>i.id===row.id?row:i):[row,...data.items]}
}

export function removeGroup(data:Wishes,id:string,destination:string):Wishes{
  const groups=data.groups.filter(g=>g.id!==id)
  if(!groups.length||data.items.some(i=>i.groupId===id)&&!groups.some(g=>g.id===destination))return data
  return {...data,groups,items:data.items.map(i=>i.groupId===id?{...i,groupId:destination}:i)}
}

export function withSelection(data:Wishes,ids:ReadonlySet<string>):Wishes{
  let changed=false
  const items=data.items.map(item=>{
    const included=!item.purchased&&ids.has(item.id)
    if(included===item.included)return item
    changed=true
    return {...item,included}
  })
  return changed?{...data,items}:data
}

export function selectedWishes(data:Wishes,photos?:ReadonlyMap<string,string>){
  return data.groups.flatMap(group=>data.items.filter(i=>i.groupId===group.id&&i.included&&!i.purchased).sort(compareWishes)
    .map(item=>({name:item.name,group:group.name,price:priceLabel(item),
      photo:item.photo??(item.photoKey?photos?.get(item.photoKey):undefined),icon:group.icon})))
}

export function priceLabel({price,currency}:Pick<Wish,'price'|'currency'>){
  if(!price)return ''
  return money(price,currency)+(['PEN','EUR','GBP'].includes(currency)?'':' '+currency)
}

export function pendingTotal(items:Wish[]){
  const totals=new Map<string,number>()
  for(const i of items)if(!i.purchased&&i.price>0)totals.set(i.currency,(totals.get(i.currency)??0)+Math.round(i.price*100))
  return Array.from(totals,([currency,value])=>priceLabel({currency,price:value/100})).join(' + ')
}

// Calcula el tamaño persistente. En una cuenta solo queda la referencia a cada foto.
export function canSaveWishes(next:Wishes,previous:Wishes|undefined,book:object,plans:unknown[],signedIn=false){
  const size=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value)).length
  const stored=(list:Wishes)=>signedIn?{...list,items:list.items.map(i=>i.photo
    ? {...i,photo:undefined,photoKey:'0'.repeat(36)}:i)}:list
  const wishes=stored(next)
  if(previous&&size(wishes)<=size(stored(previous)))return true
  return size({revision:2147483647,data:{book:{...book,wishes},plans}})<=900*1024
}
