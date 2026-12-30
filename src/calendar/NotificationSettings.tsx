import { useState } from 'react'
import { ExternalLink, Smartphone } from 'lucide-react'
import { Dialog } from '../controls'
import { leadLabel, leadTimes, preferredReminder, reminderKey } from './notifications'

const help='https://support.google.com/calendar/answer/37242?hl=es&co=GENIE.Platform%3D'

export function NotificationSettings({close}:{close:()=>void}){
  const [choice,select]=useState(()=>String(preferredReminder()))
  const [error,fail]=useState(false)
  function save(){
    try{localStorage.setItem(reminderKey,choice)}
    catch{return fail(true)}
    close()
  }
  return <Dialog title="Notificaciones" close={close}>
    <div className="notification-settings">
      <section>
        <h3><Smartphone size={19}/>Avisos en el celular</h3>
        <p>Abre Google Calendar en tu teléfono con la misma cuenta que eliges en Nido. Activa la sincronización del calendario y permite las notificaciones. Recibirás los avisos aunque cierres Nido.</p>
        <a href={help+'Android'} target="_blank" rel="noreferrer">Android <ExternalLink size={14}/></a>
        <a href={help+'iOS'} target="_blank" rel="noreferrer">iPhone <ExternalLink size={14}/></a>
      </section>
      <div>
        <label>Aviso para nuevas citas de Google
          <select className="control" value={choice} onChange={e=>{select(e.target.value);fail(false)}}>
            <option value="default">Usar el de Google</option>
            <option value="none">Sin avisos</option>
            {leadTimes.map(m=><option key={m} value={m}>{leadLabel(m)}</option>)}
          </select>
        </label>
        <small>Se guarda en este navegador. Puedes cambiarlo en cada cita. Los eventos existentes conservan sus avisos.</small>
      </div>
      <p>En <b>Ejercicios</b> y <b>Cuidado corporal</b>, toca la campana junto a tu plan. Para un <b>pago</b>, búscala en «Pagos programados» de Inicio. Elige la cuenta, la hora y la anticipación antes de activar cada aviso.</p>
      {error&&<p role="alert">No se pudo guardar la preferencia en este navegador.</p>}
      <div className="actions">
        <button className="btn ghost" onClick={close}>Cancelar</button>
        <button className="btn primary" onClick={save}>Guardar</button>
      </div>
    </div>
  </Dialog>
}
