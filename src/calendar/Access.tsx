import { createContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'
import { Dialog } from '../controls'
import { useAccount } from '../Account'
import { DifferentCalendarAccount, validCalendarEmail, verifyCalendarIdentity, type CalendarIdentity } from './identity'
import { calendarKey, initialCalendars, rememberedCalendars, type CalendarConnection } from './accounts'
import { googleClient, validClient, type GoogleClient } from '../mail/oauth'
import { calendarSession } from './session'

const clientId=import.meta.env.VITE_CALENDAR_CLIENT_ID?.trim()||''

function restore(identity:CalendarIdentity|undefined,storageKey:string){
  try{return initialCalendars(identity,storageKey?localStorage.getItem(storageKey):null)}
  catch{return initialCalendars(identity)}
}

export function useCalendarAccess(){
  const {signedIn,userId,calendarIdentity:identity,calendarRequest}=useAccount()
  const storageKey=signedIn&&userId?'nido.calendar.accounts.v1.'+userId:''
  const owner=JSON.stringify([userId,identity])
  const session=useMemo(()=>calendarSession(restore(identity,storageKey),storageKey&&clientId?calendarRequest:undefined),
    [owner,storageKey,calendarRequest])
  const {accounts,mode}=useSyncExternalStore(session.subscribe,session.getSnapshot)
  const [storageWarning,warn]=useState(false)
  useEffect(()=>{
    const resume=()=>{if(!document.hidden)void session.restore()}
    void session.restore()
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('online',resume)
    return ()=>{
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('online',resume)
      session.stop()
    }
  },[session])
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
  const {expire,renew,disconnect,connect,exchange,toggle,restore:retry}=session
  return {accounts,mode,connect,exchange,disconnect,toggle,expire,renew,retry,storageWarning,canRemember:!!storageKey,owner}
}
export type CalendarAccess=ReturnType<typeof useCalendarAccess>
export const CalendarContext=createContext<CalendarAccess|null>(null)

type ConnectionProps={
  close:()=>void,access:CalendarAccess,target?:CalendarConnection,adding:boolean,connected:(key:string)=>void,
}

export function ConnectCalendar({close,access,target,adding,connected}:ConnectionProps){
  const [email,typeEmail]=useState('')
  const [remember,keep]=useState(!!target?.remember)
  const [persist,setPersist]=useState(true)
  const persistent=access.mode==='enabled'&&persist
  const loading=access.mode==='loading'||!!target?.renewing
  const [id,choose]=useState(clientId)
  const [custom,edit]=useState('')
  const [client,set]=useState<GoogleClient>()
  const [busy,wait]=useState(false)
  const [saving,save]=useState(false)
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
    if(!client||busy||loading)return
    const hint=target?.email||email.trim().toLowerCase()
    if(hint&&!validCalendarEmail(hint))return fail('Escribe un correo válido o deja el campo vacío para elegir en Google.')
    const known=target??access.accounts.find(a=>a.email===hint)
    const expected=known||(hint?{email:hint}:undefined)
    const duplicate='Este correo ya está conectado. Elige otra cuenta de Google.'
    if(known?.grant&&known.grant.expires>Date.now()&&(!persistent||known.persistent))return fail(duplicate)
    const controller=new AbortController()
    pending.current=controller
    fail('')
    wait(true)
    try{
      if(persistent){
        const code=await client.requestCode(hint||undefined)
        if(controller.signal.aborted)return
        save(true)
        const key=await access.exchange(code,expected,controller.signal)
        if(key)connected(key)
        else fail(duplicate)
        return
      }
      const grant=await client.authorize(hint||undefined)
      if(controller.signal.aborted)return
      const profile=await verifyCalendarIdentity(grant.token,expected,controller.signal)
      if(controller.signal.aborted||grant.expires<=Date.now())throw new Error()
      if(!access.connect(profile,grant,access.canRemember&&remember))return fail(duplicate)
      connected(calendarKey(profile.email))
    }catch(reason){
      if(controller.signal.aborted)return
      fail(reason instanceof Error&&'status' in reason?reason.message:reason instanceof DifferentCalendarAccount?
        (hint?'La cuenta de Google no coincide con '+hint+'. Elige ese correo para continuar.':'No se pudo confirmar la identidad de esta cuenta de Google.'):
        'No se pudo conectar. Permite las ventanas emergentes y autoriza el acceso a tu calendario en Google.')
    }finally{
      if(!controller.signal.aborted){
        wait(false)
        save(false)
      }
    }
  }
  return <Dialog title={adding?'Agregar correo':'Conectar Google Calendar'} close={close} busy={saving}>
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
      {loading?<p role="status">Comprobando la conexión…</p>:access.mode==='enabled'?<>
        <label className="agenda-remember">
          <input type="checkbox" checked={persist} disabled={busy} onChange={e=>{setPersist(e.target.checked);fail('')}}/>
          Mantener la conexión en mi cuenta de Nido
        </label>
        {persistent&&<p className="agenda-hint">Nido guardará el permiso cifrado en el servidor para renovar el acceso en tus dispositivos. Puedes desconectar esta cuenta desde Calendario.</p>}
      </>:access.mode==='unavailable'&&<p role="alert">Solo está disponible el acceso temporal.{' '}
        <button className="text-button" onClick={()=>void access.retry()} disabled={busy}>Reintentar</button>
      </p>}
      {!persistent&&!loading&&access.canRemember&&!target?.primary&&<label className="agenda-remember">
        <input type="checkbox" checked={remember} disabled={busy} onChange={e=>keep(e.target.checked)}/>
        Recordar este correo en este navegador
      </label>}
      {!access.canRemember&&clientId&&<p className="agenda-hint">Inicia sesión en Nido para mantener la conexión en tus dispositivos.</p>}
      <p>Google verificará el correo y te pedirá permiso para ver, crear, editar y eliminar eventos de tus calendarios. Nido solo sincroniza el calendario principal de esta cuenta. No lee tus mensajes.</p>
      <p>{!persistent&&!loading&&'El acceso es temporal. Vuelve a conectar al recargar la página o cuando venza el permiso. '}Puedes <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">revocar el acceso en Google <ExternalLink size={13}/></a>.</p>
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
      <button className="btn ghost" disabled={saving} onClick={close}>Cerrar</button>
      {id&&<button className="btn primary" disabled={!client||busy||loading} onClick={authorize}>
        {(loading||busy||!client)&&!error&&<LoaderCircle className="spin" size={17}/>}Continuar con Google
      </button>}
    </div>
  </Dialog>
}
