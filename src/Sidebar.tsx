import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NotificationSettings } from './calendar/NotificationSettings'
import { Bell, Droplets, Dumbbell, CalendarDays, ChartColumn, CircleHelp, Heart, House, Menu, PanelLeftClose, PanelLeftOpen, ReceiptText, StickyNote, Target, Utensils, X } from 'lucide-react'
import { ThemeChoice } from './Theme'
import { AccountMenu } from './Account'
import '../app/sidebar.css'

const sections = [
  ['home', 'Inicio', House],
  ['budget', 'Presupuesto', ChartColumn],
  ['movements', 'Movimientos', ReceiptText],
  ['goals', 'Metas de ahorro', Target],
  ['wishes', 'Deseos', Heart],
  ['exercise', 'Ejercicios', Dumbbell],
  ['care', 'Cuidado corporal', Droplets],
  ['food', 'Alimentación', Utensils],
  ['notes', 'Notas', StickyNote],
  ['calendar', 'Calendario', CalendarDays],
] as const
export type Section = typeof sections[number][0]
type Props = {
  active: Section
  visit: (page: Section) => void
  help: () => void
  currency: ReactNode
  pending: boolean
  busy: boolean
}
const preference = 'nido.sidebar.compact'

export function Sidebar({active, visit, help, currency, pending, busy}:Props) {
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem(preference) === 'true' } catch { return false }
  })
  const [notifications,display] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  function toggle() {
    setCompact(!compact)
    try { localStorage.setItem(preference, String(!compact)) } catch { /* Solo en esta pestaña. */ }
  }
  function navigate(page:Section) {
    drawer.current?.close()
    visit(page)
  }
  const brand = <button className="brand" aria-label="Nido, volver al inicio" onClick={()=>navigate('home')}>
    <img src="./favicon.svg" width="36" height="36" alt=""/><span>Nido</span>
  </button>
  const navigation = <nav className="section-nav" aria-label="Principal">
    {sections.map(([page,label,Icon])=>
      <button key={page} className={page==='wishes'?'personal':undefined} onClick={()=>navigate(page)} aria-label={label} title={label}
        aria-current={page===active?'page':undefined}>
        <Icon size={20}/><span>{label}</span>
        {page==='goals'&&pending&&<i className="pending-dot" title="Invitaciones pendientes"/>}
      </button>
    )}
  </nav>
  const toggleLabel = compact?'Ampliar barra lateral':'Contraer barra lateral'
  return <>
    <header className="topbar" inert={busy} aria-label="Nido">
      <div className="side-brand">
        <button className="side-open" aria-label="Abrir menú" aria-haspopup="dialog" onClick={()=>drawer.current?.showModal()}>
          <Menu size={22}/>
        </button>
        <button className="side-toggle" onClick={toggle} aria-label={toggleLabel} title={toggleLabel}>
          {compact?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}
        </button>
        {brand}
      </div>
      <div className="topbar-tools">
        {currency}
        <ThemeChoice/>
        <button title="Notificaciones" aria-label="Notificaciones" aria-haspopup="dialog"
          onClick={()=>display(true)}><Bell size={20}/><span>Notificaciones</span></button>
        <button title="Cómo funciona" aria-label="Cómo funciona" aria-haspopup="dialog"
          onClick={help}><CircleHelp size={20}/><span>Cómo funciona</span></button>
      </div>
      <div className="topbar-account"><AccountMenu/></div>
    </header>
    <aside className={'sidebar'+(compact?' compact':'')} inert={busy} aria-label="Nido">
      {navigation}
    </aside>
    <dialog className="side-drawer" ref={drawer} aria-label="Menú de navegación"
      onClick={e=>{if(e.target===drawer.current)drawer.current.close()}}>
      <div>
        <div className="side-brand">
          {brand}
          <button className="side-close" aria-label="Cerrar menú" onClick={()=>drawer.current?.close()}><X size={21}/></button>
        </div>
        {navigation}
      </div>
    </dialog>
    {notifications&&createPortal(<NotificationSettings close={()=>display(false)}/>,document.body)}
  </>
}
