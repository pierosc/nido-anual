import { normalize, removeGroup, type Wish, type Wishes, type WishGroup } from './list.ts'

type RemovedProduct={item:Wish,index:number}
export type TrashEntry=
  | {kind:'item',group:WishGroup,product:RemovedProduct}
  | {kind:'group',group:WishGroup,index:number,products:RemovedProduct[],moved:string[],destination?:string,created?:WishGroup}

export type Removal={data:Wishes,entry:TrashEntry}
type Photos=ReadonlyMap<string,string>

// La API retira las fotos sin referencias después de guardar. La papelera de esta
// pestaña necesita su propia copia en memoria para poder volver a subirlas.
function snapshot(item:Wish,index:number,photos:Photos):RemovedProduct|null{
  if(!item.photoKey)return {item,index}
  const photo=item.photo??photos.get(item.photoKey)
  return photo?{item:{...item,photo,photoKey:undefined},index}:null
}

export function discardItem(data:Wishes,item:Wish,photos:Photos):Removal|null{
  const index=data.items.findIndex(row=>row.id===item.id)
  const group=data.groups.find(g=>g.id===item.groupId)
  if(index<0||!group)return null
  const product=snapshot(data.items[index],index,photos)
  if(!product)return null
  return {
    data:{...data,items:data.items.filter(i=>i.id!==item.id)},
    entry:{kind:'item',product,group},
  }
}

export function fallbackGroup(data:Wishes):WishGroup{
  const name=data.groups.some(g=>normalize(g.name)==='sin grupo')?'Otros':'Sin grupo'
  return {id:crypto.randomUUID(),name,icon:'🎁'}
}

// Si hay un destino se trasladan los productos sin modificar sus fotos.
// Sin destino se elimina el grupo entero como una sola entrada recuperable.
export function discardGroup(data:Wishes,group:WishGroup,photos:Photos,destination?:WishGroup):Removal|null{
  const index=data.groups.findIndex(g=>g.id===group.id)
  if(index<0||destination?.id===group.id)return null
  const entry:TrashEntry={kind:'group',group,index,products:[],moved:[],destination:destination?.id}
  if(destination){
    if(!data.groups.some(g=>g.id===destination.id))entry.created=destination
    const source=entry.created?{...data,groups:[...data.groups,destination]}:data
    entry.moved=data.items.filter(i=>i.groupId===group.id).map(i=>i.id)
    return {data:removeGroup(source,group.id,destination.id),entry}
  }
  const items:Wish[]=[]
  for(const [index,item] of data.items.entries()){
    if(item.groupId!==group.id){items.push(item);continue}
    const product=snapshot(item,index,photos)
    if(!product)return null
    entry.products.push(product)
  }
  return {data:{...data,groups:data.groups.filter(g=>g.id!==group.id),items},entry}
}

function availableName(groups:WishGroup[],group:WishGroup){
  const names=new Set(groups.map(g=>normalize(g.name)))
  let name=group.name
  for(let n=2;names.has(normalize(name));n++){
    const suffix=' ('+n+')'
    name=group.name.slice(0,32-suffix.length).trimEnd()+suffix
  }
  return {...group,name}
}

export function restore(data:Wishes,entry:TrashEntry):Wishes{
  const groups=data.groups.slice()
  if(!groups.some(g=>g.id===entry.group.id)){
    const index=entry.kind==='group'?entry.index:groups.length
    groups.splice(index,0,availableName(groups,entry.group))
  }
  const moved=new Set(entry.kind==='group'?entry.moved:[])
  const items=data.items.map(item=>
    entry.kind==='group'&&moved.has(item.id)&&item.groupId===entry.destination
      ?{...item,groupId:entry.group.id}:item)
  const existing=new Set(items.map(i=>i.id))
  const products=entry.kind==='group'?entry.products:[entry.product]
  for(const {item,index} of products)if(!existing.has(item.id))items.splice(index,0,item)
  // Deshacer también retira el destino temporal si sigue vacío y sin cambios.
  const created=entry.kind==='group'?entry.created:undefined
  if(created&&!items.some(item=>item.groupId===created.id)){
    const index=groups.findIndex(g=>g.id===created.id&&g.name===created.name&&g.icon===created.icon)
    if(index>=0)groups.splice(index,1)
  }
  return {...data,groups,items}
}
