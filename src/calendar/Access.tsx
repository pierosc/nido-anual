import { useEffect, useRef, useState } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'
import { Dialog } from '../controls'
import { useAccount } from '../Account'
import { DifferentCalendarAccount, verifyCalendarIdentity } from './identity'
import { googleClient, validClient, type Grant, type MailClient } from '../mail/oauth'

const clientId=import.meta.env.VITE_CALENDAR_CLIENT_ID?.trim()||''

// Solo se conserva la autorización en memoria, durante esta sesión de Nido.
export function useCalendarAccess(){
  const {signedIn,calendarIdentity:identity}=useAccount()
  const [authorization,set]=useState<{grant:Grant,owner:string}>()
  const owner=signedIn?JSON.stringify(identity??null):'guest'
  const grant=authorization?.owner===owner?authorization.grant:undefined
  const [expired,flag]=useState(false)
  function connect(next:Grant){set({grant:next,owner});flag(false)}
  function disconnect(){set(undefined);flag(false)}
  function expire(){set(undefined);flag(true)}
  useEffect(()=>{
    if(!grant)return
    const timer=window.setTimeout(expire,Math.max(0,grant.expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[grant])
  return {grant,expired,connect,disconnect,expire,identity,signedIn,owner}
}
export type CalendarAccess=ReturnType<typeof useCalendarAccess>

export function ConnectCalendar({close,access}:{close:()=>void,access:CalendarAccess}){
  const {identity,signedIn,connect}=access
  const unavailable=signedIn&&!identity
  const [id,choose]=useState(clientId)
  const [custom,edit]=useState('')
  const [client,set]=useState<MailClient>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const pending=useRef<AbortController|null>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{
    if(!id||unavailable)return
    let active=true
    googleClient(id,'calendar',identity?.email).then(value=>{if(active)set(value)},()=>{
      if(active)fail('No se pudo iniciar el acceso a Google. Comprueba la conexión e inténtalo de nuevo.')
    })
    return ()=>{active=false}
  },[id,identity?.email,unavailable])
  async function authorize(){
    if(!client||busy||unavailable)return
    const controller=new AbortController()
    pending.current=controller
    fail('')
    wait(true)
    try{
      const grant=await client.authorize()
      if(controller.signal.aborted)return
      if(identity)await verifyCalendarIdentity(grant.token,identity,controller.signal)
      if(controller.signal.aborted||grant.expires<=Date.now())throw new Error()
      connect(grant)
      close()
    }catch(reason){
      if(controller.signal.aborted)return
      wait(false)
      fail(reason instanceof DifferentCalendarAccount?
        'La cuenta de Google no coincide con tu sesión de Nido. Vuelve a conectarte con '+identity?.email+'.':
        'No se pudo conectar. Permite las ventanas emergentes y autoriza el acceso a Calendar con una cuenta de prueba habilitada.')
    }
  }
  return <Dialog title="Conectar Google Calendar" close={close}>
    <div className="agenda-access">
      {identity?<div className="agenda-identity">
        <strong>Tu calendario principal</strong>
        <bdi>{identity.email}</bdi>
      </div>:unavailable?<p role="alert">Verifica el correo de tu cuenta de Nido antes de conectar Google Calendar.</p>:
        <p>Elige la cuenta de Google cuyo calendario principal quieres ver en Nido.</p>}
      {identity&&<p>Google confirmará tu dirección de correo para comprobar que coincide con tu sesión de Nido.</p>}
      <p>Autoriza a Nido a ver, crear, editar y eliminar eventos de tus calendarios. Solo usaremos el principal. No leeremos tus mensajes.</p>
      <p>Vuelve a conectar al recargar la página o si vence el permiso. Puedes <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">revocar el acceso en Google <ExternalLink size={13}/></a>.</p>
      {!id&&!unavailable&&<div className="agenda-setup">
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
      {id&&!unavailable&&<button className="btn primary" disabled={!client||busy} onClick={authorize}>
        {(busy||!client)&&!error&&<LoaderCircle className="spin" size={17}/>}Continuar con Google
      </button>}
    </div>
  </Dialog>
}
