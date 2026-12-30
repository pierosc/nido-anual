import { CalendarDays, Eye, EyeOff, LoaderCircle, RefreshCw, Unplug } from 'lucide-react'
import type { CalendarAccess } from './Access'
import type { useGoogleEvents } from './useGoogleEvents'

type Props={
  access:CalendarAccess
  google:ReturnType<typeof useGoogleEvents>
  connect:(key:string)=>void
}

export function CalendarAccounts({access,google,connect}:Props){
  return <section className="calendar-accounts" aria-label="Cuentas de Google Calendar">
    {access.accounts.map(({key,email,grant,visible,primary,color,expired})=>{
      const status=google.status[key]
      const text=!grant?(expired?'Conexión vencida':'Sin conectar'):!visible?'Oculto':
        status?.reading?'Sincronizando…':status?.error?'Sin actualizar':status?.updated?
          'Actualizado a las '+new Date(status.updated).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'}):'Conectado'
      const toggle=visible?'Ocultar':'Mostrar'
      return <div className="calendar-account" key={key} data-cal-color={color} data-visible={!!grant&&visible}>
        <span className="account-mark"><CalendarDays size={19}/></span>
        <div className="account-info">
          <strong><bdi>{email}</bdi></strong>
          <small>{primary?'Principal':'Google Calendar'} · <span role="status">{text}</span></small>
        </div>
        <div className="account-tools">
          {grant?<><button className="icon-button" aria-label={toggle+' '+email} title={toggle+' calendario'}
            disabled={google.saving} onClick={()=>access.toggle(key)}>
            {visible?<Eye size={18}/>:<EyeOff size={18}/>}
          </button>
          <button className="icon-button" title="Sincronizar ahora" aria-label={'Sincronizar '+email}
            disabled={!visible||status?.reading||google.saving} onClick={()=>void google.refresh(key)}>
            {status?.reading?<LoaderCircle size={18} className="spin"/>:<RefreshCw size={16}/>}
          </button></>:<button className="btn subtle" onClick={()=>connect(key)}>
            {primary&&!expired?'Conectar Google Calendar':'Reconectar'}
          </button>}
          {(grant||!primary)&&<button className="icon-button" aria-label={'Desconectar '+email} disabled={google.saving}
            title={primary?'Desconectar':'Desconectar y olvidar el correo'} onClick={()=>access.disconnect(key)}>
            <Unplug size={16}/>
          </button>}
        </div>
        {grant&&status?.error&&<p role="alert">{status.error}</p>}
      </div>
    })}
  </section>
}
