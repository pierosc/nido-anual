import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, CircleAlert, X, type LucideIcon } from 'lucide-react'
import { num, parseAmount } from './model'
import '../app/validation.css'

export function focusInvalid(id:string) {
  // Espera al mensaje de validación para que también se anuncie al enfocar.
  requestAnimationFrame(()=>{
    const input=document.getElementById(id)
    if(!(input instanceof HTMLInputElement))return
    input.focus({preventScroll:true})
    input.select()
    const control=input.closest<HTMLElement>('.control')??input
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    control.scrollIntoView({block:'center',inline:'nearest',behavior:reduced?'instant':'smooth'})
    if(reduced)return
    control.classList.remove('invalid-nudge')
    // Reinicia la animación incluso cuando se pulsa «Siguiente» varias veces.
    void control.offsetWidth
    control.classList.add('invalid-nudge')
  })
}

export function Heading({icon: Icon, children, tool}:{
  icon: LucideIcon, children:ReactNode, tool?:ReactNode
}){
  return <div className="heading">
    <h2><span className="tile"><Icon size={21} strokeWidth={2}/></span>{children}</h2>
    {tool}
  </div>
}

export function Amount({label,value,onValue,prefix, suffix, limit=99999999999999, minimum=0, id, integer=false,required,error}:{
  label:string, value:number, onValue:(n:number)=>void, prefix?:string, suffix?:string, limit?:number,minimum?:number, id?:string, integer?:boolean
  required?:boolean, error?:string
}){
  const [raw,setRaw] = useState<string|null>(null)
  const [hint,setHint] = useState('')
  const messageId=useId()
  const message=hint||error
  function update(input:string){
    if (input.startsWith('-')) {setHint('Ingresa un valor positivo');return}
    const s = input.replace(/[^0-9.,]/g,'')
    const n = parseAmount(s)
    const next = Math.max(minimum,Math.min(limit,integer?Math.floor(n):Math.round(n*100)/100))
    setRaw(s)
    setHint(n<minimum?'Mínimo '+num(minimum):n>limit?'Máximo '+num(limit):'')
    onValue(next)
  }
  return <div className={'number-wrap'+(message?' invalid-amount':'')}>
    <div className="control numeric">
      {prefix && <span>{prefix}</span>}
      <input aria-label={label} id={id} inputMode={integer?'numeric':'decimal'} autoComplete="off"
        aria-required={required} aria-invalid={!!message} aria-describedby={message?messageId:undefined}
        value={raw ?? num(value)} onFocus={e=>{
          flushSync(()=>setRaw(String(value)))
          e.currentTarget.select()
        }}
        onClick={e=>{if(e.currentTarget.value==='0') e.currentTarget.select()}}
        onBlur={()=>{setRaw(null); setHint('')}}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
        onChange={e=>update(e.target.value)} />
      {suffix && <span>{suffix}</span>}
    </div>
    {message&&<small id={messageId} className="field-error" role="alert"><CircleAlert aria-hidden="true" size={15}/>{message}</small>}
  </div>
}
export function Choice({label,value,onSelect,options,children,className=''}:{
  label:string, value:string, onSelect:(next:string)=>void, options:[string,string][], children?:ReactNode, className?:string
}){
  const selected=options.find(([key])=>key===value)
  return <div className={'choice '+className}>
    {children ?? selected?.[1] ?? value} <ChevronDown size={16}/>
    <select aria-label={label} title={label} value={value} onChange={e=>onSelect(e.target.value)}>
      {/* Evita que el navegador elija la primera opción al abrir un dato antiguo. */}
      {!selected&&<option hidden disabled value={value}>{value}</option>}
      {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}
    </select>
  </div>
}

export function Dialog({title, children, close,busy=false}: {title:string,children:ReactNode,close:()=>void,busy?:boolean}){
  const heading=useId()
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog aria-labelledby={heading} ref={ref} aria-busy={busy} onCancel={e=>{e.preventDefault();if(!busy)close()}}
    onClick={e=>{if(e.target===ref.current&&!busy)close()}}>
    <div className="modal-inner">
      <div className="modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="icon-button" disabled={busy} aria-label="Cerrar" onClick={close}><X size={21}/></button>
      </div>
      {children}
    </div>
  </dialog>
}

