import type { AccountData } from '../Account'
import type { Wish } from './list'

export type PhotoKey={id:string,key:string}

// La vista mantiene las previsualizaciones locales mientras se guarda la cuenta.
// Para cada revisión confirmada se sustituyen por claves en los envíos siguientes.
export function photoSync(){
  let known=new Map<string,string>()
  return {
    serialize(data:AccountData){
      const wishes=data.book.wishes
      if(!wishes||!known.size)return data
      const items=wishes.items.map(item=>{
        const key=item.photo&&known.get(item.photo)
        return key?{...item,photo:undefined,photoKey:key}:item
      })
      return {...data,book:{...data.book,wishes:{...wishes,items}}}
    },
    confirm(items:Wish[]=[],keys:PhotoKey[]=[]){
      const byId=new Map(keys.map(({id,key})=>[id,key]))
      const next=new Map<string,string>()
      for(const item of items){
        const key=byId.get(item.id)
        if(item.photo&&key)next.set(item.photo,key)
      }
      known=next
    },
  }
}
