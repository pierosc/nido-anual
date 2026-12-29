import {createContext, useContext, useEffect, useRef, useState, type ReactNode} from 'react'
import {detectPayment} from './parse'
import {MailReadError, readMail, type Provider} from './read'
import {dateRange, sourceId, todayInLima, type Suggestion} from './records'
import type {MailClient} from './oauth'

type Grant={token:string,expires:number}
type Connection=Grant & {client:MailClient,seen:Set<string>,request?:AbortController,timer?:number}
type Status={connected?:boolean,busy?:boolean,error?:string,last?:number,range?:Range,truncated?:boolean}
type Range={from:string,to:string}

function useInbox(){
  const active=useRef<Partial<Record<Provider,Connection>>>({})
  const [state,set]=useState<Record<Provider,Status>>({gmail:{},outlook:{}})
  const [items,update]=useState<Suggestion[]>([])
  function status(p:Provider,value:Status){
    set(s=>({...s,[p]:value.connected?{...s[p],error:undefined,busy:false,...value}:value}))
  }
  function add(rows:Suggestion[]){
    update(all=>{
      const known=new Set(all.map(m=>m.id))
      return [...rows.filter(m=>!known.has(m.id)),...all]
    })
  }
  function stop(p:Provider){
    const link=active.current[p]
    if(!link)return
    clearTimeout(link.timer)
    link.request?.abort()
    link.client.close()
    link.token=''
    delete active.current[p]
  }
  function disconnect(p:Provider){
    stop(p)
    status(p,{})
    update(rows=>rows.filter(m=>m.source!==p))
  }
  function expire(p:Provider){
    disconnect(p)
    status(p,{error:'Conexión vencida. Vuelve a conectar para buscar nuevos avisos.'})
  }
  async function sync(p:Provider,range?:Range){
    const link=active.current[p]
    if(!link||link.request)return
    if(Date.now()>=link.expires)return expire(p)
    const request=new AbortController()
    link.request=request
    status(p,{connected:true,busy:true})
    const end=todayInLima()
    const {from,to}=range??{from:new Date(Date.parse(end)-86400000).toISOString().slice(0,10),to:end}
    try{
      const result=await readMail(p,link.token,from,to,AbortSignal.any([request.signal,AbortSignal.timeout(100000)]),undefined,link.seen)
      const found:Suggestion[]=[]
      for(const m of result.messages){
        const payment=detectPayment(m)
        if(payment)found.push({...payment,source:p,id:await sourceId(p,m.id)})
      }
      request.signal.throwIfAborted()
      for(const m of result.messages)link.seen.add(m.id)
      add(found)
      status(p,{connected:true,last:Date.now(),...(range&&{range,truncated:result.truncated})})
    }catch(e){
      if(request.signal.aborted)return
      if(e instanceof MailReadError&&e.status===401)return expire(p)
      status(p,{connected:true,error:e instanceof MailReadError?e.message:'No se completó la búsqueda. Inténtalo de nuevo.'})
    }finally{link.request=undefined}
  }
  function connect(p:Provider,client:MailClient,grant:Grant,year:number,month:number){
    disconnect(p)
    active.current[p]={...grant,client,seen:new Set(),timer:window.setTimeout(()=>expire(p),Math.max(0,grant.expires-Date.now()))}
    void sync(p,dateRange(year,month))
  }
  useEffect(()=>{
    const tick=()=>{
      if(!document.hidden)for(const p of ['gmail','outlook'] as const)void sync(p)
    }
    const id=window.setInterval(tick,300000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{
      clearInterval(id)
      document.removeEventListener('visibilitychange',tick)
      stop('gmail')
      stop('outlook')
    }
  },[])
  return {state,items,add,connect,disconnect,sync,forget:(id:string)=>update(rows=>rows.filter(m=>m.id!==id))}
}
const MailContext=createContext<ReturnType<typeof useInbox>|null>(null)

export function MailSession({children}:{children:ReactNode}){
  const inbox=useInbox()
  return <MailContext.Provider value={inbox}>{children}</MailContext.Provider>
}
export function useMail(){return useContext(MailContext)!}
