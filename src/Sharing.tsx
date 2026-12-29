import { useEffect, useState, type FormEvent } from 'react'
import { AtSign, Check, CircleAlert, Clock3, LoaderCircle, Mail, Pencil, RefreshCw, Search, UserPlus, Users, X } from 'lucide-react'
import { Amount, Dialog } from './controls'
import { money, num, span, symbol, type Saved } from './model'
import { normalizeUsername, reason, useNetwork, validUsername, type Shared } from './Network'
import { ready, savings } from './planning'
import '../app/sharing.css'

function ErrorText({message}:{message:string}){
  return message ? <div className="sharing-error" role="alert"><CircleAlert size={16}/>{message}</div> : null
}

function UsernameForm({done}:{done:()=>void}){
  const {username,change,busy}=useNetwork()
  const [value,type]=useState(username||'')
  const [error,warn]=useState('')
  const name=normalizeUsername(value)
  async function submit(e:FormEvent){
    e.preventDefault()
    if(!validUsername(name))return warn('Usa de 3 a 24 letras sin tildes, números o guiones bajos.')
    try{await change({username:name});done()}catch(err){warn(reason(err))}
  }
  return <form className="share-form" onSubmit={submit}>
    <p>Elige cómo te encontrarán en Nido. Solo las personas con cuenta podrán buscar tu usuario.</p>
    <label htmlFor="nido-username">Nombre de usuario</label>
    <div className="control"><AtSign size={17}/><input id="nido-username" autoComplete="off" autoCapitalize="none"
      spellCheck={false} placeholder="tu_usuario" autoFocus value={value}
      onChange={e=>{type(e.target.value);warn('')}}/></div>
    <small>De 3 a 24 caracteres. Usa letras de la a a la z, números y guion bajo.</small>
    <ErrorText message={error}/>
    <div className="actions"><button className="btn primary" disabled={busy}>
      {busy?<LoaderCircle size={17} className="spin"/>:<Check size={17}/>}Guardar usuario
    </button></div>
  </form>
}

