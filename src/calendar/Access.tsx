import { createContext, useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'
import { Dialog } from '../controls'
import { useAccount } from '../Account'
import { DifferentCalendarAccount, validCalendarEmail, verifyCalendarIdentity, type CalendarIdentity } from './identity'
import { attachCalendar, calendarKey, disconnectCalendar, expireCalendar, initialCalendars, rememberedCalendars, type CalendarConnection } from './accounts'
import { googleClient, validClient, type Grant, type MailClient } from '../mail/oauth'

const clientId=import.meta.env.VITE_CALENDAR_CLIENT_ID?.trim()||''

function restore(identity:CalendarIdentity|undefined,storageKey:string){
  try{return initialCalendars(identity,storageKey?localStorage.getItem(storageKey):null)}
  catch{return initialCalendars(identity)}
}

export function useCalendarAccess(){
  const {signedIn,userId,calendarIdentity:identity}=useAccount()
  const storageKey=signedIn&&userId?'nido.calendar.accounts.v1.'+userId:''
  const owner=JSON.stringify([userId,identity])
  const [current,reset]=useState(owner)
  const [accounts,set]=useState(()=>restore(identity,storageKey))
  const [storageWarning,warn]=useState(false)
  if(current!==owner){
    reset(owner)
    set(restore(identity,storageKey))
    warn(false)
  }
  // Solo las direcciones que se pidió recordar. Nunca se escribe la autorización.
  const saved=JSON.stringify(rememberedCalendars(accounts))
  useEffect(()=>{
    if(!storageKey)return
    try{
      if(saved==='[]')localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey,saved)
      warn(false)
    }catch{warn(true)}
  },[storageKey,saved])
  const expire=useCallback((key:string,grant:Grant)=>set(list=>expireCalendar(list,key,grant)),[])
  useEffect(()=>{
    const timers=accounts.flatMap(({key,grant})=>grant?
      [window.setTimeout(()=>expire(key,grant),Math.max(0,grant.expires-Date.now()))]:[])
    return ()=>timers.forEach(timer=>clearTimeout(timer))
  },[accounts,expire])
  function connect(profile:CalendarIdentity,grant:Grant,remember:boolean){
    const key=calendarKey(profile.email)
    const existing=accounts.find(a=>a.key===key)
    if(existing?.grant&&existing.grant.expires>Date.now())return false
    if(existing?.subject&&existing.subject!==profile.subject)throw new DifferentCalendarAccount()
    if(accounts.some(a=>a.key!==key&&a.subject&&a.subject===profile.subject))throw new DifferentCalendarAccount()
    set(list=>attachCalendar(list,profile,grant,!!storageKey&&remember))
    return true
  }
  function disconnect(key:string){set(list=>disconnectCalendar(list,key))}
  function toggle(key:string){set(list=>list.map(a=>a.key===key?{...a,visible:!a.visible}:a))}
  return {accounts,connect,disconnect,toggle,expire,storageWarning,canRemember:!!storageKey,owner}
}
export type CalendarAccess=ReturnType<typeof useCalendarAccess>
export const CalendarContext=createContext<CalendarAccess|null>(null)

type ConnectionProps={
  close:()=>void,access:CalendarAccess,target?:CalendarConnection,adding:boolean,connected:(key:string)=>void,
}

