import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Draft, Goal } from './model'
import { ready } from './planning'

type Membership = { id:string, currency:string, status:'pending'|'accepted', saved:number, monthly:number }
export type Invite = Membership & { username:string, goalId:string }
export type Shared = Membership & {
  owner:string, title:string, kind:Goal, strategy:'deadline'|'monthly', plan?:Draft
}
type Network = { username:string|null, outgoing:Invite[], incoming:Shared[] }
type Change =
  | { username:string, goalId?:string }
  | { id:string, action:'accept'|'decline'|'revoke'|'leave'|'contribute', saved?:number, monthly?:number }
type Request = (path:string, body?:Change, signal?:AbortSignal)=>Promise<unknown>
type NetworkState = Network & {
  enabled:boolean, loading:boolean, error:string, busy:boolean, synced:boolean
  change:(action:Change)=>Promise<void>, refresh:()=>void, search:(query:string,signal:AbortSignal)=>Promise<string[]>
}
const blank:Network = {username:null, outgoing:[], incoming:[]}
const Context = createContext<NetworkState>({
  ...blank, enabled:false, loading:false, busy:false, synced:false, error:'',
  change:async()=>{}, refresh:()=>{}, search:async()=>[],
})
export const useNetwork = () => useContext(Context)
export const reason = (err:unknown) => err instanceof Error && err.name==='Error' ? err.message : 'No se pudo conectar. Vuelve a intentarlo.'
export const normalizeUsername = (input:string) => input.trim().replace(/^@/,'').toLowerCase()
export const validUsername = (username:string) => /^[a-z0-9_]{3,24}$/.test(username)

export function membersFor(invites:Invite[], id:string, plan:Draft) {
  if (!id || ready(plan)) return []
  return invites.filter(i=>i.goalId===id && i.currency===plan.currency && i.status==='accepted')
    .map(i=>({ name:'@'+i.username, saved:i.saved, monthly:i.monthly }))
}

export function NetworkProvider({request,synced,children}:{
  request:Request, synced:boolean, children:ReactNode
}) {
  const [network,setNetwork]=useState<Network>(blank)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const active=useRef<AbortController|null>(null)
  const saving=useRef(false)
  const refresh=useCallback(()=>{
    if (saving.current) return
    active.current?.abort()
    const controller=new AbortController()
    active.current=controller
    setLoading(true)
    request('/network',undefined,controller.signal).then(data=>{
      if (controller.signal.aborted) return
      setNetwork(data as Network)
      setError('')
    }).catch(e=>{
      if (!controller.signal.aborted) setError(reason(e))
    }).finally(()=>{
      if(!controller.signal.aborted) setLoading(false)
    })
  },[request])
  useEffect(()=>{
    refresh()
    const check=()=>{if(!document.hidden) refresh()}
    document.addEventListener('visibilitychange',check)
    return ()=>{
      document.removeEventListener('visibilitychange',check)
      active.current?.abort()
    }
  },[refresh])
  const search=useCallback(async(query:string,signal:AbortSignal)=>{
    const data=await request('/users?q='+encodeURIComponent(query),undefined,signal) as {users:string[]}
    return data.users
  },[request])
  async function change(action:Change){
    if(saving.current) throw new Error('Hay un cambio en curso.')
    saving.current=true
    active.current?.abort()
    setLoading(false)
    setBusy(true)
    try {
      const path='action' in action ? '/membership' : 'goalId' in action ? '/invite' : '/username'
      const data=await request(path,action) as Network
      setNetwork(data)
      setError('')
    } finally {
      saving.current=false
      setBusy(false)
    }
  }
  return <Context.Provider value={{...network,enabled:true,loading,error,busy,change,refresh,synced,search}}>
    {children}
  </Context.Provider>
}
