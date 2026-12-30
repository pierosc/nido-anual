import { useEffect, useRef, useState } from 'react'
import type { CalendarAccess } from './Access'
import { CalendarError, deleteGoogleEvent, listGoogleEvents, saveGoogleEvent } from './google'
import type { CalendarEvent, GoogleEvent } from './model'

type Snapshot={from:string,events:GoogleEvent[],updated:number}
const errorText=(e:unknown)=>e instanceof CalendarError?e.message:'No se pudo contactar con Google Calendar. Comprueba tu conexión y vuelve a intentarlo.'

export function useGoogleEvents({grant,expire}:CalendarAccess,from:string,until:string){
  const [data,set]=useState<Snapshot>()
  const [reading,loading]=useState(false)
  const [saving,sending]=useState(false)
  const [error,fail]=useState('')
  const read=useRef<AbortController>(null)
  const write=useRef<AbortController>(null)
  const events=grant&&data?.from===from?data.events:[]
  async function refresh(){
    if(!grant||write.current||read.current)return
    if(grant.expires<=Date.now())return expire()
    const controller=new AbortController()
    read.current=controller
    loading(true)
    try{
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])
      const events=await listGoogleEvents(grant.token,from,until,signal)
      signal.throwIfAborted()
      set({events,from,updated:Date.now()})
      fail('')
    }catch(e){
      if(controller.signal.aborted)return
      if(e instanceof CalendarError&&e.status===401)expire()
      else fail(errorText(e))
    }finally{
      if(read.current===controller){read.current=null;loading(false)}
    }
  }
  function cancelRead(){
    read.current?.abort()
    read.current=null
  }
  useEffect(()=>{
    if(!grant){set(undefined);loading(false);sending(false);fail('');return}
    void refresh()
    const tick=()=>{if(!document.hidden)void refresh()}
    const timer=window.setInterval(tick,60000)
    document.addEventListener('visibilitychange',tick)
    window.addEventListener('focus',tick)
    return ()=>{
      cancelRead()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',tick)
      window.removeEventListener('focus',tick)
    }
  },[grant,from,until])
  useEffect(()=>()=>{write.current?.abort();write.current=null},[grant])

  // Las escrituras van directamente a Google. Una lectura iniciada antes del
  // guardado no debe reemplazar la respuesta confirmada por el servidor.
  async function change(value:CalendarEvent|null,previous?:GoogleEvent){
    if(!grant||grant.expires<=Date.now()){
      expire()
      return 'Vuelve a conectar Google Calendar antes de guardar.'
    }
    if(write.current)return 'Ya hay un cambio en curso.'
    cancelRead()
    loading(false)
    const controller=new AbortController()
    write.current=controller
    sending(true)
    let reload=false
    try{
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])
      const next=value?await saveGoogleEvent(grant.token,value,previous,signal):null
      if(!value&&previous)await deleteGoogleEvent(grant.token,previous,signal)
      signal.throwIfAborted()
      const remaining=events.filter(r=>r.id!==(previous?.id??next?.id))
      set({events:next?[...remaining,next]:remaining,from,updated:Date.now()})
      reload=true
      return ''
    }catch(e){
      if(controller.signal.aborted)return 'La conexión se cerró. Comprueba el evento en Google Calendar.'
      if(e instanceof CalendarError&&e.status===401)expire()
      else reload=true
      return errorText(e)
    }finally{
      if(write.current===controller){
        sending(false)
        write.current=null
        if(reload)void refresh()
      }
    }
  }
  return {events,reading,saving,error,refresh,change,updated:data?.from===from?data.updated:undefined}
}
