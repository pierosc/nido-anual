import type { Grant } from '../mail/oauth'
import { attachCalendar, calendarKey, disconnectCalendar, expireCalendar, type CalendarConnection } from './accounts'
import { DifferentCalendarAccount, validCalendarEmail, type CalendarIdentity } from './identity'

export type CalendarRequest=(path:'/calendar/connections'|'/calendar/connect'|'/calendar/refresh'|'/calendar/disconnect',
  body?:object,signal?:AbortSignal)=>Promise<unknown>
type State={accounts:CalendarConnection[],mode:'loading'|'enabled'|'temporary'|'unavailable'}
type Profile={email:string,subject:string,expired:boolean}
const retryDelay=30000

function profile(data:unknown):Profile{
  const row=data as Partial<Profile>|null
  if(typeof row?.email!=='string'||!validCalendarEmail(row.email)||typeof row.subject!=='string'||!row.subject)
    throw new DifferentCalendarAccount()
  return {email:row.email.toLowerCase(),subject:row.subject,expired:row.expired===true}
}
function authorization(data:unknown,expected?:CalendarIdentity){
  const {email,subject}=profile(data)
  if(expected&&(email!==expected.email.toLowerCase()||expected.subject&&subject!==expected.subject))
    throw new DifferentCalendarAccount()
  const grant=(data as {grant?:Grant}).grant
  if(!grant||typeof grant.token!=='string'||!grant.token||!Number.isFinite(grant.expires)||grant.expires<=Date.now())
    throw new Error('El permiso de Google ya venció.')
  return {identity:{email,subject},grant:{token:grant.token,expires:grant.expires}}
}
const status=(error:unknown)=>(error as {status?:number}|null)?.status