function SearchUsers({item,plans=[]}:{item?:Saved,plans?:Saved[]}){
  const {outgoing,busy,synced,search,change}=useNetwork()
  const [input,type]=useState('')
  const [matches,show]=useState<string[]>([])
  const [waiting,wait]=useState(false)
  const [error,warn]=useState('')
  const [notice,notify]=useState('')
  const [confirm,ask]=useState('')
  const query=normalizeUsername(input)
  const [chosen,choose]=useState('')
  const available=plans.filter(p=>!ready(p.plan))
  const invited=outgoing.filter(row=>row.goalId===item?.id)
  useEffect(()=>{
    show([])
    if(!validUsername(query)){wait(false);return}
    wait(true)
    const controller=new AbortController()
    const timer=window.setTimeout(async()=>{
      try{
        const names=await search(query,controller.signal)
        if(!controller.signal.aborted)show(names)
      }catch(e){if(!controller.signal.aborted)warn(reason(e))}
      finally{if(!controller.signal.aborted)wait(false)}
    },300)
    return ()=>{controller.abort();clearTimeout(timer)}
  },[query,search])
  async function invite(username:string,goal:Saved){
    warn('')
    try{
      await change({goalId:goal.id,username})
      choose('')
      type('')
      notify('Invitación enviada a @'+username+' para «'+goal.title+'».')
    }catch(e){warn(reason(e))}
  }
  async function revoke(id:string){
    warn('')
    try{
      await change({id,action:'revoke'})
      ask('')
      notify('Se retiró el acceso a esta meta.')
    }catch(e){warn(reason(e))}
  }
  const privacy=<p>La invitación incluye el nombre de la meta. Al aceptar, podrán ver el objetivo, el plazo y los aportes. Tu presupuesto y las demás metas siguen privados.</p>
  if(chosen)return <div className="share-form">
    <div className="share-subject"><UserPlus size={19}/>Invitar a @{chosen}</div>
    {available.length?<><p>Elige una de tus metas de ahorro.</p>{privacy}</>:
      <p>Para invitar a esta persona, primero guarda una meta que necesite ahorro.</p>}
    {available.map(goal=><div className="team-row" key={goal.id}>
      <strong>{goal.title}</strong>
      {outgoing.some(i=>i.goalId===goal.id&&i.username===chosen)?<small>Ya invitaste a esta persona</small>:
        <button className="btn subtle" aria-label={'Invitar a '+goal.title} disabled={busy||!synced}
          onClick={()=>invite(chosen,goal)}><UserPlus size={16}/>Invitar</button>}
    </div>)}
    <ErrorText message={error}/>
    <div className="actions"><button className="btn ghost" disabled={busy} onClick={()=>{choose('');warn('')}}>Volver a buscar</button></div>
  </div>
  return <div className="share-form">
    {item?<><div className="share-subject"><Users size={19}/>{item.title}</div>{privacy}</>:
      <p>Busca a otra persona de Nido para invitarla a una de tus metas.</p>}
    <label htmlFor="nido-search">Buscar por usuario</label>
    <div className="control"><Search size={18}/>
      <input id="nido-search" autoFocus placeholder="@usuario" autoComplete="off" autoCapitalize="none"
        spellCheck={false} value={input} onChange={e=>{type(e.target.value);warn('');notify('')}}/>
      {waiting&&<LoaderCircle className="spin" size={16}/>}
    </div>
    {!synced&&<small>Espera a que la meta esté guardada para invitar.</small>}
    {!validUsername(query)&&<small>{query.length<3?'Escribe al menos tres caracteres del usuario.':'Usa hasta 24 letras sin tildes, números o guiones bajos.'}</small>}
    {validUsername(query)&&!waiting&&!matches.length&&!error&&<small>No se encontraron usuarios. Comprueba que ya eligieron su nombre en Nido.</small>}
    {matches.map(username=><div className="team-row" key={username}>
      <strong>@{username}</strong>
      {!item?<button className="btn subtle" aria-label={'Elegir meta para @'+username} onClick={()=>choose(username)}>Elegir meta</button>:
        invited.some(row=>row.username===username)?<small>Ya invitaste a esta persona</small>:
        <button className="btn subtle" disabled={busy||!synced} aria-label={'Invitar a @'+username}
          onClick={()=>invite(username,item)}><UserPlus size={16}/>Invitar</button>}
    </div>)}
    <ErrorText message={error}/>
    {notice&&<small className="share-notice" role="status">{notice}</small>}
    {!!invited.length && <h3>Personas invitadas</h3>}
    {invited.map(row=>{
      const pending=row.status==='pending'
      const label=pending?'Cancelar invitación a @':'Quitar a @'
      return <div key={row.id} className="team-row">
        <div><strong>@{row.username}</strong><small>{pending?'Pendiente':'Participa · '+money(row.saved,row.currency)+' de ahorro'}</small></div>
        {confirm===row.id?<div className="share-buttons">
          <button className="text-button" onClick={()=>ask('')}>Volver</button>
          <button className="btn danger" disabled={busy} onClick={()=>revoke(row.id)}>Confirmar</button>
        </div>:<button className="icon-button remove" disabled={busy} aria-label={label+row.username} title={label+row.username}
          onClick={()=>{ask(row.id);notify('')}}><X size={17}/></button>}
      </div>
    })}
  </div>
}

export function InviteDialog({item, close}:{item:Saved,close:()=>void}){
  const {username,loading,error,refresh}=useNetwork()
  return <Dialog title={username?'Compartir meta':'Crea tu usuario para invitar'} close={close}>
    {error ? <><ErrorText message={error}/><button className="text-button" onClick={refresh}>Reintentar</button></> :
      username ? <SearchUsers item={item}/> : loading ? <p>Buscando tu perfil…</p> : <UsernameForm done={()=>{}}/>}
  </Dialog>
}

export function TeamBar({plans}:{plans:Saved[]}){
  const [find,lookup]=useState(false)
  const {username,loading,refresh,busy,error}=useNetwork()
  const [edit,open]=useState(false)
  return <>
    <div className="team-bar">
      <div><span className="team-icon"><AtSign size={19}/></span>
        <div><strong>{username?'@'+username:loading?'Cargando perfil…':'Tu usuario de Nido'}</strong>
          <small>{username?'Comparte tu usuario para recibir invitaciones.':'Elige un nombre para compartir metas con otras personas.'}</small></div>
      </div>
      <div className="share-buttons">
        {username&&<button className="text-button" onClick={()=>lookup(true)}><Search size={16}/>Buscar usuarios</button>}
        <button className="text-button" disabled={busy||(!username&&(loading||!!error))} onClick={()=>open(true)}><Pencil size={15}/>{username?'Editar usuario':'Crear usuario'}</button>
        <button className="icon-button" title="Actualizar invitaciones" aria-label="Actualizar invitaciones" disabled={busy}
          onClick={refresh}><RefreshCw size={17} className={loading?'spin':''}/></button>
      </div>
    </div>
    <ErrorText message={error}/>
    {find&&<Dialog title="Buscar usuarios" close={()=>lookup(false)}><SearchUsers plans={plans}/></Dialog>}
    {edit&&<Dialog title={username?'Editar usuario':'Crear usuario'} close={()=>open(false)}>
      <UsernameForm done={()=>open(false)}/>
    </Dialog>}
  </>
}

