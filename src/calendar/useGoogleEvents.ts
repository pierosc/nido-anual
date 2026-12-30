import { useEffect, useLayoutEffect, useState } from 'react'
import type { Grant } from '../mail/oauth'
import type { CalendarAccess } from './Access'
import type { CalendarConnection } from './accounts'
import { CalendarError, deleteGoogleEvent, listGoogleEvents, saveGoogleEvent } from './google'
import type { CalendarEvent, GoogleEvent } from './model'

type Status={reading:boolean,error:string,updated?:number}
type View={events:GoogleEvent[],status:Record<string,Status>,reading:boolean,saving:boolean}
type Connection={
  key:string,grant:Grant,subject?:string,visible:boolean,events:GoogleEvent[],error:string,updated?:number,
  read?:AbortController,write?:AbortController,
}
const errorText=(e:unknown)=>e instanceof CalendarError?e.message:'No se pudo contactar con Google Calendar. Comprueba tu conexión y vuelve a intentarlo.'

function cancelRead(account:Connection){
  account.read?.abort()
  account.read=undefined
}
function cancel(account:Connection){
  cancelRead(account)
  account.write?.abort()
  account.write=undefined
}

// Cada autorización tiene solicitudes independientes. Cambiar de mes cancela las lecturas
// sin interrumpir una escritura ya enviada a la cuenta correspondiente.
export function calendarSync(publish:(view:View)=>void){
  const active=new Map<string,Connection>()
  let accounts:readonly CalendarConnection[]=[]
  let expire:CalendarAccess['expire']
  let from='',until=''

  function report(){
    const events:GoogleEvent[]=[]
    const status:Record<string,Status>=Object.create(null)
    let reading=false,saving=false
    for(const {key} of accounts){
      const account=active.get(key)
      status[key]={reading:!!account?.read,error:account?.error??'',updated:account?.updated}
      if(account?.visible)events.push(...account.events)
      if(account?.read)reading=true
      if(account?.write)saving=true
    }
    publish({events,status,reading,saving})
  }
  function expired(account:Connection){
    if(active.get(account.key)!==account)return
    cancel(account)
    active.delete(account.key)
    expire(account.key,account.grant)
    report()
  }
  async function read(account:Connection){
    const {key,grant}=account
    if(!account.visible||account.read||account.write)return
    if(grant.expires<=Date.now())return expired(account)
    const controller=new AbortController()
    account.read=controller
    report()
    try{
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])
      const events=await listGoogleEvents(grant.token,from,until,signal)
      signal.throwIfAborted()
      if(grant.expires<=Date.now())return expired(account)
      account.events=events.map(event=>({...event,accountKey:key}))
      account.updated=Date.now()
      account.error=''
    }catch(error){
      if(controller.signal.aborted)return
      if(error instanceof CalendarError&&error.status===401)expired(account)
      else account.error=errorText(error)
    }finally{
      if(account.read===controller){account.read=undefined;report()}
    }
  }
  async function refresh(key?:string){
    if(key===undefined)await Promise.all(Array.from(active.values(),read))
    else{
      const account=active.get(key)
      if(account)await read(account)
    }
  }
  function configure(next:readonly CalendarConnection[],onExpire:CalendarAccess['expire'],start:string,end:string){
    expire=onExpire
    const moved=from!==start||until!==end
    if(accounts===next&&!moved)return
    accounts=next
    from=start
    until=end
    const requested=new Map(next.filter(a=>a.provider==='google'&&a.grant).map(a=>[a.key,a]))
    for(const [key,account] of active){
      const nextAccount=requested.get(key)
      if(!nextAccount||nextAccount.grant!==account.grant){
        // Renovar el permiso de la misma cuenta no cancela ni repite una escritura en curso.
        if(account.write&&account.subject&&nextAccount?.persistent&&nextAccount.subject===account.subject&&nextAccount.grant){
          account.grant=nextAccount.grant
          continue
        }
        cancel(account)
        active.delete(key)
      }
    }
    const pending:Connection[]=[]
    for(const {key,grant,visible,subject,persistent} of requested.values()){
      if(!grant)continue
      const current=active.get(key)
      if(current&&!moved&&current.visible===visible)continue
      if(current)cancelRead(current)
      const account:Connection=current??{key,grant,subject:persistent?subject:undefined,visible,events:[],error:''}
      account.visible=visible
      account.events=[]
      account.error=''
      account.updated=undefined
      active.set(key,account)
      if(visible)pending.push(account)
    }
    if(!pending.length)report()
    else for(const account of pending)void read(account)
  }

  async function change(key:string,value:CalendarEvent|null,previous?:GoogleEvent):Promise<string>{
    if((!value&&!previous)||(previous&&previous.accountKey!==key)||
      (value&&'accountKey' in value&&(!previous||value.accountKey!==key)))
      return 'El evento no pertenece a la cuenta seleccionada.'
    const account=active.get(key)
    if(!account||account.grant.expires<=Date.now()){
      if(account)expired(account)
      return 'Vuelve a conectar Google Calendar antes de guardar.'
    }
    if(previous&&!account.visible)return 'Muestra el calendario de esta cuenta para cambiar el evento.'
    if(account.write)return 'Ya hay un cambio en curso para esta cuenta.'
    cancelRead(account)
    const controller=new AbortController()
    account.write=controller
    report()
    const grant=account.grant
    const {token}=grant
    const start=from,end=until
    try{
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])
      const next=value?await saveGoogleEvent(token,value,previous,signal):null
      if(!value&&previous)await deleteGoogleEvent(token,previous,signal)
      signal.throwIfAborted()
      if(account.visible&&start===from&&end===until){
        account.events=account.events.filter(r=>r.id!==(previous?.id??next?.id))
        if(next)account.events.push({...next,accountKey:key})
      }
      return ''
    }catch(error){
      if(controller.signal.aborted)return 'La conexión se cerró. Comprueba el evento en Google Calendar.'
      if(error instanceof CalendarError&&error.status===401){
        if(account.grant===grant)expired(account)
        if(account.subject)return 'No se guardó el cambio. Vuelve a intentarlo cuando termine de renovarse la conexión.'
      }
      return errorText(error)
    }finally{
      if(account.write===controller){
        account.write=undefined
        if(account.visible)void read(account)
        else report()
      }
    }
  }
  function stop(){
    active.forEach(cancel)
    active.clear()
    accounts=[]
  }
  return {configure,refresh,change,stop}
}

export function useGoogleEvents({accounts,expire}:CalendarAccess,from:string,until:string){
  const [view,publish]=useState<View>({events:[],status:{},reading:false,saving:false})
  const [sync]=useState(()=>calendarSync(publish))
  useLayoutEffect(()=>sync.configure(accounts,expire,from,until),[sync,accounts,expire,from,until])
  useLayoutEffect(()=>()=>sync.stop(),[sync])
  useEffect(()=>{
    if(!accounts.some(a=>a.provider==='google'&&a.visible&&a.grant))return
    const tick=()=>{if(!document.hidden)void sync.refresh()}
    const timer=window.setInterval(tick,60000)
    document.addEventListener('visibilitychange',tick)
    window.addEventListener('focus',tick)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener('visibilitychange',tick)
      window.removeEventListener('focus',tick)
    }
  },[sync,accounts])
  return {...view,refresh:sync.refresh,change:sync.change}
}
