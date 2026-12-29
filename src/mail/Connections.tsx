import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight, ClipboardPaste, ExternalLink, LoaderCircle, RefreshCw, Unplug } from 'lucide-react'
import { Dialog } from '../controls'
import { monthNames } from '../budget'
import { useMail } from './Session'
import { callback, clientId, labels, prepare, validClient, type MailClient } from './oauth'
import type {Provider} from './read'
import {detectPayment} from './parse'
import {dateRange,sourceId,todayInLima,type Suggestion} from './records'

type Props={year:number,month:number,preview:(row:Suggestion)=>void}
function Brand({p}:{p:Provider}){
  return p==='gmail'?<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285f4" d="M1 6v13h4V9Z"/><path fill="#34a853" d="M23 6v13h-4V9Z"/>
    <path fill="#ea4335" d="M1 7V5q1-2 3 0l8 6 8-6q2-2 3 0v2l-11 9Z"/>
    <path fill="#fbbc04" d="M19 5.75 21 4q2-.7 2 2v1l-4 3Z"/>
  </svg>:<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6" y="2" width="16" height="17" fill="#0364b8" rx="2"/>
    <path fill="#28a8ea" d="m6 9 8-6 9 6v11H6Z"/><path fill="#0078d4" d="m6 10 8 6 9-6v11H6Z"/>
    <rect x="1" y="6" width="13" height="13" fill="#0757a1" rx="2"/><ellipse cx="7.5" cy="12.5" rx="3" ry="3.6" stroke="white" strokeWidth="1.8" fill="none"/>
  </svg>
}

const manage={
  gmail:'https://myaccount.google.com/connections',
  outlook:'https://account.live.com/consent/Manage'
}
function Access({year,month,p,close}:{year:number,month:number,p:Provider,close:()=>void}){
  const {connect}=useMail()
  const preset=clientId(p)
  const [custom,setId]=useState('')
  const [id,choose]=useState(preset)
  const [client,set]=useState<MailClient>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const alive=useRef(true)
  const transferred=useRef(false)
  useEffect(()=>{
    if(!id)return
    alive.current=true
    let service:MailClient|undefined
    let stopped=false
    prepare(p,id).then(c=>{
      if(stopped)return c.close()
      service=c
      set(c)
    },()=>{if(!stopped)fail('No se pudo cargar el acceso. Comprueba tu conexión y vuelve a intentarlo.')})
    return ()=>{stopped=true;alive.current=false;if(!transferred.current)service?.close()}
  },[p,id])
  async function authorize(){
    if(!client||busy)return
    fail('')
    wait(true)
    try{
      const grant=await client.authorize()
      if(!alive.current){client.close();return}
      transferred.current=true
      connect(p,client,grant,year,month)
      close()
    }catch{
      if(alive.current){
        wait(false)
        fail('No se completó el acceso. Permite las ventanas emergentes y acepta la lectura de correo para continuar.')
      }
    }
  }
  return <Dialog title={'Conectar '+labels[p]} close={close}>
    <div className="mail-info">
      <p>El permiso de solo lectura abarca el buzón. Nido buscará avisos financieros de <b>{month?monthNames[month-1].toLowerCase()+' de '+year:year}</b> y después revisará los nuevos cada 5 minutos mientras la página esté visible.</p>
      <p>Los mensajes se analizan en este navegador. Solo se guardan los movimientos que confirmes y huellas de los avisos descartados para evitar duplicados. No se envían correos ni se abren adjuntos.</p>
      <p>La conexión dura hasta que cierres la página, recargues o venza el permiso temporal. Puedes desconectar aquí o <a href={manage[p]} target="_blank" rel="noreferrer">revocar el acceso en {p==='gmail'?'Google':'Microsoft'} <ExternalLink size={13}/></a>.</p>
      {!id&&<div className="mail-setup">
        <b>Falta activar {labels[p]} en Nido</b>
        <p>Se necesita registrar la aplicación en {p==='gmail'?'Google Cloud':'Microsoft Entra'}. Mientras tanto puedes analizar un aviso con «Pegar correo».</p>
        <details><summary>Configurar con un ID público propio</summary>
          <p>{p==='gmail'?'Cliente web de Google con Gmail API habilitada y origen autorizado':'Aplicación SPA de Microsoft con Mail.Read delegado y redirección'} <code>{p==='gmail'?location.origin:callback}</code></p>
          <label>ID público de cliente<input autoComplete="off" className="control" value={custom} onChange={e=>setId(e.target.value.trim())}/></label>
          <small>Solo usa el ID de tu aplicación. Nunca pegues secretos ni contraseñas.</small>
          <button type="button" className="btn subtle" disabled={!validClient(p,custom)} onClick={()=>choose(custom)}>Preparar conexión</button>
        </details>
      </div>}
      {error&&<p role="alert" className="mail-error">{error}</p>}
    </div>
    <div className="actions">
      <button className="btn ghost" onClick={close}>Cerrar</button>
      {!!id&&<button className="btn primary" disabled={!client||busy} onClick={authorize}>{busy||!client?'Conectando…':'Continuar con '+labels[p]}</button>}
    </div>
  </Dialog>
}

