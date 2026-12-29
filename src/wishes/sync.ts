import type { AccountData } from '../Account'
import type { Wish } from './list'

export type PhotoKey={id:string,key:string}

// La API admite 3 MiB en tránsito. Se reserva 1 MiB para la cuenta más margen para el JSON.
const photoLimit=Math.floor(1.8*1024*1024)

// La vista mantiene las previsualizaciones locales mientras se guarda la cuenta.
// Para cada revisión confirmada se sustituyen por claves en los envíos siguientes.
export function photoSync(){
  let known=new Map<string,string>()
  let saved=new Map<string,Wish>()
  return {
    load(items:Wish[]){
      saved=new Map(items.filter(item=>item?.id).map(item=>[item.id,item]))
    },
    batch(data:AccountData){
      const wishes=data.book.wishes
      if(!wishes)return data
      let remaining=photoLimit,partial=false
      const items:Wish[]=[]
      for(const item of wishes.items){
        // Las imágenes en base64 son ASCII, su longitud ya está en bytes.
        const bytes=item.photo&&!known.has(item.photo)?item.photo.length:0
        if(bytes>photoLimit)throw new Error('La foto supera el tamaño permitido.')
        if(bytes<=remaining){
          items.push(item)
          remaining-=bytes
        }else{
          // Diferir las altas, pero mantener la versión anterior de cualquier reemplazo.
          const previous=saved.get(item.id)
          if(previous)items.push({...previous,groupId:item.groupId})
          partial=true
        }
      }
      return partial?{...data,book:{...data.book,wishes:{...wishes,items}}}:data
    },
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
      const stored=new Map<string,Wish>()
      for(const item of items){
        const key=byId.get(item.id)
        if(item.photo&&!key)throw new Error('La API no confirmó la foto.')
        if(item.photo&&key)next.set(item.photo,key)
        stored.set(item.id,key?{...item,photo:undefined,photoKey:key}:item)
      }
      known=next
      saved=stored
    },
  }
}
