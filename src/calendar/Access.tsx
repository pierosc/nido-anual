import { useEffect, useRef, useState } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'
import { Dialog } from '../controls'
import { googleClient, validClient, type Grant, type MailClient } from '../mail/oauth'

const clientId=import.meta.env.VITE_CALENDAR_CLIENT_ID?.trim()||''

// Solo se conserva la autorización en memoria, durante esta sesión de Nido.
export function useCalendarAccess(){
  const [grant,set]=useState<Grant>()
  const [expired,flag]=useState(false)
  function connect(next:Grant){set(next);flag(false)}
  function disconnect(){set(undefined);flag(false)}
  function expire(){set(undefined);flag(true)}
  useEffect(()=>{
    if(!grant)return
    const timer=window.setTimeout(expire,Math.max(0,grant.expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[grant])
  return {grant,expired,connect,disconnect,expire}
}
export type CalendarAccess=ReturnType<typeof useCalendarAccess>

export function ConnectCalendar({close,connect}:{close:()=>void,connect:(grant:Grant)=>void}){
  const [id,choose]=useState(clientId)
  const [custom,edit]=useState('')
  const [client,set]=useState<MailClient>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const mounted=useRef(false)
  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false}
  },[])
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
    fail('')
    wait(true)
    try{
      const grant=await client.authorize()
      if(!mounted.current)return
      connect(grant)
      close()
    }catch{
      if(!mounted.current)return
      wait(false)
      fail('No se completó la conexión. Permite las ventanas emergentes y acepta el permiso de calendario para continuar.')
    }
  }
  return <Dialog title="Conectar Google Calendar" close={close}>
    <div className="agenda-access">
      <p>Elige la cuenta de Google cuyo calendario principal quieres ver en Nido. Si la aplicación está en pruebas, usa una cuenta autorizada.</p>
      <p>Google pedirá permiso para ver, crear, editar y eliminar eventos en los calendarios de tu propiedad. Nido usará solo el principal y no leerá tu correo.</p>
      <p>Los eventos de Google se consultan en esta pestaña. Vuelve a conectar si recargas la página, cierras la pestaña o vence el permiso. También puedes <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">revocar el acceso en Google <ExternalLink size={13}/></a>.</p>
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