function Paste({year,month,close,preview}:Props&{close:()=>void}){
  const [value,set]=useState('')
  const [error,fail]=useState('')
  async function analyze(){
    const {from,to}=dateRange(year,month)
    const today=todayInLima()
    const date=today>=from&&today<=to?today:from
    const raw=value.trim()
    const payment=detectPayment({subject:'',from:'',text:raw,receivedAt:date+'T12:00:00-05:00'},true)
    if(!payment)return fail('No encontré un pago realizado con monto y moneda. Revisa el texto o registra el movimiento real manualmente.')
    if(!payment.date.startsWith(year+'-'))return fail('El aviso corresponde a '+payment.date.slice(0,4)+'. Selecciona ese año en Movimientos.')
    preview({...payment,id:await sourceId('text',raw.replace(/\s+/g,' ')),source:'text'})
    close()
  }
  return <Dialog title="Pegar correo" close={close}>
    <div className="mail-info">
      <p>Pega el texto de un aviso de pago o depósito. Omite claves, códigos y números de tarjeta. El texto se analiza aquí y se descarta.</p>
      <label>Texto del aviso<textarea className="control" maxLength={24000} value={value}
        onChange={e=>{set(e.target.value);fail('')}} placeholder="Realizaste una compra en Plaza Vea por S/ 157.90"/></label>
      {error&&<p role="alert" className="mail-error">{error}</p>}
    </div>
    <div className="actions"><button className="btn ghost" onClick={close}>Cancelar</button>
      <button className="btn primary" disabled={!value.trim()} onClick={analyze}>Analizar aviso</button></div>
  </Dialog>
}

export function Connections({year,month,preview}:Props){
  const mail=useMail()
  const {from,to}=dateRange(year,month)
  const [dialog,open]=useState<Provider|'paste'|null>(null)
  const close=()=>open(null)
  return <>
    <div className="mail-sources">
      {(['gmail','outlook'] as const).map(p=>{
        const s=mail.state[p]
        const different=s.range&&(s.range.from!==from||s.range.to!==to)
        return <div className="mail-source" key={p}>
          {!s.connected?<button className="mail-connect" onClick={()=>open(p)}><Brand p={p}/>Conectar {labels[p]}<ChevronRight size={16}/></button>:
            <div className="mail-linked">
              <Brand p={p}/><span>{labels[p]}<small>{s.busy?'Buscando…':s.last?'Revisado a las '+new Date(s.last).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'}):'Conectado'}</small></span>
              <button className="icon-button" aria-label={'Sincronizar '+labels[p]} title="Buscar en el período seleccionado" disabled={s.busy}
                onClick={()=>void mail.sync(p,dateRange(year,month))}>{s.busy?<LoaderCircle className="spin" size={17}/>:<RefreshCw size={17}/>}</button>
              <button className="icon-button" aria-label={'Desconectar '+labels[p]} title="Desconectar y quitar pendientes" onClick={()=>mail.disconnect(p)}><Unplug size={17}/></button>
            </div>}
          {s.error&&<small role="alert" className="mail-error">{s.error}</small>}
          {s.connected&&!s.busy&&!s.error&&(different||s.truncated)&&
            <button className="text-button mail-more" onClick={()=>void mail.sync(p,{from,to})}>
              {different?'Buscar en '+(month?monthNames[month-1].toLowerCase()+' de ':'')+year:'Seguir buscando en este período'}</button>}
        </div>
      })}
      <button className="text-button mail-paste" onClick={()=>open('paste')}><ClipboardPaste size={16}/>Pegar correo</button>
    </div>
    {Object.values(mail.state).some(s=>s.connected)&&<p className="mail-caption"><Check size={15}/>Revisión automática cada 5 min con Nido visible. Sincroniza para buscar en el período seleccionado.</p>}
    {dialog==='paste'?<Paste {...{year,month,close,preview}}/>:dialog&&<Access p={dialog} {...{year,month,close}}/>}
  </>
}
