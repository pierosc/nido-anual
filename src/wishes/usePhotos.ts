import { useEffect, useRef, useState } from 'react'
import { useAccount } from '../Account'
import type { Wish } from './list'

// Las fotos solo se piden al abrir Deseos. La sesión de Clerk delimita la caché.
export function usePhotos(items:Wish[]){
  const {signedIn,loadPhoto}=useAccount()
  const [photos,show]=useState(new Map<string,string>())
  const [errors,fail]=useState(new Set<string>())
  const [attempt,repeat]=useState(0)
  const current=useRef(new Map<string,string>())
  const wanted=JSON.stringify([...new Set(items.flatMap(item=>item.photoKey&&!item.photo?[item.photoKey]:[]))].sort())
  useEffect(()=>{
    if(!signedIn)return
    const controller=new AbortController()
    const {signal}=controller
    const keys:string[]=JSON.parse(wanted)
    const active=new Set(keys)
    const loaded=new Map([...current.current].filter(([key])=>active.has(key)))
    current.current=loaded
    show(new Map(loaded))
    fail(new Set())
    const pending=keys.filter(key=>!loaded.has(key))
    async function download(){
      while(!signal.aborted){
        const key=pending.shift()
        if(!key)return
        try{
          const photo=await loadPhoto(key,signal)
          if(signal.aborted)return
          loaded.set(key,photo)
          show(new Map(loaded))
        }catch{
          if(!signal.aborted)fail(previous=>new Set(previous).add(key))
        }
      }
    }
    for(let i=0;i<Math.min(4,keys.length);i++)void download()
    return ()=>controller.abort()
  },[signedIn,wanted,attempt,loadPhoto])
  return {photos,errors,retry:()=>repeat(n=>n+1)}
}