export function ConnectCalendar({close,access,target,adding,connected}:ConnectionProps){
  const [email,typeEmail]=useState('')
  const [remember,keep]=useState(!!target?.remember)
  const [id,choose]=useState(clientId)
  const [custom,edit]=useState('')
  const [client,set]=useState<MailClient>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{
    if(!id)return
    let active=true
    googleClient(id,'calendar').then(value=>{if(active)set(value)},()=>{
      if(active)fail('No se pudo iniciar el acceso a Google. Comprueba la conexión e inténtalo de nuevo.')
    })
    return ()=>{active=false}
  },[id])
  async function authorize(){
    if(!client||busy)return
    const hint=target?.email||email.trim().toLowerCase()
    if(hint&&!validCalendarEmail(hint))return fail('Escribe un correo válido o deja el campo vacío para elegir en Google.')
    const expected=target||(hint?{email:hint}:undefined)
    const controller=new AbortController()
    pending.current=controller
    fail('')
    wait(true)
    try{
      const grant=await client.authorize(hint||undefined)
      if(controller.signal.aborted)return
      const profile=await verifyCalendarIdentity(grant.token,expected,controller.signal)
      if(controller.signal.aborted||grant.expires<=Date.now())throw new Error()
      if(!access.connect(profile,grant,remember)){
        wait(false)
        return fail('Este correo ya está conectado. Elige otra cuenta de Google.')
      }
      connected(calendarKey(profile.email))
    }catch(reason){
      if(controller.signal.aborted)return
      wait(false)
      fail(reason instanceof DifferentCalendarAccount?
        (hint?'La cuenta de Google no coincide con '+hint+'. Elige ese correo para continuar.':'No se pudo confirmar la identidad de esta cuenta de Google.'):
        'No se pudo conectar. Permite las ventanas emergentes y autoriza el acceso a tu calendario en Google.')
    }
  }
  return <Dialog title={adding?'Agregar correo':'Conectar Google Calendar'} close={close}>
    <div className="agenda-access">
      {target?<div className="agenda-identity">
        <strong>{target.primary?'Correo principal de Nido':'Cuenta de Google'}</strong>
        <bdi>{target.email}</bdi>
      </div>:<>
        <label>Correo electrónico <small>(opcional)</small>
          <input aria-label="Correo electrónico" className="control" placeholder="tu@correo.com" type="email" autoComplete="off"
            disabled={busy} value={email} maxLength={254} onChange={e=>{typeEmail(e.target.value);fail('')}}/>
        </label>
        <p className="agenda-hint">Déjalo vacío para elegir la cuenta en Google.</p>
      </>}
      {access.canRemember&&!target?.primary&&<label className="agenda-remember">
        <input type="checkbox" checked={remember} disabled={busy} onChange={e=>keep(e.target.checked)}/>
        Recordar este correo en este navegador
      </label>}
      <p>Google verificará el correo y te pedirá permiso para ver, crear, editar y eliminar eventos de tus calendarios. Nido solo sincroniza el calendario principal de esta cuenta. No lee tus mensajes.</p>
      <p>Vuelve a conectar al recargar la página o cuando venza el permiso. Puedes <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">revocar el acceso en Google <ExternalLink size={13}/></a>.</p>
      <a href="./privacidad.html#calendario" target="_blank" rel="noreferrer">Política de privacidad <ExternalLink size={13}/></a>
      {!id&&<div className="agenda-setup">
        <strong>Falta configurar Google Calendar en Nido</strong>
        <p>Puedes seguir usando el calendario de Nido. Para sincronizar con Google se necesita un cliente web de Google Cloud.</p>
        <details><summary>Usar mi propio cliente de Google</summary>
          <p>Habilita Google Calendar API y autoriza el origen <code>{location.origin}</code>. Usa solo el identificador público de tu aplicación.</p>
          <label>ID de cliente web<input className="control" autoComplete="off" placeholder="…apps.googleusercontent.com"
            value={custom} onChange={e=>edit(e.target.value.trim())}/></label>
          <button className="btn subtle" disabled={!validClient('gmail',custom)} onClick={()=>choose(custom)}>Preparar conexión</button>
        </details>
      </div>}
      {error&&<p role="alert">{error}</p>}
    </div>
    <div className="actions">
      <button className="btn ghost" onClick={close}>Cerrar</button>
      {id&&<button className="btn primary" disabled={!client||busy} onClick={authorize}>
        {(busy||!client)&&!error&&<LoaderCircle className="spin" size={17}/>}Continuar con Google
      </button>}
    </div>
  </Dialog>
}