// Una instancia por sesión de Clerk. Solo conserva permisos de acceso temporales
// en memoria. El permiso para renovarlos permanece en el servidor.
export function calendarSession(initial:CalendarConnection[],request?:CalendarRequest){
  let state:State={accounts:initial,mode:request?'loading':'temporary'}
  const listeners=new Set<()=>void>()
  const operations=new Map<string,AbortController>()
  const timers=new Map<string,ReturnType<typeof setTimeout>>()
  const rejected=new Map<string,number>()
  let listing:AbortController|undefined
  let retryList:ReturnType<typeof setTimeout>|undefined
  const find=(key:string)=>state.accounts.find(a=>a.key===key)
  function update(accounts:CalendarConnection[],mode=state.mode){
    state={accounts,mode}
    listeners.forEach(listener=>listener())
  }
  function patch(key:string,change:Partial<CalendarConnection>){
    update(state.accounts.map(a=>a.key===key?{...a,...change}:a))
  }
  function cancel(key:string){
    operations.get(key)?.abort()
    operations.delete(key)
    clearTimeout(timers.get(key))
    timers.delete(key)
  }
  function forget(key:string){
    cancel(key)
    rejected.delete(key)
    update(disconnectCalendar(state.accounts,key))
  }
  function schedule(key:string){
    clearTimeout(timers.get(key))
    timers.delete(key)
    const account=find(key)
    if(!account||account.removing||account.expired)return
    const {grant,persistent,retry}=account
    if(!grant&&!persistent)return
    const remaining=grant?Math.max(0,grant.expires-Date.now()):0
    const delay=retry?Math.min(remaining||retryDelay,retryDelay):
      persistent?remaining-Math.min(60000,remaining/2):remaining
    timers.set(key,setTimeout(()=>{
      if(persistent)void renew(key)
      else if(grant)expire(key,grant)
    },delay))
  }
  async function renew(key:string){
    const account=find(key)
    if(!request||!account?.persistent||!account.subject||operations.has(key))return
    const controller=new AbortController()
    operations.set(key,controller)
    clearTimeout(timers.get(key))
    patch(key,{renewing:true,retry:false,expired:false,grant:account.grant&&account.grant.expires>Date.now()?account.grant:undefined})
    try{
      const result=await request('/calendar/refresh',{subject:account.subject},controller.signal)
      if(controller.signal.aborted)return
      const {grant}=authorization(result,account)
      patch(key,{grant,renewing:false,expired:false})
    }catch(error){
      if(controller.signal.aborted)return
      if(status(error)===404){
        listing?.abort()
        return forget(key)
      }
      const expired=[403,409,410].includes(status(error)??0)||error instanceof DifferentCalendarAccount
      const grant=find(key)?.grant
      patch(key,{grant:!expired&&grant&&grant.expires>Date.now()?grant:undefined,renewing:false,expired,retry:!expired})
    }finally{
      if(!controller.signal.aborted){
        operations.delete(key)
        schedule(key)
      }
    }
  }
  function expire(key:string,grant:Grant){
    const account=find(key)
    if(!account||account.grant!==grant||account.removing)return
    if(!account.persistent)return update(expireCalendar(state.accounts,key,grant))
    // Si Google rechaza también el acceso recién renovado, no repetir en bucle.
    const now=Date.now()
    if(grant.expires>now){
      if((rejected.get(key)??0)>now){
        cancel(key)
        return patch(key,{grant:undefined,renewing:false,expired:true,retry:false})
      }
      rejected.set(key,now+60000)
    }
    patch(key,{grant:undefined,renewing:true})
    void renew(key)
  }
  function connect(identity:CalendarIdentity,grant:Grant,remember:boolean,persistent=false){
    const key=calendarKey(identity.email)
    const current=find(key)
    if(current?.removing||current?.grant&&current.grant.expires>Date.now()&&(!persistent||current.persistent))return false
    if(current?.subject&&current.subject!==identity.subject||
       state.accounts.some(a=>a.key!==key&&a.subject&&a.subject===identity.subject))throw new DifferentCalendarAccount()
    const next=attachCalendar(state.accounts,identity,grant,remember,persistent)
    listing?.abort()
    cancel(key)
    rejected.delete(key)
    update(next)
    schedule(key)
    return true
  }
  async function exchange(code:string,expected:CalendarIdentity|undefined,signal:AbortSignal){
    if(!request||state.mode!=='enabled')throw new Error()
    const result=await request('/calendar/connect',{code,email:expected?.email,subject:expected?.subject},signal)
    signal.throwIfAborted()
    const {identity,grant}=authorization(result,expected)
    if(!connect(identity,grant,false,true))return
    return calendarKey(identity.email)
  }
  async function disconnect(key:string){
    const account=find(key)
    if(!account||account.removing)return
    if(!request||!account.persistent)return forget(key)
    listing?.abort()
    cancel(key)
    const controller=new AbortController()
    operations.set(key,controller)
    patch(key,{removing:true,removeFailed:false,renewing:false})
    try{
      await request('/calendar/disconnect',{subject:account.subject},controller.signal)
      if(controller.signal.aborted)return
      // Al recuperar la pestaña pudo iniciarse otra consulta antes del borrado.
      listing?.abort()
      forget(key)
    }catch{
      if(controller.signal.aborted)return
      operations.delete(key)
      patch(key,{removing:false,removeFailed:true})
      schedule(key)
    }
  }
  function reconcile(rows:Profile[]){
    for(const account of state.accounts){
      if(account.persistent&&!account.removing&&!rows.some(r=>r.subject===account.subject&&r.email===account.email))
        forget(account.key)
    }
    for(const row of rows){
      const {email,subject,expired}=row
      const key=calendarKey(email)
      const current=find(key)
      if(current?.removing||current?.grant&&!current.persistent)continue
      if(!current?.persistent)update(attachCalendar(state.accounts,{email,subject},undefined,false,true))
      if(expired){
        cancel(key)
        patch(key,{grant:undefined,renewing:false,retry:false,expired:true})
      }else if((!current?.expired||(rejected.get(key)??0)<=Date.now())&&
        (!current?.grant||current.grant.expires<=Date.now()+60000)){
        void renew(key)
      }
    }
  }
  async function restore(){
    if(!request)return
    listing?.abort()
    clearTimeout(retryList)
    const controller=new AbortController()
    listing=controller
    try{
      const data=await request('/calendar/connections',undefined,controller.signal) as {enabled:boolean,accounts:unknown[]}
      if(controller.signal.aborted)return
      if(!data.enabled)return update(state.accounts,'temporary')
      reconcile(data.accounts.map(profile))
      update(state.accounts,'enabled')
    }catch(error){
      if(controller.signal.aborted)return
      if(status(error)===404)return update(state.accounts,'temporary')
      update(state.accounts,'unavailable')
      retryList=setTimeout(restore,retryDelay)
    }
  }
  function stop(){
    listing?.abort()
    clearTimeout(retryList)
    state.accounts.forEach(a=>cancel(a.key))
  }
  return {
    getSnapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}},
    restore,stop,connect,exchange,disconnect,expire,renew,
    toggle(key:string){const account=find(key);if(account)patch(key,{visible:!account.visible})},
  }
}