export function Invitations({show}:{show:(id:string)=>void}){
  const {incoming,change,busy}=useNetwork()
  const [error,warn]=useState('')
  const pending=incoming.filter(row=>row.status==='pending')
  if(!pending.length)return null
  return <section className="team-inbox" aria-label="Invitaciones">
    <h2><Mail size={20}/>Invitaciones recibidas</h2>
    {pending.map(row=><div key={row.id} className="team-row">
      <div><strong>{row.title}</strong><small>@{row.owner} te invita a ahorrar en {row.currency}.</small></div>
      <div className="share-buttons">
        <button className="btn ghost" disabled={busy} onClick={async()=>{
          try{await change({id:row.id,action:'decline'})}catch(e){warn(reason(e))}
        }}>Rechazar</button>
        <button className="btn primary" disabled={busy} onClick={()=>show(row.id)}>Aceptar</button>
      </div>
    </div>)}
    <ErrorText message={error}/>
  </section>
}

export function SharedDialog({row,close}:{row:Shared,close:()=>void}){
  const {username,change,busy}=useNetwork()
  const [saved,setSaved]=useState(row.saved)
  const [monthly,setMonthly]=useState(row.monthly)
  const [leaving,leave]=useState(false)
  const [error,warn]=useState('')
  const pending=row.status==='pending'
  const fixed=row.strategy==='deadline'
  const amount=(n:number)=>money(n,row.currency)
  const projected=row.plan && {...row.plan, people:row.plan.people.map(p=>p.name==='@'+username ? {...p,saved,monthly:fixed?p.monthly:monthly} : p)}
  const r=projected&&savings(projected)
  async function submit(e:FormEvent){
    e.preventDefault()
    try {
      if(leaving)await change({id:row.id,action:'leave'})
      else await change({id:row.id,action:pending?'accept':'contribute',saved,...(!fixed?{monthly}:{})})
      close()
    } catch(e){warn(reason(e))}
  }
  return <Dialog title={pending?'Aceptar invitación':row.title} close={close}>
    <form className="share-form" onSubmit={submit}>
      <div className="share-subject"><Users size={19}/>{pending?row.title+' · ':''}Con @{row.owner} · {row.currency}</div>
      {leaving?<p>Al salir, tu ahorro y tus aportes dejarán de contar en la meta. Necesitarás otra invitación para volver.</p>:<>
        {r&&projected&&<div className="share-breakdown">
          <div><strong>{amount(r.saved)} de {amount(r.target)}</strong><b>{num(r.progress,1)} %</b></div>
          <div className="bar"><span style={{width:r.progress+'%'}}/></div>
          <div><span><Clock3 size={15}/>{span(r.months)}</span><strong>{amount(r.monthly)} al mes</strong></div>
          {projected.people.map((member,index)=><div key={index}>
            <span>{member.name}</span><span>{amount(member.saved)} · {amount(r.amounts[index])}/mes</span>
          </div>)}
        </div>}
        <p>{pending?'Los demás participantes podrán ver tu usuario y los importes que indiques. Tu presupuesto es privado.':'Puedes actualizar tu parte. Solo quien creó la meta puede cambiar el objetivo.'}</p>
        <div className="share-amounts">
          <div><label htmlFor="team-saved">Mi ahorro actual</label>
            <Amount id="team-saved" label="Mi ahorro actual" prefix={symbol(row.currency)} value={saved} onValue={setSaved}/></div>
          {!fixed&&<div><label htmlFor="team-monthly">Mi aporte mensual</label>
            <Amount id="team-monthly" label="Mi aporte mensual" prefix={symbol(row.currency)} value={monthly} onValue={setMonthly}/></div>}
        </div>
        {fixed&&<small>La meta tiene un plazo fijo. Nido calcula y reparte el aporte mensual entre las personas que participan.</small>}
      </>}
      <ErrorText message={error}/>
      <div className="actions">
        {pending?<button type="button" className="btn ghost" onClick={close}>Cancelar</button>:
          <button type="button" className="btn ghost" disabled={busy} onClick={()=>leave(!leaving)}>{leaving?'Volver':'Salir de la meta'}</button>}
        <button type="submit" className={'btn '+(leaving?'danger':'primary')} disabled={busy}>
          {leaving?'Confirmar salida':pending?'Aceptar invitación':'Guardar mi aporte'}
        </button>
      </div>
    </form>
  </Dialog>
}
